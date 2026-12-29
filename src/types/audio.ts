import type { AudioMetrics } from './studio';

export type MonitorMode = 'off' | 'monitor_only' | 'monitor_and_output';

export interface GainFilterConfig {
  enabled: boolean;
  db: number; // -30..+24
}

export interface NoiseSuppressionConfig {
  enabled: boolean;
  highPassHz: number; // 40..250
  lowPassHz: number; // 4000..18000
}

export interface NoiseGateConfig {
  enabled: boolean;
  thresholdDb: number; // -60..-10
  attenuationDb: number; // -60..-6
}

export interface ExpanderConfig {
  enabled: boolean;
  thresholdDb: number; // -60..-10
  ratio: number; // 1.2..6
}

export interface CompressorConfig {
  enabled: boolean;
  thresholdDb: number; // -50..0
  ratio: number; // 1..20
  attackMs: number; // 1..100
  releaseMs: number; // 20..500
}

export interface LimiterConfig {
  enabled: boolean;
  thresholdDb: number; // -12..0
  releaseMs: number; // 20..250
}

export interface EqualizerConfig {
  enabled: boolean;
  lowDb: number; // -12..+12 (120 Hz shelf)
  midDb: number; // -12..+12 (1000 Hz peaking)
  highDb: number; // -12..+12 (6000 Hz shelf)
}

export interface PolarityConfig {
  inverted: boolean;
}

export interface AudioFilterChain {
  gain: GainFilterConfig;
  noiseSuppression: NoiseSuppressionConfig;
  noiseGate: NoiseGateConfig;
  expander: ExpanderConfig;
  compressor: CompressorConfig;
  limiter: LimiterConfig;
  eq: EqualizerConfig;
  polarity: PolarityConfig;
}

export interface AudioTrackSettings {
  id: string;
  label: string;
  volume: number; // 0..2 linear
  muted: boolean;
  monitorMode: MonitorMode;
  syncOffsetMs: number; // 0..2000 ms (positive delay)
  filters: AudioFilterChain;
}

export interface MixerTrackInfo {
  id: string;
  label: string;
  kind: 'mic' | 'tone' | 'source';
  active: boolean;
  settings: AudioTrackSettings;
  metrics: AudioMetrics;
  gateClosed: boolean;
}

export const DEFAULT_AUDIO_FILTERS: AudioFilterChain = {
  gain: { enabled: false, db: 0 },
  noiseSuppression: { enabled: false, highPassHz: 85, lowPassHz: 12000 },
  noiseGate: { enabled: false, thresholdDb: -42, attenuationDb: -40 },
  expander: { enabled: false, thresholdDb: -36, ratio: 2.5 },
  compressor: { enabled: false, thresholdDb: -18, ratio: 4, attackMs: 10, releaseMs: 120 },
  limiter: { enabled: false, thresholdDb: -1, releaseMs: 60 },
  eq: { enabled: false, lowDb: 0, midDb: 0, highDb: 0 },
  polarity: { inverted: false },
};

export function createDefaultTrackSettings(
  id: string,
  label: string
): AudioTrackSettings {
  return {
    id,
    label,
    volume: 1,
    muted: false,
    monitorMode: 'off',
    syncOffsetMs: 0,
    filters: {
      gain: { ...DEFAULT_AUDIO_FILTERS.gain },
      noiseSuppression: { ...DEFAULT_AUDIO_FILTERS.noiseSuppression },
      noiseGate: { ...DEFAULT_AUDIO_FILTERS.noiseGate },
      expander: { ...DEFAULT_AUDIO_FILTERS.expander },
      compressor: { ...DEFAULT_AUDIO_FILTERS.compressor },
      limiter: { ...DEFAULT_AUDIO_FILTERS.limiter },
      eq: { ...DEFAULT_AUDIO_FILTERS.eq },
      polarity: { ...DEFAULT_AUDIO_FILTERS.polarity },
    },
  };
}

export function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

export const MONITOR_MODE_LABELS: Record<MonitorMode, string> = {
  off: 'Sortie uniquement',
  monitor_only: 'Écoute seule',
  monitor_and_output: 'Écoute et sortie',
};
