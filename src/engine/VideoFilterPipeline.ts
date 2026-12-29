import { buildPresetLut, parseCubeLut, type ParsedLut3D } from './lutParser';
import type { LutPresetId, VideoFilterChain } from '../types/videoFilters';

const FILTER_VERTEX_SHADER = `
  attribute vec2 aPosition;
  attribute vec2 aTexCoord;
  varying vec2 vTexCoord;
  void main() {
    gl_Position = vec4(aPosition, 0.0, 1.0);
    vTexCoord = aTexCoord;
  }
`;

// Real WebGL 1.0 multi-stage video filter shader:
// Scroll -> Scale/Pixelate -> Crop -> Blur -> Sharpen -> Chroma Key (YCbCr + Spill)
// -> Color Key -> Luma Key -> Color Correction (Gamma/Bright/Contrast/Sat/Hue/Opacity)
// -> 3D LUT Texture Atlas -> Alpha Mask (Geometric SDF or Custom Image)
const FILTER_FRAGMENT_SHADER = `
  precision mediump float;
  varying vec2 vTexCoord;

  uniform sampler2D uTexture;
  uniform sampler2D uLutTex;
  uniform sampler2D uMaskTex;
  uniform vec2 uTexelSize;
  uniform float uTime;

  // Scroll
  uniform float uScrollEnabled;
  uniform vec2 uScrollSpeed;

  // Scale
  uniform float uScaleEnabled;
  uniform float uScaleFactor;
  uniform float uPixelate;

  // Crop (left, top, right, bottom in 0..0.45)
  uniform float uCropEnabled;
  uniform vec4 uCropBounds;

  // Blur / Sharpen
  uniform float uBlurEnabled;
  uniform float uBlurRadius;
  uniform float uSharpenEnabled;
  uniform float uSharpenStrength;

  // Chroma Key
  uniform float uChromaEnabled;
  uniform vec3 uChromaColor;
  uniform float uChromaSimilarity;
  uniform float uChromaSmoothness;
  uniform float uChromaSpill;

  // Color Key
  uniform float uColorKeyEnabled;
  uniform vec3 uColorKeyColor;
  uniform float uColorKeySimilarity;
  uniform float uColorKeySmoothness;

  // Luma Key
  uniform float uLumaEnabled;
  uniform float uLumaMin;
  uniform float uLumaMax;
  uniform float uLumaSmoothness;

  // Color Correction
  uniform float uCcEnabled;
  uniform float uCcGamma;
  uniform float uCcBrightness;
  uniform float uCcContrast;
  uniform float uCcSaturation;
  uniform float uCcHueRad;
  uniform float uCcOpacity;

  // 3D LUT
  uniform float uLutEnabled;
  uniform float uLutSize;
  uniform float uLutIntensity;

  // Mask (shape: 0=rounded, 1=circle, 2=vignette, 3=gradient_bottom, 4=custom)
  uniform float uMaskEnabled;
  uniform float uMaskShape;
  uniform float uMaskSoftness;
  uniform float uMaskInvert;
  uniform float uMaskRadius;

  vec3 rgbToYCbCr(vec3 c) {
    float y  =  0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
    float cb = -0.168736 * c.r - 0.331264 * c.g + 0.5 * c.b;
    float cr =  0.5 * c.r - 0.418688 * c.g - 0.081312 * c.b;
    return vec3(y, cb, cr);
  }

  vec3 applyHueRotation(vec3 color, float angleRad) {
    float cosA = cos(angleRad);
    float sinA = sin(angleRad);
    vec3 k = vec3(0.57735);
    return color * cosA + cross(k, color) * sinA + k * dot(k, color) * (1.0 - cosA);
  }

  vec3 sampleLut3D(vec3 color, float size) {
    vec3 c = clamp(color, 0.0, 1.0);
    float maxIdx = size - 1.0;
    float bSlice = c.b * maxIdx;
    float b0 = floor(bSlice);
    float b1 = min(maxIdx, b0 + 1.0);
    float f = bSlice - b0;

    float atlasW = size * size;
    float rCoord = c.r * maxIdx;
    float gCoord = (c.g * maxIdx + 0.5) / size;

    vec2 uv0 = vec2((b0 * size + rCoord + 0.5) / atlasW, gCoord);
    vec2 uv1 = vec2((b1 * size + rCoord + 0.5) / atlasW, gCoord);

    vec3 col0 = texture2D(uLutTex, uv0).rgb;
    vec3 col1 = texture2D(uLutTex, uv1).rgb;
    return mix(col0, col1, f);
  }

  vec4 sampleBlur9(vec2 uv, float radius) {
    vec2 stepUv = uTexelSize * radius;
    vec4 acc = texture2D(uTexture, uv) * 0.227027;
    acc += texture2D(uTexture, uv + vec2(stepUv.x, 0.0)) * 0.1216216;
    acc += texture2D(uTexture, uv - vec2(stepUv.x, 0.0)) * 0.1216216;
    acc += texture2D(uTexture, uv + vec2(0.0, stepUv.y)) * 0.1216216;
    acc += texture2D(uTexture, uv - vec2(0.0, stepUv.y)) * 0.1216216;
    acc += texture2D(uTexture, uv + vec2(stepUv.x, stepUv.y)) * 0.0716216;
    acc += texture2D(uTexture, uv + vec2(-stepUv.x, stepUv.y)) * 0.0716216;
    acc += texture2D(uTexture, uv + vec2(stepUv.x, -stepUv.y)) * 0.0716216;
    acc += texture2D(uTexture, uv + vec2(-stepUv.x, -stepUv.y)) * 0.0716216;
    return acc;
  }

  float computeRoundedBoxSdf(vec2 p, vec2 halfSize, float radius) {
    vec2 q = abs(p) - halfSize + radius;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
  }

  void main() {
    // Flip Y because Canvas2D textures upload top-to-bottom
    vec2 uv = vec2(vTexCoord.x, 1.0 - vTexCoord.y);

    // 1) Scale / Pixelate
    if (uScaleEnabled > 0.5) {
      float f = max(0.15, uScaleFactor);
      if (uPixelate > 0.5 && f < 0.99) {
        float blocks = max(8.0, 220.0 * f);
        uv = (floor(uv * blocks) + 0.5) / blocks;
      } else {
        uv = (uv - 0.5) / f + 0.5;
      }
    }

    // 2) Scroll (continuous loop)
    if (uScrollEnabled > 0.5) {
      uv = fract(uv + uScrollSpeed * uTime);
    }

    // Bounds check after scale
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
      gl_FragColor = vec4(0.0, 0.0, 0.0, 0.0);
      return;
    }

    // 3) Crop (independent filter)
    if (uCropEnabled > 0.5) {
      if (uv.x < uCropBounds.x || uv.y < uCropBounds.y || uv.x > 1.0 - uCropBounds.z || uv.y > 1.0 - uCropBounds.w) {
        gl_FragColor = vec4(0.0, 0.0, 0.0, 0.0);
        return;
      }
    }

    // 4) Base sample (+ optional Blur)
    vec4 color = (uBlurEnabled > 0.5 && uBlurRadius > 0.05)
      ? sampleBlur9(uv, uBlurRadius)
      : texture2D(uTexture, uv);

    // 5) Sharpen (unsharp mask 3x3)
    if (uSharpenEnabled > 0.5 && uSharpenStrength > 0.01) {
      vec4 blurRef = (
        texture2D(uTexture, uv + vec2(uTexelSize.x, 0.0)) +
        texture2D(uTexture, uv - vec2(uTexelSize.x, 0.0)) +
        texture2D(uTexture, uv + vec2(0.0, uTexelSize.y)) +
        texture2D(uTexture, uv - vec2(0.0, uTexelSize.y))
      ) * 0.25;
      color.rgb = clamp(color.rgb + (color.rgb - blurRef.rgb) * (uSharpenStrength * 2.2), 0.0, 1.0);
    }

    float alpha = color.a;

    // 6) Chroma Key (YCbCr Cb/Cr distance + spill suppression)
    if (uChromaEnabled > 0.5) {
      vec3 ycc = rgbToYCbCr(color.rgb);
      vec3 keyYcc = rgbToYCbCr(uChromaColor);
      float dist = distance(ycc.yz, keyYcc.yz);
      float keyAlpha = smoothstep(uChromaSimilarity, uChromaSimilarity + max(0.005, uChromaSmoothness), dist);
      alpha *= keyAlpha;

      if (uChromaSpill > 0.01) {
        float spillDist = smoothstep(uChromaSimilarity, uChromaSimilarity + max(0.005, uChromaSmoothness) + 0.16, dist);
        float luma = dot(color.rgb, vec3(0.299, 0.587, 0.114));
        float desatAmt = (1.0 - spillDist) * uChromaSpill;
        color.rgb = mix(color.rgb, vec3(luma), desatAmt);
      }
    }

    // 7) Color Key (RGB Euclidean distance)
    if (uColorKeyEnabled > 0.5) {
      float dist = distance(color.rgb, uColorKeyColor);
      float keyAlpha = smoothstep(uColorKeySimilarity, uColorKeySimilarity + max(0.005, uColorKeySmoothness), dist);
      alpha *= keyAlpha;
    }

    // 8) Luma Key (Rec.601 luminance range)
    if (uLumaEnabled > 0.5) {
      float luma = dot(color.rgb, vec3(0.299, 0.587, 0.114));
      float s = max(0.005, uLumaSmoothness);
      float lowMask = smoothstep(uLumaMin - s, uLumaMin + s, luma);
      float highMask = 1.0 - smoothstep(uLumaMax - s, uLumaMax + s, luma);
      alpha *= clamp(lowMask * highMask, 0.0, 1.0);
    }

    // 9) Color Correction
    if (uCcEnabled > 0.5) {
      vec3 rgb = max(color.rgb, vec3(0.0001));
      rgb = pow(rgb, vec3(1.0 / max(0.15, uCcGamma)));
      rgb = rgb + vec3(uCcBrightness);
      rgb = (rgb - 0.5) * uCcContrast + 0.5;
      float luma = dot(rgb, vec3(0.299, 0.587, 0.114));
      rgb = mix(vec3(luma), rgb, uCcSaturation);
      if (abs(uCcHueRad) > 0.001) {
        rgb = applyHueRotation(rgb, uCcHueRad);
      }
      color.rgb = clamp(rgb, 0.0, 1.0);
      alpha *= clamp(uCcOpacity, 0.0, 1.0);
    }

    // 10) 3D LUT color grading
    if (uLutEnabled > 0.5 && uLutSize >= 2.0) {
      vec3 graded = sampleLut3D(color.rgb, uLutSize);
      color.rgb = mix(color.rgb, graded, clamp(uLutIntensity, 0.0, 1.0));
    }

    // 11) Mask (shape SDF or custom image texture)
    if (uMaskEnabled > 0.5) {
      float maskVal = 1.0;
      float soft = max(0.005, uMaskSoftness);
      if (uMaskShape < 0.5) {
        // Rounded rectangle
        float d = computeRoundedBoxSdf(vTexCoord - 0.5, vec2(0.495), clamp(uMaskRadius, 0.0, 0.49));
        maskVal = 1.0 - smoothstep(-soft, soft, d);
      } else if (uMaskShape < 1.5) {
        // Circle / ellipse
        float d = length((vTexCoord - 0.5) * 2.0);
        maskVal = 1.0 - smoothstep(1.0 - soft * 2.0, 1.0, d);
      } else if (uMaskShape < 2.5) {
        // Soft vignette (darkens/fades edges gently)
        float d = length((vTexCoord - 0.5) * 2.0);
        float vig = 1.0 - smoothstep(0.65 - soft, 1.45, d);
        color.rgb *= mix(0.25, 1.0, vig);
        maskVal = 1.0;
      } else if (uMaskShape < 3.5) {
        // Gradient bottom fade (vTexCoord.y = 0 at bottom in GL)
        maskVal = smoothstep(0.0, max(0.05, soft * 3.0 + 0.15), vTexCoord.y);
      } else {
        // Custom uploaded alpha/luma mask image
        vec4 mSample = texture2D(uMaskTex, uv);
        maskVal = mSample.a * dot(mSample.rgb, vec3(0.299, 0.587, 0.114));
      }
      if (uMaskInvert > 0.5) {
        maskVal = 1.0 - maskVal;
      }
      alpha *= clamp(maskVal, 0.0, 1.0);
    }

    gl_FragColor = vec4(color.rgb, clamp(alpha, 0.0, 1.0));
  }
`;

