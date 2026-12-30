import type { VideoFilterChain } from './videoFilters';

export type SourceType =
  | 'camera'
  | 'uvc_camera'
  | 'image'
  | 'slideshow'
  | 'video'
  | 'audio'
  | 'text'
  | 'color'
  | 'browser'
  | 'screen'
  | 'internal_audio'
  | 'network_stream'
  | 'group'
  | 'nested_scene';

export interface SourceTransform {
  /** Normalized center X (0..1 of canvas width) */
  x: number;
  /** Normalized center Y (0..1 of canvas height) */
  y: number;
  /** Normalized width (0..1+ of canvas width) */
  width: number;
  /** Normalized height (0..1+ of canvas height) */
  height: number;
  /** Rotation in degrees (-180..180) */
  rotation: number;
  /** Crop percentages (0..45 each edge) */
  cropTop: number;
  cropRight: number;
  cropBottom: number;
  cropLeft: number;
  /** Opacity (0..1) */
  opacity: number;
}

export interface StudioSource {
  id: string;
  name: string;
  type: SourceType;
  visible: boolean;
  locked: boolean;
  parentGroupId: string | null;
  transform: SourceTransform;

  // Common media/audio properties
  muted?: boolean;
  volume?: number; // 0..1
  loop?: boolean;
  playing?: boolean;
  mirror?: boolean;
  scaleMode?: 'cover' | 'contain';

  // Camera / UVC
  facing?: 'user' | 'environment';
  deviceId?: string;

  // Image / Video / Audio / Slideshow (ephemeral runtime metadata)
  fileName?: string;
  slideIntervalSec?: number;
  slideCount?: number;
  slideIndex?: number;
  needsRelink?: boolean;

  // Text
  textContent?: string;
  fontSize?: number; // relative to 720p height
  textColor?: string;
  bgColor?: string;
  bgOpacity?: number;
  fontBold?: boolean;
  textAlign?: 'left' | 'center' | 'right';
  outlineColor?: string;
  outlineWidth?: number;
  animationMode?: 'none' | 'pulse' | 'slide_in' | 'ticker' | 'credits';
  animationStartedAtMs?: number;
  timerConfig?: {
    mode: 'stopwatch' | 'countdown' | 'clock';
    running: boolean;
    startedAtMs: number;
    accumulatedMs: number;
    targetDurationMs: number;
    prefix?: string;
  };

  // Color
  colorHex?: string;

  // Browser
  browserUrl?: string;
  browserMode?: 'tab_capture' | 'html_card';
  browserTitle?: string;
  browserSubtitle?: string;

  // Network stream
  streamUrl?: string;

  // Nested scene
  targetSceneId?: string;

  // Step 5: Per-source GPU/canvas video filters
  videoFilters?: VideoFilterChain;

  // Runtime status (never persisted)
  runtimeError?: string | null;
  runtimeStatus?: string | null;
}

export interface SceneItem {
  id: string;
  name: string;
  /** Ordered bottom-to-top (last element renders on top) */
  sources: StudioSource[];
}

export interface SceneCollection {
  id: string;
  name: string;
  activeSceneId: string;
  scenes: SceneItem[];
  updatedAt: number;
}

export interface SourceCatalogEntry {
  type: SourceType;
  label: string;
  shortDesc: string;
  isAudioOnly: boolean;
  category: 'capture' | 'media' | 'graphique' | 'reseau' | 'structure';
  webSupportNote?: string;
}

