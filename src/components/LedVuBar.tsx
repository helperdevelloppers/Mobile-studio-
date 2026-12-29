import type { AudioMetrics } from '../types/studio';

interface LedVuBarProps {
  metrics: AudioMetrics;
  muted: boolean;
  active: boolean;
  segments?: number;
}

/**
 * Segmented broadcast LED VU meter driven directly by real Web Audio RMS/peak values.
 */
export function LedVuBar({ metrics, muted, active, segments = 18 }: LedVuBarProps) {
  const level = muted || !active ? 0 : Math.max(0, Math.min(1, metrics.peakNormalized));
  const litCount = Math.round(level * segments);

  return (
    <div
      className="flex h-2.5 items-center gap-[2px]"
      aria-label={`Niveau audio ${muted ? 'muet' : `${Math.round(metrics.rmsDb)} dB`}`}
    >
      {Array.from({ length: segments }).map((_, i) => {
        const isLit = i < litCount;
        const ratio = i / segments;
        const activeColor =
          ratio > 0.85
            ? 'bg-[#ef4444]'
            : ratio > 0.68
              ? 'bg-[#eab308]'
              : 'bg-[#22c55e]';
        return (
          <span
            key={i}
            className={`h-full flex-1 rounded-[1px] transition-colors duration-75 ${
              isLit ? activeColor : 'bg-[#262638]'
            }`}
          />
        );
      })}
    </div>
  );
}
