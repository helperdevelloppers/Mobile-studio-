import { useEffect, useState } from 'react';
import { Activity, X } from 'lucide-react';
import { formatBytes, formatDuration } from '../engine/codecSupport';
import type { ReplayBufferStatus } from '../engine/ReplayBufferEngine';
import type { StreamRuntimeState } from '../types/streaming';

interface StatsDockProps {
  open: boolean;
  onClose: () => void;
  measuredFps: number;
  targetFps: number;
  outputWidth: number;
  outputHeight: number;
  isRecording: boolean;
  isRecordingPaused: boolean;
  recordingSeconds: number;
  recordedBytes: number;
  replayStatus: ReplayBufferStatus;
  streamState: StreamRuntimeState;
  scenesCount: number;
  sourcesCount: number;
  glRendererName: string;
}

export function StatsDock({
  open,
  onClose,
  measuredFps,
  targetFps,
  outputWidth,
  outputHeight,
  isRecording,
  isRecordingPaused,
  recordingSeconds,
  recordedBytes,
  replayStatus,
  streamState,
  scenesCount,
  sourcesCount,
  glRendererName,
}: StatsDockProps) {
  const [jsHeapMb, setJsHeapMb] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const sample = () => {
      const perf = performance as Performance & {
        memory?: { usedJSHeapSize: number };
      };
      if (perf.memory && typeof perf.memory.usedJSHeapSize === 'number') {
        setJsHeapMb(perf.memory.usedJSHeapSize / (1024 * 1024));
      } else {
        setJsHeapMb(null);
      }
    };
    sample();
    const id = window.setInterval(sample, 1000);
    return () => window.clearInterval(id);
  }, [open]);

  if (!open) return null;

  const avgRecordKbps =
    isRecording && recordingSeconds > 0.5
      ? Math.round((recordedBytes * 8) / recordingSeconds / 1000)
      : 0;
  const fpsHealth =
    measuredFps === 0
      ? 'text-[#9ca3b8]'
      : measuredFps >= targetFps * 0.85
        ? 'text-[#4ade80]'
        : measuredFps >= targetFps * 0.6
          ? 'text-[#fbbf24]'
          : 'text-[#f87171]';

  return (
    <aside
      aria-label="Statistiques Studio"
      className="fixed bottom-16 right-3 z-40 w-[290px] overflow-hidden rounded-2xl border border-[#2e2e46] bg-[#141420]/95 shadow-2xl backdrop-blur-md md:bottom-4 md:right-4"
    >
      <div className="flex items-center justify-between border-b border-[#242438] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#a78bfa]" />
          <h2 className="text-xs font-semibold text-white">Statistiques</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer les statistiques"
          className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#9ca3b8] hover:bg-[#232336] hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <dl className="divide-y divide-[#202032] px-3.5 py-1 text-[11px]">
        <div className="flex items-center justify-between py-2">
          <dt className="text-[#9ca3b8]">Cadence réelle</dt>
          <dd className={`font-mono font-semibold tabular-nums ${fpsHealth}`}>
            {measuredFps > 0 ? Math.round(measuredFps) : '—'} / {targetFps} IPS
          </dd>
        </div>

        <div className="flex items-center justify-between py-2">
          <dt className="text-[#9ca3b8]">Résolution</dt>
          <dd className="font-mono tabular-nums text-[#f4f4f8]">
            {outputWidth} × {outputHeight}
          </dd>
        </div>

        <div className="flex items-center justify-between py-2">
          <dt className="text-[#9ca3b8]">Enregistrement</dt>
          <dd className="font-mono tabular-nums text-[#f4f4f8]">
            {isRecording
              ? `${isRecordingPaused ? 'PAUSE' : formatDuration(recordingSeconds)} · ${formatBytes(recordedBytes)}`
              : 'Inactif'}
          </dd>
        </div>

        {isRecording && avgRecordKbps > 0 && (
          <div className="flex items-center justify-between py-2">
            <dt className="text-[#9ca3b8]">Débit enreg. moyen</dt>
            <dd className="font-mono tabular-nums text-[#4ade80]">
              {avgRecordKbps.toLocaleString('fr-FR')} kbps
            </dd>
          </div>
        )}

        <div className="flex items-center justify-between py-2">
          <dt className="text-[#9ca3b8]">Replay Buffer</dt>
          <dd className="font-mono tabular-nums text-[#c4b5fd]">
            {replayStatus.active
              ? `${Math.round(replayStatus.bufferedSec)} s / ${replayStatus.windowSec} s`
              : 'Arrêté'}
          </dd>
        </div>

        <div className="flex items-center justify-between py-2">
          <dt className="text-[#9ca3b8]">Direct (Stream)</dt>
          <dd className="font-mono tabular-nums text-[#f4f4f8]">
            {streamState.status === 'live'
              ? `${streamState.measuredKbps.toLocaleString('fr-FR')} kbps · ${formatBytes(streamState.bytesSent)}`
              : streamState.status === 'connecting'
                ? 'Connexion…'
                : 'Hors ligne'}
          </dd>
        </div>

        <div className="flex items-center justify-between py-2">
          <dt className="text-[#9ca3b8]">Scènes / Sources</dt>
          <dd className="font-mono tabular-nums text-[#f4f4f8]">
            {scenesCount} sc. · {sourcesCount} src.
          </dd>
        </div>

        {jsHeapMb !== null && (
          <div className="flex items-center justify-between py-2">
            <dt className="text-[#9ca3b8]">Mémoire JS</dt>
            <dd className="font-mono tabular-nums text-[#e2e2f0]">
              {jsHeapMb.toFixed(1)} Mo
            </dd>
          </div>
        )}

        <div className="py-2">
          <dt className="text-[#9ca3b8]">Rendu GPU</dt>
          <dd className="mt-0.5 truncate font-mono text-[10px] text-[#c7c7dd]">
            {glRendererName}
          </dd>
        </div>
      </dl>
    </aside>
  );
}
