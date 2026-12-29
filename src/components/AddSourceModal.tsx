import { X } from 'lucide-react';
import {
  SOURCE_CATALOG,
  SOURCE_CATEGORY_LABELS,
  type SourceCatalogEntry,
  type SourceType,
} from '../types/scenes';

interface AddSourceModalProps {
  open: boolean;
  onClose: () => void;
  onAdd: (type: SourceType) => void;
}

const CATEGORIES: SourceCatalogEntry['category'][] = [
  'capture',
  'media',
  'graphique',
  'reseau',
  'structure',
];

export function AddSourceModal({ open, onClose, onAdd }: AddSourceModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Ajouter une source"
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-[#151921] ring-1 ring-[#252b38]">
        <div className="flex items-center justify-between border-b border-[#252b38] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-[#e8edf5]">Ajouter une source</h2>
            <p className="mt-0.5 text-xs text-[#8e98aa]">
              Toutes les sources de l’Étape 2, avec indications honnêtes sur les contraintes web et Android.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#9aa5b8] transition-colors hover:bg-[#1c212b] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {CATEGORIES.map((category) => {
            const items = SOURCE_CATALOG.filter((item) => item.category === category);
            return (
              <section key={category}>
                <h3 className="mb-2.5 text-xs font-medium text-[#8e98aa]">
                  {SOURCE_CATEGORY_LABELS[category]}
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {items.map((entry) => (
                    <button
                      key={entry.type}
                      type="button"
                      onClick={() => {
                        onAdd(entry.type);
                        onClose();
                      }}
                      className="flex flex-col items-start gap-1 rounded-lg bg-[#0e1014] p-3.5 text-left ring-1 ring-[#252b38] transition-colors hover:bg-[#1c212b] hover:ring-[#3b82f6]/60 focus-visible:outline-2 focus-visible:outline-[#3b82f6]"
                    >
                      <span className="text-sm font-medium text-[#e8edf5]">{entry.label}</span>
                      <span className="text-xs text-[#8e98aa]">{entry.shortDesc}</span>
                      {entry.webSupportNote && (
                        <span className="mt-1 text-[11px] leading-snug text-[#93c5fd]/85">
                          {entry.webSupportNote}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
