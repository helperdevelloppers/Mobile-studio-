import type {
  CameraConnectionState,
  CameraTally,
  MulticamClientMessage,
  MulticamServerMessage,
  RemoteCameraCommand,
  RemoteCameraInfo,
  RemoteCameraLive,
  RemoteCameraStats,
} from '../types/multicam';

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

const EMPTY_STATS: RemoteCameraStats = {
  width: 0,
  height: 0,
  fps: 0,
  bitrateKbps: 0,
  rttMs: null,
};

function buildSignalingUrl(params: Record<string, string>): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const qs = new URLSearchParams(params).toString();
  return `${proto}//${window.location.host}/ws/multicam?${qs}`;
}

interface DirectorPeerEntry {
  pc: RTCPeerConnection;
  pendingIce: RTCIceCandidateInit[];
  prevBytesReceived: number;
  prevStatsAtMs: number;
}

export interface DirectorCallbacks {
  onStatusChange: (connected: boolean, error: string | null) => void;
  onCamerasChange: (cameras: RemoteCameraLive[]) => void;
  onCameraLeft?: (cameraId: string) => void;
}

/**
 * WebRTC Director engine running inside the main Studio Mobile device.
 * Accepts real peer-to-peer Wi-Fi video/audio streams from paired phones.
 */
export class MulticamDirectorClient {
  private roomId: string;
  private callbacks: DirectorCallbacks;
  private ws: WebSocket | null = null;
  private disposed = false;
  private reconnectTimer: number | null = null;
  private statsTimer: number | null = null;
  private cameras = new Map<string, RemoteCameraLive>();
  private peers = new Map<string, DirectorPeerEntry>();

  constructor(roomId: string, callbacks: DirectorCallbacks) {
    this.roomId = roomId;
    this.callbacks = callbacks;
  }

  public start(): void {
    this.disposed = false;
    this.connectSocket();
    if (this.statsTimer === null) {
      this.statsTimer = window.setInterval(() => {
        void this.pollStats();
      }, 2000);
    }
  }

  public stop(): void {
    this.disposed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.statsTimer !== null) {
      window.clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
    for (const camId of Array.from(this.peers.keys())) {
      this.closePeer(camId);
    }
    this.cameras.clear();
    if (this.ws) {
      try {
        this.ws.close(1000, 'Director stopped');
      } catch {
        // Ignore close errors
      }
      this.ws = null;
    }
    this.emitCameras();
  }

  public setTally(cameraId: string, tally: CameraTally): void {
    const cam = this.cameras.get(cameraId);
    if (cam) {
      cam.tally = tally;
      this.emitCameras();
    }
    this.send({ type: 'tally:update', cameraId, tally });
  }

  public sendCommand(cameraId: string, command: RemoteCameraCommand): void {
    this.send({ type: 'camera:control', cameraId, command });
  }

  private emitCameras(): void {
    this.callbacks.onCamerasChange(
      Array.from(this.cameras.values()).sort((a, b) => a.connectedAtMs - b.connectedAtMs)
    );
  }

