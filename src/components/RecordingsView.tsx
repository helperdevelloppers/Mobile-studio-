import { useState } from 'react';
import {
  Check,
  Cloud,
  Download,
  Film,
  FolderCog,
  FolderOpen,
  HardDrive,
  Image as ImageIcon,
  Pencil,
  Play,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type { RecordedAsset } from '../types/studio';
import { formatBytes, formatDuration } from '../engine/codecSupport';
import type { OutputFolderInfo } from '../engine/outputFolderService';

interface RecordingsViewProps {
  assets: RecordedAsset[];
  autoSaveToDevice: boolean;
  outputFolder: OutputFolderInfo | null;
  folderPickerSupported: boolean;
  folderFeedback: string | null;
  onToggleAutoSave: (enabled: boolean) => void;
  onPickOutputFolder: () => void;
  onResetOutputFolder: () => void;
  onDelete: (id: string) => void;
  onUpdateNotes: (id: string, notes: string) => void;
  onGoToStudio: () => void;
}

export function RecordingsView({
  assets,
  autoSaveToDevice,
  outputFolder,
  folderPickerSupported,
  folderFeedback,
  onToggleAutoSave,
  onPickOutputFolder,
  onResetOutputFolder,
  onDelete,
  onUpdateNotes,
  onGoToStudio,
}: RecordingsViewProps) {
  const [previewAsset, setPreviewAsset] = useState<RecordedAsset | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const handleDownload = (asset: RecordedAsset) => {
    if (!asset.url) return;
    const link = document.createElement('a');
    link.href = asset.url;
    link.download = asset.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const startEditNote = (asset: RecordedAsset) => {
    setEditingNoteId(asset.id);
    setNoteDraft(asset.notes ?? '');
  };

  const commitNote = (id: string) => {
    onUpdateNotes(id, noteDraft.trim().slice(0, 500));
    setEditingNoteId(null);
  };

  const folderPanel = (
    <section className="mb-6 rounded-xl border border-[#27273c] bg-[#151520] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#7c3aed]/20 text-[#c4b5fd]">
            <FolderOpen className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#f4f4f8]">
              Dossier de sortie sur l’appareil
            </h2>
            <p className="mt-0.5 text-xs text-[#9898b0]">
              {outputFolder ? (
                <>
                  Destination directe :{' '}
                  <span className="font-semibold text-[#e2e2f0]">{outputFolder.name}</span>
                  {outputFolder.permission !== 'granted' && (
                    <span className="ml-1.5 text-[#fbbf24]">
                      (autorisation redemandée au prochain enregistrement)
                    </span>
                  )}
                </>
              ) : (
                <>
                  Destination par défaut :{' '}
                  <span className="font-semibold text-[#e2e2f0]">
                    Téléchargements / Vidéos de l’appareil
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onPickOutputFolder}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#7c3aed] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#6d28d9]"
          >
            <FolderCog className="h-3.5 w-3.5" />
            <span>{outputFolder ? 'Changer le dossier' : 'Choisir un dossier'}</span>
          </button>
          {outputFolder && (
            <button
              type="button"
              onClick={onResetOutputFolder}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#303048] bg-[#1a1a28] px-3 py-1.5 text-xs font-medium text-[#e2e2f0] transition-colors hover:bg-[#242438]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Par défaut</span>
            </button>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#242438] pt-3">
        <label className="flex cursor-pointer items-center gap-2 text-xs text-[#d6d6ea]">
          <input
            type="checkbox"
            checked={autoSaveToDevice}
            onChange={(e) => onToggleAutoSave(e.target.checked)}
            className="h-4 w-4 accent-[#7c3aed]"
          />
          <span>Enregistrer automatiquement dans le dossier dès la fin de la capture</span>
        </label>
        {!folderPickerSupported && (
          <p className="text-[11px] text-[#fbbf24]">
            Ce navigateur mobile envoie automatiquement les vidéos dans Téléchargements / Vidéos
            (pas de sélecteur de dossier système sur le web mobile ; disponible en natif Android).
          </p>
        )}
      </div>

      {folderFeedback && (
        <p className="mt-2.5 rounded-lg bg-[#1d1d2e] px-3 py-2 text-[11px] text-[#d8b4fe]">
          {folderFeedback}
        </p>
      )}
    </section>
  );

  if (assets.length === 0) {
    return (
      <main className="mx-auto w-full max-w-4xl flex-1 overflow-y-auto px-4 py-8 pb-24 sm:px-6 md:pb-12">
        {folderPanel}
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#252538] bg-[#12121b] px-6 py-16 text-center">
          <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-xl bg-[#1a1a28] ring-1 ring-[#27273c]">
            <Film className="h-6 w-6 text-[#9898b0]" />
          </div>
          <h1 className="text-xl font-semibold text-[#f4f4f8]">
            Aucun enregistrement sauvegardé
          </h1>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-[#9898b0]">
            Activez une source dans l’onglet Studio puis lancez un enregistrement, un Replay
            Buffer ou une capture PNG. Chaque fichier sera enregistré automatiquement sur votre
            appareil et conservé ici.
          </p>
          <button
            type="button"
            onClick={onGoToStudio}
            className="mt-6 min-h-[42px] rounded-lg bg-[#7c3aed] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#6d28d9]"
          >
            Ouvrir le studio
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 overflow-y-auto px-4 py-8 pb-24 sm:px-6 md:pb-12">
      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-4 border-b border-[#252538] pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#f4f4f8]">
            Enregistrements
          </h1>
          <p className="mt-1 text-sm text-[#9898b0]">
            {assets.length} entrée{assets.length > 1 ? 's' : ''} · copies conservées dans
            IndexedDB et exportées vers votre dossier d’appareil.
          </p>
        </div>
      </div>

      {folderPanel}

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {assets.map((asset) => {
          const hasLocalFile = Boolean(asset.url);
          const state = asset.storageState ?? (hasLocalFile ? 'local' : 'cloud_only');
          const isEditing = editingNoteId === asset.id;

          return (
            <article
              key={asset.id}
              className="flex flex-col overflow-hidden rounded-xl bg-[#151520] ring-1 ring-[#27273c]"
            >
              <button
                type="button"
                disabled={!hasLocalFile}
                onClick={() => hasLocalFile && setPreviewAsset(asset)}
                className={`group relative aspect-video w-full overflow-hidden bg-[#0b0b12] text-left ${
                  hasLocalFile ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                {hasLocalFile && (asset.thumbnailUrl || asset.kind === 'image') ? (
                  <img
                    src={asset.thumbnailUrl ?? asset.url}
                    alt={asset.filename}
                    className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-[#7c7c96]">
                    {asset.kind === 'video' ? (
                      <Film className="h-8 w-8" />
                    ) : (
                      <ImageIcon className="h-8 w-8" />
                    )}
                    {!hasLocalFile && (
                      <span className="px-3 text-center text-[11px]">
                        Fichier vidéo stocké sur un autre appareil
                      </span>
                    )}
                  </div>
                )}

                <span
                  className={`absolute right-2 top-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    state === 'synced'
                      ? 'bg-[#14532d]/90 text-[#86efac] ring-1 ring-[#22c55e]/30'
                      : state === 'cloud_only'
                        ? 'bg-[#3b0764]/90 text-[#d8b4fe] ring-1 ring-[#a855f7]/35'
                        : 'bg-[#1c1c2c]/90 text-[#c7c7dd] ring-1 ring-white/10'
                  }`}
                >
                  {state === 'local' ? (
                    <>
                      <HardDrive className="h-2.5 w-2.5" />
                      Local
                    </>
                  ) : state === 'synced' ? (
                    <>
                      <Cloud className="h-2.5 w-2.5" />
                      Local + Cloud
                    </>
                  ) : (
                    <>
                      <Cloud className="h-2.5 w-2.5" />
                      Cloud seul
                    </>
                  )}
                </span>

                {hasLocalFile && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#0e0e16]/90 px-3 py-1.5 text-xs font-medium text-white ring-1 ring-white/20">
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>{asset.kind === 'video' ? 'Lire' : 'Agrandir'}</span>
                    </span>
                  </div>
                )}
              </button>

              <div className="flex flex-1 flex-col gap-3 p-4">
                <div className="min-w-0">
                  <h2 className="truncate font-mono text-xs font-medium text-[#f4f4f8]">
                    {asset.filename}
                  </h2>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#9898b0] tabular-nums">
                    <span>{asset.formatLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {asset.width}×{asset.height}
                    </span>
                    {asset.kind === 'video' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{formatDuration(asset.durationSec)}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(asset.sizeBytes)}</span>
                  </p>
                </div>

                {isEditing ? (
                  <div className="flex flex-col gap-1.5">
                    <textarea
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value.slice(0, 500))}
                      rows={2}
                      placeholder="Ajouter une note (ex. Prise 2 — micro casque)"
                      className="w-full resize-none rounded-lg border border-[#7c3aed]/60 bg-[#0e0e16] px-2.5 py-1.5 text-xs text-white outline-none"
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingNoteId(null)}
                        className="rounded px-2 py-1 text-[11px] text-[#9898b0] hover:bg-[#222235]"
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        onClick={() => commitNote(asset.id)}
                        className="inline-flex items-center gap-1 rounded bg-[#7c3aed] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#6d28d9]"
                      >
                        <Check className="h-3 w-3" />
                        Enregistrer
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => startEditNote(asset)}
                    className="flex items-start gap-1.5 rounded-lg border border-dashed border-[#2b2b42] bg-[#11111a] px-2.5 py-1.5 text-left text-[11px] text-[#9898b0] transition-colors hover:border-[#7c3aed]/60 hover:text-[#e2e2f0]"
                  >
                    <Pencil className="mt-0.5 h-3 w-3 shrink-0 text-[#a78bfa]" />
                    <span className="line-clamp-2 break-words">
                      {asset.notes ? asset.notes : 'Ajouter une note…'}
                    </span>
                  </button>
                )}

                <div className="mt-auto flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={!hasLocalFile}
                    onClick={() => handleDownload(asset)}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#e8edf5] px-3 py-2 text-xs font-semibold text-[#0e1014] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{hasLocalFile ? 'Télécharger' : 'Hors appareil'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (previewAsset?.id === asset.id) setPreviewAsset(null);
                      onDelete(asset.id);
                    }}
                    aria-label={`Supprimer ${asset.filename}`}
                    className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg bg-[#1d1d2d] text-[#9898b0] transition-colors hover:bg-[#dc2626]/20 hover:text-[#fca5a5]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Real Playback Modal */}
      {previewAsset && previewAsset.url && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={previewAsset.filename}
        >
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-[#151520] ring-1 ring-[#27273c]">
            <div className="flex items-center justify-between gap-4 border-b border-[#252538] px-4 py-3">
              <div className="min-w-0">
                <p className="truncate font-mono text-xs font-medium text-[#f4f4f8]">
                  {previewAsset.filename}
                </p>
                <p className="text-xs text-[#9898b0] tabular-nums">
                  {previewAsset.formatLabel} · {previewAsset.width}×{previewAsset.height} ·{' '}
                  {formatBytes(previewAsset.sizeBytes)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewAsset(null)}
                aria-label="Fermer l’aperçu"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#9898b0] transition-colors hover:bg-[#202032] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex flex-1 items-center justify-center overflow-hidden bg-[#0b0b12] p-2">
              {previewAsset.kind === 'video' ? (
                <video
                  src={previewAsset.url}
                  controls
                  autoPlay
                  playsInline
                  className="max-h-[70vh] w-full rounded object-contain"
                />
              ) : (
                <img
                  src={previewAsset.url}
                  alt={previewAsset.filename}
                  className="max-h-[70vh] w-auto rounded object-contain"
                />
              )}
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-[#252538] px-4 py-3">
              <button
                type="button"
                onClick={() => handleDownload(previewAsset)}
                className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-[#e8edf5] px-4 py-2 text-xs font-semibold text-[#0e1014] transition-colors hover:bg-white"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Télécharger</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
