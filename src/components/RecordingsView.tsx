import { useState } from 'react';
import { Download, Film, Image as ImageIcon, Play, Trash2, X } from 'lucide-react';
import type { RecordedAsset } from '../types/studio';
import { formatBytes, formatDuration } from '../engine/codecSupport';

interface RecordingsViewProps {
  assets: RecordedAsset[];
  onDelete: (id: string) => void;
  onGoToStudio: () => void;
}

export function RecordingsView({
  assets,
  onDelete,
  onGoToStudio,
}: RecordingsViewProps) {
  const [previewAsset, setPreviewAsset] = useState<RecordedAsset | null>(null);

  const handleDownload = (asset: RecordedAsset) => {
    const link = document.createElement('a');
    link.href = asset.url;
    link.download = asset.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  if (assets.length === 0) {
    return (
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-6 py-20 text-center">
        <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-xl bg-[#151921] ring-1 ring-[#252b38]">
          <Film className="h-6 w-6 text-[#8e98aa]" />
        </div>
        <h1 className="text-xl font-semibold text-[#e8edf5]">
          Aucun enregistrement dans cette session
        </h1>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-[#9aa5b8]">
          Activez la caméra ou la mire WebGL dans l’onglet Studio, puis lancez un
          enregistrement vidéo ou une capture d’image pour les retrouver ici.
        </p>
        <button
          type="button"
          onClick={onGoToStudio}
          className="mt-6 min-h-[42px] rounded-lg bg-[#3b82f6] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#2563eb] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b82f6]"
        >
          Ouvrir le studio
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 pb-24 sm:px-6 md:pb-12">
      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-4 border-b border-[#252b38] pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#e8edf5]">
            Enregistrements
          </h1>
          <p className="mt-1 text-sm text-[#9aa5b8]">
            {assets.length} fichier{assets.length > 1 ? 's' : ''} stocké
            {assets.length > 1 ? 's' : ''} localement dans la mémoire de cet onglet.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {assets.map((asset) => (
          <article
            key={asset.id}
            className="flex flex-col overflow-hidden rounded-xl bg-[#151921] ring-1 ring-[#252b38]"
          >
            <button
              type="button"
              onClick={() => setPreviewAsset(asset)}
              className="group relative aspect-video w-full overflow-hidden bg-[#0b0d11] text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#3b82f6]"
            >
              {asset.thumbnailUrl || asset.kind === 'image' ? (
                <img
                  src={asset.thumbnailUrl ?? asset.url}
                  alt={asset.filename}
                  className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.02]"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[#687387]">
                  {asset.kind === 'video' ? (
                    <Film className="h-8 w-8" />
                  ) : (
                    <ImageIcon className="h-8 w-8" />
                  )}
                </div>
              )}

              <div className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#0e1014]/90 px-3 py-1.5 text-xs font-medium text-white ring-1 ring-white/20">
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>{asset.kind === 'video' ? 'Lire' : 'Agrandir'}</span>
                </span>
              </div>
            </button>

            <div className="flex flex-1 flex-col gap-3 p-4">
              <div className="min-w-0">
                <h2 className="truncate font-mono text-xs font-medium text-[#e8edf5]">
                  {asset.filename}
                </h2>
                <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#8e98aa] tabular-nums">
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

              <div className="mt-auto flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleDownload(asset)}
                  className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#e8edf5] px-3 py-2 text-xs font-semibold text-[#0e1014] transition-colors hover:bg-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Télécharger</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (previewAsset?.id === asset.id) setPreviewAsset(null);
                    onDelete(asset.id);
                  }}
                  aria-label={`Supprimer ${asset.filename}`}
                  className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg bg-[#1c212b] text-[#9aa5b8] transition-colors hover:bg-[#dc2626]/20 hover:text-[#fca5a5]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Real Playback Modal */}
      {previewAsset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={previewAsset.filename}
        >
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-[#151921] ring-1 ring-[#252b38]">
            <div className="flex items-center justify-between gap-4 border-b border-[#252b38] px-4 py-3">
              <div className="min-w-0">
                <p className="truncate font-mono text-xs font-medium text-[#e8edf5]">
                  {previewAsset.filename}
                </p>
                <p className="text-xs text-[#8e98aa] tabular-nums">
                  {previewAsset.formatLabel} · {previewAsset.width}×{previewAsset.height} ·{' '}
                  {formatBytes(previewAsset.sizeBytes)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewAsset(null)}
                aria-label="Fermer l’aperçu"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#9aa5b8] transition-colors hover:bg-[#1c212b] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex flex-1 items-center justify-center overflow-hidden bg-[#0b0d11] p-2">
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

            <div className="flex items-center justify-end gap-3 border-t border-[#252b38] px-4 py-3">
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
