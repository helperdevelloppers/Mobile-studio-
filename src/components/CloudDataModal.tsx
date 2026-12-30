import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  History,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { ChangeLogCategory, ChangeLogEntry } from '../engine/cloudDataService';

export type CloudSyncState = 'local' | 'syncing' | 'synced' | 'error';

interface CloudDataModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  authReady: boolean;
  syncState: CloudSyncState;
  syncError: string | null;
  lastSyncedAtMs: number | null;
  collectionsCount: number;
  recordingsLocalCount: number;
  recordingsCloudCount: number;
  changelog: ChangeLogEntry[];
  onSignIn: () => Promise<void>;
  onOpenEmailAuth: () => void;
  onResendVerification: () => Promise<void>;
  onRefreshVerification: () => Promise<boolean>;
  onSignOut: () => Promise<void>;
  onSaveNow: () => Promise<void>;
  onReloadFromCloud: () => Promise<void>;
  onExportBackup: () => void;
  onImportBackup: (file: File) => Promise<void>;
  onDeleteLogEntry: (id: string) => void;
}

const CATEGORY_LABELS: Record<ChangeLogCategory, string> = {
  scene: 'Scène',
  layout: 'Disposition',
  settings: 'Réglages',
  audio: 'Audio',
  recording: 'Enregistrement',
  stream: 'Stream',
};

const CATEGORY_COLORS: Record<ChangeLogCategory, string> = {
  scene: 'bg-[#7c3aed]/20 text-[#c4b5fd]',
  layout: 'bg-[#0ea5e9]/20 text-[#7dd3fc]',
  settings: 'bg-[#f59e0b]/20 text-[#fcd34d]',
  audio: 'bg-[#22c55e]/20 text-[#86efac]',
  recording: 'bg-[#ef4444]/20 text-[#fca5a5]',
  stream: 'bg-[#ec4899]/20 text-[#f9a8d4]',
};