export const SOURCE_CATALOG: SourceCatalogEntry[] = [
  {
    type: 'camera',
    label: 'Caméra',
    shortDesc: 'Caméra avant ou arrière intégrée',
    isAudioOnly: false,
    category: 'capture',
  },
  {
    type: 'uvc_camera',
    label: 'Caméra USB (UVC)',
    shortDesc: 'Webcam ou carte d’acquisition USB externe',
    isAudioOnly: false,
    category: 'capture',
    webSupportNote:
      'Détectée via USB/périphériques vidéo. Sur Android natif : API USB Host + libuvc open source.',
  },
  {
    type: 'screen',
    label: 'Capture d’écran',
    shortDesc: 'Écran, fenêtre ou onglet en direct',
    isAudioOnly: false,
    category: 'capture',
    webSupportNote:
      'Via getDisplayMedia dans le navigateur. Sur Android natif : MediaProjection + VirtualDisplay.',
  },
  {
    type: 'image',
    label: 'Image',
    shortDesc: 'Fichier PNG, JPG, WebP, GIF ou SVG local',
    isAudioOnly: false,
    category: 'media',
  },
  {
    type: 'slideshow',
    label: 'Diaporama',
    shortDesc: 'Suite d’images locales avec défilement auto',
    isAudioOnly: false,
    category: 'media',
  },
  {
    type: 'video',
    label: 'Vidéo',
    shortDesc: 'Fichier MP4, WebM ou MOV avec audio',
    isAudioOnly: false,
    category: 'media',
  },
  {
    type: 'audio',
    label: 'Audio',
    shortDesc: 'Fichier audio local (MP3, WAV, OGG, M4A)',
    isAudioOnly: true,
    category: 'media',
  },
  {
    type: 'internal_audio',
    label: 'Son interne',
    shortDesc: 'Audio d’un onglet ou de l’écran partagé',
    isAudioOnly: true,
    category: 'capture',
    webSupportNote:
      'Dans le navigateur : capture via partage d’onglet avec audio. Sur Android natif : AudioPlaybackCapture (Android 10+, hors apps DRM).',
  },
  {
    type: 'text',
    label: 'Texte',
    shortDesc: 'Titre, bandeau ou légende personnalisable',
    isAudioOnly: false,
    category: 'graphique',
  },
  {
    type: 'color',
    label: 'Couleur',
    shortDesc: 'Aplat uni avec opacité réglable',
    isAudioOnly: false,
    category: 'graphique',
  },
  {
    type: 'browser',
    label: 'Navigateur web',
    shortDesc: 'Capture d’onglet web ou bandeau HTML local',
    isAudioOnly: false,
    category: 'reseau',
    webSupportNote:
      'Les sites externes bloquent l’enregistrement direct dans un canvas (CORS / X-Frame-Options). Choisissez la capture d’onglet réelle ou un bandeau HTML local ; sur Android natif, WebView fonctionne pleinement.',
  },
  {
    type: 'network_stream',
    label: 'Flux réseau',
    shortDesc: 'Flux HLS (.m3u8) ou vidéo HTTP directe',
    isAudioOnly: false,
    category: 'reseau',
    webSupportNote:
      'Support natif HTTP MP4/WebM et HLS (.m3u8 via hls.js open source). RTSP/RTMP ne sont pas décodés par les navigateurs : utilisez ExoPlayer/Media3 sur Android natif.',
  },
  {
    type: 'group',
    label: 'Groupe',
    shortDesc: 'Regrouper et transformer plusieurs sources',
    isAudioOnly: false,
    category: 'structure',
  },
  {
    type: 'nested_scene',
    label: 'Scène imbriquée',
    shortDesc: 'Insérer une autre scène en temps réel',
    isAudioOnly: false,
    category: 'structure',
  },
];

export const SOURCE_CATEGORY_LABELS: Record<SourceCatalogEntry['category'], string> = {
  capture: 'Capture matérielle et système',
  media: 'Médias locaux',
  graphique: 'Éléments graphiques',
  reseau: 'Web et flux réseau',
  structure: 'Organisation',
};

export function generateId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createDefaultTransform(type: SourceType): SourceTransform {
  switch (type) {
    case 'text':
      return {
        x: 0.5,
        y: 0.84,
        width: 0.62,
        height: 0.14,
        rotation: 0,
        cropTop: 0,
        cropRight: 0,
        cropBottom: 0,
        cropLeft: 0,
        opacity: 1,
      };
    case 'color':
      return {
        x: 0.5,
        y: 0.5,
        width: 0.5,
        height: 0.5,
        rotation: 0,
        cropTop: 0,
        cropRight: 0,
        cropBottom: 0,
        cropLeft: 0,
        opacity: 1,
      };
    case 'image':
    case 'slideshow':
      return {
        x: 0.5,
        y: 0.5,
        width: 0.55,
        height: 0.55,
        rotation: 0,
        cropTop: 0,
        cropRight: 0,
        cropBottom: 0,
        cropLeft: 0,
        opacity: 1,
      };
    case 'uvc_camera':
    case 'browser':
    case 'network_stream':
      return {
        x: 0.5,
        y: 0.5,
        width: 0.72,
        height: 0.72,
        rotation: 0,
        cropTop: 0,
        cropRight: 0,
        cropBottom: 0,
        cropLeft: 0,
        opacity: 1,
      };
    case 'group':
      return {
        x: 0.5,
        y: 0.5,
        width: 1,
        height: 1,
        rotation: 0,
        cropTop: 0,
        cropRight: 0,
        cropBottom: 0,
        cropLeft: 0,
        opacity: 1,
      };
    default:
      return {
        x: 0.5,
        y: 0.5,
        width: 1,
        height: 1,
        rotation: 0,
        cropTop: 0,
        cropRight: 0,
        cropBottom: 0,
        cropLeft: 0,
        opacity: 1,
      };
  }
}

