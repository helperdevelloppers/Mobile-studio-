import { useRef, useState } from 'react';
import { ChevronDown, ChevronRight, RotateCcw, Upload, X } from 'lucide-react';
import {
  BLEND_MODES,
  CHROMA_COLOR_PRESETS,
  LUT_PRESETS,
  MASK_SHAPES,
  VIDEO_FILTER_CATALOG,
  countActiveVideoFilters,
  createDefaultVideoFilters,
  getVideoFilters,
  type BlendModeId,
  type LutPresetId,
  type MaskShapeId,
  type VideoFilterChain,
  type VideoFilterKey,
} from '../types/videoFilters';

interface VideoFiltersPanelProps {
  sourceId: string;
  filters?: VideoFilterChain;
  onChange: (filters: VideoFilterChain) => void;
  onLoadLutFile: (sourceId: string, file: File) => Promise<{ size: number }>;
  onClearLutFile: (sourceId: string) => void;
  onLoadMaskFile: (sourceId: string, file: File) => Promise<void>;
  onClearMaskFile: (sourceId: string) => void;
}

export function VideoFiltersPanel({
  sourceId,
  filters: rawFilters,
  onChange,
  onLoadLutFile,
  onClearLutFile,
  onLoadMaskFile,
  onClearMaskFile,
}: VideoFiltersPanelProps) {
  const filters = getVideoFilters(rawFilters);
  const activeCount = countActiveVideoFilters(filters);
  const [expandedKey, setExpandedKey] = useState<VideoFilterKey | null>('chromaKey');
  const [lutInfo, setLutInfo] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const lutInputRef = useRef<HTMLInputElement | null>(null);
  const maskInputRef = useRef<HTMLInputElement | null>(null);

  const patchFilter = <K extends VideoFilterKey>(
    key: K,
    patch: Partial<VideoFilterChain[K]>
  ) => {
    onChange({
      ...filters,
      [key]: {
        ...filters[key],
        ...patch,
      },
    });
  };

  const handleToggle = (key: VideoFilterKey) => {
    const nextEnabled = !filters[key].enabled;
    patchFilter(key, { enabled: nextEnabled } as Partial<VideoFilterChain[typeof key]>);
    if (nextEnabled) setExpandedKey(key);
  };

  const handleResetAll = () => {
    onClearLutFile(sourceId);
    onClearMaskFile(sourceId);
    setLutInfo(null);
    setUploadError(null);
    onChange(createDefaultVideoFilters());
  };

  const handleLutPicked = async (file: File) => {
    setUploadError(null);
    try {
      const { size } = await onLoadLutFile(sourceId, file);
      setLutInfo(`${file.name} (${size}³)`);
      patchFilter('lut', { enabled: true, preset: 'custom', fileName: file.name });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Fichier .cube invalide.');
    }
  };

  const handleMaskPicked = async (file: File) => {
    setUploadError(null);
    try {
      await onLoadMaskFile(sourceId, file);
      patchFilter('mask', { enabled: true, shape: 'custom', fileName: file.name });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Image de masque invalide.');
    }
  };

  return (
    <div className="space-y-3">
      {/* Hidden file pickers */}
      <input
        ref={lutInputRef}
        type="file"
        accept=".cube,text/plain"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleLutPicked(file);
          e.target.value = '';
        }}
      />
      <input
        ref={maskInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleMaskPicked(file);
          e.target.value = '';
        }}
      />

      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#e8edf5]">
          13 filtres GPU{activeCount > 0 ? ` · ${activeCount} actif${activeCount > 1 ? 's' : ''}` : ''}
        </span>
        <button
          type="button"
          disabled={activeCount === 0}
          onClick={handleResetAll}
          className="inline-flex min-h-[30px] items-center gap-1 rounded-md bg-[#151921] px-2.5 text-[11px] font-medium text-[#b4bed0] ring-1 ring-[#252b38] hover:text-white disabled:opacity-35"
        >
          <RotateCcw className="h-3 w-3" />
          <span>Réinitialiser</span>
        </button>
      </div>

      {uploadError && (
        <p className="rounded-lg bg-[#dc2626]/12 px-3 py-2 text-[11px] text-[#fca5a5] ring-1 ring-[#dc2626]/30">
          {uploadError}
        </p>
      )}

      <div className="divide-y divide-[#252b38] overflow-hidden rounded-lg bg-[#0e1014] ring-1 ring-[#252b38]">
        {VIDEO_FILTER_CATALOG.map((meta) => {
          const isEnabled = filters[meta.key].enabled;
          const isExpanded = expandedKey === meta.key;

          return (
            <div key={meta.key} className="bg-[#0e1014]">
              {/* Filter header row */}
              <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                <button
                  type="button"
                  onClick={() => setExpandedKey(isExpanded ? null : meta.key)}
                  className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                >
                  {isExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#8e98aa]" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#687387]" />
                  )}
                  <span className="min-w-0">
                    <span
                      className={`block truncate text-xs font-medium ${
                        isEnabled ? 'text-[#93c5fd]' : 'text-[#e8edf5]'
                      }`}
                    >
                      {meta.label}
                    </span>
                    <span className="block truncate text-[10px] text-[#7b869a]">
                      {meta.shortDesc}
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={isEnabled}
                  aria-label={`${isEnabled ? 'Désactiver' : 'Activer'} ${meta.label}`}
                  onClick={() => handleToggle(meta.key)}
                  className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${
                    isEnabled ? 'bg-[#3b82f6]' : 'bg-[#252b38]'
                  }`}
                >
                  <span
                    className={`block h-4 w-4 rounded-full bg-white transition-transform ${
                      isEnabled ? 'translate-x-5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Expanded real controls */}
              {isExpanded && (
                <div className="space-y-3 border-t border-[#1e2430] bg-[#12151c]/70 px-3 py-3 text-xs">
                  {meta.key === 'chromaKey' && (
                    <>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {CHROMA_COLOR_PRESETS.map((p) => (
                          <button
                            key={p.hex}
                            type="button"
                            onClick={() => patchFilter('chromaKey', { colorHex: p.hex })}
                            className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-md px-2 text-[11px] ring-1 ${
                              filters.chromaKey.colorHex.toLowerCase() === p.hex
                                ? 'bg-[#1f2633] text-white ring-[#3b82f6]'
                                : 'bg-[#0e1014] text-[#9aa5b8] ring-[#252b38]'
                            }`}
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: p.hex }}
                            />
                            <span>{p.label}</span>
                          </button>
                        ))}
                        <input
                          type="color"
                          aria-label="Couleur chroma key personnalisée"
                          value={filters.chromaKey.colorHex}
                          onChange={(e) => patchFilter('chromaKey', { colorHex: e.target.value })}
                          className="h-7 w-9 cursor-pointer rounded bg-[#0b0d11] p-0.5 ring-1 ring-[#252b38]"
                        />
                      </div>
                      <FilterSlider
                        label="Similarité"
                        min={1}
                        max={80}
                        value={Math.round(filters.chromaKey.similarity * 100)}
                        display={`${Math.round(filters.chromaKey.similarity * 100)} %`}
                        onChange={(v) => patchFilter('chromaKey', { similarity: v / 100 })}
                      />
                      <FilterSlider
                        label="Douceur des bords"
                        min={1}
                        max={40}
                        value={Math.round(filters.chromaKey.smoothness * 100)}
                        display={`${Math.round(filters.chromaKey.smoothness * 100)} %`}
                        onChange={(v) => patchFilter('chromaKey', { smoothness: v / 100 })}
                      />
                      <FilterSlider
                        label="Réduction de spill"
                        min={0}
                        max={100}
                        value={Math.round(filters.chromaKey.spill * 100)}
                        display={`${Math.round(filters.chromaKey.spill * 100)} %`}
                        onChange={(v) => patchFilter('chromaKey', { spill: v / 100 })}
                      />
                    </>
                  )}

                  {meta.key === 'colorKey' && (
                    <>
                      <label className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#9aa5b8]">Couleur à découper</span>
                        <input
                          type="color"
                          value={filters.colorKey.colorHex}
                          onChange={(e) => patchFilter('colorKey', { colorHex: e.target.value })}
                          className="h-8 w-16 cursor-pointer rounded bg-[#0b0d11] p-0.5 ring-1 ring-[#252b38]"
                        />
                      </label>
                      <FilterSlider
                        label="Similarité RGB"
                        min={1}
                        max={80}
                        value={Math.round(filters.colorKey.similarity * 100)}
                        display={`${Math.round(filters.colorKey.similarity * 100)} %`}
                        onChange={(v) => patchFilter('colorKey', { similarity: v / 100 })}
                      />
                      <FilterSlider
                        label="Douceur"
                        min={1}
                        max={40}
                        value={Math.round(filters.colorKey.smoothness * 100)}
                        display={`${Math.round(filters.colorKey.smoothness * 100)} %`}
                        onChange={(v) => patchFilter('colorKey', { smoothness: v / 100 })}
                      />
                    </>
                  )}

                  {meta.key === 'lumaKey' && (
                    <>
                      <FilterSlider
                        label="Luminance min"
                        min={0}
                        max={100}
                        value={Math.round(filters.lumaKey.minLuma * 100)}
                        display={`${Math.round(filters.lumaKey.minLuma * 100)} %`}
                        onChange={(v) =>
                          patchFilter('lumaKey', {
                            minLuma: Math.min(v / 100, filters.lumaKey.maxLuma),
                          })
                        }
                      />
                      <FilterSlider
                        label="Luminance max"
                        min={0}
                        max={100}
                        value={Math.round(filters.lumaKey.maxLuma * 100)}
                        display={`${Math.round(filters.lumaKey.maxLuma * 100)} %`}
                        onChange={(v) =>
                          patchFilter('lumaKey', {
                            maxLuma: Math.max(v / 100, filters.lumaKey.minLuma),
                          })
                        }
                      />
                      <FilterSlider
                        label="Douceur"
                        min={1}
                        max={30}
                        value={Math.round(filters.lumaKey.smoothness * 100)}
                        display={`${Math.round(filters.lumaKey.smoothness * 100)} %`}
                        onChange={(v) => patchFilter('lumaKey', { smoothness: v / 100 })}
                      />
                    </>
                  )}

                  {meta.key === 'colorCorrection' && (
                    <div className="space-y-2.5">
                      <FilterSlider
                        label="Gamma"
                        min={20}
                        max={250}
                        value={Math.round(filters.colorCorrection.gamma * 100)}
                        display={filters.colorCorrection.gamma.toFixed(2)}
                        onChange={(v) => patchFilter('colorCorrection', { gamma: v / 100 })}
                      />
                      <FilterSlider
                        label="Luminosité"
                        min={-50}
                        max={50}
                        value={Math.round(filters.colorCorrection.brightness * 100)}
                        display={`${filters.colorCorrection.brightness >= 0 ? '+' : ''}${Math.round(
                          filters.colorCorrection.brightness * 100
                        )} %`}
                        onChange={(v) => patchFilter('colorCorrection', { brightness: v / 100 })}
                      />
                      <FilterSlider
                        label="Contraste"
                        min={20}
                        max={250}
                        value={Math.round(filters.colorCorrection.contrast * 100)}
                        display={`${Math.round(filters.colorCorrection.contrast * 100)} %`}
                        onChange={(v) => patchFilter('colorCorrection', { contrast: v / 100 })}
                      />
                      <FilterSlider
                        label="Saturation"
                        min={0}
                        max={250}
                        value={Math.round(filters.colorCorrection.saturation * 100)}
                        display={`${Math.round(filters.colorCorrection.saturation * 100)} %`}
                        onChange={(v) => patchFilter('colorCorrection', { saturation: v / 100 })}
                      />
                      <FilterSlider
                        label="Teinte (Hue)"
                        min={-180}
                        max={180}
                        value={Math.round(filters.colorCorrection.hue)}
                        display={`${Math.round(filters.colorCorrection.hue)}°`}
                        onChange={(v) => patchFilter('colorCorrection', { hue: v })}
                      />
                      <FilterSlider
                        label="Opacité"
                        min={0}
                        max={100}
                        value={Math.round(filters.colorCorrection.opacity * 100)}
                        display={`${Math.round(filters.colorCorrection.opacity * 100)} %`}
                        onChange={(v) => patchFilter('colorCorrection', { opacity: v / 100 })}
                      />
                    </div>
                  )}

                  {meta.key === 'lut' && (
                    <>
                      <select
                        value={filters.lut.preset}
                        onChange={(e) =>
                          patchFilter('lut', { preset: e.target.value as LutPresetId })
                        }
                        aria-label="Préréglage LUT"
                        className="h-9 w-full rounded-lg bg-[#0b0d11] px-2.5 text-xs text-[#e8edf5] ring-1 ring-[#252b38]"
                      >
                        {LUT_PRESETS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => lutInputRef.current?.click()}
                          className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1c212b] px-2.5 text-[11px] font-medium text-[#e8edf5] ring-1 ring-[#2e3646]"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>Importer .cube</span>
                        </button>
                        {filters.lut.fileName && (
                          <button
                            type="button"
                            onClick={() => {
                              onClearLutFile(sourceId);
                              setLutInfo(null);
                              patchFilter('lut', { preset: 'cinema', fileName: undefined });
                            }}
                            aria-label="Retirer la LUT personnalisée"
                            className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg bg-[#1c212b] text-[#9aa5b8] ring-1 ring-[#2e3646] hover:text-white"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      {(lutInfo || filters.lut.fileName) && (
                        <p className="truncate font-mono text-[10px] text-[#93c5fd]">
                          {lutInfo ?? filters.lut.fileName}
                        </p>
                      )}
                      <FilterSlider
                        label="Intensité"
                        min={0}
                        max={100}
                        value={Math.round(filters.lut.intensity * 100)}
                        display={`${Math.round(filters.lut.intensity * 100)} %`}
                        onChange={(v) => patchFilter('lut', { intensity: v / 100 })}
                      />
                    </>
                  )}

                  {meta.key === 'mask' && (
                    <>
                      <select
                        value={filters.mask.shape}
                        onChange={(e) =>
                          patchFilter('mask', { shape: e.target.value as MaskShapeId })
                        }
                        aria-label="Forme du masque"
                        className="h-9 w-full rounded-lg bg-[#0b0d11] px-2.5 text-xs text-[#e8edf5] ring-1 ring-[#252b38]"
                      >
                        {MASK_SHAPES.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                      {filters.mask.shape === 'custom' && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => maskInputRef.current?.click()}
                            className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1c212b] px-2.5 text-[11px] font-medium text-[#e8edf5] ring-1 ring-[#2e3646]"
                          >
                            <Upload className="h-3.5 w-3.5" />
                            <span>Choisir image masque</span>
                          </button>
                          {filters.mask.fileName && (
                            <button
                              type="button"
                              onClick={() => {
                                onClearMaskFile(sourceId);
                                patchFilter('mask', { shape: 'rounded', fileName: undefined });
                              }}
                              aria-label="Retirer le masque personnalisé"
                              className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg bg-[#1c212b] text-[#9aa5b8] ring-1 ring-[#2e3646]"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                      {filters.mask.shape === 'rounded' && (
                        <FilterSlider
                          label="Rayon des coins"
                          min={0}
                          max={48}
                          value={Math.round(filters.mask.radiusPct)}
                          display={`${Math.round(filters.mask.radiusPct)} %`}
                          onChange={(v) => patchFilter('mask', { radiusPct: v })}
                        />
                      )}
                      <FilterSlider
                        label="Contour progressif"
                        min={1}
                        max={40}
                        value={Math.round(filters.mask.softness * 100)}
                        display={`${Math.round(filters.mask.softness * 100)} %`}
                        onChange={(v) => patchFilter('mask', { softness: v / 100 })}
                      />
                      <label className="flex items-center justify-between text-[11px] text-[#b4bed0]">
                        <span>Inverser le masque</span>
                        <input
                          type="checkbox"
                          checked={filters.mask.invert}
                          onChange={(e) => patchFilter('mask', { invert: e.target.checked })}
                          className="h-4 w-4 accent-[#3b82f6]"
                        />
                      </label>
                    </>
                  )}

                  {meta.key === 'blend' && (
                    <>
                      <select
                        value={filters.blend.mode}
                        onChange={(e) =>
                          patchFilter('blend', { mode: e.target.value as BlendModeId })
                        }
                        aria-label="Mode de fusion"
                        className="h-9 w-full rounded-lg bg-[#0b0d11] px-2.5 text-xs text-[#e8edf5] ring-1 ring-[#252b38]"
                      >
                        {BLEND_MODES.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                      <FilterSlider
                        label="Opacité de fusion"
                        min={0}
                        max={100}
                        value={Math.round(filters.blend.opacity * 100)}
                        display={`${Math.round(filters.blend.opacity * 100)} %`}
                        onChange={(v) => patchFilter('blend', { opacity: v / 100 })}
                      />
                    </>
                  )}

                  {meta.key === 'blur' && (
                    <FilterSlider
                      label="Rayon de flou"
                      min={0}
                      max={100}
                      value={Math.round(filters.blur.radius * 10)}
                      display={`${filters.blur.radius.toFixed(1)} px`}
                      onChange={(v) => patchFilter('blur', { radius: v / 10 })}
                    />
                  )}

                  {meta.key === 'sharpen' && (
                    <FilterSlider
                      label="Intensité netteté"
                      min={0}
                      max={200}
                      value={Math.round(filters.sharpen.strength * 100)}
                      display={`${Math.round(filters.sharpen.strength * 100)} %`}
                      onChange={(v) => patchFilter('sharpen', { strength: v / 100 })}
                    />
                  )}

                  {meta.key === 'crop' && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <FilterSlider
                        label="Haut"
                        min={0}
                        max={45}
                        value={Math.round(filters.crop.top)}
                        display={`${Math.round(filters.crop.top)} %`}
                        onChange={(v) => patchFilter('crop', { top: v })}
                      />
                      <FilterSlider
                        label="Bas"
                        min={0}
                        max={45}
                        value={Math.round(filters.crop.bottom)}
                        display={`${Math.round(filters.crop.bottom)} %`}
                        onChange={(v) => patchFilter('crop', { bottom: v })}
                      />
                      <FilterSlider
                        label="Gauche"
                        min={0}
                        max={45}
                        value={Math.round(filters.crop.left)}
                        display={`${Math.round(filters.crop.left)} %`}
                        onChange={(v) => patchFilter('crop', { left: v })}
                      />
                      <FilterSlider
                        label="Droite"
                        min={0}
                        max={45}
                        value={Math.round(filters.crop.right)}
                        display={`${Math.round(filters.crop.right)} %`}
                        onChange={(v) => patchFilter('crop', { right: v })}
                      />
                    </div>
                  )}

                  {meta.key === 'scale' && (
                    <>
                      <FilterSlider
                        label="Facteur d’échelle"
                        min={20}
                        max={200}
                        value={Math.round(filters.scale.factor * 100)}
                        display={`${Math.round(filters.scale.factor * 100)} %`}
                        onChange={(v) => patchFilter('scale', { factor: v / 100 })}
                      />
                      <label className="flex items-center justify-between text-[11px] text-[#b4bed0]">
                        <span>Effet pixellisé (réduction &lt; 100 %)</span>
                        <input
                          type="checkbox"
                          checked={filters.scale.pixelate}
                          onChange={(e) => patchFilter('scale', { pixelate: e.target.checked })}
                          className="h-4 w-4 accent-[#3b82f6]"
                        />
                      </label>
                    </>
                  )}

                  {meta.key === 'scroll' && (
                    <>
                      <FilterSlider
                        label="Vitesse horizontale"
                        min={-100}
                        max={100}
                        value={Math.round(filters.scroll.speedX)}
                        display={`${Math.round(filters.scroll.speedX)} %/s`}
                        onChange={(v) => patchFilter('scroll', { speedX: v })}
                      />
                      <FilterSlider
                        label="Vitesse verticale"
                        min={-100}
                        max={100}
                        value={Math.round(filters.scroll.speedY)}
                        display={`${Math.round(filters.scroll.speedY)} %/s`}
                        onChange={(v) => patchFilter('scroll', { speedY: v })}
                      />
                    </>
                  )}

                  {meta.key === 'delay' && (
                    <>
                      <FilterSlider
                        label="Retard vidéo"
                        min={0}
                        max={3000}
                        step={50}
                        value={Math.round(filters.delay.delayMs)}
                        display={`${Math.round(filters.delay.delayMs)} ms`}
                        onChange={(v) => patchFilter('delay', { delayMs: v })}
                      />
                      <p className="text-[10px] leading-relaxed text-[#8e98aa]">
                        Tampon circulaire plafonné à 3 000 ms (420 px / ~20 IPS) pour préserver la
                        mémoire vive sur téléphone et tablette.
                      </p>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FilterSlider({
  label,
  min,
  max,
  step = 1,
  value,
  display,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  display: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <div className="flex justify-between text-[11px] text-[#8e98aa]">
        <span>{label}</span>
        <span className="font-mono tabular-nums text-[#e8edf5]">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="studio-slider w-full"
      />
    </label>
  );
}