  private send(msg: MulticamClientMessage): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(msg));
    } catch {
      // Ignore send failure during reconnect
    }
  }

  private connectSocket(): void {
    if (this.disposed) return;
    const url = buildSignalingUrl({ role: 'director', room: this.roomId });
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      if (this.disposed) return;
      this.callbacks.onStatusChange(true, null);
    };

    ws.onmessage = (event) => {
      if (this.disposed) return;
      let msg: MulticamServerMessage;
      try {
        msg = JSON.parse(String(event.data)) as MulticamServerMessage;
      } catch {
        return;
      }
      void this.handleMessage(msg);
    };

    ws.onerror = () => {
      if (this.disposed) return;
      this.callbacks.onStatusChange(
        false,
        'Connexion au serveur de signalisation impossible.'
      );
    };

    ws.onclose = () => {
      if (this.disposed) return;
      this.callbacks.onStatusChange(false, null);
      this.reconnectTimer = window.setTimeout(() => {
        this.connectSocket();
      }, 2500);
    };
  }

  private upsertCamera(info: RemoteCameraInfo): void {
    const existing = this.cameras.get(info.id);
    if (existing) {
      existing.label = info.label;
      existing.facing = info.facing;
      existing.audioMuted = info.audioMuted;
      existing.tally = info.tally;
    } else {
      this.cameras.set(info.id, {
        ...info,
        stream: null,
        connectionState: 'connecting',
        stats: { ...EMPTY_STATS },
        error: null,
      });
    }
    this.emitCameras();
  }

  private closePeer(cameraId: string): void {
    const entry = this.peers.get(cameraId);
    if (entry) {
      entry.pc.ontrack = null;
      entry.pc.onicecandidate = null;
      entry.pc.onconnectionstatechange = null;
      try {
        entry.pc.close();
      } catch {
        // Ignore close errors
      }
      this.peers.delete(cameraId);
    }
  }

  private ensurePeer(cameraId: string): DirectorPeerEntry {
    const existing = this.peers.get(cameraId);
    if (existing && existing.pc.connectionState !== 'closed') return existing;

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const entry: DirectorPeerEntry = {
      pc,
      pendingIce: [],
      prevBytesReceived: 0,
      prevStatsAtMs: Date.now(),
    };
    this.peers.set(cameraId, entry);

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.send({
          type: 'signal:ice',
          targetId: cameraId,
          candidate: e.candidate.toJSON(),
        });
      }
    };

    pc.ontrack = (e) => {
      const cam = this.cameras.get(cameraId);
      if (!cam) return;
      const incoming = e.streams[0] ?? new MediaStream([e.track]);
      cam.stream = incoming;
      cam.connectionState = 'connected';
      cam.error = null;
      this.emitCameras();
    };

    pc.onconnectionstatechange = () => {
      const cam = this.cameras.get(cameraId);
      if (!cam) return;
      const map: Record<RTCPeerConnectionState, CameraConnectionState> = {
        new: 'connecting',
        connecting: 'connecting',
        connected: 'connected',
        disconnected: 'reconnecting',
        failed: 'failed',
        closed: 'disconnected',
      };
      cam.connectionState = map[pc.connectionState] ?? 'connecting';
      if (pc.connectionState === 'failed') {
        cam.error = 'Flux WebRTC interrompu (pare-feu ou Wi-Fi instable).';
      } else if (pc.connectionState === 'connected') {
        cam.error = null;
      }
      this.emitCameras();
    };

    return entry;
  }

  private async handleMessage(msg: MulticamServerMessage): Promise<void> {
    if (msg.type === 'room:joined') {
      for (const cam of msg.cameras) {
        this.upsertCamera(cam);
      }
      return;
    }

    if (msg.type === 'camera:joined' || msg.type === 'camera:updated') {
      this.upsertCamera(msg.camera);
      return;
    }

    if (msg.type === 'camera:left') {
      this.closePeer(msg.cameraId);
      this.cameras.delete(msg.cameraId);
      this.emitCameras();
      this.callbacks.onCameraLeft?.(msg.cameraId);
      return;
    }

    if (msg.type === 'signal:offer') {
      const camId = msg.fromId;
      if (!this.cameras.has(camId)) {
        this.upsertCamera({
          id: camId,
          label: 'Caméra Wi-Fi',
          facing: 'environment',
          audioMuted: false,
          tally: 'idle',
          connectedAtMs: Date.now(),
        });
      }
      // Replace any stale peer on renegotiation / reconnect
      this.closePeer(camId);
      const entry = this.ensurePeer(camId);
      try {
        await entry.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        for (const cand of entry.pendingIce) {
          try {
            await entry.pc.addIceCandidate(new RTCIceCandidate(cand));
          } catch {
            // Ignore stale candidate
          }
        }
        entry.pendingIce = [];
        const answer = await entry.pc.createAnswer();
        await entry.pc.setLocalDescription(answer);
        this.send({
          type: 'signal:answer',
          targetId: camId,
          sdp: answer,
        });
      } catch (err) {
        const cam = this.cameras.get(camId);
        if (cam) {
          cam.error = err instanceof Error ? err.message : 'Erreur négociation WebRTC.';
          cam.connectionState = 'failed';
          this.emitCameras();
        }
      }
      return;
    }

    if (msg.type === 'signal:ice') {
      const entry = this.peers.get(msg.fromId);
      if (!entry) return;
      if (entry.pc.remoteDescription) {
        try {
          await entry.pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
        } catch {
          // Ignore incompatible candidate
        }
      } else {
        entry.pendingIce.push(msg.candidate);
      }
    }
  }

  private async pollStats(): Promise<void> {
    if (this.peers.size === 0) return;
    let changed = false;
    const now = Date.now();

    for (const [camId, entry] of this.peers.entries()) {
      const cam = this.cameras.get(camId);
      if (!cam || entry.pc.connectionState !== 'connected') continue;
      try {
        const report = await entry.pc.getStats();
        let width = cam.stats.width;
        let height = cam.stats.height;
        let fps = cam.stats.fps;
        let bytes = entry.prevBytesReceived;
        let rttMs: number | null = cam.stats.rttMs;

        report.forEach((stat) => {
          if (stat.type === 'inbound-rtp' && stat.kind === 'video') {
            if (typeof stat.frameWidth === 'number') width = stat.frameWidth;
            if (typeof stat.frameHeight === 'number') height = stat.frameHeight;
            if (typeof stat.framesPerSecond === 'number') fps = Math.round(stat.framesPerSecond);
            if (typeof stat.bytesReceived === 'number') bytes = stat.bytesReceived;
          } else if (
            stat.type === 'candidate-pair' &&
            stat.state === 'succeeded' &&
            typeof stat.currentRoundTripTime === 'number'
          ) {
            rttMs = Math.round(stat.currentRoundTripTime * 1000);
          }
        });

        const dtSec = Math.max(0.5, (now - entry.prevStatsAtMs) / 1000);
        const bitrateKbps =
          bytes >= entry.prevBytesReceived
            ? Math.round(((bytes - entry.prevBytesReceived) * 8) / dtSec / 1000)
            : 0;
        entry.prevBytesReceived = bytes;
        entry.prevStatsAtMs = now;

        cam.stats = { width, height, fps, bitrateKbps, rttMs };
        changed = true;
      } catch {
        // Ignore transient stats read error
      }
    }

    if (changed) {
      this.emitCameras();
    }
  }
}

