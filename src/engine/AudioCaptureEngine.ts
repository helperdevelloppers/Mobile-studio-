import {
  createDefaultTrackSettings,
  dbToLinear,
  EQ_10_FREQUENCIES,
  type AudioFilterChain,
  type AudioTrackSettings,
  type MonitorMode,
} from '../types/audio';
import type { AudioMetrics } from '../types/studio';

const MIN_DB = -60;

export const EMPTY_METRICS: AudioMetrics = {
  rmsDb: MIN_DB,
  peakDb: MIN_DB,
  peakHoldDb: MIN_DB,
  clipping: false,
  levelNormalized: 0,
  peakNormalized: 0,
  peakHoldNormalized: 0,
};

function dbToNormalized(db: number): number {
  if (!Number.isFinite(db) || db <= MIN_DB) return 0;
  if (db >= 0) return 1;
  return (db - MIN_DB) / (0 - MIN_DB);
}

interface TrackDspChain {
  id: string;
  sourceNode: AudioNode;
  polarityNode: GainNode;
  delayNode: DelayNode;
  inputGainNode: GainNode;
  highPassNode: BiquadFilterNode;
  lowPassNode: BiquadFilterNode;
  dynamicsEnvGain: GainNode; // Real envelope-driven Noise Gate + Expander
  preDynamicsAnalyser: AnalyserNode;
  eqLow: BiquadFilterNode;
  eqMid: BiquadFilterNode;
  eqHigh: BiquadFilterNode;
  bassBoostNode: BiquadFilterNode;
  eqBands10: BiquadFilterNode[];
  compressorNode: DynamicsCompressorNode;
  limiterNode: DynamicsCompressorNode;
  faderNode: GainNode;
  meterAnalyser: AnalyserNode;
  monitorSend: GainNode;
  programSend: GainNode;
  settings: AudioTrackSettings;
  peakHoldDb: number;
  lastPeakHoldTime: number;
  gateClosed: boolean;
  buffer: Float32Array<ArrayBuffer>;
  preBuffer: Float32Array<ArrayBuffer>;
}

export class AudioCaptureEngine {
  private context: AudioContext;
  private masterGain: GainNode;
  private masterAnalyser: AnalyserNode;
  private masterMonitorSend: GainNode;
  private monitorBus: GainNode;
  private monitorDestination: MediaStreamAudioDestinationNode | null = null;
  private monitorAudioEl: HTMLAudioElement | null = null;
  private destination: MediaStreamAudioDestinationNode;
  private tracks = new Map<string, TrackDspChain>();
  private mediaElementSources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();

  private micStream: MediaStream | null = null;
  private oscillator: OscillatorNode | null = null;
  private tonePreGain: GainNode | null = null;

  private masterGainValue = 1.0;
  private masterMuted = false;
  private masterMonitorEnabled = false;
  private currentSinkId = '';
  private masterPeakHoldDb = MIN_DB;
  private masterLastPeakTime = 0;
  private masterBuffer: Float32Array<ArrayBuffer>;
  private dynamicsTimer: number | null = null;

  public static isOutputRoutingSupported(): {
    supported: boolean;
    method: 'audio-element' | 'context' | 'none';
    canSelectPrompt: boolean;
  } {
    const canSelectPrompt =
      typeof navigator !== 'undefined' &&
      typeof (navigator.mediaDevices as MediaDevices & { selectAudioOutput?: unknown })
        ?.selectAudioOutput === 'function';

    if (typeof document !== 'undefined') {
      const testAudio = document.createElement('audio') as HTMLAudioElement & {
        setSinkId?: (id: string) => Promise<void>;
      };
      if (typeof testAudio.setSinkId === 'function') {
        return { supported: true, method: 'audio-element', canSelectPrompt };
      }
    }

    const AudioCtxProto = (window.AudioContext?.prototype ?? null) as
      | (AudioContext & { setSinkId?: (id: string) => Promise<void> })
      | null;
    if (AudioCtxProto && typeof AudioCtxProto.setSinkId === 'function') {
      return { supported: true, method: 'context', canSelectPrompt };
    }

    return { supported: false, method: 'none', canSelectPrompt };
  }

