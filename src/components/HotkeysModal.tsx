import { Keyboard, X } from 'lucide-react';

interface HotkeysModalProps {
  open: boolean;
  enabled: boolean;
  onToggleEnabled: () => void;
  onClose: () => void;
}

const HOTKEY_ROWS: { key: string; action: string; group: string }[] = [
  { key: 'Espace', action: 'Cut (Preview → Program)', group: 'Régie' },
  { key: 'T', action: 'Lancer la transition / Fondu', group: 'Régie' },
  { key: '1 – 9', action: 'Sélectionner la scène 1 à 9', group: 'Scènes' },
  { key: 'R', action: 'Démarrer / Arrêter l’enregistrement', group: 'Sortie' },
  { key: 'P', action: 'Mettre en pause / Reprendre l’enregistrement', group: 'Sortie' },
  { key: 'B', action: 'Sauvegarder le tampon de relecture (Replay)', group: 'Sortie' },
  { key: 'S', action: 'Prendre une capture photo (PNG)', group: 'Sortie' },
  { key: 'M', action: 'Couper / Réactiver le Master Audio', group: 'Audio' },
  { key: 'F', action: 'Afficher / Masquer la mire SMPTE', group: 'Outils' },
];

export function HotkeysModal({
  open,
  enabled,
  onToggleEnabled,
  onClose,
}: HotkeysModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="hotkeys-title"
        className="flex w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[#2c2c44] bg-[#141420] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#242438] px-4 py-3">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-[#a78bfa]" />
            <h2 id="hotkeys-title" className="text-sm font-semibold text-white">
              Raccourcis clavier (OBS)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer les raccourcis clavier"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#9ca3b8] hover:bg-[#222235] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-4">
          <label className="flex items-center justify-between rounded-xl bg-[#1c1c2a] px-3 py-2.5 text-xs ring-1 ring-[#2a2a40]">
            <div>
              <span className="block font-semibold text-white">Activer les raccourcis clavier</span>
              <span className="text-[11px] text-[#8e8ea8]">
                Désactivés automatiquement pendant la saisie de texte.
              </span>
            </div>
            <input
              type="checkbox"
              checked={enabled}
              onChange={onToggleEnabled}
              className="h-4 w-4 accent-[#7c3aed]"
            />
          </label>

          <div className="divide-y divide-[#232336] overflow-hidden rounded-xl bg-[#0f0f17] ring-1 ring-[#242438]">
            {HOTKEY_ROWS.map((row) => (
              <div
                key={row.key}
                className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <span className="block text-[#e8e8f2]">{row.action}</span>
                  <span className="text-[10px] text-[#7c7c96]">{row.group}</span>
                </div>
                <kbd className="shrink-0 rounded-md border border-[#3a3a58] bg-[#1e1e2e] px-2 py-1 font-mono text-[11px] font-semibold text-[#c4b5fd]">
                  {row.key}
                </kbd>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
