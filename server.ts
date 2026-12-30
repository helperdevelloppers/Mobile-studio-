import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import type { RawData } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

type CameraTally = 'idle' | 'preview' | 'program';
type RemoteCameraCommand = 'flip' | 'toggle_mute' | 'disconnect';

interface CameraRecord {
  id: string;
  label: string;
  facing: 'environment' | 'user';
  audioMuted: boolean;
  tally: CameraTally;
  connectedAtMs: number;
  ws: WebSocket;
}

interface RoomState {
  id: string;
  director: WebSocket | null;
  cameras: Map<string, CameraRecord>;
  createdAtMs: number;
}

interface SocketMeta {
  roomId: string;
  role: 'director' | 'camera';
  clientId: string;
  isAlive: boolean;
}

const rooms = new Map<string, RoomState>();
const socketMeta = new WeakMap<WebSocket, SocketMeta>();

function sanitizeRoomId(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);
}

function sanitizeLabel(raw: string, fallback: string): string {
  const clean = raw.trim().slice(0, 40);
  return clean || fallback;
}

function getOrCreateRoom(roomId: string): RoomState {
  let room = rooms.get(roomId);
  if (!room) {
    room = {
      id: roomId,
      director: null,
      cameras: new Map(),
      createdAtMs: Date.now(),
    };
    rooms.set(roomId, room);
  }
  return room;
}

function cleanupRoomIfEmpty(roomId: string): void {
  const room = rooms.get(roomId);
  if (!room) return;
  if (!room.director && room.cameras.size === 0) {
    rooms.delete(roomId);
  }
}

function sendJson(ws: WebSocket | null | undefined, payload: unknown): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // Socket closed mid-send; heartbeat/close handler cleans it up.
  }
}

function serializeCamera(cam: CameraRecord) {
  return {
    id: cam.id,
    label: cam.label,
    facing: cam.facing,
    audioMuted: cam.audioMuted,
    tally: cam.tally,
    connectedAtMs: cam.connectedAtMs,
  };
}

function rawToText(data: RawData): string {
  if (typeof data === 'string') return data;
  if (Buffer.isBuffer(data)) return data.toString('utf8');
  if (Array.isArray(data)) return Buffer.concat(data).toString('utf8');
  return Buffer.from(data).toString('utf8');
}

