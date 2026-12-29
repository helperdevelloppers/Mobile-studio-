export type LutPresetId = 'none' | 'cinema' | 'bw' | 'warm' | 'cool' | 'vintage' | 'custom';

export type MaskShapeId = 'rounded' | 'circle' | 'vignette' | 'gradient_bottom' | 'custom';

export type BlendModeId = 'normal' | 'multiply' | 'screen' | 'overlay' | 'add' | 'difference';

export interface VideoFilterChain {
  chromaKey: {
    enabled: boolean;
    colorHex: string;
    similarity: number; // 0.01..0.8
    smoothness: number; // 0.01..0.4
    spill: number; // 0..1
  };
  colorKey: {
    enabled: boolean;
    colorHex: string;
    similarity: number; // 0.01..0.8
    smoothness: number; // 0.01..0.4
  };
  lumaKey: {
    enabled: boolean;
    minLuma: number; // 0..1
    maxLuma: number; // 0..1
    smoothness: number; // 0.01..0.3
  };
  colorCorrection: {
    enabled: boolean;
    gamma: number; // 0.2..2.5
    brightness: number; // -0.5..0.5
    contrast: number; // 0.2..2.5
    saturation: number; // 0..2.5
    hue: number; // -180..180 deg
    opacity: number; // 0..1
  };
  lut: {
    enabled: boolean;
    preset: LutPresetId;
    intensity: number; // 0..1
    fileName?: string;
  };
  mask: {
    enabled: boolean;
    shape: MaskShapeId;
    softness: number; // 0.01..0.4
    invert: boolean;
    radiusPct: number; // 0..50
    fileName?: string;
  };
  blend: {
    enabled: boolean;
    mode: BlendModeId;
    opacity: number; // 0..1
  };
  blur: {
    enabled: boolean;
    radius: number; // 0..10 px
  };
  sharpen: {
    enabled: boolean;
    strength: number; // 0..2
  };
  crop: {
    enabled: boolean;
    top: number; // 0..45 %
    right: number; // 0..45 %
    bottom: number; // 0..45 %
    left: number; // 0..45 %
  };
  scale: {
    enabled: boolean;
    factor: number; // 0.25..2.0
    pixelate: boolean;
  };
  scroll: {
    enabled: boolean;
    speedX: number; // -100..100 %/s
    speedY: number; // -100..100 %/s
  };
  delay: {
    enabled: boolean;
    delayMs: number; // 0..3000 ms
  };
}

export type VideoFilterKey = keyof VideoFilterChain;

export interface VideoFilterMeta {
  key: VideoFilterKey;
  label: string;
  shortDesc: string;
}

export const VIDEO_FILTER_CATALOG: VideoFilterMeta[] = [
  { key: 'chromaKey', label: 'Chroma key', shortDesc: 'Incrustation fond vert / bleu (YCbCr + anti-spill)' },
  { key: 'colorKey', label: 'Color key', shortDesc: 'Suppression d’une couleur RGB précise' },
  { key: 'lumaKey', label: 'Luma key', shortDesc: 'Découpe par plage de luminance' },
  { key: 'colorCorrection', label: 'Correction des couleurs', shortDesc: 'Gamma, luminosité, contraste, saturation, teinte' },
  { key: 'lut', label: 'LUT (3D)', shortDesc: 'Étalonnage prédéfini ou fichier .cube importé' },
  { key: 'mask', label: 'Masque', shortDesc: 'Forme alpha géométrique ou image masque' },
  { key: 'blend', label: 'Fusion', shortDesc: 'Mode de mélange avec les couches inférieures' },
  { key: 'blur', label: 'Flou', shortDesc: 'Flou gaussien GPU réglable' },
  { key: 'sharpen', label: 'Netteté', shortDesc: 'Accentuation des contours (unsharp mask)' },
  { key: 'crop', label: 'Recadrage', shortDesc: 'Rognage indépendant en shader' },
  { key: 'scale', label: 'Mise à l’échelle', shortDesc: 'Zoom interne et pixellisation optionnelle' },
  { key: 'scroll', label: 'Défilement', shortDesc: 'Translation UV continue en boucle' },
  { key: 'delay', label: 'Délai vidéo', shortDesc: 'Retard image en mémoire (max 3 000 ms)' },
];

export const LUT_PRESETS: { id: LutPresetId; label: string }[] = [
  { id: 'none', label: 'Neutre' },
  { id: 'cinema', label: 'Cinéma (Teal / Orange)' },
  { id: 'bw', label: 'Noir & Blanc contrasté' },
  { id: 'warm', label: 'Chaud / Sépia doux' },
  { id: 'cool', label: 'Froid / Bleu nuit' },
  { id: 'vintage', label: 'Argentique vintage' },
  { id: 'custom', label: 'Fichier .cube' },
];

