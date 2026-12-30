import type { CodecOption } from '../types/studio';

export interface ReplayBufferStatus {
  active: boolean;
  windowSec: number;
  bufferedSec: number;
  bufferedBytes: number;
  error: string | null;
}

interface RecorderSlot {
  recorder: MediaRecorder;
  chunks: Blob[];
  startedAtMs: number;
  videoStream: MediaStream;
  releaseVideoStream: () => void;
  mimeType: string;
  extension: 'mp4' | 'webm';
  formatLabel: string;
  saving: boolean;
  cancelled: boolean;
}

/**
 * Real dual-staggered MediaRecorder Replay Buffer (OBS-style).
 * Two overlapping recorders offset by windowSec/2 guarantee every saved clip
 * starts with a valid container header (EBML/WebM or ftyp/MP4) plus full audio.
 */
export class ReplayBufferEngine {
  private slotA: RecorderSlot | null = null;
  private slotB: RecorderSlot | null = null;
  private rotateTimer: number | null = null;
  private staggerTimer: number | null = null;
  private statsTimer: number | null = null;

  private active = false;
  private windowSec = 30;
  private canvas: HTMLCanvasElement | null = null;
  private createVideoStream:
    | ((fps: number) => { stream: MediaStream; release: () => void })
    | null = null;
  private getAudioTracks: (() => MediaStreamTrack[]) | null = null;
  private codec: CodecOption | null = null;
  private fps = 30;
  private bitrate = 4_500_000;
  private nextSlotToRotate: 'A' | 'B' = 'A';

  private onSaved: ((
    blob: Blob,
    durationSec: number,
    codec: CodecOption
  ) => void) | null = null;
  private onStatus: ((status: ReplayBufferStatus) => void) | null = null;

  public start(options: {
    canvas: HTMLCanvasElement;
    createVideoStream?: (fps: number) => { stream: MediaStream; release: () => void };
    getAudioTracks: () => MediaStreamTrack[];
    codec: CodecOption;
    fps: number;
    bitrate: number;
    windowSec: number;
    onSaved: (blob: Blob, durationSec: number, codec: CodecOption) => void;
    onStatus: (status: ReplayBufferStatus) => void;
  }) {
    this.stop();

    this.canvas = options.canvas;
    this.createVideoStream = options.createVideoStream ?? null;
    this.getAudioTracks = options.getAudioTracks;
    this.codec = options.codec;
    this.fps = options.fps;
    this.bitrate = options.bitrate;
    this.windowSec = Math.max(10, Math.min(120, options.windowSec));
    this.onSaved = options.onSaved;
    this.onStatus = options.onStatus;
    this.active = true;
    this.nextSlotToRotate = 'A';

    const slot = this.createSlot();
    if (!slot) {
      this.active = false;
      this.emitStatus('Impossible de démarrer le tampon de relecture.');
      return;
    }
    this.slotA = slot;

    // Start overlapping slot B halfway through the window
    const halfMs = (this.windowSec * 1000) / 2;
    this.staggerTimer = window.setTimeout(() => {
      if (!this.active) return;
      this.slotB = this.createSlot();
    }, halfMs);

    // Rotate oldest slot every half-window so a valid [windowSec/2 .. windowSec] clip is always ready
    this.rotateTimer = window.setInterval(() => {
      if (!this.active) return;
      const key = this.nextSlotToRotate;
      this.nextSlotToRotate = key === 'A' ? 'B' : 'A';
      if (key === 'A' && this.slotA && !this.slotA.saving) {
        this.disposeSlot(this.slotA);
        this.slotA = this.createSlot();
      } else if (key === 'B' && this.slotB && !this.slotB.saving) {
        this.disposeSlot(this.slotB);
        this.slotB = this.createSlot();
      }
    }, this.windowSec * 1000);

    this.statsTimer = window.setInterval(() => this.emitStatus(null), 500);
    this.emitStatus(null);
  }