function hexToRgbNorm(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = (parseInt(full.slice(0, 2), 16) || 0) / 255;
  const g = (parseInt(full.slice(2, 4), 16) || 0) / 255;
  const b = (parseInt(full.slice(4, 6), 16) || 0) / 255;
  return [r, g, b];
}

interface DelayedFrame {
  timeMs: number;
  canvas: HTMLCanvasElement;
}

const MAX_DELAY_MS = 3000;
const DELAY_SAMPLE_INTERVAL_MS = 50; // ~20 fps buffer -> max 60 frames = light on mobile RAM
const DELAY_MAX_WIDTH = 420;

export class VideoFilterPipeline {
  private canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext;
  private program: WebGLProgram;
  private quadBuffer: WebGLBuffer;
  private sourceTexture: WebGLTexture;
  private lutTexture: WebGLTexture;
  private maskTexture: WebGLTexture;

  private scratchCanvas: HTMLCanvasElement;
  private scratchCtx: CanvasRenderingContext2D;

  private presetLuts = new Map<string, ParsedLut3D>();
  private customLuts = new Map<string, ParsedLut3D>();
  private customMasks = new Map<string, HTMLImageElement>();
  private customMaskUrls = new Map<string, string>();
  private activeLutKey = '';
  private activeMaskKey = '';

