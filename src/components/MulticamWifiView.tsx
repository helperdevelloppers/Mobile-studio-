import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Camera,
  Check,
  Copy,
  Mic,
  MicOff,
  Plus,
  QrCode,
  Radio,
  RefreshCw,
  Smartphone,
  Unplug,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { RemoteCameraCommand, RemoteCameraLive } from '../types/multicam';

interface MulticamWifiViewProps {
  roomId: string;
  signalConnected: boolean;
  signalError: string | null;
  cameras: RemoteCameraLive[];
  onRegenerateRoom: () => void;
  onPreviewCamera: (cam: RemoteCameraLive) => void;
  onTakeCameraLive: (cam: RemoteCameraLive) => void;
  onAddCameraToActiveScene: (cam: RemoteCameraLive) => void;
  onCameraCommand: (cameraId: string, command: RemoteCameraCommand) => void;
  onBackToStudio: () => void;
}

function RemoteVideoTile({ stream }: { stream: MediaStream | null }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream;
    if (stream) {
      void el.play().catch(() => {});
    }
  }, [stream]);

  if (!stream) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[#0c0c14] text-[#7c7c96]">
        <Camera className="h-6 w-6 animate-pulse" />
        <span className="text-[11px]">Connexion WebRTC…</span>
      </div>
    );
  }

  return (
    <video
      ref={ref}
      playsInline
      muted
      autoPlay
      className="h-full w-full object-cover"
    />
  );
}