export interface SenderCallbacks {
  onSignalStatus: (status: 'connecting' | 'connected' | 'disconnected', directorOnline: boolean) => void;
  onPeerState: (state: CameraConnectionState) => void;
  onTallyChange: (tally: CameraTally) => void;
  onRemoteCommand: (command: RemoteCameraCommand) => void;
  onStats: (stats: RemoteCameraStats) => void;
  onError: (message: string | null) => void;
}

/**
 * WebRTC Camera Sender engine running on the secondary Wi-Fi phone.
 * Captures the local camera/mic and streams directly to the Studio Mobile Director.
 */
export class MulticamCameraSender {
  private roomId: string;
  private label: string;
  private facing: 'environment' | 'user';
  private callbacks: SenderCallbacks;
  private ws: WebSocket | null = null;
  private pc: RTCPeerConnection | null = null;
  private stream: MediaStream | null = null;
  private pendingIce: RTCIceCandidateInit[] = [];
  private disposed = false;
  private directorOnline = false;
  private reconnectTimer: number | null = null;
  private statsTimer: number | null = null;
  private prevBytesSent = 0;
  private prevStatsAtMs = Date.now();
  private clientId: string;

  constructor(
    roomId: string,
    label: string,
    facing: 'environment' | 'user',
    callbacks: SenderCallbacks
  ) {
    this.roomId = roomId;
    this.label = label;
    this.facing = facing;
    this.callbacks = callbacks;
    this.clientId = `cam-${Math.random().toString(36).slice(2, 8)}`;
  }

  public start(stream: MediaStream): void {
    this.disposed = false;
    this.stream = stream;
    this.connectSocket();
    if (this.statsTimer === null) {
      this.statsTimer = window.setInterval(() => {
        void this.pollStats();
      }, 2000);
    }
  }

  public stop(): void {
    this.disposed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.statsTimer !== null) {
      window.clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
    this.closePeer();
    if (this.ws) {
      try {
        this.ws.close(1000, 'Camera stopped');
      } catch {
        // Ignore close error
      }
      this.ws = null;
    }
  }

  public updateMeta(patch: { label?: string; facing?: 'environment' | 'user'; audioMuted?: boolean }): void {
    if (patch.label) this.label = patch.label;
    if (patch.facing) this.facing = patch.facing;
    this.send({ type: 'camera:update', ...patch });
  }

  public async replaceVideoTrack(track: MediaStreamTrack): Promise<void> {
    if (!this.pc) return;
    const sender = this.pc.getSenders().find((s) => s.track?.kind === 'video');
    if (sender) {
      await sender.replaceTrack(track);
    }
  }

  public async replaceAudioTrack(track: MediaStreamTrack | null): Promise<void> {
    if (!this.pc) return;
    const sender = this.pc.getSenders().find((s) => s.track?.kind === 'audio');
    if (sender) {
      await sender.replaceTrack(track);
    }
  }

