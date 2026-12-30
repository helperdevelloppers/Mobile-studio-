import type { StudioPluginModule } from '../core/types';
import { AudioFXPlugin } from './AudioFX';
import { TransitionsFXPlugin } from './TransitionsFX';
import { GraphicsStudioPlugin } from './GraphicsStudio';
import { MulticamProPlugin } from './MulticamPro';
import { ReplayStudioPlugin } from './ReplayStudio';
import { VideoFiltersPlugin } from './VideoFilters';
import { StreamIntegrationsPlugin } from './StreamIntegrations';
import { CameraControlProPlugin } from './CameraControlPro';
import { ChromaKeyProPlugin } from './ChromaKeyPro';
import { RecordingProPlugin } from './RecordingPro';
import { SubtitlesProPlugin } from './SubtitlesPro';
import { NetworkVideoProPlugin } from './NetworkVideoPro';
import { StreamDeckProPlugin } from './StreamDeckPro';

export const BUILTIN_PLUGINS: StudioPluginModule[] = [
  AudioFXPlugin,
  TransitionsFXPlugin,
  GraphicsStudioPlugin,
  MulticamProPlugin,
  ReplayStudioPlugin,
  VideoFiltersPlugin,
  StreamIntegrationsPlugin,
  CameraControlProPlugin,
  ChromaKeyProPlugin,
  RecordingProPlugin,
  SubtitlesProPlugin,
  NetworkVideoProPlugin,
  StreamDeckProPlugin,
];
