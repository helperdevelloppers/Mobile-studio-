import type { CodecOption } from '../types/studio';

const CANDIDATE_CODECS: CodecOption[] = [
  {
    mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    extension: 'mp4',
    label: 'MP4 (H.264 / AAC)',
    shortLabel: 'MP4 H.264',
    isMp4: true,
  },
  {
    mimeType: 'video/mp4;codecs=avc1.4d002a,mp4a.40.2',
    extension: 'mp4',
    label: 'MP4 (H.264 High / AAC)',
    shortLabel: 'MP4 H.264',
    isMp4: true,
  },
  {
    mimeType: 'video/mp4;codecs=avc1,mp4a.40.2',
    extension: 'mp4',
    label: 'MP4 (H.264 / AAC)',
    shortLabel: 'MP4 H.264',
    isMp4: true,
  },
  {
    mimeType: 'video/mp4',
    extension: 'mp4',
    label: 'MP4 (codec navigateur)',
    shortLabel: 'MP4',
    isMp4: true,
  },
  {
    mimeType: 'video/webm;codecs=h264,opus',
    extension: 'webm',
    label: 'WebM (H.264 / Opus)',
    shortLabel: 'WebM H.264',
    isMp4: false,
  },
  {
    mimeType: 'video/webm;codecs=vp9,opus',
    extension: 'webm',
    label: 'WebM (VP9 / Opus)',
    shortLabel: 'WebM VP9',
    isMp4: false,
  },
  {
    mimeType: 'video/webm;codecs=vp8,opus',
    extension: 'webm',
    label: 'WebM (VP8 / Opus)',
    shortLabel: 'WebM VP8',
    isMp4: false,
  },
  {
    mimeType: 'video/webm',
    extension: 'webm',
    label: 'WebM (codec navigateur)',
    shortLabel: 'WebM',
    isMp4: false,
  },
];

export function detectSupportedCodecs(): CodecOption[] {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return [];
  }
  const supported = CANDIDATE_CODECS.filter((candidate) => {
    try {
      return MediaRecorder.isTypeSupported(candidate.mimeType);
    } catch {
      return false;
    }
  });

  // Deduplicate by short label + extension keeping the most specific profile first
  const seen = new Set<string>();
  return supported.filter((item) => {
    const key = `${item.extension}:${item.label}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function getPreferredCodec(): CodecOption | null {
  const list = detectSupportedCodecs();
  return list[0] ?? null;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2).replace('.', ',')} Mo`;
}

export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

export function buildRecordingFilename(extension: 'mp4' | 'webm' | 'png'): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  return `studio-mobile-${stamp}.${extension}`;
}