  constructor() {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.context = new AudioCtx();
    this.masterGain = this.context.createGain();
    this.masterAnalyser = this.context.createAnalyser();
    this.masterAnalyser.fftSize = 1024;
    this.masterAnalyser.smoothingTimeConstant = 0.25;
    this.masterMonitorSend = this.context.createGain();
    this.masterMonitorSend.gain.value = 0;
    this.monitorBus = this.context.createGain();
    this.monitorBus.gain.value = 1;
    this.destination = this.context.createMediaStreamDestination();

    this.masterGain.connect(this.masterAnalyser);
    this.masterGain.connect(this.destination);
    this.masterGain.connect(this.masterMonitorSend);
    this.masterMonitorSend.connect(this.monitorBus);

    // Connect monitorBus to an <audio> sink element when setSinkId is supported
    // so output routing works cleanly without breaking the recording stream.
    const routing = AudioCaptureEngine.isOutputRoutingSupported();
    if (routing.method === 'audio-element' && typeof document !== 'undefined') {
      this.monitorDestination = this.context.createMediaStreamDestination();
      this.monitorBus.connect(this.monitorDestination);
      const audioEl = document.createElement('audio');
      audioEl.autoplay = true;
      audioEl.setAttribute('playsinline', '');
      audioEl.srcObject = this.monitorDestination.stream;
      audioEl.volume = 1;
      this.monitorAudioEl = audioEl;
      void audioEl.play().catch(() => {
        // Playback will resume on next user gesture inside resume()
      });
    } else {
      this.monitorBus.connect(this.context.destination);
    }

    this.masterBuffer = new Float32Array(
      new ArrayBuffer(this.masterAnalyser.fftSize * Float32Array.BYTES_PER_ELEMENT)
    );
    this.applyMasterGain();

    // Real-time 40 Hz envelope loop driving Noise Gate & Expander gain stages
    this.dynamicsTimer = window.setInterval(() => this.updateDynamicsEnvelopes(), 25);
  }

  public async resume() {
    if (this.context.state === 'suspended') {
      await this.context.resume();
    }
    if (this.monitorAudioEl && this.monitorAudioEl.paused) {
      await this.monitorAudioEl.play().catch(() => {
        // Autoplay policy will resolve on next interaction
      });
    }
  }

  public setMasterMonitorEnabled(enabled: boolean) {
    this.masterMonitorEnabled = enabled;
    const now = this.context.currentTime;
    this.masterMonitorSend.gain.setTargetAtTime(enabled ? 1 : 0, now, 0.015);
    if (enabled) {
      void this.resume();
    }
  }

  public getMasterMonitorEnabled(): boolean {
    return this.masterMonitorEnabled;
  }

  public getOutputDeviceId(): string {
    return this.currentSinkId;
  }

