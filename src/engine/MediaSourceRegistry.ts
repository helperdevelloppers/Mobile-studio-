import Hls from 'hls.js';

export interface MediaSourceRuntime {
  video?: HTMLVideoElement;
  audio?: HTMLAudioElement;
  image?: HTMLImageElement;
  slides?: HTMLImageElement[];
  slideUrls?: string[];
  objectUrls: string[];
  stream?: MediaStream;
  externalStream?: boolean;
  hls?: Hls;
  lastSlideSwitch?: number;
  currentSlideIndex?: number;
}

/**
 * Holds live DOM/Web media resources (cameras, UVC, screen captures, images,
 * slideshows, local videos, local audio, HLS network streams) outside React state
 * so the 30/60 FPS WebGL compositor reads frames with zero re-render overhead.
 */
export class MediaSourceRegistry {
  private entries = new Map<string, MediaSourceRuntime>();

  public get(sourceId: string): MediaSourceRuntime | undefined {
    return this.entries.get(sourceId);
  }

  public ensureEntry(sourceId: string): MediaSourceRuntime {
    let entry = this.entries.get(sourceId);
    if (!entry) {
      entry = { objectUrls: [] };
      this.entries.set(sourceId, entry);
    }
    return entry;
  }

  public setStream(sourceId: string, stream: MediaStream, videoEl?: HTMLVideoElement) {
    this.disposeSource(sourceId);
    const entry: MediaSourceRuntime = {
      stream,
      video: videoEl,
      objectUrls: [],
    };
    this.entries.set(sourceId, entry);
  }

  /** Registers an externally owned MediaStream (e.g. WebRTC peer) without stopping its tracks on dispose/replace */
  public setExternalStream(sourceId: string, stream: MediaStream, videoEl: HTMLVideoElement) {
    const existing = this.entries.get(sourceId);
    if (existing && existing.externalStream && existing.stream === stream && existing.video === videoEl) {
      return;
    }
    this.entries.set(sourceId, {
      stream,
      video: videoEl,
      externalStream: true,
      objectUrls: [],
    });
  }

