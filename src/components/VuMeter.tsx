import type { AudioMetrics } from '../types/studio';

interface VuMeterProps {
  metrics: AudioMetrics;
  muted: boolean;
  active: boolean;
}

const DB_MARKS = [-60, -48, -36, -24, -12, -6, 0];

export function VuMeter({ metrics, muted, active }: VuMeterProps) {
  const rmsPercent = active && !muted ? Math.round(metrics.levelNormalized * 100) : 0;
  const peakHoldPercent = active && !muted ? Math.round(metrics.peakHoldNormalized * 100) : 0;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-[#9aa5b8]">
        <span>Niveau audio (dBFS)</span>
        <span className="font-mono tabular-nums text-[#e8edf5]">
          {!active
            ? 'Inactif'
            : muted
              ? 'Muet'
              : `${metrics.peakDb.toFixed(1).replace('.', ',')} dB`}
        </span>
      </div>

      <div className="relative h-5 w-full overflow-hidden rounded-md bg-[#0b0d11] ring-1 ring-[#252b38]">
        {/* RMS Bar with real broadcast green / amber / red zones */}
        <div
          className="h-full transition-[width] duration-75 ease-out"
          style={{
            width: `${rmsPercent}%`,
            background:
              'linear-gradient(90deg, #16a34a 0%, #22c55e 65%, #eab308 82%, #dc2626 96%)',
          }}
        />

        {/* Peak hold tick */}
        {active && !muted && peakHoldPercent > 1 && (
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-[#f8fafc]"
            style={{ left: `calc(${Math.min(peakHoldPercent, 99.5)}% - 1px)` }}
          />
        )}

        {/* Segment hairline dividers */}
        <div className="pointer-events-none absolute inset-0 flex">
          {Array.from({ length: 24 }).map((_, idx) => (
            <div
              key={idx}
              className="flex-1 border-r border-[#0b0d11]/70 last:border-r-0"
            />
          ))}
        </div>

        {/* Real clipping indicator */}
        {active && !muted && metrics.clipping && (
          <div className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded bg-[#dc2626] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
            CLIP
          </div>
        )}
      </div>

      {/* dB scale labels */}
      <div className="flex justify-between font-mono text-[10px] tabular-nums text-[#7b869a]">
        {DB_MARKS.map((mark) => (
          <span key={mark}>{mark === 0 ? '0' : mark}</span>
        ))}
      </div>
    </div>
  );
}
