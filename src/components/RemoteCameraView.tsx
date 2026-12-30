import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Mic,
  MicOff,
  PhoneOff,
  RefreshCw,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { MulticamCameraSender } from '../engine/MulticamSignaling';
import type {
  CameraConnectionState,
  CameraTally,
  RemoteCameraCommand,
  RemoteCameraStats,
} from '../types/multicam';

type QualityPreset = '360p' | '720p' | '1080p';

const QUALITY_MAP: Record<QualityPreset, { width: number; height: number; fps: number }> = {
  '360p': { width: 640, height: 360, fps: 30 },
  '720p': { width: 1280, height: 720, fps: 30 },
  '1080p': { width: 1920, height: 1080, fps: 30 },
};

interface RemoteCameraViewProps {
  roomId: string;
  onExit: () => void;
}

export function RemoteCameraView({ roomId, onExit }: RemoteCameraViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const senderRef = useRef<MulticamCameraSender | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  const [label, setLabel] = useState(() => {
    try {
      return window.localStorage.getItem('studio-mobile.cam-label') || 'Caméra Wi-Fi';
    } catch {
      return 'Caméra Wi-Fi';
    }
  });
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [quality, setQuality] = useState<QualityPreset>('720p');
  const [audioMuted, setAudioMuted] = useState(false);
  const [started, setStarted] = useState(false);
  const [signalStatus, setSignalStatus] = useState<'connecting' | 'connected' | 'disconnected'>(
    'connecting'
  );
  const [directorOnline, setDirectorOnline] = useState(false);
  const [peerState, setPeerState] = useState<CameraConnectionState>('connecting');
  const [tally, setTally] = useState<CameraTally>('idle');
  const [stats, setStats] = useState<RemoteCameraStats>({
    width: 0,
    height: 0,
    fps: 0,
    bitrateKbps: 0,
    rttMs: null,
  });
  const [error, setError] = useState<string | null>(null);

  const stopAll = useCallback(() => {
    senderRef.current?.stop();
    senderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (wakeLockRef.current) {
      void wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
    setStarted(false);
    setTally('idle');
    setPeerState('disconnected');
  }, []);

  const acquireCameraStream = useCallback(
    async (targetFacing: 'environment' | 'user', targetQuality: QualityPreset) => {
      const spec = QUALITY_MAP[targetQuality];
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: targetFacing },
          width: { ideal: spec.width },
          height: { ideal: spec.height },
          frameRate: { ideal: spec.fps, max: 60 },
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      return stream;
    },
    []
  );

  const handleFlip = useCallback(async () => {
    const nextFacing = facing === 'environment' ? 'user' : 'environment';
    setFacing(nextFacing);
    if (!started || !streamRef.current) return;
    try {
      const spec = QUALITY_MAP[quality];
      const tempStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: nextFacing },
          width: { ideal: spec.width },
          height: { ideal: spec.height },
          frameRate: { ideal: spec.fps, max: 60 },
        },
        audio: false,
      });
      const newVideoTrack = tempStream.getVideoTracks()[0];
      if (!newVideoTrack) return;
      const oldVideoTrack = streamRef.current.getVideoTracks()[0];
      await senderRef.current?.replaceVideoTrack(newVideoTrack);
      streamRef.current.addTrack(newVideoTrack);
      if (oldVideoTrack) {
        streamRef.current.removeTrack(oldVideoTrack);
        oldVideoTrack.stop();
      }
      if (videoRef.current) {
        videoRef.current.srcObject = streamRef.current;
      }
      senderRef.current?.updateMeta({ facing: nextFacing });
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Impossible de changer de caméra.'
      );
    }
  }, [facing, quality, started]);

  const handleToggleMute = useCallback(() => {
    setAudioMuted((prev) => {
      const next = !prev;
      if (streamRef.current) {
        streamRef.current.getAudioTracks().forEach((t) => {
          t.enabled = !next;
        });
      }
      senderRef.current?.updateMeta({ audioMuted: next });
      return next;
    });
  }, []);

  const handleCommandRef = useRef<(cmd: RemoteCameraCommand) => void>(() => {});
  handleCommandRef.current = (cmd: RemoteCameraCommand) => {
    if (cmd === 'flip') {
      void handleFlip();
    } else if (cmd === 'toggle_mute') {
      handleToggleMute();
    } else if (cmd === 'disconnect') {
      stopAll();
      setError('Déconnecté par la régie Studio Mobile.');
    }
  };

  const handleStart = useCallback(async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Votre navigateur ne permet pas l’accès caméra (HTTPS requis).');
      return;
    }

    try {
      const stream = await acquireCameraStream(facing, quality);
      streamRef.current = stream;
      if (audioMuted) {
        stream.getAudioTracks().forEach((t) => {
          t.enabled = false;
        });
      }
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      try {
        if ('wakeLock' in navigator) {
          wakeLockRef.current = await navigator.wakeLock.request('screen');
        }
      } catch {
        // Wake lock optional on older browsers
      }

      const sender = new MulticamCameraSender(roomId, label.trim() || 'Caméra Wi-Fi', facing, {
        onSignalStatus: (status, dirOnline) => {
          setSignalStatus(status);
          setDirectorOnline(dirOnline);
        },
        onPeerState: setPeerState,
        onTallyChange: setTally,
        onRemoteCommand: (cmd) => handleCommandRef.current(cmd),
        onStats: setStats,
        onError: setError,
      });
      senderRef.current = sender;
      sender.start(stream);
      setStarted(true);
    } catch (err) {
      setError(
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Accès caméra/micro refusé. Autorisez la caméra dans le navigateur puis réessayez.'
          : err instanceof Error
            ? err.message
            : 'Impossible de démarrer la caméra.'
      );
    }
  }, [acquireCameraStream, audioMuted, facing, label, quality, roomId]);

  useEffect(() => {
    return () => {
      stopAll();
    };
  }, [stopAll]);

  const handleQualityChange = async (nextQuality: QualityPreset) => {
    setQuality(nextQuality);
    if (!started || !streamRef.current) return;
    const videoTrack = streamRef.current.getVideoTracks()[0];
    if (!videoTrack) return;
    const spec = QUALITY_MAP[nextQuality];
    try {
      await videoTrack.applyConstraints({
        width: { ideal: spec.width },
        height: { ideal: spec.height },
        frameRate: { ideal: spec.fps, max: 60 },
      });
    } catch {
      // Some mobile cameras ignore dynamic resolution constraints
    }
  };

  const tallyBorderClass =
    tally === 'program'
      ? 'ring-4 ring-inset ring-[#ef4444]'
      : tally === 'preview'
        ? 'ring-4 ring-inset ring-[#22c55e]'
        : started
          ? 'ring-2 ring-inset ring-[#7c3aed]/70'
          : '';

  return (
    <div
      className={`relative flex h-[100dvh] w-full flex-col overflow-hidden bg-black text-[#f4f4f8] ${tallyBorderClass}`}
    >
      {/* Fullscreen live camera preview */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`h-full w-full object-cover ${facing === 'user' ? 'scale-x-[-1]' : ''}`}
      />

      {/* Top overlay: Tally + Signal status + Stats */}
      <div className="safe-px pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-b from-black/80 via-black/40 to-transparent p-3 land-short:p-2">
        <div className="pointer-events-auto flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold tracking-wide shadow ${
              tally === 'program'
                ? 'bg-[#dc2626] text-white'
                : tally === 'preview'
                  ? 'bg-[#16a34a] text-white'
                  : started && peerState === 'connected'
                    ? 'bg-[#7c3aed] text-white'
                    : 'bg-black/70 text-[#e2e2f0] ring-1 ring-white/20'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                tally === 'program'
                  ? 'animate-pulse bg-white'
                  : tally === 'preview'
                    ? 'bg-white'
                    : signalStatus === 'connected'
                      ? 'bg-[#4ade80]'
                      : 'bg-[#f59e0b]'
              }`}
            />
            {tally === 'program'
              ? 'EN DIRECT'
              : tally === 'preview'
                ? 'APERÇU'
                : started && peerState === 'connected'
                  ? 'CONNECTÉ'
                  : started && directorOnline
                    ? 'CONNEXION…'
                    : started
                      ? 'EN ATTENTE RÉGIE'
                      : 'PRÊT'}
          </span>

          <span className="rounded-full bg-black/65 px-2.5 py-1 font-mono text-[11px] font-semibold text-[#c4b5fd] ring-1 ring-white/15">
            {roomId}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          {started && peerState === 'connected' && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1 font-mono text-[10px] text-[#e2e2f0] ring-1 ring-white/15">
              {stats.width > 0 ? `${stats.width}×${stats.height}` : '—'}
              {stats.fps > 0 ? ` · ${stats.fps}fps` : ''}
              {stats.rttMs !== null ? ` · ${stats.rttMs}ms` : ''}
              {stats.bitrateKbps > 0 ? ` · ${(stats.bitrateKbps / 1000).toFixed(1)} Mbps` : ''}
            </span>
          )}
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/65 ring-1 ring-white/15">
            {signalStatus === 'connected' ? (
              <Wifi className="h-3.5 w-3.5 text-[#4ade80]" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 text-[#f59e0b]" />
            )}
          </span>
        </div>
      </div>

      {/* Pre-start setup overlay */}
      {!started && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#09090f]/85 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm space-y-4 rounded-2xl border border-[#2c2c44] bg-[#141422] p-5 shadow-2xl land-short:space-y-2.5 land-short:p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7c3aed]">
                <Camera className="h-5 w-5 text-white" />
              </div>
              <div>
                <h1 className="text-base font-bold text-white">Caméra Wi-Fi distante</h1>
                <p className="text-xs text-[#9898b0]">
                  Session <span className="font-mono text-[#c4b5fd]">{roomId}</span>
                </p>
              </div>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#b4b4cc]">Nom de cette caméra</span>
              <input
                type="text"
                maxLength={40}
                value={label}
                onChange={(e) => {
                  const val = e.target.value;
                  setLabel(val);
                  try {
                    window.localStorage.setItem('studio-mobile.cam-label', val);
                  } catch {
                    // Ignore storage error
                  }
                }}
                placeholder="Ex. Caméra 2 — Plan large"
                className="h-10 w-full rounded-xl border border-[#2c2c44] bg-[#0c0c14] px-3 text-xs text-white focus:border-[#7c3aed] focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-3 gap-1.5">
              {(['360p', '720p', '1080p'] as QualityPreset[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setQuality(q)}
                  className={`h-9 rounded-lg font-mono text-xs font-semibold ring-1 transition-colors ${
                    quality === q
                      ? 'bg-[#7c3aed] text-white ring-[#7c3aed]'
                      : 'bg-[#1a1a2a] text-[#b4b4cc] ring-[#2c2c44] hover:text-white'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>

            {error && (
              <p className="rounded-xl border border-[#dc2626]/40 bg-[#dc2626]/15 px-3 py-2 text-[11px] text-[#fca5a5]">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={() => void handleStart()}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#7c3aed] text-sm font-semibold text-white shadow-[0_0_20px_rgba(124,58,237,0.35)] hover:bg-[#6d28d9]"
            >
              <Camera className="h-4 w-4" />
              <span>Connecter cette caméra</span>
            </button>

            <button
              type="button"
              onClick={onExit}
              className="w-full py-1 text-center text-xs text-[#8e8ea8] hover:text-white"
            >
              Ouvrir la régie principale à la place
            </button>
          </div>
        </div>
      )}

      {/* Error banner while active */}
      {started && error && (
        <div className="absolute inset-x-3 top-14 rounded-xl border border-[#dc2626]/40 bg-[#dc2626]/85 px-3 py-2 text-xs text-white shadow-lg">
          {error}
        </div>
      )}

      {/* Bottom control bar while active */}
      {started && (
        <div className="safe-px absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-3.5 land-short:p-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleFlip()}
              aria-label="Changer de caméra avant/arrière"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/65 text-white ring-1 ring-white/25 backdrop-blur-sm hover:bg-black/85 land-short:h-9 land-short:w-9"
            >
              <RefreshCw className="h-4.5 w-4.5" />
            </button>
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={audioMuted ? 'Réactiver le micro' : 'Couper le micro'}
              className={`inline-flex h-11 w-11 items-center justify-center rounded-full ring-1 backdrop-blur-sm land-short:h-9 land-short:w-9 ${
                audioMuted
                  ? 'bg-[#dc2626] text-white ring-[#fca5a5]/40'
                  : 'bg-black/65 text-white ring-white/25 hover:bg-black/85'
              }`}
            >
              {audioMuted ? <MicOff className="h-4.5 w-4.5" /> : <Mic className="h-4.5 w-4.5" />}
            </button>
            <select
              aria-label="Qualité vidéo"
              value={quality}
              onChange={(e) => void handleQualityChange(e.target.value as QualityPreset)}
              className="h-9 rounded-lg bg-black/70 px-2 font-mono text-[11px] font-semibold text-white ring-1 ring-white/25"
            >
              <option value="360p">360p</option>
              <option value="720p">720p</option>
              <option value="1080p">1080p</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => {
              stopAll();
              onExit();
            }}
            aria-label="Quitter la caméra distante"
            className="inline-flex h-11 items-center gap-1.5 rounded-full bg-[#dc2626] px-4 text-xs font-semibold text-white shadow hover:bg-[#b91c1c] land-short:h-9 land-short:px-3"
          >
            <PhoneOff className="h-4 w-4" />
            <span>Arrêter</span>
          </button>
        </div>
      )}
    </div>
  );
}
