import { useState } from 'react';
import {
  Bluetooth,
  Headphones,
  Mic,
  MicOff,
  RefreshCw,
  RotateCcw,
  Speaker,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  DEFAULT_AUDIO_FILTERS,
  MONITOR_MODE_LABELS,
  type AudioFilterChain,
  type AudioTrackSettings,
  type MixerTrackInfo,
  type MonitorMode,
} from '../types/audio';
import type { AudioMetrics } from '../types/studio';
import { VuMeter } from './VuMeter';

interface AudioMixerViewProps {
  tracks: MixerTrackInfo[];
  masterMetrics: AudioMetrics;
  masterGain: number;
  masterMuted: boolean;
  micActive: boolean;
  testToneEnabled: boolean;
  audioSampleRate: number | null;
  audioOutputs: MediaDeviceInfo[];
  selectedAudioOutputId: string;
  masterMonitorEnabled: boolean;
  outputRoutingSupported: boolean;
  canPickAudioOutput: boolean;
  audioOutputError: string | null;
  onStartMic: () => void;
  onToggleTestTone: () => void;
  onChangeMasterGain: (gain: number) => void;
  onToggleMasterMute: () => void;
  onToggleMasterMonitor: () => void;
  onSelectAudioOutput: (deviceId: string) => void;
  onPickAudioOutput: () => void;
  onRefreshDevices: () => void;
  onUpdateTrackSettings: (trackId: string, patch: Partial<AudioTrackSettings>) => void;
  onUpdateTrackFilters: (trackId: string, filters: AudioFilterChain) => void;
}

function classifyOutputLabel(label: string, index: number): {
  kind: 'bluetooth' | 'wired' | 'speaker' | 'generic';
  display: string;
} {
  const lower = label.toLowerCase();
  if (!label) {
    return { kind: 'generic', display: `Sortie audio ${index + 1}` };
  }
  if (
    lower.includes('bluetooth') ||
    lower.includes('airpods') ||
    lower.includes('buds') ||
    lower.includes('bt ') ||
    lower.includes('wh-') ||
    lower.includes('wf-') ||
    lower.includes('sans fil') ||
    lower.includes('wireless')
  ) {
    return { kind: 'bluetooth', display: `Bluetooth — ${label}` };
  }
  if (
    lower.includes('casque') ||
    lower.includes('headphone') ||
    lower.includes('headset') ||
    lower.includes('écouteur') ||
    lower.includes('earphone') ||
    lower.includes('jack') ||
    lower.includes('aux') ||
    lower.includes('filaire') ||
    lower.includes('usb')
  ) {
    return { kind: 'wired', display: `Casque — ${label}` };
  }
  if (
    lower.includes('speaker') ||
    lower.includes('haut-parleur') ||
    lower.includes('haut parleur') ||
    lower.includes('enceinte') ||
    lower.includes('interne')
  ) {
    return { kind: 'speaker', display: `Haut-parleur — ${label}` };
  }
  return { kind: 'generic', display: label };
}

