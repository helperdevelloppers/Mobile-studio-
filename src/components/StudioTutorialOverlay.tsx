import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clapperboard,
  Cloud,
  Film,
  Headphones,
  Layers,
  MailCheck,
  Radio,
  Sparkles,
  X,
} from 'lucide-react';

interface StudioTutorialOverlayProps {
  open: boolean;
  userName: string | null;
  needsEmailVerification: boolean;
  onResendVerification?: () => Promise<void>;
  onFinish: () => void;
}

interface TutorialStep {
  id: string;
  badge: string;
  title: string;
  description: string;
  tips: string[];
  icon: typeof Sparkles;
  accent: string;
}

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'welcome',
    badge: 'Étape 1 / 6',
    title: 'Bienvenue dans Studio Mobile',
    description:
      'Votre régie vidéo inspirée d’OBS Studio, pensée pour fonctionner sur téléphone, tablette et ordinateur — en portrait comme en paysage.',
    tips: [
      'Utilisez le mode Studio pour préparer vos plans hors antenne.',
      'Passez en mode Simple pour une diffusion rapide, ou Multicam pour voir toutes vos scènes en direct.',
      'En mode téléphone paysage, tout est regroupé dans le menu déroulant en haut à gauche.',
    ],
    icon: Sparkles,
    accent: 'bg-[#7c3aed]/20 text-[#c4b5fd] ring-[#7c3aed]/40',
  },
  {
    id: 'preview-program',
    badge: 'Étape 2 / 6',
    title: 'Preview et Program indépendants',
    description:
      'Les modifications effectuées dans Preview ne passent jamais immédiatement à l’antenne. Vos spectateurs voient uniquement Program.',
    tips: [
      'Touchez et déplacez vos sources librement sur le moniteur Preview.',
      'Appuyez sur le bouton flèche (→) pour appliquer votre transition (Fondu, Wipe, Glisse, Luma ou Stinger).',
      'Appuyez sur Cut pour basculer instantanément de Preview vers Program.',
    ],
    icon: Clapperboard,
    accent: 'bg-[#22c55e]/20 text-[#86efac] ring-[#22c55e]/40',
  },
  {
    id: 'scenes-sources',
    badge: 'Étape 3 / 6',
    title: 'Scènes et sources en couches',
    description:
      'Organisez votre émission avec plusieurs scènes (Intro, Caméra, Partage d’écran, Pause) et empilez vos sources librement.',
    tips: [
      'Un clic sur une scène l’ouvre dans Preview ; un double-clic l’envoie directement en Program.',
      'Ajoutez caméra, capture d’écran ou de fenêtre, image, vidéo, texte ou source navigateur.',
      'Appuyez sur l’icône œil pour masquer/afficher une source sans la supprimer.',
    ],
    icon: Layers,
    accent: 'bg-[#38bdf8]/20 text-[#7dd3fc] ring-[#38bdf8]/40',
  },
  {
    id: 'audio',
    badge: 'Étape 4 / 6',
    title: 'Mixeur audio et sortie casque',
    description:
      'Contrôlez chaque piste indépendamment grâce aux vumètres LED et aux 8 filtres audio DSP intégrés.',
    tips: [
      'Coupez ou ajustez le volume du micro, des médias et de l’audio système depuis le Mixeur.',
      'Ouvrez Audio dans le menu pour régler le compresseur, le limiteur ou la réduction de bruit.',
      'Choisissez la sortie d’écoute : haut-parleur, casque filaire ou Bluetooth.',
    ],
    icon: Headphones,
    accent: 'bg-[#f59e0b]/20 text-[#fcd34d] ring-[#f59e0b]/40',
  },
  {
    id: 'record-live',
    badge: 'Étape 5 / 6',
    title: 'Enregistrement, Replay et Direct',
    description:
      'Enregistrez vos vidéos directement vers le dossier Vidéos de votre appareil (modifiable comme dans OBS) ou diffusez en direct.',
    tips: [
      'REC démarre l’enregistrement avec son et image ; Pause suspend et reprend le fichier en cours.',
      'Le tampon Replay sauvegarde les dernières 15, 30 ou 60 secondes à la demande.',
      'Configurez YouTube, Twitch, RTMP ou WHIP dans l’onglet Stream avant d’appuyer sur LIVE.',
    ],
    icon: Film,
    accent: 'bg-[#ef4444]/20 text-[#fca5a5] ring-[#ef4444]/40',
  },
  {
    id: 'cloud-tools',
    badge: 'Étape 6 / 6',
    title: 'Cloud, raccourcis et statistiques',
    description:
      'Ouvrez le menu en haut à gauche pour piloter les statistiques en direct, les raccourcis clavier et la sauvegarde cloud.',
    tips: [
      'Vos scènes, dispositions, réglages et notes sont synchronisés de manière sécurisée avec votre compte.',
      'Vos clés RTMP/WHIP ne quittent jamais votre appareil.',
      'Vous pouvez relancer ce tutoriel à tout moment via Menu → Relancer le tutoriel.',
    ],
    icon: Cloud,
    accent: 'bg-[#a855f7]/20 text-[#e9d5ff] ring-[#a855f7]/40',
  },
];