  // Per-source capped ring buffer for real Video Delay (0..3000 ms)
  private delayBuffers = new Map<string, DelayedFrame[]>();
  private delayLastSample = new Map<string, number>();

  private locs: Record<string, WebGLUniformLocation | null> = {};
  private attribPos = -1;
  private attribUv = -1;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 640;
    this.canvas.height = 360;

    this.scratchCanvas = document.createElement('canvas');
    this.scratchCanvas.width = 640;
    this.scratchCanvas.height = 360;
    const sCtx = this.scratchCanvas.getContext('2d');
    if (!sCtx) throw new Error('Contexte 2D scratch indisponible pour les filtres vidéo.');
    this.scratchCtx = sCtx;

    const gl = this.canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: false,
      antialias: false,
      depth: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('WebGL indisponible pour le pipeline de filtres vidéo.');
    this.gl = gl;

    this.program = this.createProgram(FILTER_VERTEX_SHADER, FILTER_FRAGMENT_SHADER);
    this.attribPos = gl.getAttribLocation(this.program, 'aPosition');
    this.attribUv = gl.getAttribLocation(this.program, 'aTexCoord');

    const vertices = new Float32Array([
      -1, -1, 0, 0,
       1, -1, 1, 0,
      -1,  1, 0, 1,
       1,  1, 1, 1,
    ]);
    const buf = gl.createBuffer();
    if (!buf) throw new Error('Impossible de créer le tampon WebGL de filtres.');
    this.quadBuffer = buf;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