export const MASK_SHAPES: { id: MaskShapeId; label: string }[] = [
  { id: 'rounded', label: 'Rectangle arrondi' },
  { id: 'circle', label: 'Cercle / Ellipse' },
  { id: 'vignette', label: 'Vignettage doux' },
  { id: 'gradient_bottom', label: 'Fondu en bas' },
  { id: 'custom', label: 'Image personnalisée' },
];

export const BLEND_MODES: {
  id: BlendModeId;
  label: string;
  canvasOp: GlobalCompositeOperation;
}[] = [
  { id: 'normal', label: 'Normal', canvasOp: 'source-over' },
  { id: 'multiply', label: 'Produit', canvasOp: 'multiply' },
  { id: 'screen', label: 'Écran', canvasOp: 'screen' },
  { id: 'overlay', label: 'Superposition', canvasOp: 'overlay' },
  { id: 'add', label: 'Addition', canvasOp: 'lighter' },
  { id: 'difference', label: 'Différence', canvasOp: 'difference' },
];

export const CHROMA_COLOR_PRESETS: { label: string; hex: string }[] = [
  { label: 'Vert', hex: '#00b140' },
  { label: 'Bleu', hex: '#0047bb' },
  { label: 'Magenta', hex: '#ff00ff' },
];

export function createDefaultVideoFilters(): VideoFilterChain {
  return {
    chromaKey: {
      enabled: false,
      colorHex: '#00b140',
      similarity: 0.24,
      smoothness: 0.08,
      spill: 0.35,
    },
    colorKey: {
      enabled: false,
      colorHex: '#00ff00',
      similarity: 0.2,
      smoothness: 0.08,
    },
    lumaKey: {
      enabled: false,
      minLuma: 0.15,
      maxLuma: 1.0,
      smoothness: 0.06,
    },
    colorCorrection: {
      enabled: false,
      gamma: 1.0,
      brightness: 0,
      contrast: 1.0,
      saturation: 1.0,
      hue: 0,
      opacity: 1.0,
    },
    lut: {
      enabled: false,
      preset: 'cinema',
      intensity: 0.85,
    },
    mask: {
      enabled: false,
      shape: 'rounded',
      softness: 0.03,
      invert: false,
      radiusPct: 16,
    },
    blend: {
      enabled: false,
      mode: 'normal',
      opacity: 1.0,
    },
    blur: {
      enabled: false,
      radius: 3.0,
    },
    sharpen: {
      enabled: false,
      strength: 0.75,
    },
    crop: {
      enabled: false,
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    },
    scale: {
      enabled: false,
      factor: 1.0,
      pixelate: false,
    },
    scroll: {
      enabled: false,
      speedX: 20,
      speedY: 0,
    },
    delay: {
      enabled: false,
      delayMs: 500,
    },
  };
}

export function getVideoFilters(filters?: VideoFilterChain): VideoFilterChain {
  if (!filters) return createDefaultVideoFilters();
  const base = createDefaultVideoFilters();
  return {
    chromaKey: { ...base.chromaKey, ...filters.chromaKey },
    colorKey: { ...base.colorKey, ...filters.colorKey },
    lumaKey: { ...base.lumaKey, ...filters.lumaKey },
    colorCorrection: { ...base.colorCorrection, ...filters.colorCorrection },
    lut: { ...base.lut, ...filters.lut },
    mask: { ...base.mask, ...filters.mask },
    blend: { ...base.blend, ...filters.blend },
    blur: { ...base.blur, ...filters.blur },
    sharpen: { ...base.sharpen, ...filters.sharpen },
    crop: { ...base.crop, ...filters.crop },
    scale: { ...base.scale, ...filters.scale },
    scroll: { ...base.scroll, ...filters.scroll },
    delay: { ...base.delay, ...filters.delay },
  };
}

export function countActiveVideoFilters(filters?: VideoFilterChain): number {
  if (!filters) return 0;
  let count = 0;
  for (const key of Object.keys(filters) as VideoFilterKey[]) {
    if (filters[key]?.enabled) count += 1;
  }
  return count;
}

export function hasActiveGpuFilters(filters?: VideoFilterChain): boolean {
  if (!filters) return false;
  return Boolean(
    filters.chromaKey?.enabled ||
      filters.colorKey?.enabled ||
      filters.lumaKey?.enabled ||
      filters.colorCorrection?.enabled ||
      (filters.lut?.enabled && filters.lut.preset !== 'none') ||
      filters.mask?.enabled ||
      filters.blur?.enabled ||
      filters.sharpen?.enabled ||
      filters.crop?.enabled ||
      filters.scale?.enabled ||
      filters.scroll?.enabled
  );
}

export function hasActiveVideoFilters(filters?: VideoFilterChain): boolean {
  return Boolean(
    hasActiveGpuFilters(filters) ||
      filters?.blend?.enabled ||
      (filters?.delay?.enabled && filters.delay.delayMs > 0)
  );
}