export function StudioTutorialOverlay({
  open,
  userName,
  needsEmailVerification,
  onResendVerification,
  onFinish,
}: StudioTutorialOverlayProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  useEffect(() => {
    if (open) {
      setStepIndex(0);
      setResendState('idle');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onFinish();
      } else if (e.key === 'ArrowRight') {
        setStepIndex((i) => Math.min(TUTORIAL_STEPS.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setStepIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onFinish]);

  if (!open) return null;

  const step = TUTORIAL_STEPS[stepIndex];
  const Icon = step.icon;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TUTORIAL_STEPS.length - 1;

  const handleResend = async () => {
    if (!onResendVerification || resendState === 'sending') return;
    setResendState('sending');
    try {
      await onResendVerification();
      setResendState('sent');
    } catch {
      setResendState('error');
    }
  };

  return (
    <div
      className="safe-px fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm land-short:p-2"
      role="dialog"
      aria-modal="true"
      aria-label="Tutoriel de démarrage Studio Mobile"
    >
      <div className="my-auto flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#2d2d46] bg-[#141422] text-[#f4f4f8] shadow-2xl">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-3 border-b border-[#24243a] px-5 py-3.5 land-short:px-4 land-short:py-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#7c3aed]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#c4b5fd]">
              <Radio className="h-3 w-3" />
              Guide de démarrage
            </span>
            <span className="text-[11px] font-medium text-[#8e8ea8]">{step.badge}</span>
          </div>
          <button
            type="button"
            onClick={onFinish}
            aria-label="Fermer le tutoriel"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#8e8ea8] transition-colors hover:bg-[#232338] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 land-short:space-y-2.5 land-short:p-3.5">
          <div className="flex items-start gap-3.5">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1 land-short:h-9 land-short:w-9 ${step.accent}`}
            >
              <Icon className="h-5 w-5 land-short:h-4 land-short:w-4" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <h2 className="text-base font-bold text-white sm:text-lg land-short:text-sm">
                {isFirst && userName ? `Bienvenue, ${userName}` : step.title}
              </h2>
              <p className="text-xs leading-relaxed text-[#b4b4cc] sm:text-sm land-short:text-[11px]">
                {step.description}
              </p>
            </div>
          </div>

          <ul className="space-y-2 rounded-xl border border-[#24243a] bg-[#0f0f19] p-3.5 land-short:space-y-1.5 land-short:p-2.5">
            {step.tips.map((tip) => (
              <li
                key={tip}
                className="flex items-start gap-2.5 text-xs leading-snug text-[#e2e2f0] land-short:text-[11px]"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#7c3aed] land-short:h-3.5 land-short:w-3.5" />
                <span>{tip}</span>
              </li>
            ))}
          </ul>

          {isFirst && needsEmailVerification && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#f59e0b]/35 bg-[#2a2010]/70 px-3.5 py-2.5 text-[11px] text-[#fde68a]">
              <div className="flex min-w-0 flex-1 items-start gap-2">
                <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#fbbf24]" />
                <span>
                  Pensez à confirmer votre adresse e-mail pour activer la synchronisation cloud.
                  En attendant, tout est enregistré localement.
                </span>
              </div>
              {onResendVerification && (
                <button
                  type="button"
                  disabled={resendState === 'sending' || resendState === 'sent'}
                  onClick={() => void handleResend()}
                  className="shrink-0 rounded-lg border border-[#f59e0b]/40 bg-[#f59e0b]/15 px-2.5 py-1 text-[10px] font-semibold text-[#fef3c7] hover:bg-[#f59e0b]/25 disabled:opacity-60"
                >
                  {resendState === 'sending'
                    ? 'Envoi…'
                    : resendState === 'sent'
                      ? 'Envoyé'
                      : resendState === 'error'
                        ? 'Réessayer'
                        : 'Renvoyer'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Footer controls */}
        <div className="flex items-center justify-between gap-3 border-t border-[#24243a] bg-[#10101a] px-5 py-3.5 land-short:px-4 land-short:py-2">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {TUTORIAL_STEPS.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setStepIndex(idx)}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIndex ? 'w-5 bg-[#7c3aed]' : 'w-1.5 bg-[#343450] hover:bg-[#4e4e73]'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {!isLast && (
              <button
                type="button"
                onClick={onFinish}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#8e8ea8] hover:text-white"
              >
                Passer
              </button>
            )}
            {!isFirst && (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#303048] bg-[#1a1a2a] px-3 text-xs font-medium text-[#e2e2f0] transition-colors hover:bg-[#25253a] land-short:h-8"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Précédent</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  onFinish();
                } else {
                  setStepIndex((i) => Math.min(TUTORIAL_STEPS.length - 1, i + 1));
                }
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#7c3aed] px-3.5 text-xs font-semibold text-white shadow-[0_0_16px_rgba(124,58,237,0.35)] transition-colors hover:bg-[#6d28d9] land-short:h-8"
            >
              <span>{isLast ? 'Commencer' : 'Suivant'}</span>
              {!isLast && <ArrowRight className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