function createClientId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);

  // Lightweight health / room stats endpoint (never exposes secrets or peer details)
  app.get('/api/multicam/info', (_req, res) => {
    let camerasCount = 0;
    for (const room of rooms.values()) {
      camerasCount += room.cameras.size;
    }
    res.json({
      ok: true,
      roomsCount: rooms.size,
      camerasCount,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 256 * 1024, // SDP/ICE messages are small
  });

  server.on('upgrade', (req, socket, head) => {
    try {
      const parsed = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (parsed.pathname !== '/ws/multicam') {
        // Leave other upgrade paths (if any) untouched
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws, req) => {
    const parsed = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const roomId = sanitizeRoomId(parsed.searchParams.get('room') || '');
    const roleParam = parsed.searchParams.get('role');
    const role: 'director' | 'camera' = roleParam === 'director' ? 'director' : 'camera';

    if (!roomId || roomId.length < 3) {
      sendJson(ws, { type: 'error', message: 'Code de session multicam invalide.' });
      ws.close(1008, 'Invalid room');
      return;
    }

    const room = getOrCreateRoom(roomId);
    const clientId = sanitizeRoomId(parsed.searchParams.get('clientId') || '') || createClientId(role === 'director' ? 'dir' : 'cam');
    const meta: SocketMeta = { roomId, role, clientId, isAlive: true };
    socketMeta.set(ws, meta);

    ws.on('pong', () => {
      const m = socketMeta.get(ws);
      if (m) m.isAlive = true;
    });

    if (role === 'director') {
      if (room.director && room.director !== ws && room.director.readyState === WebSocket.OPEN) {
        room.director.close(1000, 'Replaced by new director');
      }
      room.director = ws;
      sendJson(ws, {
        type: 'room:joined',
        roomId,
        role: 'director',
        clientId,
        cameras: Array.from(room.cameras.values()).map(serializeCamera),
      });
      // Notify all already-waiting cameras that the Director is ready
      for (const cam of room.cameras.values()) {
        sendJson(cam.ws, { type: 'director:status', connected: true });
      }
    } else {
      const existing = room.cameras.get(clientId);
      if (existing && existing.ws !== ws && existing.ws.readyState === WebSocket.OPEN) {
        existing.ws.close(1000, 'Replaced by reconnect');
      }
      const nextIndex = room.cameras.size + 1;
      const camLabel = sanitizeLabel(
        parsed.searchParams.get('name') || '',
        `Caméra Wi-Fi ${nextIndex}`
      );
      const facing = parsed.searchParams.get('facing') === 'user' ? 'user' : 'environment';
      const camRecord: CameraRecord = {
        id: clientId,
        label: camLabel,
        facing,
        audioMuted: false,
        tally: 'idle',
        connectedAtMs: Date.now(),
        ws,
      };
      room.cameras.set(clientId, camRecord);

      sendJson(ws, {
        type: 'room:joined',
        roomId,
        role: 'camera',
        clientId,
        cameras: [],
      });
      sendJson(ws, {
        type: 'director:status',
        connected: Boolean(room.director && room.director.readyState === WebSocket.OPEN),
      });
      sendJson(room.director, {
        type: 'camera:joined',
        camera: serializeCamera(camRecord),
      });
    }

    ws.on('message', (raw) => {
      const activeRoom = rooms.get(meta.roomId);
      if (!activeRoom) return;

      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawToText(raw)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (meta.role === 'camera') {
        const cam = activeRoom.cameras.get(meta.clientId);
        if (!cam) return;

        if (type === 'camera:update') {
          if (typeof msg.label === 'string') {
            cam.label = sanitizeLabel(msg.label, cam.label);
          }
          if (msg.facing === 'user' || msg.facing === 'environment') {
            cam.facing = msg.facing;
          }
          if (typeof msg.audioMuted === 'boolean') {
            cam.audioMuted = msg.audioMuted;
          }
          sendJson(activeRoom.director, {
            type: 'camera:updated',
            camera: serializeCamera(cam),
          });
          return;
        }

        if (type === 'signal:offer' && msg.sdp && typeof msg.sdp === 'object') {
          sendJson(activeRoom.director, {
            type: 'signal:offer',
            fromId: meta.clientId,
            sdp: msg.sdp,
          });
          return;
        }

        if (type === 'signal:ice' && msg.candidate && typeof msg.candidate === 'object') {
          sendJson(activeRoom.director, {
            type: 'signal:ice',
            fromId: meta.clientId,
            candidate: msg.candidate,
          });
          return;
        }
      } else {
        // Director role messages
        const targetId = typeof msg.targetId === 'string' ? msg.targetId : typeof msg.cameraId === 'string' ? msg.cameraId : '';
        const targetCam = targetId ? activeRoom.cameras.get(targetId) : undefined;
        if (!targetCam) return;

        if (type === 'signal:answer' && msg.sdp && typeof msg.sdp === 'object') {
          sendJson(targetCam.ws, {
            type: 'signal:answer',
            fromId: meta.clientId,
            sdp: msg.sdp,
          });
          return;
        }

        if (type === 'signal:ice' && msg.candidate && typeof msg.candidate === 'object') {
          sendJson(targetCam.ws, {
            type: 'signal:ice',
            fromId: meta.clientId,
            candidate: msg.candidate,
          });
          return;
        }

        if (
          type === 'tally:update' &&
          (msg.tally === 'idle' || msg.tally === 'preview' || msg.tally === 'program')
        ) {
          targetCam.tally = msg.tally;
          sendJson(targetCam.ws, { type: 'tally:update', tally: msg.tally });
          sendJson(activeRoom.director, {
            type: 'camera:updated',
            camera: serializeCamera(targetCam),
          });
          return;
        }

        if (
          type === 'camera:control' &&
          (msg.command === 'flip' || msg.command === 'toggle_mute' || msg.command === 'disconnect')
        ) {
          const command: RemoteCameraCommand = msg.command;
          sendJson(targetCam.ws, { type: 'camera:control', command });
          if (command === 'disconnect') {
            targetCam.ws.close(1000, 'Disconnected by director');
          }
        }
      }
    });

    ws.on('close', () => {
      const activeRoom = rooms.get(meta.roomId);
      if (!activeRoom) return;
      if (meta.role === 'director') {
        if (activeRoom.director === ws) {
          activeRoom.director = null;
          for (const cam of activeRoom.cameras.values()) {
            sendJson(cam.ws, { type: 'director:status', connected: false });
          }
        }
      } else {
        const current = activeRoom.cameras.get(meta.clientId);
        if (current && current.ws === ws) {
          activeRoom.cameras.delete(meta.clientId);
          sendJson(activeRoom.director, {
            type: 'camera:left',
            cameraId: meta.clientId,
          });
        }
      }
      cleanupRoomIfEmpty(meta.roomId);
    });
  });

  // Periodic WebSocket heartbeat for unreliable mobile Wi-Fi links
  const heartbeatTimer = setInterval(() => {
    for (const ws of wss.clients) {
      const m = socketMeta.get(ws);
      if (!m) continue;
      if (!m.isAlive) {
        ws.terminate();
        continue;
      }
      m.isAlive = false;
      ws.ping();
    }
  }, 25_000);

  wss.on('close', () => {
    clearInterval(heartbeatTimer);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Studio Mobile server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
