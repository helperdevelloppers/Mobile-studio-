import type { SceneItem, SourceTransform, StudioSource } from '../types/scenes';
import type {
  ActiveTransitionState,
  LumaMaskPreset,
  TransitionConfig,
  TransitionDirection,
} from '../types/transitions';
import {
  BLEND_MODES,
  getVideoFilters,
  hasActiveGpuFilters,
  hasActiveVideoFilters,
} from '../types/videoFilters';
import type { MediaSourceRegistry } from './MediaSourceRegistry';
import { VideoFilterPipeline } from './VideoFilterPipeline';

export interface SceneCompositorState {
  scenes: SceneItem[];
  programSceneId: string;
  previewSceneId: string;
  showTestCard: boolean;
  studioMode: 'simple' | 'studio' | 'multiview';
}

const VERTEX_SHADER_SRC = `
  attribute vec2 aPosition;
  attribute vec2 aTexCoord;
  varying vec2 vTexCoord;
  void main() {
    gl_Position = vec4(aPosition, 0.0, 1.0);
    vTexCoord = aTexCoord;
  }
`;

const TEXTURE_FRAGMENT_SHADER_SRC = `
  precision mediump float;
  varying vec2 vTexCoord;
  uniform sampler2D uTexture;
  void main() {
    gl_FragColor = texture2D(uTexture, vec2(vTexCoord.x, 1.0 - vTexCoord.y));
  }
`;

// Real GPU-accelerated Luma Wipe fragment shader mixing From & To scenes using a grayscale luminance mask
const LUMA_WIPE_FRAGMENT_SHADER_SRC = `
  precision mediump float;
  varying vec2 vTexCoord;
  uniform sampler2D uFromTex;
  uniform sampler2D uToTex;
  uniform sampler2D uMaskTex;
  uniform float uProgress;
  uniform float uSoftness;
  uniform float uInvert;

  void main() {
    vec2 uv = vec2(vTexCoord.x, 1.0 - vTexCoord.y);
    vec4 fromCol = texture2D(uFromTex, uv);
    vec4 toCol = texture2D(uToTex, uv);
    vec4 maskSample = texture2D(uMaskTex, uv);
    float luma = dot(maskSample.rgb, vec3(0.299, 0.587, 0.114));
    if (uInvert > 0.5) {
      luma = 1.0 - luma;
    }
    float s = max(0.01, uSoftness);
    float edge = uProgress * (1.0 + s * 2.0) - s;
    float alpha = 1.0 - smoothstep(edge - s, edge + s, luma);
    gl_FragColor = mix(fromCol, toCol, alpha);
  }
`;