  private send(msg: MulticamClientMessage): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(msg));
    } catch {
      // Ignore send error
    }
  }

  private connectSocket(): void {
    if (this.disposed) return;
    this.callbacks.onSignalStatus('connecting', this.directorOnline);
    const url = buildSignalingUrl({
      role: 'camera',
      room: this.roomId,
      clientId: this.clientId,
      name: this.label,
      facing: this.facing,
    });
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      if (this.disposed) return;
      this.callbacks.onSignalStatus('connected', this.directorOnline);
      this.callbacks.onError(null);
    };

    ws.onmessage = (event) => {
      if (this.disposed) return;
      let msg: MulticamServerMessage;
      try {
        msg = JSON.parse(String(event.data)) as MulticamServerMessage;
      } catch {
        return;
      }
      void this.handleMessage(msg);
    };

    ws.onerror = () => {
      if (this.disposed) return;
      this.callbacks.onError('Impossible de joindre la régie Studio Mobile.');
    };

    ws.onclose = () => {
      if (this.disposed) return;
      this.directorOnline = false;
      this.callbacks.onSignalStatus('disconnected', false);
      this.reconnectTimer = window.setTimeout(() => {
        this.connectSocket();
      }, 2500);
    };
  }

  private closePeer(): void {
    if (this.pc) {
      this.pc.onicecandidate = null;
      this.pc.onconnectionstatechange = null;
      try {
        this.pc.close();
      } catch {
        // Ignore close error
      }
      this.pc = null;
    }
    this.pendingIce = [];
  }

  private async startOffer(): Promise<void> {
    if (!this.stream || this.disposed) return;
    this.closePeer();
    this.callbacks.onPeerState('connecting');

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    this.pc = pc;
    this.prevBytesSent = 0;
    this.prevStatsAtMs = Date.now();

    for (const track of this.stream.getTracks()) {
      pc.addTrack(track, this.stream);
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.send({ type: 'signal:ice', candidate: e.candidate.toJSON() });
      }
    };

    pc.onconnectionstatechange = () => {
      const map: Record<RTCPeerConnectionState, CameraConnectionState> = {
        new: 'connecting',
        connecting: 'connecting',
        connected: 'connected',
        disconnected: 'reconnecting',
        failed: 'failed',
        closed: 'disconnected',
      };
      this.callbacks.onPeerState(map[pc.connectionState] ?? 'connecting');
    };

    try {
      const offer = await pc.createOffer({
        offerToReceiveAudio: false,
        offerToReceiveVideo: false,
      });
      await pc.setLocalDescription(offer);
      this.send({ type: 'signal:offer', sdp: offer });
    } catch (err) {
      this.callbacks.onError(
        err instanceof Error ? err.message : 'Erreur création du flux WebRTC.'
      );
      this.callbacks.onPeerState('failed');
    }
  }

  private async handleMessage(msg: MulticamServerMessage): Promise<void> {
    if (msg.type === 'director:status') {
      this.directorOnline = msg.connected;
      this.callbacks.onSignalStatus('connected', msg.connected);
      if (msg.connected) {
        await this.startOffer();
      } else {
        this.closePeer();
        this.callbacks.onPeerState('disconnected');
        this.callbacks.onTallyChange('idle');
      }
      return;
    }

    if (msg.type === 'signal:answer') {
      if (!this.pc) return;
      try {
        await this.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        for (const cand of this.pendingIce) {
          try {
            await this.pc.addIceCandidate(new RTCIceCandidate(cand));
          } catch {
            // Ignore stale candidate
          }
        }
        this.pendingIce = [];
      } catch (err) {
        this.callbacks.onError(
          err instanceof Error ? err.message : 'Erreur réponse WebRTC.'
        );
      }
      return;
    }

    if (msg.type === 'signal:ice') {
      if (!this.pc) return;
      if (this.pc.remoteDescription) {
        try {
          await this.pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
        } catch {
          // Ignore stale candidate
        }
      } else {
        this.pendingIce.push(msg.candidate);
      }
      return;
    }

    if (msg.type === 'tally:update') {
      this.callbacks.onTallyChange(msg.tally);
      return;
    }

    if (msg.type === 'camera:control') {
      this.callbacks.onRemoteCommand(msg.command);
    }
  }

  private async pollStats(): Promise<void> {
    if (!this.pc || this.pc.connectionState !== 'connected') return;
    try {
      const report = await this.pc.getStats();
      let width = 0;
      let height = 0;
      let fps = 0;
      let bytes = this.prevBytesSent;
      let rttMs: number | null = null;

      report.forEach((stat) => {
        if (stat.type === 'outbound-rtp' && stat.kind === 'video') {
          if (typeof stat.frameWidth === 'number') width = stat.frameWidth;
          if (typeof stat.frameHeight === 'number') height = stat.frameHeight;
          if (typeof stat.framesPerSecond === 'number') fps = Math.round(stat.framesPerSecond);
          if (typeof stat.bytesSent === 'number') bytes = stat.bytesSent;
        } else if (
          stat.type === 'candidate-pair' &&
          stat.state === 'succeeded' &&
          typeof stat.currentRoundTripTime === 'number'
        ) {
          rttMs = Math.round(stat.currentRoundTripTime * 1000);
        }
      });

      const now = Date.now();
      const dtSec = Math.max(0.5, (now - this.prevStatsAtMs) / 1000);
      const bitrateKbps =
        bytes >= this.prevBytesSent
          ? Math.round(((bytes - this.prevBytesSent) * 8) / dtSec / 1000)
          : 0;
      this.prevBytesSent = bytes;
      this.prevStatsAtMs = now;

      this.callbacks.onStats({ width, height, fps, bitrateKbps, rttMs });
    } catch {
      // Ignore stats error
    }
  }
}
