export type CameraTally = 'idle' | 'preview' | 'program';

export type CameraConnectionState =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'failed';

export type RemoteCameraCommand = 'flip' | 'toggle_mute' | 'disconnect';

export interface RemoteCameraStats {
  width: number;
  height: number;
  fps: number;
  bitrateKbps: number;
  rttMs: number | null;
}

export interface RemoteCameraInfo {
  id: string;
  label: string;
  facing: 'environment' | 'user';
  audioMuted: boolean;
  tally: CameraTally;
  connectedAtMs: number;
}

export interface RemoteCameraLive extends RemoteCameraInfo {
  stream: MediaStream | null;
  connectionState: CameraConnectionState;
  stats: RemoteCameraStats;
  error: string | null;
}

export type MulticamServerMessage =
  | { type: 'room:joined'; roomId: string; role: 'director' | 'camera'; clientId: string; cameras: RemoteCameraInfo[] }
  | { type: 'camera:joined'; camera: RemoteCameraInfo }
  | { type: 'camera:updated'; camera: RemoteCameraInfo }
  | { type: 'camera:left'; cameraId: string }
  | { type: 'director:status'; connected: boolean }
  | { type: 'signal:offer'; fromId: string; sdp: RTCSessionDescriptionInit }
  | { type: 'signal:answer'; fromId: string; sdp: RTCSessionDescriptionInit }
  | { type: 'signal:ice'; fromId: string; candidate: RTCIceCandidateInit }
  | { type: 'tally:update'; tally: CameraTally }
  | { type: 'camera:control'; command: RemoteCameraCommand }
  | { type: 'error'; message: string };

export type MulticamClientMessage =
  | { type: 'camera:update'; label?: string; facing?: 'environment' | 'user'; audioMuted?: boolean }
  | { type: 'signal:offer'; targetId?: string; sdp: RTCSessionDescriptionInit }
  | { type: 'signal:answer'; targetId: string; sdp: RTCSessionDescriptionInit }
  | { type: 'signal:ice'; targetId?: string; candidate: RTCIceCandidateInit }
  | { type: 'tally:update'; cameraId: string; tally: CameraTally }
  | { type: 'camera:control'; cameraId: string; command: RemoteCameraCommand };

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `SM-${suffix}`;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);
}
