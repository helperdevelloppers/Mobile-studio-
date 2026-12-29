import type { StreamConfig, StreamConnectionStatus } from '../types/streaming';

export interface StreamCallbacks {
  onStatus: (status: StreamConnectionStatus, error?: string | null) => void;
  onStats: (stats: { bytesSent: number; elapsedSeconds: number; measuredKbps: number }) => void;
}

/**
 * Real dual-transport browser streaming engine:
 * 1) WebSocket -> RTMP relay (streams genuine MediaRecorder chunks over ws:// / wss:// to FFmpeg/MediaMTX)
 * 2) WHIP (WebRTC HTTP Ingestion Protocol — direct browser WebRTC publish without a custom relay)
 *
 * Never simulates a "Live" state: if the endpoint rejects or is unreachable, emits a real error.
 */
export class StreamEngine {
  private ws: WebSocket | null = null;
  private recorder: MediaRecorder | null = null;
  private peerConnection: RTCPeerConnection | null = null;
  private whipResourceUrl: string | null = null;
  private whipToken: string = '';

  private statsTimer: number | null = null;
  private startedAtMs = 0;
  private bytesSent = 0;
  private lastSampleBytes = 0;
  private lastSampleTime = 0;
  private active = false;
  private callbacks: StreamCallbacks | null = null;

  public isActive(): boolean {
    return this.active;
  }

  public async start(
    stream: MediaStream,
    config: StreamConfig,
    mimeType: string,
    callbacks: StreamCallbacks
  ): Promise<void> {
    await this.stop();
    this.callbacks = callbacks;
    this.bytesSent = 0;
    this.lastSampleBytes = 0;
    this.startedAtMs = 0;
    this.lastSampleTime = performance.now();

    if (config.transport === 'whip') {
      await this.startWhip(stream, config);
    } else {
      await this.startWebSocketRelay(stream, config, mimeType);
    }
  }

  private beginStatsLoop() {
    this.startedAtMs = performance.now();
    this.lastSampleTime = this.startedAtMs;
    this.lastSampleBytes = 0;
    if (this.statsTimer !== null) window.clearInterval(this.statsTimer);
    this.statsTimer = window.setInterval(() => {
      if (!this.active) return;
      const now = performance.now();
      const dtSec = Math.max(0.25, (now - this.lastSampleTime) / 1000);
      const deltaBytes = Math.max(0, this.bytesSent - this.lastSampleBytes);
      const measuredKbps = Math.round(((deltaBytes * 8) / 1000) / dtSec);
      this.lastSampleBytes = this.bytesSent;
      this.lastSampleTime = now;
      this.callbacks?.onStats({
        bytesSent: this.bytesSent,
        elapsedSeconds: (now - this.startedAtMs) / 1000,
        measuredKbps,
      });
    }, 1000);
  }

  private async startWebSocketRelay(
    stream: MediaStream,
    config: StreamConfig,
    mimeType: string
  ): Promise<void> {
    const wsUrl = config.relayWsUrl.trim();
    const rtmpUrl = config.rtmpUrl.trim();
    const streamKey = config.streamKey.trim();

    if (!/^wss?:\/\/.+/.test(wsUrl)) {
      this.callbacks?.onStatus('error', 'URL du relais WebSocket invalide (doit commencer par ws:// ou wss://).');
      return;
    }
    if (!/^rtmps?:\/\/.+/.test(rtmpUrl)) {
      this.callbacks?.onStatus('error', 'URL RTMP invalide (doit commencer par rtmp:// ou rtmps://).');
      return;
    }
    if (!streamKey) {
      this.callbacks?.onStatus('error', 'Veuillez saisir votre clé de flux RTMP.');
      return;
    }

    this.callbacks?.onStatus('connecting', null);

    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };

      try {
        const ws = new WebSocket(wsUrl);
        ws.binaryType = 'arraybuffer';
        this.ws = ws;

        const connectTimeout = window.setTimeout(() => {
          if (ws.readyState !== WebSocket.OPEN) {
            ws.close();
            this.callbacks?.onStatus(
              'error',
              'Délai dépassé : relais WebSocket inaccessible. Démarrez rtmp-relay-server.mjs ou utilisez l’app Android (RootEncoder).'
            );
            finish();
          }
        }, 6000);

        ws.onopen = () => {
          window.clearTimeout(connectTimeout);
          ws.send(
            JSON.stringify({
              type: 'start',
              rtmpUrl,
              streamKey,
              videoBitrateBps: config.videoBitrateBps,
              audioBitrateBps: config.audioBitrateBps,
            })
          );

          try {
            const recorder = new MediaRecorder(stream, {
              ...(mimeType ? { mimeType } : {}),
              videoBitsPerSecond: config.videoBitrateBps,
              audioBitsPerSecond: config.audioBitrateBps,
            });
            this.recorder = recorder;
            this.active = true;

            recorder.ondataavailable = (ev) => {
              if (!ev.data || ev.data.size === 0 || ws.readyState !== WebSocket.OPEN) return;
              void ev.data.arrayBuffer().then((buf) => {
                if (ws.readyState === WebSocket.OPEN) {
                  ws.send(buf);
                  this.bytesSent += buf.byteLength;
                }
              });
            };

            recorder.onerror = () => {
              this.callbacks?.onStatus('error', 'Erreur d’encodage MediaRecorder pendant le flux.');
              void this.stop();
            };

            recorder.start(500);
            this.beginStatsLoop();
            this.callbacks?.onStatus('live', null);
          } catch (err) {
            this.callbacks?.onStatus(
              'error',
              err instanceof Error ? err.message : 'Impossible de démarrer l’encodage du flux.'
            );
            ws.close();
          }
          finish();
        };

        ws.onmessage = (ev) => {
          if (typeof ev.data === 'string') {
            try {
              const msg = JSON.parse(ev.data) as { type?: string; message?: string };
              if (msg.type === 'error') {
                this.callbacks?.onStatus('error', msg.message || 'Erreur renvoyée par le relais RTMP.');
                void this.stop(true);
              }
            } catch {
              // Ignore non-JSON relay status text
            }
          }
        };

        ws.onerror = () => {
          window.clearTimeout(connectTimeout);
          if (!this.active) {
            this.callbacks?.onStatus(
              'error',
              'Connexion refusée au relais WebSocket. Vérifiez que le pont FFmpeg/MediaMTX est en ligne.'
            );
          }
          finish();
        };

        ws.onclose = () => {
          window.clearTimeout(connectTimeout);
          if (this.active) {
            this.active = false;
            this.clearTimer();
            this.stopRecorderOnly();
            this.callbacks?.onStatus('stopped', null);
          }
          finish();
        };
      } catch (err) {
        this.callbacks?.onStatus(
          'error',
          err instanceof Error ? err.message : 'Impossible d’ouvrir la connexion WebSocket.'
        );
        finish();
      }
    });
  }

  private async startWhip(stream: MediaStream, config: StreamConfig): Promise<void> {
    const endpoint = config.whipUrl.trim();
    if (!/^https?:\/\/.+/.test(endpoint)) {
      this.callbacks?.onStatus('error', 'URL WHIP invalide (doit commencer par https:// ou http://).');
      return;
    }

    this.callbacks?.onStatus('connecting', null);

    try {
      const pc = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      });
      this.peerConnection = pc;
      this.whipToken = config.whipToken.trim();

      for (const track of stream.getTracks()) {
        pc.addTrack(track, stream);
      }

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      // Wait briefly for ICE gathering so SDP contains candidates
      await new Promise<void>((resolve) => {
        if (pc.iceGatheringState === 'complete') {
          resolve();
          return;
        }
        const timer = window.setTimeout(resolve, 1500);
        pc.addEventListener('icegatheringstatechange', () => {
          if (pc.iceGatheringState === 'complete') {
            window.clearTimeout(timer);
            resolve();
          }
        });
      });

      const headers: Record<string, string> = {
        'Content-Type': 'application/sdp',
      };
      if (this.whipToken) {
        headers.Authorization = `Bearer ${this.whipToken}`;
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: pc.localDescription?.sdp ?? '',
      });

      if (!res.ok) {
        throw new Error(`Le serveur WHIP a répondu HTTP ${res.status}. Vérifiez l’URL et le jeton.`);
      }

      const location = res.headers.get('Location');
      if (location) {
        this.whipResourceUrl = new URL(location, endpoint).toString();
      }

      const answerSdp = await res.text();
      await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          this.active = true;
          this.beginStatsLoop();
          this.callbacks?.onStatus('live', null);
        } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
          this.callbacks?.onStatus('error', 'Connexion WebRTC WHIP interrompue.');
          void this.stop(true);
        }
      };

      // Poll real WebRTC outbound-rtp bytesSent
      this.active = true;
      this.beginStatsLoop();
      if (this.statsTimer !== null) window.clearInterval(this.statsTimer);
      this.statsTimer = window.setInterval(() => {
        if (!this.active || !this.peerConnection) return;
        void this.peerConnection.getStats().then((report) => {
          let totalBytes = 0;
          report.forEach((stat) => {
            if (stat.type === 'outbound-rtp' && typeof stat.bytesSent === 'number') {
              totalBytes += stat.bytesSent;
            }
          });
          this.bytesSent = totalBytes;
          const now = performance.now();
          const dtSec = Math.max(0.25, (now - this.lastSampleTime) / 1000);
          const delta = Math.max(0, this.bytesSent - this.lastSampleBytes);
          const measuredKbps = Math.round(((delta * 8) / 1000) / dtSec);
          this.lastSampleBytes = this.bytesSent;
          this.lastSampleTime = now;
          this.callbacks?.onStats({
            bytesSent: this.bytesSent,
            elapsedSeconds: (now - this.startedAtMs) / 1000,
            measuredKbps,
          });
        });
      }, 1000);

      this.callbacks?.onStatus('live', null);
    } catch (err) {
      this.peerConnection?.close();
      this.peerConnection = null;
      this.active = false;
      this.callbacks?.onStatus(
        'error',
        err instanceof Error ? err.message : 'Échec de connexion WHIP.'
      );
    }
  }

  private clearTimer() {
    if (this.statsTimer !== null) {
      window.clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
  }

  private stopRecorderOnly() {
    if (this.recorder) {
      try {
        if (this.recorder.state !== 'inactive') {
          this.recorder.stop();
        }
      } catch {
        // Ignore stop error
      }
      this.recorder = null;
    }
  }

  public async stop(keepStatus = false): Promise<void> {
    this.active = false;
    this.clearTimer();
    this.stopRecorderOnly();

    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'stop' }));
        }
        this.ws.close();
      } catch {
        // Ignore close error
      }
      this.ws = null;
    }

    if (this.whipResourceUrl) {
      const resource = this.whipResourceUrl;
      const token = this.whipToken;
      this.whipResourceUrl = null;
      void fetch(resource, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      }).catch(() => {
        // Best-effort WHIP teardown
      });
    }

    if (this.peerConnection) {
      this.peerConnection.close();
      this.peerConnection = null;
    }

    if (!keepStatus) {
      this.callbacks?.onStatus('idle', null);
    }
  }
}