export function MulticamWifiView({
  roomId,
  signalConnected,
  signalError,
  cameras,
  onRegenerateRoom,
  onPreviewCamera,
  onTakeCameraLive,
  onAddCameraToActiveScene,
  onCameraCommand,
  onBackToStudio,
}: MulticamWifiViewProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const pairingUrl = (() => {
    try {
      const url = new URL(window.location.href);
      url.search = '';
      url.hash = '';
      url.searchParams.set('cam', roomId);
      return url.toString();
    } catch {
      return `${window.location.origin}/?cam=${encodeURIComponent(roomId)}`;
    }
  })();

  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(pairingUrl, {
      width: 280,
      margin: 2,
      color: { dark: '#0f0f18', light: '#ffffff' },
    })
      .then((dataUrl) => {
        if (active) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [pairingUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(pairingUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API restricted in some iframes
    }
  };

  return (
    <div className="safe-px mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 flex-col gap-4 overflow-y-auto p-3 pb-20 sm:p-5 land-short:gap-2.5 land-short:p-2.5 land-short:pb-4">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7c3aed]/20 text-[#c4b5fd] ring-1 ring-[#7c3aed]/40">
            <QrCode className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-white sm:text-lg">
              Multicaméra Wi-Fi (WebRTC)
            </h1>
            <p className="text-xs text-[#9898b0]">
              Scannez le QR code avec d’autres téléphones pour les transformer en caméras en direct
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ${
              signalConnected
                ? 'bg-[#10291c] text-[#4ade80] ring-[#22c55e]/30'
                : 'bg-[#2a2010] text-[#fbbf24] ring-[#f59e0b]/35'
            }`}
          >
            {signalConnected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {signalConnected ? 'Signalisation active' : 'Reconnexion…'}
          </span>
          <button
            type="button"
            onClick={onBackToStudio}
            className="rounded-lg border border-[#303048] bg-[#1a1a28] px-3 py-1.5 text-xs font-medium text-[#e2e2f0] hover:bg-[#242438]"
          >
            Retour Studio
          </button>
        </div>
      </div>

      {signalError && (
        <div className="rounded-xl border border-[#dc2626]/40 bg-[#dc2626]/12 px-4 py-2.5 text-xs text-[#fca5a5]">
          {signalError}
        </div>
      )}

      {/* Main layout: QR Pairing Card + Live Cameras Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[310px_1fr] land:grid-cols-[270px_1fr]">
        {/* QR Pairing Column */}
        <section className="flex flex-col gap-3 rounded-2xl border border-[#27273c] bg-[#151520] p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-white">Appairage par QR code</h2>
            <button
              type="button"
              onClick={onRegenerateRoom}
              title="Générer un nouveau code de session"
              className="inline-flex items-center gap-1 rounded-md bg-[#202032] px-2 py-1 text-[10px] font-medium text-[#c4b5fd] hover:bg-[#2a2a42]"
            >
              <RefreshCw className="h-3 w-3" />
              Nouveau
            </button>
          </div>

          <div className="mx-auto flex w-full max-w-[220px] items-center justify-center rounded-xl bg-white p-2.5 shadow-inner">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR code d'appairage session ${roomId}`}
                className="aspect-square w-full object-contain"
              />
            ) : (
              <div className="flex aspect-square w-full items-center justify-center text-xs text-gray-500">
                Génération…
              </div>
            )}
          </div>

          <div className="flex items-center justify-between rounded-xl bg-[#0e0e16] px-3 py-2 ring-1 ring-[#27273a]">
            <span className="text-[11px] text-[#9898b0]">Session</span>
            <span className="font-mono text-sm font-bold tracking-wider text-[#c4b5fd]">
              {roomId}
            </span>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#7c3aed] text-xs font-semibold text-white transition-colors hover:bg-[#6d28d9]"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Lien copié !' : 'Copier le lien caméra'}</span>
            </button>
            <p className="text-[10px] leading-relaxed text-[#8e8ea8]">
              1. Ouvrez l’appareil photo d’un autre téléphone et scannez le QR code.
              <br />
              2. Sur ce téléphone, appuyez sur <strong>Connecter cette caméra</strong>.
              <br />
              3. Les flux passent en direct P2P WebRTC (Wi-Fi prioritaire) avec voyant{' '}
              <span className="text-[#f87171]">EN DIRECT</span> /{' '}
              <span className="text-[#4ade80]">APERÇU</span>.
            </p>
          </div>
        </section>

        {/* Live Connected Phones Grid */}
        <section className="flex flex-col gap-3 rounded-2xl border border-[#27273c] bg-[#151520] p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-2 text-xs font-semibold text-white">
              <Smartphone className="h-4 w-4 text-[#a78bfa]" />
              <span>Caméras Wi-Fi connectées ({cameras.length})</span>
            </h2>
            {cameras.length > 0 && (
              <span className="text-[11px] text-[#8e8ea8]">
                Basculer instantanément vers Preview ou Program
              </span>
            )}
          </div>

          {cameras.length === 0 ? (
            <div className="flex min-h-[240px] flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-[#2f2f48] bg-[#0e0e16] p-6 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1d1d2d] text-[#7c3aed]">
                <Smartphone className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-white">
                  En attente d’un téléphone…
                </p>
                <p className="max-w-sm text-xs leading-relaxed text-[#8e8ea8]">
                  Scannez le QR code à gauche avec un autre téléphone (ou collez le lien copié dans
                  un autre onglet navigateur pour tester immédiatement).
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {cameras.map((cam) => {
                const isProgram = cam.tally === 'program';
                const isPreview = cam.tally === 'preview';
                return (
                  <article
                    key={cam.id}
                    className={`flex flex-col overflow-hidden rounded-xl bg-[#0e0e16] transition-all ${
                      isProgram
                        ? 'ring-2 ring-[#ef4444]'
                        : isPreview
                          ? 'ring-2 ring-[#22c55e]'
                          : 'ring-1 ring-[#2a2a40]'
                    }`}
                  >
                    {/* Live Video Preview */}
                    <div className="relative aspect-video w-full overflow-hidden bg-black">
                      <RemoteVideoTile stream={cam.stream} />

                      {/* Top left label & tally */}
                      <div className="pointer-events-none absolute left-2 top-2 flex items-center gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-white ${
                            isProgram
                              ? 'bg-[#dc2626]'
                              : isPreview
                                ? 'bg-[#16a34a]'
                                : 'bg-black/75'
                          }`}
                        >
                          {isProgram ? 'EN DIRECT' : isPreview ? 'APERÇU' : 'PRÊT'}
                        </span>
                        <span className="max-w-[130px] truncate rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white">
                          {cam.label}
                        </span>
                      </div>

                      {/* Real WebRTC telemetry overlay */}
                      {cam.connectionState === 'connected' && (
                        <div className="pointer-events-none absolute bottom-1.5 left-2 right-2 flex items-center justify-between gap-1 text-[10px]">
                          <span className="rounded bg-black/75 px-1.5 py-0.5 font-mono text-[#e2e2f0]">
                            {cam.stats.width > 0
                              ? `${cam.stats.width}×${cam.stats.height}`
                              : 'WebRTC'}
                            {cam.stats.fps > 0 ? ` · ${cam.stats.fps}fps` : ''}
                          </span>
                          {cam.stats.rttMs !== null && (
                            <span className="rounded bg-black/75 px-1.5 py-0.5 font-mono text-[#86efac]">
                              {cam.stats.rttMs} ms
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Error if any */}
                    {cam.error && (
                      <p className="bg-[#dc2626]/20 px-2.5 py-1 text-[10px] text-[#fca5a5]">
                        {cam.error}
                      </p>
                    )}

                    {/* Instant Switching Controls */}
                    <div className="space-y-2 p-2.5">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          disabled={!cam.stream}
                          onClick={() => onPreviewCamera(cam)}
                          className={`inline-flex h-8 items-center justify-center rounded-lg text-[11px] font-semibold transition-colors disabled:opacity-40 ${
                            isPreview
                              ? 'bg-[#16a34a] text-white'
                              : 'bg-[#1f1f30] text-[#86efac] ring-1 ring-[#22c55e]/35 hover:bg-[#16a34a]/25'
                          }`}
                        >
                          Aperçu
                        </button>
                        <button
                          type="button"
                          disabled={!cam.stream}
                          onClick={() => onTakeCameraLive(cam)}
                          className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg text-[11px] font-semibold transition-colors disabled:opacity-40 ${
                            isProgram
                              ? 'bg-[#dc2626] text-white'
                              : 'bg-[#7c3aed] text-white hover:bg-[#6d28d9]'
                          }`}
                        >
                          <Radio className="h-3 w-3" />
                          En direct
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-1">
                        <button
                          type="button"
                          disabled={!cam.stream}
                          onClick={() => onAddCameraToActiveScene(cam)}
                          title="Ajouter comme calque dans la scène active"
                          className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-md bg-[#1c1c2c] px-2 text-[10px] font-medium text-[#d4d4e8] hover:bg-[#282840] disabled:opacity-40"
                        >
                          <Plus className="h-3 w-3" />
                          + Calque
                        </button>
                        <button
                          type="button"
                          onClick={() => onCameraCommand(cam.id, 'flip')}
                          title="Retourner la caméra avant/arrière sur le téléphone"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#1c1c2c] text-[#c4b5fd] hover:bg-[#282840]"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onCameraCommand(cam.id, 'toggle_mute')}
                          title={cam.audioMuted ? 'Réactiver le micro' : 'Couper le micro'}
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-md ${
                            cam.audioMuted
                              ? 'bg-[#dc2626]/25 text-[#fca5a5]'
                              : 'bg-[#1c1c2c] text-[#c4b5fd] hover:bg-[#282840]'
                          }`}
                        >
                          {cam.audioMuted ? (
                            <MicOff className="h-3.5 w-3.5" />
                          ) : (
                            <Mic className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onCameraCommand(cam.id, 'disconnect')}
                          title="Déconnecter cette caméra"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#1c1c2c] text-[#9ca3b8] hover:bg-[#dc2626]/25 hover:text-[#fca5a5]"
                        >
                          <Unplug className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