export function AudioMixerView({
  tracks,
  masterMetrics,
  masterGain,
  masterMuted,
  micActive,
  testToneEnabled,
  audioSampleRate,
  audioOutputs,
  selectedAudioOutputId,
  masterMonitorEnabled,
  outputRoutingSupported,
  canPickAudioOutput,
  audioOutputError,
  onStartMic,
  onToggleTestTone,
  onChangeMasterGain,
  onToggleMasterMute,
  onToggleMasterMonitor,
  onSelectAudioOutput,
  onPickAudioOutput,
  onRefreshDevices,
  onUpdateTrackSettings,
  onUpdateTrackFilters,
}: AudioMixerViewProps) {
  const [selectedTrackId, setSelectedTrackId] = useState<string>(tracks[0]?.id ?? 'mic');
  const selectedTrack = tracks.find((t) => t.id === selectedTrackId) ?? tracks[0] ?? null;
  const selectedOutputInfo = (() => {
    if (!selectedAudioOutputId) return { kind: 'speaker' as const, label: 'Sortie par défaut du système' };
    const idx = audioOutputs.findIndex((d) => d.deviceId === selectedAudioOutputId);
    if (idx < 0) return { kind: 'generic' as const, label: 'Sortie sélectionnée' };
    const info = classifyOutputLabel(audioOutputs[idx].label, idx);
    return { kind: info.kind, label: info.display };
  })();

  const activeFilterCount = (f: AudioFilterChain) =>
    [
      f.gain.enabled,
      f.noiseSuppression.enabled,
      f.noiseGate.enabled,
      f.expander.enabled,
      f.compressor.enabled,
      f.limiter.enabled,
      f.eq.enabled,
      f.polarity.inverted,
    ].filter(Boolean).length;

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 pb-24 sm:px-6 md:pb-12">
      {/* Header & quick activation */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#252b38] pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#e8edf5]">
            Mixeur audio multi-pistes
          </h1>
          <p className="mt-1 text-sm text-[#9aa5b8]">
            {audioSampleRate
              ? `Moteur Web Audio actif · ${audioSampleRate.toLocaleString('fr-FR')} Hz`
              : 'Activez le microphone, la tonalité de test ou une source audio/vidéo pour alimenter les pistes.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onStartMic}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              micActive
                ? 'bg-[#1c212b] text-[#4ade80] ring-1 ring-[#16a34a]/50'
                : 'bg-[#3b82f6] text-white hover:bg-[#2563eb]'
            }`}
          >
            {micActive ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
            <span>{micActive ? 'Micro actif' : 'Activer le micro'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTestTone}
            aria-pressed={testToneEnabled}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium ring-1 transition-colors ${
              testToneEnabled
                ? 'bg-[#3b82f6]/18 text-[#93c5fd] ring-[#3b82f6]/45'
                : 'bg-[#151921] text-[#e8edf5] ring-[#252b38] hover:bg-[#1c212b]'
            }`}
          >
            <Volume2 className="h-4 w-4" />
            <span>Tonalité 1 kHz</span>
          </button>
        </div>
      </div>

      {/* Audio Output Routing Card (Speaker / Wired Headset / Bluetooth) */}
      <section className="rounded-xl bg-[#151520] p-4 ring-1 ring-[#27273a]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#7c3aed]/20 text-[#c4b5fd]">
              {selectedOutputInfo.kind === 'bluetooth' ? (
                <Bluetooth className="h-4 w-4" />
              ) : selectedOutputInfo.kind === 'wired' ? (
                <Headphones className="h-4 w-4" />
              ) : (
                <Speaker className="h-4 w-4" />
              )}
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#f4f4f8]">
                Sortie d’écoute (Haut-parleur / Casque / Bluetooth)
              </h2>
              <p className="mt-0.5 text-xs text-[#9ca3b8]">
                Choisissez où écouter le monitoring et le Bus Master sans modifier l’enregistrement.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleMasterMonitor}
            aria-pressed={masterMonitorEnabled}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
              masterMonitorEnabled
                ? 'bg-[#7c3aed] text-white shadow-[0_0_14px_rgba(124,58,237,0.35)]'
                : 'bg-[#202030] text-[#e2e2f0] ring-1 ring-[#303048] hover:bg-[#2a2a40]'
            }`}
          >
            {masterMonitorEnabled ? (
              <Volume2 className="h-4 w-4" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
            <span>{masterMonitorEnabled ? 'Écoute Master active' : 'Écouter le Master'}</span>
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <select
            aria-label="Sortie audio (haut-parleur, casque filaire ou Bluetooth)"
            value={selectedAudioOutputId}
            disabled={!outputRoutingSupported}
            onChange={(e) => onSelectAudioOutput(e.target.value)}
            className="h-10 flex-1 rounded-lg bg-[#0c0c12] px-3 text-xs text-[#f4f4f8] ring-1 ring-[#2e2e44] focus:outline-none focus:ring-[#7c3aed] disabled:opacity-55"
          >
            <option value="">Sortie par défaut du système (tél / casque connecté)</option>
            {audioOutputs.map((dev, idx) => {
              const info = classifyOutputLabel(dev.label, idx);
              return (
                <option key={dev.deviceId} value={dev.deviceId}>
                  {info.display}
                </option>
              );
            })}
          </select>

          <div className="flex items-center gap-2">
            {canPickAudioOutput && (
              <button
                type="button"
                onClick={onPickAudioOutput}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#7c3aed] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#6d28d9]"
              >
                <Bluetooth className="h-3.5 w-3.5" />
                <span>Choisir…</span>
              </button>
            )}
            <button
              type="button"
              onClick={onRefreshDevices}
              title="Actualiser la liste des sorties audio"
              aria-label="Actualiser les sorties audio"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#202030] text-[#d4d4e8] ring-1 ring-[#303048] hover:bg-[#2a2a40] hover:text-white"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </div>

        {audioOutputError && (
          <p className="mt-2.5 rounded-lg bg-[#dc2626]/15 px-3 py-2 text-xs text-[#fca5a5] ring-1 ring-[#dc2626]/35">
            {audioOutputError}
          </p>
        )}

        {!outputRoutingSupported && (
          <p className="mt-2.5 rounded-lg bg-[#232030] px-3 py-2 text-[11px] leading-relaxed text-[#c4b5fd] ring-1 ring-[#7c3aed]/30">
            Ce navigateur mobile ne permet pas de forcer la sortie audio par code. Branchez votre
            casque filaire ou connectez votre casque Bluetooth : le téléphone bascule
            automatiquement. Sur l’application Android native, le fichier{' '}
            <span className="font-mono">AudioOutputRouter.kt</span> (onglet <strong>Android</strong>)
            pilote directement haut-parleur, casque filaire et Bluetooth via{' '}
            <span className="font-mono">AudioManager</span>.
          </p>
        )}

        {outputRoutingSupported && audioOutputs.length === 0 && (
          <p className="mt-2 text-[11px] text-[#8e8ea8]">
            Activez le micro (ou cliquez sur « Choisir… » si disponible) pour afficher les noms
            complets de vos haut-parleurs, casques filaires et périphériques Bluetooth.
          </p>
        )}
      </section>

      {/* Monitoring feedback reminder */}
      {(masterMonitorEnabled || tracks.some((t) => t.settings.monitorMode !== 'off')) && (
        <p className="rounded-lg bg-[#1c212b] px-4 py-2.5 text-xs text-[#c7d0e0] ring-1 ring-[#2e3646]">
          <Headphones className="mr-2 inline h-3.5 w-3.5 text-[#a78bfa]" />
          Écoute active sur <strong>{selectedOutputInfo.label}</strong>
          {micActive
            ? ' : utilisez un casque filaire ou Bluetooth (plutôt que le haut-parleur) pour éviter l’effet Larsen avec le micro.'
            : '.'}
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Channel Strips + Master Bus */}
        <section className="space-y-4 lg:col-span-6">
          {/* Master Bus Strip */}
          <div className="rounded-xl bg-[#151921] p-4 ring-1 ring-[#252b38]">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[#e8edf5]">Bus Master (sortie MP4/WebM)</h2>
                <p className="text-xs text-[#8e98aa]">Somme finale enregistrée par le studio</p>
              </div>
              <button
                type="button"
                onClick={onToggleMasterMute}
                aria-label={masterMuted ? 'Réactiver le master' : 'Couper le master'}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium ring-1 ${
                  masterMuted
                    ? 'bg-[#dc2626]/20 text-[#fca5a5] ring-[#dc2626]/45'
                    : 'bg-[#1c212b] text-[#e8edf5] ring-[#252b38]'
                }`}
              >
                {masterMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                <span>{masterMuted ? 'Muet' : 'Actif'}</span>
              </button>
            </div>

            <VuMeter metrics={masterMetrics} muted={masterMuted} active={true} />

            <div className="mt-3 flex items-center gap-3">
              <span className="text-xs text-[#9aa5b8]">Volume</span>
              <input
                type="range"
                min={0}
                max={200}
                value={Math.round(masterGain * 100)}
                onChange={(e) => onChangeMasterGain(Number(e.target.value) / 100)}
                className="studio-slider flex-1"
              />
              <span className="w-12 text-right font-mono text-xs tabular-nums text-[#e8edf5]">
                {Math.round(masterGain * 100)} %
              </span>
            </div>
          </div>

          {/* Individual Track Strips */}
          <div className="space-y-3">
            <h2 className="text-xs font-semibold text-[#b4bed0]">
              Pistes ({tracks.length})
            </h2>

            {tracks.length === 0 ? (
              <div className="rounded-xl bg-[#151921] p-6 text-center text-xs text-[#8e98aa] ring-1 ring-[#252b38]">
                Aucune piste audio active. Cliquez sur « Activer le micro » ou « Tonalité 1 kHz »,
                ou importez une vidéo / un fichier audio / une capture d’écran avec son.
              </div>
            ) : (
              tracks.map((track) => {
                const isSelected = selectedTrack?.id === track.id;
                const count = activeFilterCount(track.settings.filters);

                return (
                  <div
                    key={track.id}
                    className={`rounded-xl bg-[#151921] p-4 ring-1 transition-colors ${
                      isSelected ? 'ring-[#3b82f6]' : 'ring-[#252b38] hover:ring-[#3a4356]'
                    }`}
                  >
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedTrackId(track.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <span className="block truncate text-sm font-semibold text-[#e8edf5]">
                          {track.label}
                        </span>
                        <span className="text-xs text-[#8e98aa] tabular-nums">
                          {track.active ? 'Signal connecté' : 'En attente de signal'}
                          {count > 0 ? ` · ${count} filtre${count > 1 ? 's' : ''}` : ''}
                          {track.settings.syncOffsetMs > 0
                            ? ` · +${track.settings.syncOffsetMs} ms`
                            : ''}
                          {track.gateClosed ? ' · Gate fermé' : ''}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onUpdateTrackSettings(track.id, { muted: !track.settings.muted })
                        }
                        className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium ring-1 ${
                          track.settings.muted
                            ? 'bg-[#dc2626]/20 text-[#fca5a5] ring-[#dc2626]/45'
                            : 'bg-[#1c212b] text-[#e8edf5] ring-[#252b38]'
                        }`}
                      >
                        {track.settings.muted ? (
                          <VolumeX className="h-3.5 w-3.5" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5" />
                        )}
                        <span>{track.settings.muted ? 'Muet' : 'On'}</span>
                      </button>
                    </div>

                    <VuMeter
                      metrics={track.metrics}
                      muted={track.settings.muted}
                      active={track.active}
                    />

                    <div className="mt-3 space-y-2.5">
                      <div className="flex items-center gap-3">
                        <span className="w-16 text-xs text-[#9aa5b8]">Volume</span>
                        <input
                          type="range"
                          min={0}
                          max={200}
                          value={Math.round(track.settings.volume * 100)}
                          onChange={(e) =>
                            onUpdateTrackSettings(track.id, {
                              volume: Number(e.target.value) / 100,
                            })
                          }
                          className="studio-slider flex-1"
                        />
                        <span className="w-12 text-right font-mono text-xs tabular-nums text-[#e8edf5]">
                          {Math.round(track.settings.volume * 100)} %
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <label className="block space-y-1">
                          <span className="text-[11px] text-[#8e98aa]">Monitoring</span>
                          <select
                            value={track.settings.monitorMode}
                            onChange={(e) =>
                              onUpdateTrackSettings(track.id, {
                                monitorMode: e.target.value as MonitorMode,
                              })
                            }
                            className="h-9 w-full rounded-lg bg-[#0b0d11] px-2.5 text-xs text-[#e8edf5] ring-1 ring-[#252b38]"
                          >
                            {(Object.keys(MONITOR_MODE_LABELS) as MonitorMode[]).map((m) => (
                              <option key={m} value={m}>
                                {MONITOR_MODE_LABELS[m]}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="block space-y-1">
                          <div className="flex justify-between text-[11px] text-[#8e98aa]">
                            <span>Synchro (retard)</span>
                            <span className="font-mono tabular-nums text-[#e8edf5]">
                              +{track.settings.syncOffsetMs} ms
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={2000}
                            step={10}
                            value={track.settings.syncOffsetMs}
                            onChange={(e) =>
                              onUpdateTrackSettings(track.id, {
                                syncOffsetMs: Number(e.target.value),
                              })
                            }
                            className="studio-slider mt-2 w-full"
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Right: 8-Filter Real DSP Rack for Selected Track */}
        <section className="lg:col-span-6">
          <div className="rounded-xl bg-[#151921] ring-1 ring-[#252b38]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#252b38] px-4 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-[#e8edf5]">
                  Filtres DSP{selectedTrack ? ` — ${selectedTrack.label}` : ''}
                </h2>
                <p className="text-xs text-[#8e98aa]">
                  Chaîne Web Audio temps réel : retard positif uniquement (0 à 2000 ms).
                </p>
              </div>
              {selectedTrack && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateTrackFilters(selectedTrack.id, {
                      gain: { ...DEFAULT_AUDIO_FILTERS.gain },
                      noiseSuppression: { ...DEFAULT_AUDIO_FILTERS.noiseSuppression },
                      noiseGate: { ...DEFAULT_AUDIO_FILTERS.noiseGate },
                      expander: { ...DEFAULT_AUDIO_FILTERS.expander },
                      compressor: { ...DEFAULT_AUDIO_FILTERS.compressor },
                      limiter: { ...DEFAULT_AUDIO_FILTERS.limiter },
                      eq: { ...DEFAULT_AUDIO_FILTERS.eq },
                      polarity: { ...DEFAULT_AUDIO_FILTERS.polarity },
                    })
                  }
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#1c212b] px-3 text-xs font-medium text-[#e8edf5] hover:bg-[#252c39]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Réinitialiser</span>
                </button>
              )}
            </div>

            {!selectedTrack ? (
              <p className="p-6 text-center text-xs text-[#8e98aa]">
                Sélectionnez une piste audio à gauche pour régler ses 8 filtres DSP.
              </p>
            ) : (
              <TrackFilterRack
                filters={selectedTrack.settings.filters}
                onChange={(next) => onUpdateTrackFilters(selectedTrack.id, next)}
              />
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

function TrackFilterRack({
  filters,
  onChange,
}: {
  filters: AudioFilterChain;
  onChange: (next: AudioFilterChain) => void;
}) {
  return (
    <div className="divide-y divide-[#252b38]">
      {/* 1. Gain */}
      <FilterSection
        title="1. Gain"
        enabled={filters.gain.enabled}
        onToggle={() =>
          onChange({ ...filters, gain: { ...filters.gain, enabled: !filters.gain.enabled } })
        }
      >
        <SliderField
          label="Gain"
          value={filters.gain.db}
          min={-30}
          max={24}
          step={0.5}
          unit="dB"
          onChange={(db) => onChange({ ...filters, gain: { ...filters.gain, db } })}
        />
      </FilterSection>

      {/* 2. Suppression du bruit */}
      <FilterSection
        title="2. Suppression du bruit"
        note="Filtres passe-haut / passe-bas temps réel (sur Android natif : NoiseSuppressor / RNNoise open source)."
        enabled={filters.noiseSuppression.enabled}
        onToggle={() =>
          onChange({
            ...filters,
            noiseSuppression: {
              ...filters.noiseSuppression,
              enabled: !filters.noiseSuppression.enabled,
            },
          })
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SliderField
            label="Passe-haut (graves)"
            value={filters.noiseSuppression.highPassHz}
            min={40}
            max={250}
            step={5}
            unit="Hz"
            onChange={(highPassHz) =>
              onChange({
                ...filters,
                noiseSuppression: { ...filters.noiseSuppression, highPassHz },
              })
            }
          />
          <SliderField
            label="Passe-bas (souffle)"
            value={filters.noiseSuppression.lowPassHz}
            min={4000}
            max={18000}
            step={250}
            unit="Hz"
            onChange={(lowPassHz) =>
              onChange({
                ...filters,
                noiseSuppression: { ...filters.noiseSuppression, lowPassHz },
              })
            }
          />
        </div>
      </FilterSection>

      {/* 3. Noise gate */}
      <FilterSection
        title="3. Noise gate"
        enabled={filters.noiseGate.enabled}
        onToggle={() =>
          onChange({
            ...filters,
            noiseGate: { ...filters.noiseGate, enabled: !filters.noiseGate.enabled },
          })
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SliderField
            label="Seuil de fermeture"
            value={filters.noiseGate.thresholdDb}
            min={-60}
            max={-10}
            step={1}
            unit="dB"
            onChange={(thresholdDb) =>
              onChange({ ...filters, noiseGate: { ...filters.noiseGate, thresholdDb } })
            }
          />
          <SliderField
            label="Atténuation"
            value={filters.noiseGate.attenuationDb}
            min={-60}
            max={-6}
            step={1}
            unit="dB"
            onChange={(attenuationDb) =>
              onChange({ ...filters, noiseGate: { ...filters.noiseGate, attenuationDb } })
            }
          />
        </div>
      </FilterSection>

      {/* 4. Compresseur */}
      <FilterSection
        title="4. Compresseur"
        enabled={filters.compressor.enabled}
        onToggle={() =>
          onChange({
            ...filters,
            compressor: { ...filters.compressor, enabled: !filters.compressor.enabled },
          })
        }
      >
        <div className="grid grid-cols-2 gap-3">
          <SliderField
            label="Seuil"
            value={filters.compressor.thresholdDb}
            min={-50}
            max={0}
            step={1}
            unit="dB"
            onChange={(thresholdDb) =>
              onChange({ ...filters, compressor: { ...filters.compressor, thresholdDb } })
            }
          />
          <SliderField
            label="Ratio"
            value={filters.compressor.ratio}
            min={1}
            max={20}
            step={0.5}
            unit=":1"
            onChange={(ratio) =>
              onChange({ ...filters, compressor: { ...filters.compressor, ratio } })
            }
          />
          <SliderField
            label="Attaque"
            value={filters.compressor.attackMs}
            min={1}
            max={100}
            step={1}
            unit="ms"
            onChange={(attackMs) =>
              onChange({ ...filters, compressor: { ...filters.compressor, attackMs } })
            }
          />
          <SliderField
            label="Relâchement"
            value={filters.compressor.releaseMs}
            min={20}
            max={500}
            step={10}
            unit="ms"
            onChange={(releaseMs) =>
              onChange({ ...filters, compressor: { ...filters.compressor, releaseMs } })
            }
          />
        </div>
      </FilterSection>

      {/* 5. Limiteur */}
      <FilterSection
        title="5. Limiteur"
        enabled={filters.limiter.enabled}
        onToggle={() =>
          onChange({
            ...filters,
            limiter: { ...filters.limiter, enabled: !filters.limiter.enabled },
          })
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SliderField
            label="Plafond (seuil)"
            value={filters.limiter.thresholdDb}
            min={-12}
            max={0}
            step={0.5}
            unit="dB"
            onChange={(thresholdDb) =>
              onChange({ ...filters, limiter: { ...filters.limiter, thresholdDb } })
            }
          />
          <SliderField
            label="Relâchement"
            value={filters.limiter.releaseMs}
            min={20}
            max={250}
            step={5}
            unit="ms"
            onChange={(releaseMs) =>
              onChange({ ...filters, limiter: { ...filters.limiter, releaseMs } })
            }
          />
        </div>
      </FilterSection>

      {/* 6. Expandeur */}
      <FilterSection
        title="6. Expandeur"
        enabled={filters.expander.enabled}
        onToggle={() =>
          onChange({
            ...filters,
            expander: { ...filters.expander, enabled: !filters.expander.enabled },
          })
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SliderField
            label="Seuil"
            value={filters.expander.thresholdDb}
            min={-60}
            max={-10}
            step={1}
            unit="dB"
            onChange={(thresholdDb) =>
              onChange({ ...filters, expander: { ...filters.expander, thresholdDb } })
            }
          />
          <SliderField
            label="Ratio"
            value={filters.expander.ratio}
            min={1.2}
            max={6}
            step={0.2}
            unit=":1"
            onChange={(ratio) =>
              onChange({ ...filters, expander: { ...filters.expander, ratio } })
            }
          />
        </div>
      </FilterSection>

      {/* 7. Égaliseur 3 bandes */}
      <FilterSection
        title="7. Égaliseur (3 bandes)"
        enabled={filters.eq.enabled}
        onToggle={() =>
          onChange({ ...filters, eq: { ...filters.eq, enabled: !filters.eq.enabled } })
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <SliderField
            label="Graves (120 Hz)"
            value={filters.eq.lowDb}
            min={-12}
            max={12}
            step={0.5}
            unit="dB"
            onChange={(lowDb) => onChange({ ...filters, eq: { ...filters.eq, lowDb } })}
          />
          <SliderField
            label="Médiums (1 kHz)"
            value={filters.eq.midDb}
            min={-12}
            max={12}
            step={0.5}
            unit="dB"
            onChange={(midDb) => onChange({ ...filters, eq: { ...filters.eq, midDb } })}
          />
          <SliderField
            label="Aigus (6 kHz)"
            value={filters.eq.highDb}
            min={-12}
            max={12}
            step={0.5}
            unit="dB"
            onChange={(highDb) => onChange({ ...filters, eq: { ...filters.eq, highDb } })}
          />
        </div>
      </FilterSection>

      {/* 8. Inversion de polarité */}
      <div className="flex items-center justify-between gap-4 px-4 py-3.5">
        <div>
          <h3 className="text-xs font-semibold text-[#e8edf5]">8. Inversion de polarité (180°)</h3>
          <p className="text-[11px] text-[#8e98aa]">
            Inverse la phase du signal audio (× −1) pour corriger une annulation multi-micros.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            onChange({
              ...filters,
              polarity: { inverted: !filters.polarity.inverted },
            })
          }
          className={`min-h-[34px] shrink-0 rounded-lg px-3 text-xs font-medium ring-1 ${
            filters.polarity.inverted
              ? 'bg-[#3b82f6]/18 text-[#93c5fd] ring-[#3b82f6]/45'
              : 'bg-[#0b0d11] text-[#8e98aa] ring-[#252b38]'
          }`}
        >
          {filters.polarity.inverted ? 'Inversée' : 'Normale'}
        </button>
      </div>
    </div>
  );
}

function FilterSection({
  title,
  note,
  enabled,
  onToggle,
  children,
}: {
  title: string;
  note?: string;
  enabled: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-3 px-4 py-3.5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-semibold text-[#e8edf5]">{title}</h3>
          {note && <p className="mt-0.5 text-[11px] text-[#8e98aa]">{note}</p>}
        </div>
        <button
          type="button"
          onClick={onToggle}
          className={`min-h-[30px] shrink-0 rounded-md px-2.5 text-[11px] font-medium ring-1 ${
            enabled
              ? 'bg-[#3b82f6]/18 text-[#93c5fd] ring-[#3b82f6]/45'
              : 'bg-[#0b0d11] text-[#8e98aa] ring-[#252b38]'
          }`}
        >
          {enabled ? 'Actif' : 'Désactivé'}
        </button>
      </div>
      <div className={enabled ? '' : 'opacity-45'}>{children}</div>
    </div>
  );
}

function SliderField({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <div className="flex justify-between text-[11px]">
        <span className="text-[#9aa5b8]">{label}</span>
        <span className="font-mono tabular-nums text-[#e8edf5]">
          {value > 0 && unit === 'dB' ? `+${value}` : value} {unit}
        </span>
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
