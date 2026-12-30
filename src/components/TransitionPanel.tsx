import { useRef } from 'react';
import { Trash2, Upload } from 'lucide-react';
import {
  DIRECTION_OPTIONS,
  LUMA_PRESETS,
  TRANSITION_CATALOG,
  type TransitionConfig,
  type TransitionType,
} from '../types/transitions';

interface TransitionPanelProps {
  config: TransitionConfig;
  hasCustomStinger: boolean;
  onChange: (patch: Partial<TransitionConfig>) => void;
  onLoadLumaMask: (file: File) => void;
  onLoadStingerVideo: (file: File) => void;
  onClearStingerVideo: () => void;
}

export function TransitionPanel({
  config,
  hasCustomStinger,
  onChange,
  onLoadLumaMask,
  onLoadStingerVideo,
  onClearStingerVideo,
}: TransitionPanelProps) {
  const maskInputRef = useRef<HTMLInputElement | null>(null);
  const stingerInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="space-y-4">
      <input
        ref={maskInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onLoadLumaMask(f);
          e.target.value = '';
        }}
      />
      <input
        ref={stingerInputRef}
        type="file"
        accept="video/webm,video/mp4"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onLoadStingerVideo(f);
          e.target.value = '';
        }}
      />

      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-[#9aa5b8]">Type de transition</span>
        <select
          value={config.type}
          onChange={(e) => onChange({ type: e.target.value as TransitionType })}
          className="h-10 w-full rounded-lg bg-[#0b0d11] px-3 text-xs font-medium text-[#e8edf5] ring-1 ring-[#252b38] focus:outline-none focus:ring-[#3b82f6]"
        >
          {TRANSITION_CATALOG.map((item) => (
            <option key={item.type} value={item.type}>
              {item.label}
            </option>
          ))}
        </select>
      </label>

      {config.type !== 'cut' && (
        <label className="block space-y-1.5">
          <div className="flex justify-between text-xs">
            <span className="text-[#9aa5b8]">Durée</span>
            <span className="font-mono tabular-nums text-[#e8edf5]">
              {config.durationMs} ms
            </span>
          </div>
          <input
            type="range"
            min={100}
            max={3000}
            step={50}
            value={config.durationMs}
            onChange={(e) => onChange({ durationMs: Number(e.target.value) })}
            className="studio-slider w-full"
          />
          <div className="flex justify-between font-mono text-[10px] text-[#687387]">
            <span>100 ms</span>
            <span>1500 ms</span>
            <span>3000 ms</span>
          </div>
        </label>
      )}

      {config.type === 'dip_color' && (
        <div className="space-y-2 border-t border-[#252b38] pt-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#9aa5b8]">Couleur du fondu</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onChange({ dipColorHex: '#000000' })}
                className="rounded-md bg-[#151921] px-2.5 py-1 text-[11px] font-medium text-[#e8edf5] ring-1 ring-[#252b38]"
              >
                Noir
              </button>
              <button
                type="button"
                onClick={() => onChange({ dipColorHex: '#ffffff' })}
                className="rounded-md bg-[#151921] px-2.5 py-1 text-[11px] font-medium text-[#e8edf5] ring-1 ring-[#252b38]"
              >
                Blanc
              </button>
              <input
                type="color"
                value={config.dipColorHex}
                onChange={(e) => onChange({ dipColorHex: e.target.value })}
                aria-label="Couleur personnalisée"
                className="h-8 w-10 cursor-pointer rounded bg-[#0b0d11] p-0.5 ring-1 ring-[#252b38]"
              />
            </div>
          </div>
        </div>
      )}

      {(config.type === 'slide' || config.type === 'push' || config.type === 'wipe') && (
        <div className="space-y-2 border-t border-[#252b38] pt-3">
          <span className="block text-xs text-[#9aa5b8]">Direction</span>
          <div className="grid grid-cols-4 gap-1.5">
            {DIRECTION_OPTIONS.map((dir) => (
              <button
                key={dir.id}
                type="button"
                onClick={() => onChange({ direction: dir.id })}
                className={`min-h-[34px] rounded-lg text-xs font-medium ring-1 transition-colors ${
                  config.direction === dir.id
                    ? 'bg-[#3b82f6]/15 text-[#93c5fd] ring-[#3b82f6]/45'
                    : 'bg-[#151921] text-[#9aa5b8] ring-[#252b38] hover:text-white'
                }`}
              >
                {dir.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {config.type === 'luma_wipe' && (
        <div className="space-y-3 border-t border-[#252b38] pt-3">
          <label className="block space-y-1.5">
            <span className="text-xs text-[#9aa5b8]">Masque de luminance (GPU)</span>
            <select
              value={config.lumaPreset}
              onChange={(e) =>
                onChange({ lumaPreset: e.target.value as TransitionConfig['lumaPreset'] })
              }
              className="h-9 w-full rounded-lg bg-[#0b0d11] px-2.5 text-xs text-[#e8edf5] ring-1 ring-[#252b38]"
            >
              {LUMA_PRESETS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>

          {config.lumaPreset === 'custom' && (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => maskInputRef.current?.click()}
                className="inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg bg-[#1c212b] px-3 text-xs font-medium text-[#e8edf5] ring-1 ring-[#252b38] hover:bg-[#252c39]"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>
                  {config.lumaMaskFileName ? 'Changer le masque' : 'Importer masque N&B (PNG/JPG)'}
                </span>
              </button>
              {config.lumaMaskFileName && (
                <p className="truncate font-mono text-[11px] text-[#8e98aa]">
                  {config.lumaMaskFileName}
                </p>
              )}
            </div>
          )}

          <label className="block space-y-1">
            <div className="flex justify-between text-xs text-[#9aa5b8]">
              <span>Adoucissement</span>
              <span className="font-mono tabular-nums text-[#e8edf5]">
                {Math.round(config.lumaSoftness * 100)} %
              </span>
            </div>
            <input
              type="range"
              min={2}
              max={40}
              value={Math.round(config.lumaSoftness * 100)}
              onChange={(e) => onChange({ lumaSoftness: Number(e.target.value) / 100 })}
              className="studio-slider w-full"
            />
          </label>

          <button
            type="button"
            onClick={() => onChange({ lumaInverted: !config.lumaInverted })}
            className={`min-h-[36px] w-full rounded-lg px-3 text-xs font-medium ring-1 ${
              config.lumaInverted
                ? 'bg-[#3b82f6]/15 text-[#93c5fd] ring-[#3b82f6]/45'
                : 'bg-[#151921] text-[#9aa5b8] ring-[#252b38]'
            }`}
          >
            Inverser le masque : {config.lumaInverted ? 'Oui' : 'Non'}
          </button>
        </div>
      )}

      {config.type === 'stinger' && (
        <div className="space-y-3 border-t border-[#252b38] pt-3">
          <p className="text-[11px] leading-relaxed text-[#9aa5b8]">
            Importez une vidéo locale (WebM avec alpha ou MP4), ou utilisez le volet graphique
            intégré pour tester le point de coupure.
          </p>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => stingerInputRef.current?.click()}
              className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1c212b] px-3 text-xs font-medium text-[#e8edf5] ring-1 ring-[#252b38] hover:bg-[#252c39]"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{hasCustomStinger ? 'Changer la vidéo' : 'Vidéo stinger locale'}</span>
            </button>
            {hasCustomStinger && (
              <button
                type="button"
                onClick={onClearStingerVideo}
                aria-label="Retirer la vidéo stinger"
                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg bg-[#151921] text-[#9aa5b8] ring-1 ring-[#252b38] hover:text-[#fca5a5]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {config.stingerFileName && hasCustomStinger && (
            <p className="truncate font-mono text-[11px] text-[#8e98aa]">
              {config.stingerFileName}
            </p>
          )}

          {!hasCustomStinger && (
            <label className="flex items-center justify-between gap-2">
              <span className="text-xs text-[#9aa5b8]">Couleur du volet intégré</span>
              <input
                type="color"
                value={config.stingerColorHex}
                onChange={(e) => onChange({ stingerColorHex: e.target.value })}
                className="h-8 w-14 cursor-pointer rounded bg-[#0b0d11] p-0.5 ring-1 ring-[#252b38]"
              />
            </label>
          )}

          <label className="block space-y-1">
            <div className="flex justify-between text-xs text-[#9aa5b8]">
              <span>Point de coupure</span>
              <span className="font-mono tabular-nums text-[#e8edf5]">
                {config.stingerCutPointPct} %
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={90}
              step={5}
              value={config.stingerCutPointPct}
              onChange={(e) => onChange({ stingerCutPointPct: Number(e.target.value) })}
              className="studio-slider w-full"
            />
          </label>
        </div>
      )}

      <button
        type="button"
        onClick={() =>
          onChange({ swapPreviewAfterTransition: !config.swapPreviewAfterTransition })
        }
        className={`flex min-h-[38px] w-full items-center justify-between rounded-lg px-3 text-xs font-medium ring-1 ${
          config.swapPreviewAfterTransition
            ? 'bg-[#1c212b] text-[#e8edf5] ring-[#3b82f6]/45'
            : 'bg-[#151921] text-[#9aa5b8] ring-[#252b38]'
        }`}
      >
        <span>Échanger Aperçu / Programme</span>
        <span>{config.swapPreviewAfterTransition ? 'Oui' : 'Non'}</span>
      </button>
    </div>
  );
}