function formatTime(ms: number): string {
  try {
    return new Date(ms).toLocaleString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function CloudDataModal({
  open,
  onClose,
  user,
  authReady,
  syncState,
  syncError,
  lastSyncedAtMs,
  collectionsCount,
  recordingsLocalCount,
  recordingsCloudCount,
  changelog,
  onSignIn,
  onOpenEmailAuth,
  onResendVerification,
  onRefreshVerification,
  onSignOut,
  onSaveNow,
  onReloadFromCloud,
  onExportBackup,
  onImportBackup,
  onDeleteLogEntry,
}: CloudDataModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!open) return null;

  const runAsync = async (fn: () => Promise<void>, okMessage: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await fn();
      setFeedback(okMessage);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Opération impossible.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Données et synchronisation cloud"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#2c2c44] bg-[#141420] text-[#f4f4f8] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[#242438] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#7c3aed]/20 text-[#c4b5fd]">
              {user ? <Cloud className="h-4.5 w-4.5" /> : <CloudOff className="h-4.5 w-4.5" />}
            </div>
            <div>
              <h2 className="text-sm font-semibold">Données & Cloud</h2>
              <p className="text-[11px] text-[#9898b0]">
                Sauvegarde des scènes, dispositions, réglages, enregistrements et modifications
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#9898b0] transition-colors hover:bg-[#202032] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Account & Sync status */}
          <section className="rounded-xl border border-[#27273c] bg-[#101019] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white">
                  {!authReady
                    ? 'Vérification du compte…'
                    : user
                      ? user.displayName || user.email || 'Compte connecté'
                      : 'Mode local uniquement'}
                </p>
                <p className="mt-0.5 text-[11px] text-[#9898b0]">
                  {user ? (
                    syncState === 'syncing' ? (
                      <span className="inline-flex items-center gap-1.5 text-[#c4b5fd]">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Synchronisation Firestore en cours…
                      </span>
                    ) : syncState === 'synced' ? (
                      <span className="inline-flex items-center gap-1.5 text-[#4ade80]">
                        <CheckCircle2 className="h-3 w-3" />
                        Synchronisé
                        {lastSyncedAtMs ? ` · ${formatTime(lastSyncedAtMs)}` : ''}
                      </span>
                    ) : syncState === 'error' ? (
                      <span className="text-[#f87171]">
                        {syncError || 'Erreur de synchronisation.'}
                      </span>
                    ) : (
                      <span>Connecté · prêt à synchroniser</span>
                    )
                  ) : (
                    'Vos données sont enregistrées sur cet appareil (localStorage + IndexedDB). Connectez-vous pour les synchroniser.'
                  )}
                </p>
              </div>

              {user ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runAsync(onSignOut, 'Déconnecté du cloud.')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#303048] bg-[#1a1a28] px-3 py-2 text-xs font-medium text-[#e2e2f0] transition-colors hover:bg-[#242438] disabled:opacity-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Déconnexion
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy || !authReady}
                    onClick={() => void runAsync(onSignIn, 'Compte Google connecté.')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#7c3aed] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#6d28d9] disabled:opacity-50"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    Google
                  </button>
                  <button
                    type="button"
                    disabled={busy || !authReady}
                    onClick={onOpenEmailAuth}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#303048] bg-[#1a1a28] px-3 py-2 text-xs font-medium text-[#e2e2f0] transition-colors hover:bg-[#242438] disabled:opacity-50"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    E-mail
                  </button>
                </div>
              )}
            </div>

            {user && !user.emailVerified && (
              <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-[#222234] pt-3.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runAsync(onResendVerification, 'E-mail de vérification envoyé.')
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#f59e0b]/40 bg-[#f59e0b]/15 px-3 py-1.5 text-xs font-medium text-[#fde68a] transition-colors hover:bg-[#f59e0b]/25 disabled:opacity-50"
                >
                  <Mail className="h-3.5 w-3.5" />
                  Renvoyer l’e-mail
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runAsync(async () => {
                      const verified = await onRefreshVerification();
                      if (!verified) {
                        throw new Error(
                          'Adresse e-mail toujours non vérifiée. Cliquez sur le lien reçu dans votre boîte mail.'
                        );
                      }
                    }, 'Adresse e-mail vérifiée ! Synchronisation activée.')
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#7c3aed] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#6d28d9] disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  J’ai vérifié
                </button>
              </div>
            )}

            {user && user.emailVerified && (
              <div className="mt-3.5 flex flex-wrap gap-2 border-t border-[#222234] pt-3.5">
                <button
                  type="button"
                  disabled={busy || syncState === 'syncing'}
                  onClick={() => void runAsync(onSaveNow, 'Données sauvegardées dans le cloud.')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#7c3aed] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#6d28d9] disabled:opacity-50"
                >
                  <Cloud className="h-3.5 w-3.5" />
                  Sauvegarder maintenant
                </button>
                <button
                  type="button"
                  disabled={busy || syncState === 'syncing'}
                  onClick={() => void runAsync(onReloadFromCloud, 'Données rechargées depuis le cloud.')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#303048] bg-[#1a1a28] px-3 py-1.5 text-xs font-medium text-[#e2e2f0] transition-colors hover:bg-[#242438] disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Recharger le cloud
                </button>
              </div>
            )}

            {feedback && (
              <p className="mt-3 rounded-lg bg-[#1d1d2e] px-3 py-2 text-[11px] text-[#d8b4fe]">
                {feedback}
              </p>
            )}
          </section>

          {/* Metrics */}
          <section className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-[#252538] bg-[#101019] p-3">
              <p className="text-[10px] uppercase tracking-wider text-[#8e8ea8]">Collections</p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-white">
                {collectionsCount}
              </p>
            </div>
            <div className="rounded-xl border border-[#252538] bg-[#101019] p-3">
              <p className="text-[10px] uppercase tracking-wider text-[#8e8ea8]">Médias locaux</p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#86efac]">
                {recordingsLocalCount}
              </p>
            </div>
            <div className="rounded-xl border border-[#252538] bg-[#101019] p-3">
              <p className="text-[10px] uppercase tracking-wider text-[#8e8ea8]">Historique cloud</p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#c4b5fd]">
                {recordingsCloudCount}
              </p>
            </div>
          </section>

          {/* Backup JSON */}
          <section className="rounded-xl border border-[#252538] bg-[#101019] p-4">
            <h3 className="text-xs font-semibold text-white">Sauvegarde hors-ligne (JSON)</h3>
            <p className="mt-1 text-[11px] leading-relaxed text-[#9898b0]">
              Exportez ou restaurez toutes vos scènes, dispositions, réglages vidéo/audio et
              journal. Les clés RTMP/WHIP et fichiers vidéo bruts ne sont jamais inclus dans le
              cloud ni dans le JSON.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onExportBackup}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#303048] bg-[#1a1a28] px-3 py-1.5 text-xs font-medium text-[#e2e2f0] transition-colors hover:bg-[#242438]"
              >
                <Download className="h-3.5 w-3.5" />
                Exporter JSON
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#303048] bg-[#1a1a28] px-3 py-1.5 text-xs font-medium text-[#e2e2f0] transition-colors hover:bg-[#242438]"
              >
                <Upload className="h-3.5 w-3.5" />
                Importer JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) {
                    void runAsync(() => onImportBackup(file), 'Sauvegarde importée avec succès.');
                  }
                }}
              />
            </div>
          </section>

          {/* Change Log */}
          <section className="rounded-xl border border-[#252538] bg-[#101019] p-4">
            <div className="mb-3 flex items-center gap-2">
              <History className="h-3.5 w-3.5 text-[#a78bfa]" />
              <h3 className="text-xs font-semibold text-white">
                Journal des modifications ({changelog.length})
              </h3>
            </div>
            {changelog.length === 0 ? (
              <p className="text-[11px] text-[#7c7c96]">
                Aucune modification enregistrée pour le moment. Vos prochains changements de scènes,
                dispositions, réglages ou enregistrements apparaîtront ici.
              </p>
            ) : (
              <ul className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                {changelog.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-start justify-between gap-2 rounded-lg border border-[#202033] bg-[#151521] px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${CATEGORY_COLORS[entry.category]}`}
                        >
                          {CATEGORY_LABELS[entry.category]}
                        </span>
                        <span className="font-mono text-[10px] text-[#7c7c96] tabular-nums">
                          {formatTime(entry.createdAtMs)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#e2e2f0]">{entry.summary}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteLogEntry(entry.id)}
                      aria-label="Supprimer cette entrée"
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#6c6c86] hover:bg-[#232338] hover:text-[#fca5a5]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