export function createSource(
  type: SourceType,
  overrides?: Partial<StudioSource>
): StudioSource {
  const entry = SOURCE_CATALOG.find((e) => e.type === type);
  const base: StudioSource = {
    id: generateId('src'),
    name: entry?.label ?? type,
    type,
    visible: true,
    locked: false,
    parentGroupId: null,
    transform: createDefaultTransform(type),
    muted: false,
    volume: 1,
    loop: true,
    playing: true,
    scaleMode: 'contain',
    runtimeError: null,
    runtimeStatus: null,
  };

  if (type === 'camera') {
    base.facing = 'user';
    base.mirror = true;
    base.scaleMode = 'cover';
  } else if (type === 'uvc_camera') {
    base.mirror = false;
    base.scaleMode = 'cover';
  } else if (type === 'text') {
    base.textContent = 'Titre en direct';
    base.fontSize = 44;
    base.textColor = '#f8fafc';
    base.bgColor = '#0e1014';
    base.bgOpacity = 0.72;
    base.fontBold = true;
    base.textAlign = 'center';
    base.outlineColor = '#000000';
    base.outlineWidth = 0;
  } else if (type === 'color') {
    base.colorHex = '#1d4ed8';
  } else if (type === 'slideshow') {
    base.slideIntervalSec = 4;
    base.slideCount = 0;
    base.slideIndex = 0;
  } else if (type === 'browser') {
    base.browserMode = 'html_card';
    base.browserUrl = '';
    base.browserTitle = 'Studio Mobile';
    base.browserSubtitle = 'Bandeau HTML local · sans restriction CORS';
    base.bgColor = '#151921';
    base.textColor = '#f8fafc';
  } else if (type === 'network_stream') {
    base.streamUrl = '';
    base.scaleMode = 'contain';
  } else if (type === 'screen' || type === 'nested_scene') {
    base.scaleMode = 'contain';
  }

  return { ...base, ...overrides };
}

export function createDefaultCollection(): SceneCollection {
  const mainSceneId = generateId('scn');
  const pauseSceneId = generateId('scn');

  return {
    id: generateId('col'),
    name: 'Collection principale',
    activeSceneId: mainSceneId,
    updatedAt: Date.now(),
    scenes: [
      {
        id: mainSceneId,
        name: 'Scène principale',
        sources: [
          createSource('color', {
            name: 'Fond studio',
            colorHex: '#111622',
            transform: {
              x: 0.5,
              y: 0.5,
              width: 1,
              height: 1,
              rotation: 0,
              cropTop: 0,
              cropRight: 0,
              cropBottom: 0,
              cropLeft: 0,
              opacity: 1,
            },
          }),
          createSource('camera', {
            name: 'Caméra avant',
            facing: 'user',
            mirror: true,
            scaleMode: 'cover',
          }),
          createSource('text', {
            name: 'Bandeau titre',
            textContent: 'Studio Mobile — En direct',
            fontSize: 34,
            textColor: '#f8fafc',
            bgColor: '#0e1014',
            bgOpacity: 0.72,
            transform: {
              x: 0.5,
              y: 0.88,
              width: 0.56,
              height: 0.11,
              rotation: 0,
              cropTop: 0,
              cropRight: 0,
              cropBottom: 0,
              cropLeft: 0,
              opacity: 1,
            },
          }),
        ],
      },
      {
        id: pauseSceneId,
        name: 'Pause',
        sources: [
          createSource('color', {
            name: 'Fond pause',
            colorHex: '#141923',
            transform: {
              x: 0.5,
              y: 0.5,
              width: 1,
              height: 1,
              rotation: 0,
              cropTop: 0,
              cropRight: 0,
              cropBottom: 0,
              cropLeft: 0,
              opacity: 1,
            },
          }),
          createSource('text', {
            name: 'Message pause',
            textContent: 'Reprise dans un instant',
            fontSize: 52,
            textColor: '#e8edf5',
            bgColor: '#0e1014',
            bgOpacity: 0,
            transform: {
              x: 0.5,
              y: 0.5,
              width: 0.78,
              height: 0.18,
              rotation: 0,
              cropTop: 0,
              cropRight: 0,
              cropBottom: 0,
              cropLeft: 0,
              opacity: 1,
            },
          }),
        ],
      },
    ],
  };
}

export type AlignmentPreset =
  | 'left'
  | 'centerX'
  | 'right'
  | 'top'
  | 'centerY'
  | 'bottom'
  | 'fit'
  | 'fill'
  | 'reset';

export function alignTransform(
  t: SourceTransform,
  preset: AlignmentPreset
): SourceTransform {
  const halfW = t.width / 2;
  const halfH = t.height / 2;
  switch (preset) {
    case 'left':
      return { ...t, x: halfW };
    case 'centerX':
      return { ...t, x: 0.5 };
    case 'right':
      return { ...t, x: 1 - halfW };
    case 'top':
      return { ...t, y: halfH };
    case 'centerY':
      return { ...t, y: 0.5 };
    case 'bottom':
      return { ...t, y: 1 - halfH };
    case 'fit':
      return { ...t, x: 0.5, y: 0.5, width: 0.85, height: 0.85, rotation: 0 };
    case 'fill':
      return {
        ...t,
        x: 0.5,
        y: 0.5,
        width: 1,
        height: 1,
        rotation: 0,
        cropTop: 0,
        cropRight: 0,
        cropBottom: 0,
        cropLeft: 0,
      };
    case 'reset':
      return {
        x: 0.5,
        y: 0.5,
        width: 0.6,
        height: 0.6,
        rotation: 0,
        cropTop: 0,
        cropRight: 0,
        cropBottom: 0,
        cropLeft: 0,
        opacity: 1,
      };
  }
}

export function getSourceTypeLabel(type: SourceType): string {
  return SOURCE_CATALOG.find((e) => e.type === type)?.label ?? type;
}

export function isAudioOnlySource(type: SourceType): boolean {
  return SOURCE_CATALOG.find((e) => e.type === type)?.isAudioOnly ?? false;
}