const TESTCARD_FRAGMENT_SHADER_SRC = `
  precision mediump float;
  varying vec2 vTexCoord;
  uniform float uTime;
  uniform float uAspect;

  vec3 smpteTop(float x) {
    if (x < 1.0 / 7.0) return vec3(0.75, 0.75, 0.75);
    if (x < 2.0 / 7.0) return vec3(0.75, 0.75, 0.00);
    if (x < 3.0 / 7.0) return vec3(0.00, 0.75, 0.75);
    if (x < 4.0 / 7.0) return vec3(0.00, 0.75, 0.00);
    if (x < 5.0 / 7.0) return vec3(0.75, 0.00, 0.75);
    if (x < 6.0 / 7.0) return vec3(0.75, 0.00, 0.00);
    return vec3(0.00, 0.00, 0.75);
  }
  vec3 smpteMid(float x) {
    if (x < 1.0 / 7.0) return vec3(0.00, 0.00, 0.75);
    if (x < 2.0 / 7.0) return vec3(0.07, 0.07, 0.07);
    if (x < 3.0 / 7.0) return vec3(0.75, 0.00, 0.75);
    if (x < 4.0 / 7.0) return vec3(0.07, 0.07, 0.07);
    if (x < 5.0 / 7.0) return vec3(0.00, 0.75, 0.75);
    if (x < 6.0 / 7.0) return vec3(0.07, 0.07, 0.07);
    return vec3(0.75, 0.75, 0.75);
  }
  vec3 smpteBot(float x) {
    if (x < 1.0 / 6.0) return vec3(0.00, 0.13, 0.30);
    if (x < 2.0 / 6.0) return vec3(0.95, 0.95, 0.95);
    if (x < 3.0 / 6.0) return vec3(0.20, 0.00, 0.42);
    if (x < 4.0 / 6.0) return vec3(0.06, 0.06, 0.06);
    if (x < 5.0 / 6.0) {
      float sub = (x - 4.0 / 6.0) * 6.0;
      if (sub < 0.33) return vec3(0.03, 0.03, 0.03);
      if (sub < 0.66) return vec3(0.075, 0.075, 0.075);
      return vec3(0.115, 0.115, 0.115);
    }
    return vec3(0.06, 0.06, 0.06);
  }
  void main() {
    vec2 uv = vec2(vTexCoord.x, 1.0 - vTexCoord.y);
    vec3 color = uv.y < 0.67 ? smpteTop(uv.x) : (uv.y < 0.75 ? smpteMid(uv.x) : smpteBot(uv.x));
    float barPos = fract(uTime * 0.22);
    float distBar = abs(uv.x - barPos);
    if (distBar < 0.012 && uv.y > 0.78 && uv.y < 0.96) {
      color = mix(color, vec3(0.95, 0.97, 1.0), smoothstep(0.012, 0.002, distBar) * 0.85);
    }
    vec2 c = uv - 0.5;
    float r = length(vec2(c.x * uAspect, c.y));
    if (abs(r - 0.22) < 0.0025) color = vec3(0.92, 0.94, 0.97);
    gl_FragColor = vec4(color, 1.0);
  }
`;

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export class SceneCompositor {
  private canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext;
  private stageCanvas: HTMLCanvasElement;
  private stageCtx: CanvasRenderingContext2D;
  private fromCanvas: HTMLCanvasElement;
  private fromCtx: CanvasRenderingContext2D;
  private toCanvas: HTMLCanvasElement;
  private toCtx: CanvasRenderingContext2D;
  private maskCanvas: HTMLCanvasElement;
  private captureCanvas: HTMLCanvasElement;
  private captureCtx: CanvasRenderingContext2D;
  private captureConsumers = 0;
  private nestedCanvasPool: HTMLCanvasElement[] = [];

  private previewTargetCanvas: HTMLCanvasElement | null = null;
  private multiviewTargets = new Map<string, HTMLCanvasElement>();
  private lastMultiviewPaint = 0;

  private textureProgram: WebGLProgram;
  private lumaWipeProgram: WebGLProgram;
  private testCardProgram: WebGLProgram;
  private quadBuffer: WebGLBuffer;
  private stageTexture: WebGLTexture;
  private fromTexture: WebGLTexture;
  private toTexture: WebGLTexture;
  private maskTexture: WebGLTexture;

  private registry: MediaSourceRegistry;
  private filterPipeline: VideoFilterPipeline | null = null;
  private state: SceneCompositorState;
  private activeTransition: ActiveTransitionState | null = null;
  private stingerVideo: HTMLVideoElement | null = null;
  private stingerObjectUrl: string | null = null;
  private customMaskImage: HTMLImageElement | null = null;
  private customMaskUrl: string | null = null;
  private currentMaskKey = '';

  private rafId: number | null = null;
  private startTime = performance.now();
  private lastFpsSample = performance.now();
  private framesSinceSample = 0;
  private measuredFps = 0;
  private targetFps = 30;
  private lastRenderTime = 0;
  private contextLost = false;
  private onFpsUpdate?: (fps: number) => void;
  private onContextLost?: () => void;
  private onTransitionComplete?: (toSceneId: string, fromSceneId: string) => void;

  private texLocs: { pos: number; uv: number; tex: WebGLUniformLocation | null };
  private lumaLocs: {
    pos: number;
    uv: number;
    fromTex: WebGLUniformLocation | null;
    toTex: WebGLUniformLocation | null;
    maskTex: WebGLUniformLocation | null;
    progress: WebGLUniformLocation | null;
    softness: WebGLUniformLocation | null;
    invert: WebGLUniformLocation | null;
  };
  private testLocs: {
    pos: number;
    uv: number;
    time: WebGLUniformLocation | null;
    aspect: WebGLUniformLocation | null;
  };

  constructor(
    canvas: HTMLCanvasElement,
    registry: MediaSourceRegistry,
    initialState: SceneCompositorState,
    callbacks?: {
      onFpsUpdate?: (fps: number) => void;
      onContextLost?: () => void;
      onTransitionComplete?: (toSceneId: string, fromSceneId: string) => void;
    }
  ) {
    this.canvas = canvas;
    this.registry = registry;
    this.state = { ...initialState };
    this.onFpsUpdate = callbacks?.onFpsUpdate;
    this.onContextLost = callbacks?.onContextLost;
    this.onTransitionComplete = callbacks?.onTransitionComplete;

    const w = canvas.width || 1280;
    const h = canvas.height || 720;

    const makeCanvas = (cw: number, ch: number) => {
      const c = document.createElement('canvas');
      c.width = cw;
      c.height = ch;
      const ctx = c.getContext('2d');
      if (!ctx) throw new Error('Contexte 2D indisponible pour la composition multi-couches.');
      return { c, ctx };
    };

    const stage = makeCanvas(w, h);
    this.stageCanvas = stage.c;
    this.stageCtx = stage.ctx;

    const from = makeCanvas(w, h);
    this.fromCanvas = from.c;
    this.fromCtx = from.ctx;

    const to = makeCanvas(w, h);
    this.toCanvas = to.c;
    this.toCtx = to.ctx;

    const mask = makeCanvas(256, 256);
    this.maskCanvas = mask.c;

    const capture = makeCanvas(w, h);
    this.captureCanvas = capture.c;
    this.captureCtx = capture.ctx;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error("WebGL n'est pas disponible sur ce navigateur.");
    this.gl = gl;

    this.textureProgram = this.createProgram(VERTEX_SHADER_SRC, TEXTURE_FRAGMENT_SHADER_SRC);
    this.lumaWipeProgram = this.createProgram(VERTEX_SHADER_SRC, LUMA_WIPE_FRAGMENT_SHADER_SRC);
    this.testCardProgram = this.createProgram(VERTEX_SHADER_SRC, TESTCARD_FRAGMENT_SHADER_SRC);

    const vertices = new Float32Array([
      -1, -1, 0, 0,
       1, -1, 1, 0,
      -1,  1, 0, 1,
       1,  1, 1, 1,
    ]);
    const buffer = gl.createBuffer();
    if (!buffer) throw new Error('Impossible de créer le tampon WebGL.');
    this.quadBuffer = buffer;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

    this.stageTexture = this.createTexture();
    this.fromTexture = this.createTexture();
    this.toTexture = this.createTexture();
    this.maskTexture = this.createTexture();

    this.texLocs = {
      pos: gl.getAttribLocation(this.textureProgram, 'aPosition'),
      uv: gl.getAttribLocation(this.textureProgram, 'aTexCoord'),
      tex: gl.getUniformLocation(this.textureProgram, 'uTexture'),
    };
    this.lumaLocs = {
      pos: gl.getAttribLocation(this.lumaWipeProgram, 'aPosition'),
      uv: gl.getAttribLocation(this.lumaWipeProgram, 'aTexCoord'),
      fromTex: gl.getUniformLocation(this.lumaWipeProgram, 'uFromTex'),
      toTex: gl.getUniformLocation(this.lumaWipeProgram, 'uToTex'),
      maskTex: gl.getUniformLocation(this.lumaWipeProgram, 'uMaskTex'),
      progress: gl.getUniformLocation(this.lumaWipeProgram, 'uProgress'),
      softness: gl.getUniformLocation(this.lumaWipeProgram, 'uSoftness'),
      invert: gl.getUniformLocation(this.lumaWipeProgram, 'uInvert'),
    };
    this.testLocs = {
      pos: gl.getAttribLocation(this.testCardProgram, 'aPosition'),
      uv: gl.getAttribLocation(this.testCardProgram, 'aTexCoord'),
      time: gl.getUniformLocation(this.testCardProgram, 'uTime'),
      aspect: gl.getUniformLocation(this.testCardProgram, 'uAspect'),
    };

    this.canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.ensureLumaMask('radial');

    try {
      this.filterPipeline = new VideoFilterPipeline();
    } catch {
      this.filterPipeline = null;
    }
  }

  private createTexture(): WebGLTexture {
    const gl = this.gl;
    const texture = gl.createTexture();
    if (!texture) throw new Error('Impossible de créer la texture WebGL.');
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return texture;
  }

  private handleContextLost = (event: Event) => {
    event.preventDefault();
    this.contextLost = true;
    this.onContextLost?.();
  };

  private compileShader(type: number, source: string): WebGLShader {
    const gl = this.gl;
    const shader = gl.createShader(type);
    if (!shader) throw new Error('Erreur création shader WebGL.');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader) ?? 'Erreur compilation shader';
      gl.deleteShader(shader);
      throw new Error(log);
    }
    return shader;
  }

  private createProgram(vsSrc: string, fsSrc: string): WebGLProgram {
    const gl = this.gl;
    const vs = this.compileShader(gl.VERTEX_SHADER, vsSrc);
    const fs = this.compileShader(gl.FRAGMENT_SHADER, fsSrc);
    const program = gl.createProgram();
    if (!program) throw new Error('Erreur création programme WebGL.');
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program) ?? 'Erreur liaison WebGL';
      gl.deleteProgram(program);
      throw new Error(log);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return program;
  }

  public setPreviewCanvas(target: HTMLCanvasElement | null) {
    this.previewTargetCanvas = target;
  }

  public setMultiviewCanvas(sceneId: string, target: HTMLCanvasElement | null) {
    if (target) {
      this.multiviewTargets.set(sceneId, target);
    } else {
      this.multiviewTargets.delete(sceneId);
    }
  }

  public setCustomLumaMask(file: File): Promise<void> {
    if (this.customMaskUrl) URL.revokeObjectURL(this.customMaskUrl);
    const url = URL.createObjectURL(file);
    this.customMaskUrl = url;
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        this.customMaskImage = img;
        this.currentMaskKey = '';
        this.ensureLumaMask('custom');
        resolve();
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        this.customMaskUrl = null;
        reject(new Error('Impossible de décoder ce masque Luma Wipe.'));
      };
      img.src = url;
    });
  }

  public setStingerVideo(file: File): Promise<void> {
    this.clearStingerVideo();
    const url = URL.createObjectURL(file);
    this.stingerObjectUrl = url;
    const video = document.createElement('video');
    video.src = url;
    video.playsInline = true;
    video.muted = true;
    video.preload = 'auto';
    return new Promise((resolve, reject) => {
      video.onloadedmetadata = () => {
        this.stingerVideo = video;
        resolve();
      };
      video.onerror = () => {
        this.clearStingerVideo();
        reject(new Error('Format vidéo stinger non supporté (préférez WebM VP9 alpha ou MP4).'));
      };
    });
  }

  public clearStingerVideo() {
    if (this.stingerVideo) {
      this.stingerVideo.pause();
      this.stingerVideo.removeAttribute('src');
      this.stingerVideo = null;
    }
    if (this.stingerObjectUrl) {
      URL.revokeObjectURL(this.stingerObjectUrl);
      this.stingerObjectUrl = null;
    }
  }

  public hasStingerVideo(): boolean {
    return this.stingerVideo !== null;
  }

  public async setSourceLutFile(sourceId: string, file: File): Promise<{ size: number }> {
    if (!this.filterPipeline) {
      throw new Error('Le pipeline WebGL de filtres vidéo est indisponible.');
    }
    return this.filterPipeline.setCustomLutFile(sourceId, file);
  }

  public clearSourceLut(sourceId: string) {
    this.filterPipeline?.clearCustomLut(sourceId);
  }

  public async setSourceMaskFile(sourceId: string, file: File): Promise<void> {
    if (!this.filterPipeline) {
      throw new Error('Le pipeline WebGL de filtres vidéo est indisponible.');
    }
    await this.filterPipeline.setCustomMaskFile(sourceId, file);
  }

  public clearSourceMask(sourceId: string) {
    this.filterPipeline?.clearCustomMask(sourceId);
  }

  public clearSourceDelayBuffer(sourceId: string) {
    this.filterPipeline?.clearDelayBuffer(sourceId);
  }

  private ensureLumaMask(preset: LumaMaskPreset) {
    const key = preset === 'custom' ? `custom:${this.customMaskUrl ?? 'none'}` : preset;
    if (this.currentMaskKey === key) return;
    this.currentMaskKey = key;

    const ctx = this.maskCanvas.getContext('2d');
    if (!ctx) return;
    const w = this.maskCanvas.width;
    const h = this.maskCanvas.height;
    ctx.clearRect(0, 0, w, h);

    if (preset === 'custom' && this.customMaskImage) {
      ctx.drawImage(this.customMaskImage, 0, 0, w, h);
    } else if (preset === 'linear') {
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, '#000000');
      grad.addColorStop(1, '#ffffff');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    } else if (preset === 'radial') {
      const grad = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.72);
      grad.addColorStop(0, '#000000');
      grad.addColorStop(1, '#ffffff');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    } else if (preset === 'iris') {
      // Diamond/iris wipe pattern
      const img = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const dx = Math.abs(x / w - 0.5) * 2;
          const dy = Math.abs(y / h - 0.5) * 2;
          const v = Math.min(255, Math.round(((dx + dy) / 2) * 255));
          const i = (y * w + x) * 4;
          img.data[i] = v;
          img.data[i + 1] = v;
          img.data[i + 2] = v;
          img.data[i + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    } else if (preset === 'blinds') {
      const bands = 8;
      const bandH = h / bands;
      for (let i = 0; i < bands; i++) {
        const grad = ctx.createLinearGradient(0, i * bandH, 0, (i + 1) * bandH);
        grad.addColorStop(0, '#000000');
        grad.addColorStop(1, '#ffffff');
        ctx.fillStyle = grad;
        ctx.fillRect(0, i * bandH, w, bandH + 1);
      }
    }

    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.maskTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.maskCanvas);
  }

  public startTransition(fromSceneId: string, toSceneId: string, config: TransitionConfig) {
    if (fromSceneId === toSceneId) return;

    if (config.type === 'cut' || config.durationMs <= 0) {
      this.activeTransition = null;
      this.state = { ...this.state, programSceneId: toSceneId };
      this.onTransitionComplete?.(toSceneId, fromSceneId);
      return;
    }

    if (config.type === 'luma_wipe') {
      this.ensureLumaMask(config.lumaPreset);
    }

    if (config.type === 'stinger' && this.stingerVideo) {
      this.stingerVideo.currentTime = 0;
      void this.stingerVideo.play().catch(() => {
        // Fallback if playback blocked
      });
    }

    this.activeTransition = {
      fromSceneId,
      toSceneId,
      config: { ...config },
      progress: 0,
      manual: false,
      startTimeMs: performance.now(),
      stingerCutApplied: false,
    };
  }

  public setManualTransitionProgress(
    fromSceneId: string,
    toSceneId: string,
    config: TransitionConfig,
    progress: number
  ) {
    if (fromSceneId === toSceneId) return;
    const clamped = Math.max(0, Math.min(1, progress));

    if (config.type === 'luma_wipe') {
      this.ensureLumaMask(config.lumaPreset);
    }

    if (clamped >= 0.999) {
      this.activeTransition = null;
      this.state = { ...this.state, programSceneId: toSceneId };
      this.onTransitionComplete?.(toSceneId, fromSceneId);
      return;
    }

    if (clamped <= 0.001) {
      this.activeTransition = null;
      return;
    }

    this.activeTransition = {
      fromSceneId,
      toSceneId,
      config: { ...config },
      progress: clamped,
      manual: true,
      startTimeMs: performance.now(),
    };
  }

  public updateState(next: Partial<SceneCompositorState>) {
    this.state = { ...this.state, ...next };
  }

  public setTargetFps(fps: number) {
    this.targetFps = Math.max(15, Math.min(60, fps));
  }

  public resize(width: number, height: number) {
    const targets = [
      this.canvas,
      this.stageCanvas,
      this.fromCanvas,
      this.toCanvas,
      this.captureCanvas,
    ];
    for (const c of targets) {
      if (c.width !== width || c.height !== height) {
        c.width = width;
        c.height = height;
      }
    }
    this.gl.viewport(0, 0, width, height);
  }

  /**
   * Captures the real composited Program output through a dedicated 2D canvas.
   * Avoids Android Chromium/WebView bugs where WebGL canvas.captureStream() emits zero/black frames.
   */
  public createCaptureStream(fps: number): { stream: MediaStream; release: () => void } {
    this.captureConsumers += 1;
    // Sync current WebGL frame immediately so frame #0 exists before MediaRecorder.start()
    this.mirrorOutputToCaptureCanvas();
    const stream = this.captureCanvas.captureStream(fps);
    const videoTrack = stream.getVideoTracks()[0] as
      | (MediaStreamTrack & { requestFrame?: () => void })
      | undefined;
    try {
      videoTrack?.requestFrame?.();
    } catch {
      // Optional API
    }

    let released = false;
    return {
      stream,
      release: () => {
        if (released) return;
        released = true;
        this.captureConsumers = Math.max(0, this.captureConsumers - 1);
        stream.getTracks().forEach((t) => t.stop());
      },
    };
  }

  private mirrorOutputToCaptureCanvas() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    if (w <= 0 || h <= 0) return;
    if (this.captureCanvas.width !== w || this.captureCanvas.height !== h) {
      this.captureCanvas.width = w;
      this.captureCanvas.height = h;
    }
    try {
      this.captureCtx.drawImage(this.canvas, 0, 0, w, h);
    } catch {
      // Ignore transient draw error
    }
  }

  public getRendererInfo(): string {
    try {
      const ext = this.gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) return String(this.gl.getParameter(ext.UNMASKED_RENDERER_WEBGL));
      return String(this.gl.getParameter(this.gl.RENDERER));
    } catch {
      return 'WebGL 1.0';
    }
  }

  public start() {
    if (this.rafId !== null) return;
    this.lastFpsSample = performance.now();
    this.framesSinceSample = 0;
    this.lastRenderTime = 0;

    const tick = (now: number) => {
      this.rafId = requestAnimationFrame(tick);
      if (this.contextLost) return;

      const minInterval = 1000 / this.targetFps;
      if (this.targetFps < 58 && this.lastRenderTime > 0 && now - this.lastRenderTime < minInterval - 2) {
        return;
      }
      this.lastRenderTime = now;

      this.renderFrame(now);

      this.framesSinceSample += 1;
      const elapsed = now - this.lastFpsSample;
      if (elapsed >= 500) {
        this.measuredFps = Math.round((this.framesSinceSample * 1000) / elapsed);
        this.framesSinceSample = 0;
        this.lastFpsSample = now;
        this.onFpsUpdate?.(this.measuredFps);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public stop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private renderFrame(now: number) {
    const gl = this.gl;
    const width = this.canvas.width;
    const height = this.canvas.height;
    if (width === 0 || height === 0) return;

    gl.viewport(0, 0, width, height);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);

    // Advance timed transition if running
    if (this.activeTransition && !this.activeTransition.manual) {
      const elapsed = now - this.activeTransition.startTimeMs;
      const dur = Math.max(100, this.activeTransition.config.durationMs);
      const raw = Math.min(1, elapsed / dur);
      this.activeTransition.progress = raw;

      if (raw >= 1) {
        const finished = this.activeTransition;
        this.activeTransition = null;
        this.state = { ...this.state, programSceneId: finished.toSceneId };
        if (this.stingerVideo) {
          this.stingerVideo.pause();
        }
        this.onTransitionComplete?.(finished.toSceneId, finished.fromSceneId);
      }
    }

    // 1) Program WebGL output
    if (this.state.showTestCard) {
      gl.useProgram(this.testCardProgram);
      gl.enableVertexAttribArray(this.testLocs.pos);
      gl.vertexAttribPointer(this.testLocs.pos, 2, gl.FLOAT, false, 16, 0);
      gl.enableVertexAttribArray(this.testLocs.uv);
      gl.vertexAttribPointer(this.testLocs.uv, 2, gl.FLOAT, false, 16, 8);
      gl.uniform1f(this.testLocs.time, (now - this.startTime) / 1000);
      gl.uniform1f(this.testLocs.aspect, width / height);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    } else if (this.activeTransition) {
      this.renderTransition(this.activeTransition, width, height, now);
    } else {
      this.renderSceneInto(this.stageCtx, this.state.programSceneId, width, height, now);
      this.drawTextureToGl(this.stageTexture, this.stageCanvas);
    }

    // Mirror final WebGL Program frame into the 2D capture canvas whenever recording/streaming/replay is active
    if (this.captureConsumers > 0) {
      this.mirrorOutputToCaptureCanvas();
    }

    // 2) Live Preview canvas (Studio Mode)
    if (this.previewTargetCanvas && this.state.studioMode === 'studio') {
      const pCtx = this.previewTargetCanvas.getContext('2d');
      if (pCtx) {
        const pw = this.previewTargetCanvas.width;
        const ph = this.previewTargetCanvas.height;
        if (pw > 0 && ph > 0) {
          this.renderSceneInto(pCtx, this.state.previewSceneId, pw, ph, now);
        }
      }
    }

    // 3) Live Multiview / Switcher Thumbnail Bank tiles (throttled ~10 FPS for crisp mobile performance)
    if (this.multiviewTargets.size > 0 && now - this.lastMultiviewPaint > 95) {
      this.lastMultiviewPaint = now;
      for (const [sceneId, tileCanvas] of this.multiviewTargets.entries()) {
        const tCtx = tileCanvas.getContext('2d');
        if (!tCtx) continue;
        const tw = tileCanvas.width;
        const th = tileCanvas.height;
        if (tw <= 0 || th <= 0) continue;
        this.renderSceneInto(tCtx, sceneId, tw, th, now);
      }
    }
  }

  private renderTransition(
    tr: ActiveTransitionState,
    width: number,
    height: number,
    now: number
  ) {
    this.renderSceneInto(this.fromCtx, tr.fromSceneId, width, height, now);
    this.renderSceneInto(this.toCtx, tr.toSceneId, width, height, now);

    const p = tr.progress;
    const eased = easeInOutCubic(p);
    const cfg = tr.config;

    // GPU shader path for Luma Wipe
    if (cfg.type === 'luma_wipe') {
      this.ensureLumaMask(cfg.lumaPreset);
      const gl = this.gl;
      gl.useProgram(this.lumaWipeProgram);
      gl.enableVertexAttribArray(this.lumaLocs.pos);
      gl.vertexAttribPointer(this.lumaLocs.pos, 2, gl.FLOAT, false, 16, 0);
      gl.enableVertexAttribArray(this.lumaLocs.uv);
      gl.vertexAttribPointer(this.lumaLocs.uv, 2, gl.FLOAT, false, 16, 8);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.fromTexture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.fromCanvas);
      gl.uniform1i(this.lumaLocs.fromTex, 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.toTexture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.toCanvas);
      gl.uniform1i(this.lumaLocs.toTex, 1);

      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.maskTexture);
      gl.uniform1i(this.lumaLocs.maskTex, 2);

      gl.uniform1f(this.lumaLocs.progress, eased);
      gl.uniform1f(this.lumaLocs.softness, cfg.lumaSoftness);
      gl.uniform1f(this.lumaLocs.invert, cfg.lumaInverted ? 1.0 : 0.0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return;
    }

    const ctx = this.stageCtx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, width, height);

    if (cfg.type === 'fade' || cfg.type === 'dissolve') {
      ctx.drawImage(this.fromCanvas, 0, 0);
      ctx.globalAlpha = cfg.type === 'dissolve' ? Math.pow(eased, 0.85) : eased;
      ctx.drawImage(this.toCanvas, 0, 0);
      ctx.globalAlpha = 1;
    } else if (cfg.type === 'dip_color') {
      if (eased < 0.5) {
        const k = eased * 2;
        ctx.drawImage(this.fromCanvas, 0, 0);
        ctx.fillStyle = hexToRgba(cfg.dipColorHex, k);
        ctx.fillRect(0, 0, width, height);
      } else {
        const k = (eased - 0.5) * 2;
        ctx.drawImage(this.toCanvas, 0, 0);
        ctx.fillStyle = hexToRgba(cfg.dipColorHex, 1 - k);
        ctx.fillRect(0, 0, width, height);
      }
    } else if (cfg.type === 'slide' || cfg.type === 'push') {
      const off = this.directionOffsets(cfg.direction, eased, width, height);
      if (cfg.type === 'push') {
        ctx.save();
        ctx.globalAlpha = 1 - eased * 0.25;
        ctx.drawImage(this.fromCanvas, off.fromX * 0.85, off.fromY * 0.85);
        ctx.restore();
        ctx.drawImage(this.toCanvas, off.toX, off.toY);
      } else {
        ctx.drawImage(this.fromCanvas, off.fromX, off.fromY);
        ctx.drawImage(this.toCanvas, off.toX, off.toY);
      }
    } else if (cfg.type === 'zoom') {
      const fromScale = 1 + eased * 0.22;
      const toScale = 0.82 + eased * 0.18;
      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.scale(fromScale, fromScale);
      ctx.globalAlpha = 1 - eased;
      ctx.drawImage(this.fromCanvas, -width / 2, -height / 2);
      ctx.restore();

      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.scale(toScale, toScale);
      ctx.globalAlpha = eased;
      ctx.drawImage(this.toCanvas, -width / 2, -height / 2);
      ctx.restore();
      ctx.globalAlpha = 1;
    } else if (cfg.type === 'wipe') {
      ctx.drawImage(this.fromCanvas, 0, 0);
      ctx.save();
      ctx.beginPath();
      if (cfg.direction === 'left') ctx.rect(width * (1 - eased), 0, width * eased, height);
      else if (cfg.direction === 'right') ctx.rect(0, 0, width * eased, height);
      else if (cfg.direction === 'up') ctx.rect(0, height * (1 - eased), width, height * eased);
      else ctx.rect(0, 0, width, height * eased);
      ctx.clip();
      ctx.drawImage(this.toCanvas, 0, 0);
      ctx.restore();
    } else if (cfg.type === 'stinger') {
      const cutRatio = Math.max(0.05, Math.min(0.95, cfg.stingerCutPointPct / 100));
      ctx.drawImage(p < cutRatio ? this.fromCanvas : this.toCanvas, 0, 0);

      if (this.stingerVideo && this.stingerVideo.readyState >= this.stingerVideo.HAVE_CURRENT_DATA) {
        try {
          ctx.drawImage(this.stingerVideo, 0, 0, width, height);
        } catch {
          // Ignore transient decode error
        }
      } else {
        // Real geometric broadcast sweep stinger overlay when no custom video file is attached
        const bandW = width * 1.45;
        const x = -bandW + (width + bandW) * eased;
        ctx.save();
        ctx.translate(x, 0);
        ctx.transform(1, 0, -0.25, 1, 0, 0);
        ctx.fillStyle = cfg.stingerColorHex;
        ctx.fillRect(0, 0, bandW, height);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(bandW * 0.82, 0, bandW * 0.08, height);
        ctx.restore();
      }
    }

    this.drawTextureToGl(this.stageTexture, this.stageCanvas);
  }

  private directionOffsets(
    dir: TransitionDirection,
    eased: number,
    width: number,
    height: number
  ): { fromX: number; fromY: number; toX: number; toY: number } {
    if (dir === 'left') {
      return { fromX: -width * eased, fromY: 0, toX: width * (1 - eased), toY: 0 };
    }
    if (dir === 'right') {
      return { fromX: width * eased, fromY: 0, toX: -width * (1 - eased), toY: 0 };
    }
    if (dir === 'up') {
      return { fromX: 0, fromY: -height * eased, toX: 0, toY: height * (1 - eased) };
    }
    return { fromX: 0, fromY: height * eased, toX: 0, toY: -height * (1 - eased) };
  }

  private drawTextureToGl(texture: WebGLTexture, sourceCanvas: HTMLCanvasElement) {
    const gl = this.gl;
    gl.useProgram(this.textureProgram);
    gl.enableVertexAttribArray(this.texLocs.pos);
    gl.vertexAttribPointer(this.texLocs.pos, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(this.texLocs.uv);
    gl.vertexAttribPointer(this.texLocs.uv, 2, gl.FLOAT, false, 16, 8);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
    gl.uniform1i(this.texLocs.tex, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private renderSceneInto(
    ctx: CanvasRenderingContext2D,
    sceneId: string,
    canvasW: number,
    canvasH: number,
    now: number
  ) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#0b0d11';
    ctx.fillRect(0, 0, canvasW, canvasH);

    const scene = this.state.scenes.find((s) => s.id === sceneId);
    if (scene) {
      this.renderSceneLayers(ctx, scene, canvasW, canvasH, now, new Set([scene.id]), 0);
    }
  }

  private getNestedCanvas(depth: number, width: number, height: number): HTMLCanvasElement {
    while (this.nestedCanvasPool.length <= depth) {
      this.nestedCanvasPool.push(document.createElement('canvas'));
    }
    const c = this.nestedCanvasPool[depth];
    if (c.width !== width || c.height !== height) {
      c.width = width;
      c.height = height;
    }
    return c;
  }

  private renderSceneLayers(
    ctx: CanvasRenderingContext2D,
    scene: SceneItem,
    canvasW: number,
    canvasH: number,
    now: number,
    visitedIds: Set<string>,
    depth: number
  ) {
    const topLevel = scene.sources.filter((s) => !s.parentGroupId);
    for (const source of topLevel) {
      if (!source.visible) continue;
      if (source.type === 'audio' || source.type === 'internal_audio') continue;

      if (source.type === 'group') {
        const children = scene.sources.filter(
          (c) => c.parentGroupId === source.id && c.visible
        );
        if (children.length === 0) continue;
        ctx.save();
        this.applyGroupTransform(ctx, source.transform, canvasW, canvasH);
        for (const child of children) {
          if (child.type === 'audio' || child.type === 'internal_audio') continue;
          this.drawSingleSource(ctx, child, canvasW, canvasH, now, visitedIds, depth + 1);
        }
        ctx.restore();
      } else {
        this.drawSingleSource(ctx, source, canvasW, canvasH, now, visitedIds, depth);
      }
    }
  }

  private applyGroupTransform(
    ctx: CanvasRenderingContext2D,
    t: SourceTransform,
    canvasW: number,
    canvasH: number
  ) {
    ctx.globalAlpha *= Math.max(0, Math.min(1, t.opacity));
    ctx.translate(t.x * canvasW, t.y * canvasH);
    ctx.rotate((t.rotation * Math.PI) / 180);
    ctx.scale(t.width, t.height);
    ctx.translate(-canvasW / 2, -canvasH / 2);
  }

  private drawSingleSource(
    ctx: CanvasRenderingContext2D,
    source: StudioSource,
    canvasW: number,
    canvasH: number,
    now: number,
    visitedIds: Set<string>,
    depth: number
  ) {
    const t = source.transform;
    const boxW = Math.max(1, t.width * canvasW);
    const boxH = Math.max(1, t.height * canvasH);
    const cL = Math.max(0, Math.min(45, t.cropLeft)) / 100;
    const cR = Math.max(0, Math.min(45, t.cropRight)) / 100;
    const cT = Math.max(0, Math.min(45, t.cropTop)) / 100;
    const cB = Math.max(0, Math.min(45, t.cropBottom)) / 100;

    ctx.save();
    ctx.globalAlpha *= Math.max(0, Math.min(1, t.opacity));
    ctx.translate(t.x * canvasW, t.y * canvasH);
    ctx.rotate((t.rotation * Math.PI) / 180);

    ctx.beginPath();
    ctx.rect(
      -boxW / 2 + boxW * cL,
      -boxH / 2 + boxH * cT,
      Math.max(1, boxW * (1 - cL - cR)),
      Math.max(1, boxH * (1 - cT - cB))
    );
    ctx.clip();

    const rawFilters = source.videoFilters;
    const useFilters = hasActiveVideoFilters(rawFilters) && this.filterPipeline !== null;

    if (useFilters && this.filterPipeline) {
      const filters = getVideoFilters(rawFilters);
      const scaleCap = Math.min(1, 1280 / Math.max(1, boxW));
      const sw = Math.max(16, Math.round(boxW * scaleCap));
      const sh = Math.max(16, Math.round(boxH * scaleCap));

      const scratch = this.filterPipeline.getScratchCanvas(sw, sh);
      scratch.ctx.save();
      scratch.ctx.translate(sw / 2, sh / 2);
      this.renderSourceContent(scratch.ctx, source, sw, sh, canvasH, now, visitedIds, depth);
      scratch.ctx.restore();

      let frameCanvas: HTMLCanvasElement = scratch.canvas;
      if (filters.delay.enabled && filters.delay.delayMs > 0) {
        frameCanvas = this.filterPipeline.applyDelayFrame(
          source.id,
          frameCanvas,
          filters.delay.delayMs,
          now
        );
      }

      if (hasActiveGpuFilters(filters)) {
        frameCanvas = this.filterPipeline.applyGpuFilters(
          source.id,
          frameCanvas,
          filters,
          (now - this.startTime) / 1000
        );
      }

      if (filters.blend.enabled) {
        const modeDef = BLEND_MODES.find((m) => m.id === filters.blend.mode);
        ctx.globalCompositeOperation = modeDef?.canvasOp ?? 'source-over';
        ctx.globalAlpha *= Math.max(0, Math.min(1, filters.blend.opacity));
      }

      try {
        ctx.drawImage(frameCanvas, -boxW / 2, -boxH / 2, boxW, boxH);
      } catch {
        // Ignore transient draw error
      }
      ctx.restore();
      return;
    }

    this.renderSourceContent(ctx, source, boxW, boxH, canvasH, now, visitedIds, depth);
    ctx.restore();
  }

  private renderSourceContent(
    ctx: CanvasRenderingContext2D,
    source: StudioSource,
    boxW: number,
    boxH: number,
    canvasH: number,
    now: number,
    visitedIds: Set<string>,
    depth: number
  ) {
    if (source.type === 'color') {
      ctx.fillStyle = source.colorHex ?? '#1d4ed8';
      ctx.fillRect(-boxW / 2, -boxH / 2, boxW, boxH);
      return;
    }

    if (source.type === 'text') {
      this.drawTextSource(ctx, source, boxW, boxH, canvasH, now);
      return;
    }

    if (source.type === 'browser' && source.browserMode !== 'tab_capture') {
      this.drawBrowserCard(ctx, source, boxW, boxH, now);
      return;
    }

    if (source.type === 'nested_scene') {
      const targetId = source.targetSceneId;
      if (targetId && depth < 4 && !visitedIds.has(targetId)) {
        const targetScene = this.state.scenes.find((s) => s.id === targetId);
        if (targetScene) {
          const nested = this.getNestedCanvas(depth, this.canvas.width || boxW, this.canvas.height || boxH);
          const nCtx = nested.getContext('2d');
          if (nCtx) {
            nCtx.setTransform(1, 0, 0, 1, 0, 0);
            nCtx.fillStyle = '#0b0d11';
            nCtx.fillRect(0, 0, nested.width, nested.height);
            const nextVisited = new Set(visitedIds);
            nextVisited.add(targetScene.id);
            this.renderSceneLayers(nCtx, targetScene, nested.width, nested.height, now, nextVisited, depth + 1);
            this.drawFittedMedia(ctx, nested, nested.width, nested.height, boxW, boxH, source.scaleMode ?? 'contain', false);
          }
        }
      }
      return;
    }

    const runtime = this.registry.get(source.id);

    if (source.type === 'image' && runtime?.image) {
      this.drawFittedMedia(
        ctx,
        runtime.image,
        runtime.image.naturalWidth,
        runtime.image.naturalHeight,
        boxW,
        boxH,
        source.scaleMode ?? 'contain',
        Boolean(source.mirror)
      );
      return;
    }

    if (source.type === 'slideshow' && runtime?.slides && runtime.slides.length > 0) {
      const intervalMs = Math.max(1000, (source.slideIntervalSec ?? 4) * 1000);
      if (source.playing !== false) {
        const last = runtime.lastSlideSwitch ?? now;
        if (now - last >= intervalMs) {
          runtime.currentSlideIndex = ((runtime.currentSlideIndex ?? 0) + 1) % runtime.slides.length;
          runtime.lastSlideSwitch = now;
        }
      }
      const img = runtime.slides[(runtime.currentSlideIndex ?? 0) % runtime.slides.length];
      this.drawFittedMedia(ctx, img, img.naturalWidth, img.naturalHeight, boxW, boxH, source.scaleMode ?? 'contain', false);
      return;
    }

    if (
      (source.type === 'camera' ||
        source.type === 'uvc_camera' ||
        source.type === 'screen' ||
        source.type === 'video' ||
        source.type === 'network_stream' ||
        source.type === 'browser') &&
      runtime?.video &&
      runtime.video.readyState >= runtime.video.HAVE_CURRENT_DATA &&
      runtime.video.videoWidth > 0 &&
      runtime.video.videoHeight > 0
    ) {
      this.drawFittedMedia(
        ctx,
        runtime.video,
        runtime.video.videoWidth,
        runtime.video.videoHeight,
        boxW,
        boxH,
        source.scaleMode ?? 'cover',
        Boolean(source.mirror)
      );
    }
  }

  private drawFittedMedia(
    ctx: CanvasRenderingContext2D,
    drawable: CanvasImageSource,
    srcW: number,
    srcH: number,
    boxW: number,
    boxH: number,
    scaleMode: 'cover' | 'contain',
    mirror: boolean
  ) {
    if (srcW <= 0 || srcH <= 0) return;
    const srcAspect = srcW / srcH;
    const boxAspect = boxW / boxH;
    let drawW = boxW;
    let drawH = boxH;

    if (scaleMode === 'cover') {
      if (boxAspect > srcAspect) {
        drawW = boxW;
        drawH = boxW / srcAspect;
      } else {
        drawH = boxH;
        drawW = boxH * srcAspect;
      }
      ctx.beginPath();
      ctx.rect(-boxW / 2, -boxH / 2, boxW, boxH);
      ctx.clip();
    } else if (boxAspect > srcAspect) {
      drawH = boxH;
      drawW = boxH * srcAspect;
    } else {
      drawW = boxW;
      drawH = boxW / srcAspect;
    }

    ctx.save();
    if (mirror) ctx.scale(-1, 1);
    try {
      ctx.drawImage(drawable, -drawW / 2, -drawH / 2, drawW, drawH);
    } catch {
      // Ignore transient frame draw error
    }
    ctx.restore();
  }

  private formatLiveTimerText(source: StudioSource): string | null {
    const cfg = source.timerConfig;
    if (!cfg) return null;
    if (cfg.mode === 'clock') {
      const nowStr = new Date().toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      return cfg.prefix ? `${cfg.prefix} ${nowStr}` : nowStr;
    }
    const elapsed = cfg.running
      ? cfg.accumulatedMs + Math.max(0, Date.now() - cfg.startedAtMs)
      : cfg.accumulatedMs;
    const ms =
      cfg.mode === 'countdown' ? Math.max(0, cfg.targetDurationMs - elapsed) : Math.max(0, elapsed);
    const totalSec = Math.floor(ms / 1000);
    const hours = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const formatted =
      hours > 0
        ? `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
        : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    return cfg.prefix ? `${cfg.prefix} ${formatted}` : formatted;
  }

  private drawTextSource(
    ctx: CanvasRenderingContext2D,
    source: StudioSource,
    boxW: number,
    boxH: number,
    canvasH: number,
    now: number
  ) {
    const anim = source.animationMode ?? 'none';
    const wallElapsed = (now - (source.animationStartedAtMs ?? this.startTime)) / 1000;
    ctx.save();
    if (anim === 'pulse') {
      const s = 1 + Math.sin(wallElapsed * 3.5) * 0.035;
      ctx.scale(s, s);
    } else if (anim === 'slide_in') {
      const k = Math.min(1, Math.max(0, (Date.now() - (source.animationStartedAtMs ?? Date.now())) / 550));
      const slide = (1 - easeInOutCubic(k)) * -boxW * 0.45;
      ctx.translate(slide, 0);
      ctx.globalAlpha *= k;
    }

    const bgOpacity = source.bgOpacity ?? 0;
    if (bgOpacity > 0) {
      ctx.fillStyle = hexToRgba(source.bgColor ?? '#0e1014', bgOpacity);
      this.roundRect(ctx, -boxW / 2, -boxH / 2, boxW, boxH, Math.min(14, boxH * 0.16));
      ctx.fill();
    }

    const scale = canvasH / 720;
    const fontSize = Math.max(8, Math.round((source.fontSize ?? 40) * scale));
    ctx.font = `${source.fontBold === false ? '400' : '700'} ${fontSize}px "DM Sans", system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    const align = source.textAlign ?? 'center';
    ctx.textAlign = align;

    const liveText = this.formatLiveTimerText(source) ?? (source.textContent ?? '');
    const lines = liveText.split('\n');
    const lineHeight = fontSize * 1.22;
    const padX = Math.max(8, boxW * 0.04);

    if (anim === 'ticker') {
      const singleLine = lines.join('   •   ');
      const textW = Math.max(boxW * 0.6, ctx.measureText(singleLine).width);
      const travel = boxW + textW;
      const offset = ((now - this.startTime) * 0.095) % travel;
      ctx.textAlign = 'left';
      const xPos = boxW / 2 - offset;
      const outlineW = source.outlineWidth ?? 0;
      if (outlineW > 0) {
        ctx.strokeStyle = source.outlineColor ?? '#000000';
        ctx.lineWidth = outlineW * scale * 2;
        ctx.lineJoin = 'round';
        ctx.strokeText(singleLine, xPos, 0);
      }
      ctx.fillStyle = source.textColor ?? '#f8fafc';
      ctx.fillText(singleLine, xPos, 0);
      ctx.restore();
      return;
    }

    let startY = -((lines.length - 1) * lineHeight) / 2;
    if (anim === 'credits') {
      const totalH = lines.length * lineHeight + boxH;
      const scroll = ((now - this.startTime) * 0.045) % Math.max(120, totalH);
      startY = boxH / 2 - scroll;
    }

    const x = align === 'left' ? -boxW / 2 + padX : align === 'right' ? boxW / 2 - padX : 0;

    for (let i = 0; i < lines.length; i++) {
      const y = startY + i * lineHeight;
      const outlineW = source.outlineWidth ?? 0;
      if (outlineW > 0) {
        ctx.strokeStyle = source.outlineColor ?? '#000000';
        ctx.lineWidth = outlineW * scale * 2;
        ctx.lineJoin = 'round';
        ctx.strokeText(lines[i], x, y, boxW - padX * 2);
      }
      ctx.fillStyle = source.textColor ?? '#f8fafc';
      ctx.fillText(lines[i], x, y, boxW - padX * 2);
    }
    ctx.restore();
  }

  private drawBrowserCard(
    ctx: CanvasRenderingContext2D,
    source: StudioSource,
    boxW: number,
    boxH: number,
    now: number
  ) {
    const anim = source.animationMode ?? 'none';
    ctx.save();
    if (anim === 'slide_in') {
      const k = Math.min(1, Math.max(0, (Date.now() - (source.animationStartedAtMs ?? Date.now())) / 550));
      ctx.translate((1 - easeInOutCubic(k)) * -boxW * 0.4, 0);
      ctx.globalAlpha *= k;
    } else if (anim === 'pulse') {
      const s = 1 + Math.sin(((now - this.startTime) / 1000) * 3.2) * 0.025;
      ctx.scale(s, s);
    }

    ctx.fillStyle = hexToRgba(source.bgColor ?? '#151921', 0.94);
    this.roundRect(ctx, -boxW / 2, -boxH / 2, boxW, boxH, Math.min(18, boxH * 0.08));
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const titleSize = Math.max(10, Math.round(boxH * 0.16));
    const subSize = Math.max(8, Math.round(boxH * 0.085));
    ctx.fillStyle = source.textColor ?? '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${titleSize}px "DM Sans", system-ui, sans-serif`;
    ctx.fillText(source.browserTitle || 'Bandeau Web local', 0, -subSize * 0.8, boxW * 0.86);
    ctx.fillStyle = 'rgba(232, 237, 245, 0.72)';
    ctx.font = `400 ${subSize}px "DM Sans", system-ui, sans-serif`;
    ctx.fillText(source.browserSubtitle || source.browserUrl || 'Carte HTML locale intégrée', 0, titleSize * 0.75, boxW * 0.86);
    ctx.restore();
  }

  private roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  public captureSnapshot(): Promise<Blob | null> {
    return new Promise((resolve) => this.canvas.toBlob((blob) => resolve(blob), 'image/png'));
  }

  public captureThumbnailDataUrl(): string | null {
    try {
      const thumb = document.createElement('canvas');
      const ratio = this.canvas.width / Math.max(1, this.canvas.height);
      thumb.width = ratio >= 1 ? 320 : Math.round(180 * ratio);
      thumb.height = ratio >= 1 ? Math.round(320 / ratio) : 180;
      const ctx = thumb.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(this.canvas, 0, 0, thumb.width, thumb.height);
      return thumb.toDataURL('image/jpeg', 0.78);
    } catch {
      return null;
    }
  }

  public dispose() {
    this.stop();
    this.clearStingerVideo();
    if (this.customMaskUrl) URL.revokeObjectURL(this.customMaskUrl);
    this.filterPipeline?.dispose();
    this.filterPipeline = null;
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    const gl = this.gl;
    gl.deleteTexture(this.stageTexture);
    gl.deleteTexture(this.fromTexture);
    gl.deleteTexture(this.toTexture);
    gl.deleteTexture(this.maskTexture);
    gl.deleteBuffer(this.quadBuffer);
    gl.deleteProgram(this.textureProgram);
    gl.deleteProgram(this.lumaWipeProgram);
    gl.deleteProgram(this.testCardProgram);
  }
}
