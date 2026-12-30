export type StudioMode = 'simple' | 'studio' | 'multiview';

export type TransitionType =
  | 'cut'
  | 'fade'
  | 'dissolve'
  | 'dip_color'
  | 'slide'
  | 'push'
  | 'wipe'
  | 'zoom'
  | 'luma_wipe'
  | 'stinger';

export type TransitionDirection = 'left' | 'right' | 'up' | 'down';

export type LumaMaskPreset = 'linear' | 'radial' | 'iris' | 'blinds' | 'custom';

export interface TransitionConfig {
  type: TransitionType;
  durationMs: number;
  dipColorHex: string;
  direction: TransitionDirection;
  lumaPreset: LumaMaskPreset;
  lumaSoftness: number; // 0.02..0.4
  lumaInverted: boolean;
  lumaMaskFileName?: string;
  /** Cut point percentage (0..100) for Stinger transitions */
  stingerCutPointPct: number;
  stingerColorHex: string;
  stingerFileName?: string;
  swapPreviewAfterTransition: boolean;
}

export interface TransitionCatalogItem {
  type: TransitionType;
  label: string;
  supportsTBar: boolean;
  note?: string;
}

export const TRANSITION_CATALOG: TransitionCatalogItem[] = [
  { type: 'cut', label: 'Cut', supportsTBar: false },
  { type: 'fade', label: 'Fondu / Crossfade', supportsTBar: true },
  { type: 'dissolve', label: 'Dissolve', supportsTBar: true },
  { type: 'dip_color', label: 'Fondu couleur', supportsTBar: true },
  { type: 'slide', label: 'Glissement', supportsTBar: true },
  { type: 'push', label: 'Push', supportsTBar: true },
  { type: 'wipe', label: 'Balayage', supportsTBar: true },
  { type: 'zoom', label: 'Zoom', supportsTBar: true },
  { type: 'luma_wipe', label: 'Luma Wipe', supportsTBar: true },
  {
    type: 'stinger',
    label: 'Stinger',
    supportsTBar: false,
    note: 'Utilise votre vidéo stinger locale (WebM/MP4) ou le volet graphique intégré.',
  },
];

export const LUMA_PRESETS: { id: LumaMaskPreset; label: string }[] = [
  { id: 'linear', label: 'Dégradé horizontal' },
  { id: 'radial', label: 'Radial' },
  { id: 'iris', label: 'Diaphragme (iris)' },
  { id: 'blinds', label: 'Stores vénitiens' },
  { id: 'custom', label: 'Masque image local' },
];

export const DIRECTION_OPTIONS: { id: TransitionDirection; label: string }[] = [
  { id: 'left', label: 'Gauche' },
  { id: 'right', label: 'Droite' },
  { id: 'up', label: 'Haut' },
  { id: 'down', label: 'Bas' },
];

export const DEFAULT_TRANSITION_CONFIG: TransitionConfig = {
  type: 'fade',
  durationMs: 450,
  dipColorHex: '#000000',
  direction: 'left',
  lumaPreset: 'radial',
  lumaSoftness: 0.12,
  lumaInverted: false,
  stingerCutPointPct: 50,
  stingerColorHex: '#3b82f6',
  swapPreviewAfterTransition: true,
};

export interface ActiveTransitionState {
  fromSceneId: string;
  toSceneId: string;
  config: TransitionConfig;
  progress: number; // 0..1
  manual: boolean;
  startTimeMs: number;
  stingerCutApplied?: boolean;
}
