export type StreamPlatformId = 'twitch' | 'youtube' | 'kick' | 'facebook' | 'custom';

export type StreamTransportMode = 'rtmp_relay' | 'whip';

export type StreamConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'live'
  | 'error'
  | 'stopped';

export interface StreamPlatformPreset {
  id: StreamPlatformId;
  label: string;
  ingestUrl: string;
  helpHint: string;
}

export const STREAM_PLATFORM_PRESETS: StreamPlatformPreset[] = [
  {
    id: 'twitch',
    label: 'Twitch',
    ingestUrl: 'rtmp://live.twitch.tv/app/',
    helpHint: 'Clé de flux : Tableau de bord créateur Twitch → Paramètres → Flux.',
  },
  {
    id: 'youtube',
    label: 'YouTube Live',
    ingestUrl: 'rtmps://a.rtmp.youtube.com/live2/',
    helpHint: 'Clé de flux : YouTube Studio → Passer au direct → Paramètres de diffusion.',
  },
  {
    id: 'kick',
    label: 'Kick',
    ingestUrl: 'rtmps://fa723fc1b171.global-contribute.live-video.net/app/',
    helpHint: 'Clé de flux : Tableau de bord Kick → Paramètres → Clé de stream.',
  },
  {
    id: 'facebook',
    label: 'Facebook Live',
    ingestUrl: 'rtmps://live-api-s.facebook.com:443/rtmp/',
    helpHint: 'Clé de flux : Meta Live Producer → Utiliser la clé de streaming.',
  },
  {
    id: 'custom',
    label: 'Serveur RTMP personnalisé',
    ingestUrl: 'rtmp://',
    helpHint: 'Saisissez votre URL RTMP/RTMPS complète (ex. rtmp://serveur/live/).',
  },
];

export interface StreamConfig {
  platform: StreamPlatformId;
  transport: StreamTransportMode;
  rtmpUrl: string;
  streamKey: string;
  relayWsUrl: string;
  whipUrl: string;
  whipToken: string;
  videoBitrateBps: number;
  audioBitrateBps: number;
}

export interface StreamRuntimeState {
  status: StreamConnectionStatus;
  error: string | null;
  startedAtMs: number | null;
  elapsedSeconds: number;
  bytesSent: number;
  measuredKbps: number;
}

export const INITIAL_STREAM_CONFIG: StreamConfig = {
  platform: 'twitch',
  transport: 'rtmp_relay',
  rtmpUrl: 'rtmp://live.twitch.tv/app/',
  streamKey: '',
  relayWsUrl: 'ws://localhost:8080/relay',
  whipUrl: '',
  whipToken: '',
  videoBitrateBps: 4_500_000,
  audioBitrateBps: 128_000,
};

export const INITIAL_STREAM_STATE: StreamRuntimeState = {
  status: 'idle',
  error: null,
  startedAtMs: null,
  elapsedSeconds: 0,
  bytesSent: 0,
  measuredKbps: 0,
};

export const RTMP_RELAY_SERVER_SCRIPT = `// rtmp-relay-server.mjs — Pont open source WebSocket -> FFmpeg -> RTMP (Twitch, YouTube, etc.)
// Prérequis : Node.js 18+, npm install ws, et FFmpeg installé dans le PATH.
// Lancement : node rtmp-relay-server.mjs
import { spawn } from 'node:child_process';
import { WebSocketServer } from 'ws';

const PORT = Number(process.env.PORT || 8080);
const wss = new WebSocketServer({ port: PORT, path: '/relay' });

console.log(\`Relais RTMP Studio Mobile actif sur ws://localhost:\${PORT}/relay\`);

wss.on('connection', (ws) => {
  let ffmpeg = null;

  ws.on('message', (data, isBinary) => {
    if (!isBinary) {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'start') {
          const base = String(msg.rtmpUrl || '').replace(/\\/+$/, '');
          const key = String(msg.streamKey || '').trim();
          if (!/^rtmps?:\\/\\//.test(base) || !key) {
            ws.send(JSON.stringify({ type: 'error', message: 'URL RTMP ou clé de flux invalide.' }));
            ws.close();
            return;
          }
          const target = \`\${base}/\${key}\`;
          ffmpeg = spawn('ffmpeg', [
            '-i', 'pipe:0',
            '-c:v', 'libx264',
            '-preset', 'veryfast',
            '-tune', 'zerolatency',
            '-pix_fmt', 'yuv420p',
            '-g', '60',
            '-c:a', 'aac',
            '-b:a', '128k',
            '-ar', '48000',
            '-f', 'flv',
            target,
          ]);
          ffmpeg.stderr.on('data', (chunk) => process.stdout.write(chunk));
          ffmpeg.on('exit', (code) => {
            if (ws.readyState === ws.OPEN) {
              ws.send(JSON.stringify({ type: 'closed', code }));
            }
          });
          ws.send(JSON.stringify({ type: 'ready' }));
        } else if (msg.type === 'stop') {
          ffmpeg?.stdin.end();
          ffmpeg?.kill('SIGINT');
          ffmpeg = null;
        }
      } catch {
        ws.send(JSON.stringify({ type: 'error', message: 'Commande relais invalide.' }));
      }
      return;
    }

    if (ffmpeg?.stdin.writable) {
      ffmpeg.stdin.write(data);
    }
  });

  ws.on('close', () => {
    if (ffmpeg) {
      ffmpeg.stdin.end();
      ffmpeg.kill('SIGINT');
      ffmpeg = null;
    }
  });
});
`;