    this.sourceTexture = this.createTexture(gl.LINEAR);
    this.lutTexture = this.createTexture(gl.LINEAR);
    this.maskTexture = this.createTexture(gl.LINEAR);

    // Seed neutral 1x1 white mask & 2x2 LUT fallback
    const white = new Uint8Array([255, 255, 255, 255]);
    gl.bindTexture(gl.TEXTURE_2D, this.maskTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, white);

    gl.bindTexture(gl.TEXTURE_2D, this.lutTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, white);

    const uniformNames = [
      'uTexture',
      'uLutTex',
      'uMaskTex',
      'uTexelSize',
      'uTime',
      'uScrollEnabled',
      'uScrollSpeed',
      'uScaleEnabled',
      'uScaleFactor',
      'uPixelate',
      'uCropEnabled',
      'uCropBounds',
      'uBlurEnabled',
      'uBlurRadius',
      'uSharpenEnabled',
      'uSharpenStrength',
      'uChromaEnabled',
      'uChromaColor',
      'uChromaSimilarity',
      'uChromaSmoothness',
      'uChromaSpill',
      'uColorKeyEnabled',
      'uColorKeyColor',
      'uColorKeySimilarity',
      'uColorKeySmoothness',
      'uLumaEnabled',
      'uLumaMin',
      'uLumaMax',
      'uLumaSmoothness',
      'uCcEnabled',
      'uCcGamma',
      'uCcBrightness',
      'uCcContrast',
      'uCcSaturation',
      'uCcHueRad',
      'uCcOpacity',
      'uLutEnabled',
      'uLutSize',
      'uLutIntensity',
      'uMaskEnabled',
      'uMaskShape',
      'uMaskSoftness',
      'uMaskInvert',
      'uMaskRadius',
    ];
    for (const name of uniformNames) {
      this.locs[name] = gl.getUniformLocation(this.program, name);
    }