  public saveReplay(): boolean {
    if (!this.active) return false;
    const targetKey = this.pickOldestActiveSlot();
    if (!targetKey) return false;
    const slot = targetKey === 'A' ? this.slotA : this.slotB;
    if (!slot || slot.saving || slot.recorder.state === 'inactive') return false;

    slot.saving = true;
    const codec = this.codec;
    const onSaved = this.onSaved;

    // Replace the slot right away so rolling capture continues seamlessly
    const replacement = this.createSlot();
    if (targetKey === 'A') {
      this.slotA = replacement;
    } else {
      this.slotB = replacement;
    }

    slot.recorder.onstop = () => {
      const durationSec = Math.max(0.5, (performance.now() - slot.startedAtMs) / 1000);
      const blob = new Blob(slot.chunks, { type: slot.mimeType });
      slot.chunks = [];
      slot.releaseVideoStream();
      if (!slot.cancelled && blob.size > 0 && codec && onSaved) {
        onSaved(blob, durationSec, codec);
      }
      this.emitStatus(null);
    };

    try {
      slot.recorder.stop();
      return true;
    } catch {
      slot.releaseVideoStream();
      return false;
    }
  }

  public stop() {
    this.active = false;
    if (this.rotateTimer !== null) {
      window.clearInterval(this.rotateTimer);
      this.rotateTimer = null;
    }
    if (this.staggerTimer !== null) {
      window.clearTimeout(this.staggerTimer);
      this.staggerTimer = null;
    }
    if (this.statsTimer !== null) {
      window.clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
    if (this.slotA) {
      this.disposeSlot(this.slotA);
      this.slotA = null;
    }
    if (this.slotB) {
      this.disposeSlot(this.slotB);
      this.slotB = null;
    }
    this.emitStatus(null);
  }

  public isActive(): boolean {
    return this.active;
  }

  private pickOldestActiveSlot(): 'A' | 'B' | null {
    const aValid = this.slotA && !this.slotA.saving && this.slotA.recorder.state === 'recording';
    const bValid = this.slotB && !this.slotB.saving && this.slotB.recorder.state === 'recording';
    if (aValid && bValid) {
      return this.slotA!.startedAtMs <= this.slotB!.startedAtMs ? 'A' : 'B';
    }
    if (aValid) return 'A';
    if (bValid) return 'B';
    return null;
  }

  private createSlot(): RecorderSlot | null {
    if (!this.canvas || !this.codec || typeof MediaRecorder === 'undefined') return null;
    try {
      const captured = this.createVideoStream
        ? this.createVideoStream(this.fps)
        : (() => {
            const stream = this.canvas!.captureStream(this.fps);
            return { stream, release: () => stream.getTracks().forEach((t) => t.stop()) };
          })();
      const videoStream = captured.stream;
      const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
      const audioTracks = this.getAudioTracks?.() ?? [];
      tracks.push(...audioTracks);
      const mixed = new MediaStream(tracks);

      const recorder = new MediaRecorder(mixed, {
        mimeType: this.codec.mimeType,
        videoBitsPerSecond: this.bitrate,
        audioBitsPerSecond: 128_000,
      });

      const slot: RecorderSlot = {
        recorder,
        chunks: [],
        startedAtMs: performance.now(),
        videoStream,
        releaseVideoStream: captured.release,
        mimeType: this.codec.mimeType,
        extension: this.codec.extension,
        formatLabel: this.codec.shortLabel,
        saving: false,
        cancelled: false,
      };

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          slot.chunks.push(ev.data);
        }
      };

      recorder.onerror = () => {
        this.emitStatus('Erreur dans le tampon de relecture.');
      };

      recorder.start(500);
      return slot;
    } catch {
      return null;
    }
  }

  private disposeSlot(slot: RecorderSlot) {
    slot.cancelled = true;
    try {
      if (slot.recorder.state !== 'inactive') {
        slot.recorder.onstop = () => {
          slot.chunks = [];
          slot.releaseVideoStream();
        };
        slot.recorder.stop();
      } else {
        slot.releaseVideoStream();
      }
    } catch {
      slot.releaseVideoStream();
    }
  }

  private emitStatus(error: string | null) {
    if (!this.onStatus) return;
    const oldestKey = this.pickOldestActiveSlot();
    const oldest = oldestKey === 'A' ? this.slotA : oldestKey === 'B' ? this.slotB : null;
    const bufferedSec = oldest
      ? Math.min(this.windowSec, (performance.now() - oldest.startedAtMs) / 1000)
      : 0;
    const bufferedBytes = oldest
      ? oldest.chunks.reduce((sum, c) => sum + c.size, 0)
      : 0;

    this.onStatus({
      active: this.active,
      windowSec: this.windowSec,
      bufferedSec,
      bufferedBytes,
      error,
    });
  }
}