  public async setOutputDevice(deviceId: string): Promise<{ ok: boolean; error?: string }> {
    const routing = AudioCaptureEngine.isOutputRoutingSupported();
    if (!routing.supported) {
      return {
        ok: false,
        error:
          'Ce navigateur ne permet pas de choisir manuellement la sortie audio. Utilisez la sortie système du téléphone (casque filaire / Bluetooth) ou l’application Android native.',
      };
    }

    try {
      await this.resume();
      if (routing.method === 'audio-element' && this.monitorAudioEl) {
        const el = this.monitorAudioEl as HTMLAudioElement & {
          setSinkId: (id: string) => Promise<void>;
        };
        await el.setSinkId(deviceId);
        await el.play().catch(() => {
          // Ignore autoplay rejection; resumes on next gesture
        });
      } else if (routing.method === 'context') {
        const ctx = this.context as AudioContext & {
          setSinkId: (id: string) => Promise<void>;
        };
        await ctx.setSinkId(deviceId);
      }
      this.currentSinkId = deviceId;
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error && err.message
            ? `Impossible d’activer cette sortie audio : ${err.message}`
            : 'Impossible de basculer vers cette sortie audio.',
      };
    }
  }

  public getSampleRate(): number {
    return this.context.sampleRate;
  }

  public getOutputStream(): MediaStream {
    return this.destination.stream;
  }

  public getAuxCount(): number {
    let count = 0;
    for (const id of this.tracks.keys()) {
      if (id !== 'mic' && id !== 'tone') count += 1;
    }
    return count;
  }

  public hasTrack(id: string): boolean {
    return this.tracks.has(id);
  }

  private createTrackChain(
    id: string,
    label: string,
    sourceNode: AudioNode,
    initialSettings?: AudioTrackSettings
  ): TrackDspChain {
    const ctx = this.context;
    const settings = initialSettings
      ? {
          ...initialSettings,
          id,
          label,
          filters: {
            gain: { ...initialSettings.filters.gain },
            noiseSuppression: { ...initialSettings.filters.noiseSuppression },
            noiseGate: { ...initialSettings.filters.noiseGate },
            expander: { ...initialSettings.filters.expander },
            compressor: { ...initialSettings.filters.compressor },
            limiter: { ...initialSettings.filters.limiter },
            eq: {
              ...initialSettings.filters.eq,
              bands10: initialSettings.filters.eq.bands10
                ? [...initialSettings.filters.eq.bands10]
                : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
            bassBoost: initialSettings.filters.bassBoost
              ? { ...initialSettings.filters.bassBoost }
              : { enabled: false, db: 4 },
            polarity: { ...initialSettings.filters.polarity },
          },
        }
      : createDefaultTrackSettings(id, label);

    const polarityNode = ctx.createGain();
    const delayNode = ctx.createDelay(2.0);
    const inputGainNode = ctx.createGain();

    const highPassNode = ctx.createBiquadFilter();
    highPassNode.type = 'highpass';
    highPassNode.Q.value = 0.707;

    const lowPassNode = ctx.createBiquadFilter();
    lowPassNode.type = 'lowpass';
    lowPassNode.Q.value = 0.707;

    const preDynamicsAnalyser = ctx.createAnalyser();
    preDynamicsAnalyser.fftSize = 512;
    preDynamicsAnalyser.smoothingTimeConstant = 0.2;

    const dynamicsEnvGain = ctx.createGain();
    dynamicsEnvGain.gain.value = 1;

    const eqLow = ctx.createBiquadFilter();
    eqLow.type = 'lowshelf';
    eqLow.frequency.value = 120;

    const eqMid = ctx.createBiquadFilter();
    eqMid.type = 'peaking';
    eqMid.frequency.value = 1000;
    eqMid.Q.value = 1.0;

    const eqHigh = ctx.createBiquadFilter();
    eqHigh.type = 'highshelf';
    eqHigh.frequency.value = 6000;

    const bassBoostNode = ctx.createBiquadFilter();
    bassBoostNode.type = 'lowshelf';
    bassBoostNode.frequency.value = 75;

    const eqBands10: BiquadFilterNode[] = EQ_10_FREQUENCIES.map((freq, idx) => {
      const band = ctx.createBiquadFilter();
      band.type = idx === 0 ? 'lowshelf' : idx === EQ_10_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
      band.frequency.value = freq;
      band.Q.value = 1.4;
      band.gain.value = 0;
      return band;
    });

    const compressorNode = ctx.createDynamicsCompressor();
    const limiterNode = ctx.createDynamicsCompressor();
    const faderNode = ctx.createGain();

    const meterAnalyser = ctx.createAnalyser();
    meterAnalyser.fftSize = 1024;
    meterAnalyser.smoothingTimeConstant = 0.25;

    const monitorSend = ctx.createGain();
    const programSend = ctx.createGain();

    // Wire DSP signal path strictly in broadcast order
    sourceNode.connect(polarityNode);
    polarityNode.connect(delayNode);
    delayNode.connect(inputGainNode);
    inputGainNode.connect(highPassNode);
    highPassNode.connect(lowPassNode);
    lowPassNode.connect(preDynamicsAnalyser);
    lowPassNode.connect(dynamicsEnvGain);
    dynamicsEnvGain.connect(bassBoostNode);
    bassBoostNode.connect(eqLow);
    eqLow.connect(eqMid);
    eqMid.connect(eqHigh);
    let eqTail: AudioNode = eqHigh;
    for (const band of eqBands10) {
      eqTail.connect(band);
      eqTail = band;
    }
    eqTail.connect(compressorNode);
    compressorNode.connect(limiterNode);
    limiterNode.connect(faderNode);
    faderNode.connect(meterAnalyser);
    faderNode.connect(monitorSend);
    faderNode.connect(programSend);

    monitorSend.connect(this.monitorBus);
    programSend.connect(this.masterGain);

    const chain: TrackDspChain = {
      id,
      sourceNode,
      polarityNode,
      delayNode,
      inputGainNode,
      highPassNode,
      lowPassNode,
      dynamicsEnvGain,
      preDynamicsAnalyser,
      eqLow,
      eqMid,
      eqHigh,
      bassBoostNode,
      eqBands10,
      compressorNode,
      limiterNode,
      faderNode,
      meterAnalyser,
      monitorSend,
      programSend,
      settings,
      peakHoldDb: MIN_DB,
      lastPeakHoldTime: 0,
      gateClosed: false,
      buffer: new Float32Array(
        new ArrayBuffer(meterAnalyser.fftSize * Float32Array.BYTES_PER_ELEMENT)
      ),
      preBuffer: new Float32Array(
        new ArrayBuffer(preDynamicsAnalyser.fftSize * Float32Array.BYTES_PER_ELEMENT)
      ),
    };

    this.applyTrackSettings(chain);
    this.tracks.set(id, chain);
    return chain;
  }

  private applyTrackSettings(chain: TrackDspChain) {
    const now = this.context.currentTime;
    const s = chain.settings;
    const f = s.filters;

    chain.polarityNode.gain.setTargetAtTime(f.polarity.inverted ? -1 : 1, now, 0.005);
    chain.delayNode.delayTime.setTargetAtTime(
      Math.max(0, Math.min(2.0, s.syncOffsetMs / 1000)),
      now,
      0.01
    );
    chain.inputGainNode.gain.setTargetAtTime(
      f.gain.enabled ? dbToLinear(f.gain.db) : 1.0,
      now,
      0.01
    );

    if (f.noiseSuppression.enabled) {
      chain.highPassNode.frequency.setTargetAtTime(f.noiseSuppression.highPassHz, now, 0.01);
      chain.lowPassNode.frequency.setTargetAtTime(f.noiseSuppression.lowPassHz, now, 0.01);
    } else {
      chain.highPassNode.frequency.setTargetAtTime(10, now, 0.01);
      chain.lowPassNode.frequency.setTargetAtTime(22000, now, 0.01);
    }

    chain.bassBoostNode.gain.setTargetAtTime(
      f.bassBoost?.enabled ? Math.max(0, Math.min(12, f.bassBoost.db)) : 0,
      now,
      0.01
    );

    chain.eqLow.gain.setTargetAtTime(f.eq.enabled ? f.eq.lowDb : 0, now, 0.01);
    chain.eqMid.gain.setTargetAtTime(f.eq.enabled ? f.eq.midDb : 0, now, 0.01);
    chain.eqHigh.gain.setTargetAtTime(f.eq.enabled ? f.eq.highDb : 0, now, 0.01);
    const bands10 = f.eq.bands10;
    for (let i = 0; i < chain.eqBands10.length; i++) {
      const val = f.eq.enabled && bands10 && typeof bands10[i] === 'number'
        ? Math.max(-12, Math.min(12, bands10[i]))
        : 0;
      chain.eqBands10[i].gain.setTargetAtTime(val, now, 0.01);
    }

    if (f.compressor.enabled) {
      chain.compressorNode.threshold.setTargetAtTime(f.compressor.thresholdDb, now, 0.01);
      chain.compressorNode.ratio.setTargetAtTime(f.compressor.ratio, now, 0.01);
      chain.compressorNode.knee.setTargetAtTime(12, now, 0.01);
      chain.compressorNode.attack.setTargetAtTime(f.compressor.attackMs / 1000, now, 0.01);
      chain.compressorNode.release.setTargetAtTime(f.compressor.releaseMs / 1000, now, 0.01);
    } else {
      chain.compressorNode.threshold.setTargetAtTime(0, now, 0.01);
      chain.compressorNode.ratio.setTargetAtTime(1, now, 0.01);
    }

    if (f.limiter.enabled) {
      chain.limiterNode.threshold.setTargetAtTime(f.limiter.thresholdDb, now, 0.005);
      chain.limiterNode.ratio.setTargetAtTime(20, now, 0.005);
      chain.limiterNode.knee.setTargetAtTime(0, now, 0.005);
      chain.limiterNode.attack.setTargetAtTime(0.002, now, 0.005);
      chain.limiterNode.release.setTargetAtTime(f.limiter.releaseMs / 1000, now, 0.005);
    } else {
      chain.limiterNode.threshold.setTargetAtTime(0, now, 0.01);
      chain.limiterNode.ratio.setTargetAtTime(1, now, 0.01);
    }

    const faderVal = s.muted ? 0 : Math.max(0, Math.min(2, s.volume));
    chain.faderNode.gain.setTargetAtTime(faderVal, now, 0.015);

    const monVal = s.monitorMode === 'monitor_only' || s.monitorMode === 'monitor_and_output' ? 1 : 0;
    const progVal = s.monitorMode === 'monitor_only' ? 0 : 1;
    chain.monitorSend.gain.setTargetAtTime(monVal, now, 0.015);
    chain.programSend.gain.setTargetAtTime(progVal, now, 0.015);
  }

  private updateDynamicsEnvelopes() {
    const now = this.context.currentTime;
    for (const chain of this.tracks.values()) {
      const gate = chain.settings.filters.noiseGate;
      const exp = chain.settings.filters.expander;
      if (!gate.enabled && !exp.enabled) {
        chain.gateClosed = false;
        chain.dynamicsEnvGain.gain.setTargetAtTime(1, now, 0.02);
        continue;
      }

      chain.preDynamicsAnalyser.getFloatTimeDomainData(chain.preBuffer);
      let sum = 0;
      for (let i = 0; i < chain.preBuffer.length; i++) {
        const x = chain.preBuffer[i];
        sum += x * x;
      }
      const rms = Math.sqrt(sum / chain.preBuffer.length);
      const db = rms > 0.00001 ? 20 * Math.log10(rms) : MIN_DB;

      let targetDb = 0;
      let closed = false;

      if (gate.enabled && db < gate.thresholdDb) {
        targetDb += gate.attenuationDb;
        closed = true;
      }

      if (exp.enabled && db < exp.thresholdDb) {
        const below = exp.thresholdDb - db;
        const reduction = Math.min(48, below * (exp.ratio - 1) * 0.5);
        targetDb -= reduction;
      }

      chain.gateClosed = closed;
      const targetGain = dbToLinear(Math.max(-60, targetDb));
      chain.dynamicsEnvGain.gain.setTargetAtTime(targetGain, now, closed ? 0.05 : 0.015);
    }
  }

  public attachMicrophoneStream(
    stream: MediaStream | null,
    initialSettings?: AudioTrackSettings
  ) {
    this.detachAux('mic');
    this.micStream = stream;
    if (stream && stream.getAudioTracks().length > 0) {
      const src = this.context.createMediaStreamSource(stream);
      this.createTrackChain('mic', 'Microphone', src, initialSettings);
    }
  }

  public getMicStream(): MediaStream | null {
    return this.micStream;
  }

  public attachAuxStream(
    sourceId: string,
    label: string,
    stream: MediaStream | null,
    initialSettings?: AudioTrackSettings
  ) {
    this.detachAux(sourceId);
    if (!stream || stream.getAudioTracks().length === 0) return;
    const src = this.context.createMediaStreamSource(stream);
    this.createTrackChain(sourceId, label, src, initialSettings);
  }

  public attachAuxMediaElement(
    sourceId: string,
    label: string,
    element: HTMLMediaElement,
    initialSettings?: AudioTrackSettings
  ) {
    this.detachAux(sourceId);
    let src = this.mediaElementSources.get(element);
    if (!src) {
      try {
        src = this.context.createMediaElementSource(element);
        this.mediaElementSources.set(element, src);
      } catch {
        return;
      }
    }
    this.createTrackChain(sourceId, label, src, initialSettings);
  }

  public detachAux(sourceId: string) {
    const chain = this.tracks.get(sourceId);
    if (!chain) return;
    try {
      chain.sourceNode.disconnect(chain.polarityNode);
      chain.polarityNode.disconnect();
      chain.delayNode.disconnect();
      chain.inputGainNode.disconnect();
      chain.highPassNode.disconnect();
      chain.lowPassNode.disconnect();
      chain.preDynamicsAnalyser.disconnect();
      chain.dynamicsEnvGain.disconnect();
      chain.eqLow.disconnect();
      chain.eqMid.disconnect();
      chain.eqHigh.disconnect();
      chain.bassBoostNode.disconnect();
      for (const band of chain.eqBands10) {
        band.disconnect();
      }
      chain.compressorNode.disconnect();
      chain.limiterNode.disconnect();
      chain.faderNode.disconnect();
      chain.meterAnalyser.disconnect();
      chain.monitorSend.disconnect();
      chain.programSend.disconnect();
    } catch {
      // Ignore cleanup disconnects
    }
    this.tracks.delete(sourceId);
  }

  public updateTrackSettings(sourceId: string, settings: AudioTrackSettings) {
    const chain = this.tracks.get(sourceId);
    if (!chain) return;
    chain.settings = settings;
    this.applyTrackSettings(chain);
  }

  public updateTrackFilters(sourceId: string, filters: AudioFilterChain) {
    const chain = this.tracks.get(sourceId);
    if (!chain) return;
    chain.settings = { ...chain.settings, filters };
    this.applyTrackSettings(chain);
  }

  public updateTrackMonitorMode(sourceId: string, monitorMode: MonitorMode) {
    const chain = this.tracks.get(sourceId);
    if (!chain) return;
    chain.settings = { ...chain.settings, monitorMode };
    this.applyTrackSettings(chain);
  }

  public updateAuxGain(sourceId: string, volume: number, muted: boolean) {
    const chain = this.tracks.get(sourceId);
    if (!chain) return;
    chain.settings = { ...chain.settings, volume, muted };
    this.applyTrackSettings(chain);
  }

  public setTestToneEnabled(enabled: boolean, initialSettings?: AudioTrackSettings) {
    if (enabled) {
      if (this.oscillator) return;
      const osc = this.context.createOscillator();
      const toneGain = this.context.createGain();
      osc.type = 'sine';
      osc.frequency.value = 1000;
      toneGain.gain.value = 0.12589; // -18 dBFS
      osc.connect(toneGain);
      osc.start();
      this.oscillator = osc;
      this.tonePreGain = toneGain;
      this.createTrackChain('tone', 'Tonalité 1 kHz', toneGain, initialSettings);
    } else if (this.oscillator) {
      this.detachAux('tone');
      try {
        this.oscillator.stop();
        this.oscillator.disconnect();
        this.tonePreGain?.disconnect();
      } catch {
        // Ignore cleanup errors
      }
      this.oscillator = null;
      this.tonePreGain = null;
    }
  }

  public setGain(value: number) {
    this.masterGainValue = Math.max(0, Math.min(2, value));
    this.applyMasterGain();
  }

  public setMuted(muted: boolean) {
    this.masterMuted = muted;
    this.applyMasterGain();
  }

  private applyMasterGain() {
    const target = this.masterMuted ? 0 : this.masterGainValue;
    this.masterGain.gain.setTargetAtTime(target, this.context.currentTime, 0.015);
  }

  private computeMetrics(
    analyser: AnalyserNode,
    buf: Float32Array<ArrayBuffer>,
    prevPeakHold: number,
    prevHoldTime: number
  ): { metrics: AudioMetrics; peakHoldDb: number; lastHoldTime: number } {
    analyser.getFloatTimeDomainData(buf);
    let sumSquares = 0;
    let peak = 0;
    for (let i = 0; i < buf.length; i++) {
      const sample = buf[i];
      sumSquares += sample * sample;
      const abs = Math.abs(sample);
      if (abs > peak) peak = abs;
    }
    const rms = Math.sqrt(sumSquares / buf.length);
    const rmsDb = rms > 0.00001 ? 20 * Math.log10(rms) : MIN_DB;
    const peakDb = peak > 0.00001 ? 20 * Math.log10(peak) : MIN_DB;
    const now = performance.now();

    let nextHold = prevPeakHold;
    let nextHoldTime = prevHoldTime;
    if (peakDb >= prevPeakHold) {
      nextHold = peakDb;
      nextHoldTime = now;
    } else if (now - prevHoldTime > 1200) {
      nextHold = Math.max(peakDb, prevPeakHold - 1.2);
    }

    return {
      peakHoldDb: nextHold,
      lastHoldTime: nextHoldTime,
      metrics: {
        rmsDb: Math.max(MIN_DB, Math.min(0, rmsDb)),
        peakDb: Math.max(MIN_DB, Math.min(0, peakDb)),
        peakHoldDb: Math.max(MIN_DB, Math.min(0, nextHold)),
        clipping: peak >= 0.99,
        levelNormalized: dbToNormalized(rmsDb),
        peakNormalized: dbToNormalized(peakDb),
        peakHoldNormalized: dbToNormalized(nextHold),
      },
    };
  }

  public readMetrics(): AudioMetrics {
    const res = this.computeMetrics(
      this.masterAnalyser,
      this.masterBuffer,
      this.masterPeakHoldDb,
      this.masterLastPeakTime
    );
    this.masterPeakHoldDb = res.peakHoldDb;
    this.masterLastPeakTime = res.lastHoldTime;
    return res.metrics;
  }

  public readAllTrackMetrics(): Record<string, { metrics: AudioMetrics; gateClosed: boolean }> {
    const out: Record<string, { metrics: AudioMetrics; gateClosed: boolean }> = {};
    for (const [id, chain] of this.tracks.entries()) {
      const res = this.computeMetrics(
        chain.meterAnalyser,
        chain.buffer,
        chain.peakHoldDb,
        chain.lastPeakHoldTime
      );
      chain.peakHoldDb = res.peakHoldDb;
      chain.lastPeakHoldTime = res.lastHoldTime;
      out[id] = { metrics: res.metrics, gateClosed: chain.gateClosed };
    }
    return out;
  }

  public getMasterFrequencyData(): Uint8Array {
    const out = new Uint8Array(this.masterAnalyser.frequencyBinCount);
    this.masterAnalyser.getByteFrequencyData(out);
    return out;
  }

  public dispose() {
    if (this.dynamicsTimer !== null) {
      window.clearInterval(this.dynamicsTimer);
      this.dynamicsTimer = null;
    }
    this.setTestToneEnabled(false);
    for (const id of Array.from(this.tracks.keys())) {
      this.detachAux(id);
    }
    this.masterGain.disconnect();
    this.masterAnalyser.disconnect();
    this.masterMonitorSend.disconnect();
    this.monitorBus.disconnect();
    this.monitorDestination?.disconnect();
    if (this.monitorAudioEl) {
      this.monitorAudioEl.pause();
      this.monitorAudioEl.srcObject = null;
      this.monitorAudioEl = null;
    }
    this.destination.disconnect();
    if (this.context.state !== 'closed') {
      void this.context.close();
    }
  }
}