    // Prebuild preset LUTs lazily when first used
  }

  private createTexture(filter: number): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex) throw new Error('Erreur création texture WebGL.');
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    return tex;
  }

  private compileShader(type: number, source: string): WebGLShader {
    const gl = this.gl;
    const s = gl.createShader(type);
    if (!s) throw new Error('Erreur shader WebGL');
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s) ?? 'Compilation shader échouée';
      gl.deleteShader(s);
      throw new Error(log);
    }
    return s;
  }

  private createProgram(vsSrc: string, fsSrc: string): WebGLProgram {
    const gl = this.gl;
    const vs = this.compileShader(gl.VERTEX_SHADER, vsSrc);
    const fs = this.compileShader(gl.FRAGMENT_SHADER, fsSrc);
    const p = gl.createProgram();
    if (!p) throw new Error('Erreur création programme WebGL');
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(p) ?? 'Liaison shader échouée';
      gl.deleteProgram(p);
      throw new Error(log);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return p;
  }

  public getScratchCanvas(width: number, height: number): {
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
  } {
    const w = Math.max(16, Math.min(1920, Math.round(width)));
    const h = Math.max(16, Math.min(1080, Math.round(height)));
    if (this.scratchCanvas.width !== w || this.scratchCanvas.height !== h) {
      this.scratchCanvas.width = w;
      this.scratchCanvas.height = h;
    }
    this.scratchCtx.setTransform(1, 0, 0, 1, 0, 0);
    this.scratchCtx.clearRect(0, 0, w, h);
    return { canvas: this.scratchCanvas, ctx: this.scratchCtx };
  }

  public async setCustomLutFile(sourceId: string, file: File): Promise<{ size: number }> {
    const text = await file.text();
    const parsed = parseCubeLut(text);
    this.customLuts.set(sourceId, parsed);
    this.activeLutKey = '';
    return { size: parsed.size };
  }

  public clearCustomLut(sourceId: string) {
    this.customLuts.delete(sourceId);
    this.activeLutKey = '';
  }

  public hasCustomLut(sourceId: string): boolean {
    return this.customLuts.has(sourceId);
  }

  public setCustomMaskFile(sourceId: string, file: File): Promise<void> {
    const prev = this.customMaskUrls.get(sourceId);
    if (prev) URL.revokeObjectURL(prev);
    const url = URL.createObjectURL(file);
    this.customMaskUrls.set(sourceId, url);
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        this.customMasks.set(sourceId, img);
        this.activeMaskKey = '';
        resolve();
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        this.customMaskUrls.delete(sourceId);
        reject(new Error('Impossible de décoder cette image de masque.'));
      };
      img.src = url;
    });
  }

  public clearCustomMask(sourceId: string) {
    this.customMasks.delete(sourceId);
    const prev = this.customMaskUrls.get(sourceId);
    if (prev) {
      URL.revokeObjectURL(prev);
      this.customMaskUrls.delete(sourceId);
    }
    this.activeMaskKey = '';
  }

  public hasCustomMask(sourceId: string): boolean {
    return this.customMasks.has(sourceId);
  }

  public clearDelayBuffer(sourceId: string) {
    this.delayBuffers.delete(sourceId);
    this.delayLastSample.delete(sourceId);
  }

  /**
   * Pushes current scratch frame into a capped ring buffer and returns the delayed canvas.
   */
  public applyDelayFrame(
    sourceId: string,
    inputCanvas: HTMLCanvasElement,
    delayMs: number,
    nowMs: number
  ): HTMLCanvasElement {
    const clampedDelay = Math.max(0, Math.min(MAX_DELAY_MS, delayMs));
    if (clampedDelay < 20) return inputCanvas;

    let ring = this.delayBuffers.get(sourceId);
    if (!ring) {
      ring = [];
      this.delayBuffers.set(sourceId, ring);
    }

    const last = this.delayLastSample.get(sourceId) ?? 0;
    if (nowMs - last >= DELAY_SAMPLE_INTERVAL_MS || ring.length === 0) {
      this.delayLastSample.set(sourceId, nowMs);
      const scale = Math.min(1, DELAY_MAX_WIDTH / Math.max(1, inputCanvas.width));
      const fw = Math.max(16, Math.round(inputCanvas.width * scale));
      const fh = Math.max(16, Math.round(inputCanvas.height * scale));
      const frameCanvas = document.createElement('canvas');
      frameCanvas.width = fw;
      frameCanvas.height = fh;
      const fCtx = frameCanvas.getContext('2d');
      if (fCtx) {
        fCtx.drawImage(inputCanvas, 0, 0, fw, fh);
        ring.push({ timeMs: nowMs, canvas: frameCanvas });
      }
      // Trim frames older than MAX_DELAY_MS + 400ms buffer
      const cutoff = nowMs - (MAX_DELAY_MS + 400);
      while (ring.length > 1 && ring[0].timeMs < cutoff) {
        ring.shift();
      }
      while (ring.length > 72) {
        ring.shift();
      }
    }

    const targetTime = nowMs - clampedDelay;
    let best = ring[0];
    for (let i = ring.length - 1; i >= 0; i--) {
      if (ring[i].timeMs <= targetTime) {
        best = ring[i];
        break;
      }
    }
    return best ? best.canvas : inputCanvas;
  }

  private bindLutTexture(sourceId: string, preset: LutPresetId): number {
    const gl = this.gl;
    if (preset === 'none') return 0;
    let lut: ParsedLut3D | undefined;
    let key = '';

    if (preset === 'custom') {
      lut = this.customLuts.get(sourceId);
      if (!lut) return 0;
      key = `custom:${sourceId}:${lut.size}`;
    } else {
      key = `preset:${preset}`;
      lut = this.presetLuts.get(preset);
      if (!lut) {
        lut = buildPresetLut(preset);
        this.presetLuts.set(preset, lut);
      }
    }

    if (this.activeLutKey !== key) {
      this.activeLutKey = key;
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.lutTexture);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        lut.width,
        lut.height,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        lut.data
      );
    }
    return lut.size;
  }

  private bindMaskTexture(sourceId: string) {
    const img = this.customMasks.get(sourceId);
    if (!img) return;
    const key = `custom:${sourceId}:${img.src}`;
    if (this.activeMaskKey === key) return;
    this.activeMaskKey = key;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.maskTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  }

  /**
   * Processes inputCanvas through all enabled GPU filters and returns the filtered WebGL canvas.
   */
  public applyGpuFilters(
    sourceId: string,
    inputCanvas: HTMLCanvasElement,
    filters: VideoFilterChain,
    timeSeconds: number
  ): HTMLCanvasElement {
    const gl = this.gl;
    const w = Math.max(16, inputCanvas.width);
    const h = Math.max(16, inputCanvas.height);

    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }

    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.program);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    gl.enableVertexAttribArray(this.attribPos);
    gl.vertexAttribPointer(this.attribPos, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(this.attribUv);
    gl.vertexAttribPointer(this.attribUv, 2, gl.FLOAT, false, 16, 8);

    // Upload source frame to texture unit 0
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sourceTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, inputCanvas);
    gl.uniform1i(this.locs.uTexture, 0);

    // Bind LUT atlas to unit 1
    const lutSize = filters.lut.enabled ? this.bindLutTexture(sourceId, filters.lut.preset) : 0;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.lutTexture);
    gl.uniform1i(this.locs.uLutTex, 1);

    // Bind Custom mask image to unit 2
    if (filters.mask.enabled && filters.mask.shape === 'custom') {
      this.bindMaskTexture(sourceId);
    }
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.maskTexture);
    gl.uniform1i(this.locs.uMaskTex, 2);

    gl.uniform2f(this.locs.uTexelSize, 1 / w, 1 / h);
    gl.uniform1f(this.locs.uTime, timeSeconds);

    // Scroll
    gl.uniform1f(this.locs.uScrollEnabled, filters.scroll.enabled ? 1 : 0);
    gl.uniform2f(this.locs.uScrollSpeed, filters.scroll.speedX / 100, filters.scroll.speedY / 100);

    // Scale
    gl.uniform1f(this.locs.uScaleEnabled, filters.scale.enabled ? 1 : 0);
    gl.uniform1f(this.locs.uScaleFactor, filters.scale.factor);
    gl.uniform1f(this.locs.uPixelate, filters.scale.pixelate ? 1 : 0);

    // Crop
    gl.uniform1f(this.locs.uCropEnabled, filters.crop.enabled ? 1 : 0);
    gl.uniform4f(
      this.locs.uCropBounds,
      Math.max(0, Math.min(0.45, filters.crop.left / 100)),
      Math.max(0, Math.min(0.45, filters.crop.top / 100)),
      Math.max(0, Math.min(0.45, filters.crop.right / 100)),
      Math.max(0, Math.min(0.45, filters.crop.bottom / 100))
    );

    // Blur / Sharpen
    gl.uniform1f(this.locs.uBlurEnabled, filters.blur.enabled ? 1 : 0);
    gl.uniform1f(this.locs.uBlurRadius, filters.blur.radius);
    gl.uniform1f(this.locs.uSharpenEnabled, filters.sharpen.enabled ? 1 : 0);
    gl.uniform1f(this.locs.uSharpenStrength, filters.sharpen.strength);

    // Chroma Key
    const [cr, cg, cb] = hexToRgbNorm(filters.chromaKey.colorHex);
    gl.uniform1f(this.locs.uChromaEnabled, filters.chromaKey.enabled ? 1 : 0);
    gl.uniform3f(this.locs.uChromaColor, cr, cg, cb);
    gl.uniform1f(this.locs.uChromaSimilarity, filters.chromaKey.similarity);
    gl.uniform1f(this.locs.uChromaSmoothness, filters.chromaKey.smoothness);
    gl.uniform1f(this.locs.uChromaSpill, filters.chromaKey.spill);

    // Color Key
    const [kr, kg, kb] = hexToRgbNorm(filters.colorKey.colorHex);
    gl.uniform1f(this.locs.uColorKeyEnabled, filters.colorKey.enabled ? 1 : 0);
    gl.uniform3f(this.locs.uColorKeyColor, kr, kg, kb);
    gl.uniform1f(this.locs.uColorKeySimilarity, filters.colorKey.similarity);
    gl.uniform1f(this.locs.uColorKeySmoothness, filters.colorKey.smoothness);

    // Luma Key
    gl.uniform1f(this.locs.uLumaEnabled, filters.lumaKey.enabled ? 1 : 0);
    gl.uniform1f(this.locs.uLumaMin, filters.lumaKey.minLuma);
    gl.uniform1f(this.locs.uLumaMax, filters.lumaKey.maxLuma);
    gl.uniform1f(this.locs.uLumaSmoothness, filters.lumaKey.smoothness);

    // Color Correction
    gl.uniform1f(this.locs.uCcEnabled, filters.colorCorrection.enabled ? 1 : 0);
    gl.uniform1f(this.locs.uCcGamma, filters.colorCorrection.gamma);
    gl.uniform1f(this.locs.uCcBrightness, filters.colorCorrection.brightness);
    gl.uniform1f(this.locs.uCcContrast, filters.colorCorrection.contrast);
    gl.uniform1f(this.locs.uCcSaturation, filters.colorCorrection.saturation);
    gl.uniform1f(this.locs.uCcHueRad, (filters.colorCorrection.hue * Math.PI) / 180);
    gl.uniform1f(this.locs.uCcOpacity, filters.colorCorrection.opacity);

    // LUT
    gl.uniform1f(this.locs.uLutEnabled, lutSize >= 2 ? 1 : 0);
    gl.uniform1f(this.locs.uLutSize, lutSize);
    gl.uniform1f(this.locs.uLutIntensity, filters.lut.intensity);

    // Mask
    const maskShapeCode =
      filters.mask.shape === 'rounded'
        ? 0
        : filters.mask.shape === 'circle'
          ? 1
          : filters.mask.shape === 'vignette'
            ? 2
            : filters.mask.shape === 'gradient_bottom'
              ? 3
              : this.customMasks.has(sourceId)
                ? 4
                : 0;
    gl.uniform1f(this.locs.uMaskEnabled, filters.mask.enabled ? 1 : 0);
    gl.uniform1f(this.locs.uMaskShape, maskShapeCode);
    gl.uniform1f(this.locs.uMaskSoftness, filters.mask.softness);
    gl.uniform1f(this.locs.uMaskInvert, filters.mask.invert ? 1 : 0);
    gl.uniform1f(this.locs.uMaskRadius, filters.mask.radiusPct / 100);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return this.canvas;
  }

  public dispose() {
    for (const url of this.customMaskUrls.values()) {
      URL.revokeObjectURL(url);
    }
    this.customMaskUrls.clear();
    this.customMasks.clear();
    this.customLuts.clear();
    this.delayBuffers.clear();
    const gl = this.gl;
    gl.deleteTexture(this.sourceTexture);
    gl.deleteTexture(this.lutTexture);
    gl.deleteTexture(this.maskTexture);
    gl.deleteBuffer(this.quadBuffer);
    gl.deleteProgram(this.program);
  }
}