  public setImageFile(sourceId: string, file: File): Promise<HTMLImageElement> {
    this.disposeSource(sourceId);
    const url = URL.createObjectURL(file);
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        this.entries.set(sourceId, {
          image: img,
          objectUrls: [url],
        });
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Impossible de décoder cette image.'));
      };
      img.src = url;
    });
  }

  public async setSlideshowFiles(sourceId: string, files: File[]): Promise<number> {
    this.disposeSource(sourceId);
    const slides: HTMLImageElement[] = [];
    const objectUrls: string[] = [];

    for (const file of files) {
      const url = URL.createObjectURL(file);
      objectUrls.push(url);
      const img = await new Promise<HTMLImageElement | null>((resolve) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => resolve(null);
        el.src = url;
      });
      if (img) slides.push(img);
    }

    this.entries.set(sourceId, {
      slides,
      slideUrls: objectUrls,
      objectUrls,
      currentSlideIndex: 0,
      lastSlideSwitch: performance.now(),
    });
    return slides.length;
  }

  public setSlideIndex(sourceId: string, index: number) {
    const entry = this.entries.get(sourceId);
    if (!entry || !entry.slides || entry.slides.length === 0) return;
    const len = entry.slides.length;
    entry.currentSlideIndex = ((index % len) + len) % len;
    entry.lastSlideSwitch = performance.now();
  }

  public setVideoFile(
    sourceId: string,
    file: File,
    loop: boolean,
    playing: boolean
  ): Promise<HTMLVideoElement> {
    this.disposeSource(sourceId);
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.src = url;
    video.loop = loop;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';
    video.volume = 1;
    video.muted = false;

    return new Promise((resolve, reject) => {
      video.onloadedmetadata = async () => {
        this.entries.set(sourceId, {
          video,
          objectUrls: [url],
        });
        if (playing) {
          try {
            await video.play();
          } catch {
            // Autoplay fallback handled by user click
          }
        }
        resolve(video);
      };
      video.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Format vidéo non pris en charge par ce navigateur.'));
      };
    });
  }

  public setAudioFile(
    sourceId: string,
    file: File,
    loop: boolean,
    playing: boolean
  ): Promise<HTMLAudioElement> {
    this.disposeSource(sourceId);
    const url = URL.createObjectURL(file);
    const audio = document.createElement('audio');
    audio.src = url;
    audio.loop = loop;
    audio.crossOrigin = 'anonymous';
    audio.volume = 1;

    return new Promise((resolve, reject) => {
      audio.onloadedmetadata = async () => {
        this.entries.set(sourceId, {
          audio,
          objectUrls: [url],
        });
        if (playing) {
          try {
            await audio.play();
          } catch {
            // Autoplay fallback
          }
        }
        resolve(audio);
      };
      audio.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Format audio non pris en charge par ce navigateur.'));
      };
    });
  }

  public async setNetworkStream(
    sourceId: string,
    url: string,
    loop = false
  ): Promise<{ video: HTMLVideoElement; mode: 'hls' | 'native' }> {
    this.disposeSource(sourceId);
    const trimmed = url.trim();
    if (/^(rtsp|rtmp|rtsps|rtmps|srt):\/\//i.test(trimmed)) {
      throw new Error(
        'Les navigateurs ne décodent pas RTSP/RTMP/SRT nativement. Utilisez une URL HLS (.m3u8) ou MP4/WebM HTTP (sur Android natif, ExoPlayer/Media3 gère RTSP et HLS).'
      );
    }

    const video = document.createElement('video');
    video.playsInline = true;
    video.crossOrigin = 'anonymous';
    video.loop = loop;
    video.muted = false;
    video.autoplay = true;

    const isHls = /\.m3u8(\?|$)/i.test(trimmed);

    if (isHls && Hls.isSupported()) {
      const hls = new Hls({ enableWorker: true });
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const timeout = window.setTimeout(() => {
          if (!settled) {
            settled = true;
            reject(new Error('Délai dépassé lors de la connexion au flux HLS (vérifiez l’URL ou CORS).'));
          }
        }, 12000);

        hls.on(Hls.Events.MANIFEST_PARSED, async () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timeout);
          try {
            await video.play();
          } catch {
            // Playback may wait for gesture
          }
          resolve();
        });

        hls.on(Hls.Events.ERROR, (_ev, data) => {
          if (data.fatal && !settled) {
            settled = true;
            window.clearTimeout(timeout);
            reject(
              new Error(
                'Impossible de lire ce flux HLS (URL inaccessible ou en-têtes CORS manquants).'
              )
            );
          }
        });

        hls.loadSource(trimmed);
        hls.attachMedia(video);
      });

      this.entries.set(sourceId, { video, hls, objectUrls: [] });
      return { video, mode: 'hls' };
    }

    video.src = trimmed;
    await new Promise<void>((resolve, reject) => {
      const onReady = async () => {
        cleanup();
        try {
          await video.play();
        } catch {
          // Ignore autoplay restriction
        }
        resolve();
      };
      const onErr = () => {
        cleanup();
        reject(
          new Error(
            'Impossible de charger cette vidéo réseau (CORS bloqué ou format non supporté).'
          )
        );
      };
      const cleanup = () => {
        video.removeEventListener('loadedmetadata', onReady);
        video.removeEventListener('error', onErr);
      };
      video.addEventListener('loadedmetadata', onReady);
      video.addEventListener('error', onErr);
    });

    this.entries.set(sourceId, { video, objectUrls: [] });
    return { video, mode: 'native' };
  }

  public disposeSource(sourceId: string) {
    const entry = this.entries.get(sourceId);
    if (!entry) return;
    if (entry.hls) {
      entry.hls.destroy();
    }
    if (entry.stream && !entry.externalStream) {
      entry.stream.getTracks().forEach((track) => track.stop());
    }
    if (entry.video) {
      entry.video.pause();
      entry.video.srcObject = null;
      entry.video.removeAttribute('src');
    }
    if (entry.audio) {
      entry.audio.pause();
      entry.audio.removeAttribute('src');
    }
    for (const url of entry.objectUrls) {
      URL.revokeObjectURL(url);
    }
    this.entries.delete(sourceId);
  }

  public disposeAll() {
    for (const id of Array.from(this.entries.keys())) {
      this.disposeSource(id);
    }
  }
}
