export type CameraFacing = 'user' | 'environment';
export type VideoOrientation = 'landscape' | 'portrait';
export type ScaleMode = 'cover' | 'contain';
export type SourceMode = 'camera' | 'testcard';
export type ResolutionPreset = '360p' | '720p' | '1080p';
export type FrameRatePreset = 24 | 30 | 60;
export type BitratePreset = 2500000 | 4500000 | 8000000;
export type AppTab = 'studio' | 'multicam' | 'mixer' | 'stream' | 'recordings' | 'android' | 'plugins';

export interface ResolutionSpec {
  id: ResolutionPreset;
  label: string;
  longEdge: number;
  shortEdge: number;
}

export const RESOLUTION_PRESETS: ResolutionSpec[] = [
  { id: '360p', label: '640 × 360', longEdge: 640, shortEdge: 360 },
  { id: '720p', label: '1280 × 720 (HD)', longEdge: 1280, shortEdge: 720 },
  { id: '1080p', label: '1920 × 1080 (Full HD)', longEdge: 1920, shortEdge: 1080 },
];

export const BITRATE_PRESETS: { value: BitratePreset; label: string }[] = [
  { value: 2500000, label: '2,5 Mbps' },
  { value: 4500000, label: '4,5 Mbps' },
  { value: 8000000, label: '8 Mbps' },
];

export interface CodecOption {
  mimeType: string;
  extension: 'mp4' | 'webm';
  label: string;
  shortLabel: string;
  isMp4: boolean;
}

export interface AudioMetrics {
  rmsDb: number;
  peakDb: number;
  peakHoldDb: number;
  clipping: boolean;
  levelNormalized: number;
  peakNormalized: number;
  peakHoldNormalized: number;
}

export type AssetStorageState = 'local' | 'synced' | 'cloud_only';

export interface RecordedAsset {
  id: string;
  kind: 'video' | 'image';
  filename: string;
  url: string;
  blob: Blob | null;
  sizeBytes: number;
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  mimeType: string;
  formatLabel: string;
  createdAt: Date;
  thumbnailUrl: string | null;
  notes?: string;
  storageState?: AssetStorageState;
}

export interface StudioDeviceList {
  videoInputs: MediaDeviceInfo[];
  audioInputs: MediaDeviceInfo[];
  audioOutputs: MediaDeviceInfo[];
}

export interface AndroidSourceFile {
  path: string;
  name: string;
  language: 'kotlin' | 'gradle' | 'xml' | 'markdown' | 'yaml' | 'properties';
  summary: string;
  content: string;
}

export function getOutputDimensions(
  preset: ResolutionPreset,
  orientation: VideoOrientation
): { width: number; height: number } {
  const spec = RESOLUTION_PRESETS.find((r) => r.id === preset) ?? RESOLUTION_PRESETS[1];
  return orientation === 'landscape'
    ? { width: spec.longEdge, height: spec.shortEdge }
    : { width: spec.shortEdge, height: spec.longEdge };
}
