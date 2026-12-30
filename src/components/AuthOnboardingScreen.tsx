import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  Play,
  ShieldCheck,
} from 'lucide-react';
import {
  formatFirebaseAuthError,
  resetUserPassword,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../firebase';

type AuthMode = 'signin' | 'signup' | 'reset';

interface AuthOnboardingScreenProps {
  onAuthenticated: (isNewUser: boolean) => void;
  onContinueLocal: () => void;
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 5.04c1.66 0 3.15.57 4.33 1.7l3.24-3.24C17.61 1.66 15.05.5 12 .5 7.45.5 3.53 3.11 1.62 6.91l3.77 2.93C6.28 7.11 8.9 5.04 12 5.04z"
      />
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62l3.67 2.85c2.15-1.98 3.76-4.9 3.76-8.5z"
      />
      <path
        fill="#FBBC05"
        d="M5.39 14.16A7.18 7.18 0 0 1 5.02 12c0-.75.13-1.48.37-2.16L1.62 6.91A11.49 11.49 0 0 0 .5 12c0 1.85.44 3.6 1.12 5.09l3.77-2.93z"
      />
      <path
        fill="#34A853"
        d="M12 23.5c3.1 0 5.71-1.03 7.61-2.78l-3.67-2.85c-1.02.68-2.33 1.09-3.94 1.09-3.1 0-5.72-2.07-6.61-4.8l-3.77 2.93C3.53 20.89 7.45 23.5 12 23.5z"
      />
    </svg>
  );
}

export function AuthOnboardingScreen({
  onAuthenticated,
  onContinueLocal,
}: AuthOnboardingScreenProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState<'google' | 'email' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setNotice(null);
  };

  const handleGoogle = async () => {
    setBusy('google');
    setError(null);
    setNotice(null);
    try {
      const cred = await signInWithGoogle();
      const createdAt = cred.user.metadata.creationTime;
      const lastSignIn = cred.user.metadata.lastSignInTime;
      const isNew = Boolean(createdAt && lastSignIn && createdAt === lastSignIn);
      onAuthenticated(isNew);
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(null);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Veuillez saisir une adresse e-mail valide.');
      return;
    }

    setBusy('email');
    setError(null);
    setNotice(null);

    try {
      if (mode === 'reset') {
        await resetUserPassword(cleanEmail);
        setNotice(
          'Un lien de réinitialisation a été envoyé à votre adresse e-mail. Vérifiez aussi vos spams.'
        );
        return;
      }

      if (password.length < 6) {
        setError('Le mot de passe doit contenir au moins 6 caractères.');
        return;
      }

      if (mode === 'signup') {
        await signUpWithEmail(cleanEmail, password, displayName);
        onAuthenticated(true);
      } else {
        await signInWithEmail(cleanEmail, password);
        onAuthenticated(false);
      }
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="safe-px fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#09090f] p-4 land-short:items-start land-short:p-2.5">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_25%_20%,rgba(124,58,237,0.18),transparent_48%),radial-gradient(circle_at_80%_80%,rgba(59,130,246,0.12),transparent_45%)]" />

      <div className="relative my-auto grid w-full max-w-[900px] overflow-hidden rounded-2xl border border-[#27273b] bg-[#13131e] shadow-2xl md:grid-cols-[1fr_1.05fr] land-short:max-w-[780px] land-short:grid-cols-[0.85fr_1.15fr]">
        {/* Left brand panel */}
        <div className="flex flex-col justify-between border-b border-[#222236] bg-[#101019] p-6 md:border-b-0 md:border-r md:p-8 land-short:border-b-0 land-short:border-r land-short:p-4">
          <div className="space-y-4 land-short:space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7c3aed] shadow-[0_0_24px_rgba(124,58,237,0.45)] land-short:h-8 land-short:w-8">
                <Play className="h-5 w-5 fill-white text-white land-short:h-4 land-short:w-4" />
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-tight text-white land-short:text-base">
                  Studio Mobile
                </h1>
                <p className="text-[11px] font-medium text-[#a78bfa]">
                  Régie vidéo & streaming
                </p>
              </div>
            </div>

            <div className="space-y-2 pt-2 land-short:pt-1">
              <h2 className="text-xl font-bold leading-snug text-white md:text-2xl land-short:text-base">
                Votre studio de diffusion prêt en quelques secondes.
              </h2>
              <p className="text-xs leading-relaxed text-[#9e9eb8] md:text-sm land-short:text-[11px]">
                Connectez-vous pour retrouver vos scènes, dispositions, réglages audio et
                historique d’enregistrements sur tous vos appareils.
              </p>
            </div>
          </div>

          <ul className="mt-6 space-y-2.5 text-xs text-[#c7c7dd] land-short:mt-3 land-short:space-y-1.5 land-short:text-[11px]">
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#4ade80] land-short:h-3.5 land-short:w-3.5" />
              <span>Synchronisation privée (vos clés RTMP restent sur votre appareil)</span>
            </li>
            <li className="flex items-start gap-2">
              <Play className="mt-0.5 h-4 w-4 shrink-0 text-[#a78bfa] land-short:h-3.5 land-short:w-3.5" />
              <span>Un court tutoriel guidé démarre juste après la connexion</span>
            </li>
          </ul>
        </div>

        {/* Right auth panel */}
        <div className="flex flex-col justify-center p-6 md:p-8 land-short:p-4">
          <div className="mx-auto w-full max-w-sm space-y-4 land-short:space-y-2.5">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-white land-short:text-sm">
                {mode === 'signin'
                  ? 'Connexion à votre compte'
                  : mode === 'signup'
                    ? 'Créer un nouveau compte'
                    : 'Mot de passe oublié'}
              </h2>
              <p className="text-xs text-[#9898b0] land-short:text-[11px]">
                {mode === 'signin'
                  ? 'Utilisez Google ou votre adresse e-mail.'
                  : mode === 'signup'
                    ? 'Inscrivez-vous en quelques secondes pour commencer.'
                    : 'Recevez un lien de réinitialisation par e-mail.'}
              </p>
            </div>

            {mode !== 'reset' && (
              <>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void handleGoogle()}
                  className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-[#32324c] bg-white px-4 text-sm font-semibold text-[#111827] transition-colors hover:bg-[#f3f4f6] disabled:opacity-60 land-short:h-9 land-short:text-xs"
                >
                  {busy === 'google' ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#111827]" />
                  ) : (
                    <GoogleIcon />
                  )}
                  <span>Continuer avec Google</span>
                </button>

                <div className="flex items-center gap-3 text-[11px] text-[#7c7c96]">
                  <span className="h-px flex-1 bg-[#27273b]" />
                  <span>ou par e-mail</span>
                  <span className="h-px flex-1 bg-[#27273b]" />
                </div>
              </>
            )}

            <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3 land-short:space-y-2">
              {mode === 'signup' && (
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#b4b4cc]">
                    Nom affiché (optionnel)
                  </span>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Ex. Jean Dupont"
                    autoComplete="name"
                    className="h-10 w-full rounded-xl border border-[#2c2c44] bg-[#0c0c14] px-3 text-xs text-white placeholder-[#5c5c75] focus:border-[#7c3aed] focus:outline-none focus:ring-1 focus:ring-[#7c3aed] land-short:h-8"
                  />
                </label>
              )}

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#b4b4cc]">Adresse e-mail</span>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6e6e88]" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="vous@exemple.com"
                    autoComplete="email"
                    className="h-10 w-full rounded-xl border border-[#2c2c44] bg-[#0c0c14] pl-9 pr-3 text-xs text-white placeholder-[#5c5c75] focus:border-[#7c3aed] focus:outline-none focus:ring-1 focus:ring-[#7c3aed] land-short:h-8"
                  />
                </div>
              </label>

              {mode !== 'reset' && (
                <label className="block space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[#b4b4cc]">Mot de passe</span>
                    {mode === 'signin' && (
                      <button
                        type="button"
                        onClick={() => switchMode('reset')}
                        className="text-[11px] font-medium text-[#a78bfa] hover:underline"
                      >
                        Oublié ?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Au moins 6 caractères"
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      className="h-10 w-full rounded-xl border border-[#2c2c44] bg-[#0c0c14] pl-3 pr-9 text-xs text-white placeholder-[#5c5c75] focus:border-[#7c3aed] focus:outline-none focus:ring-1 focus:ring-[#7c3aed] land-short:h-8"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={
                        showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6e6e88] hover:text-white"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </label>
              )}

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-[#dc2626]/40 bg-[#dc2626]/12 px-3 py-2 text-[11px] leading-snug text-[#fca5a5]">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {notice && (
                <div className="flex items-start gap-2 rounded-xl border border-[#22c55e]/35 bg-[#22c55e]/12 px-3 py-2 text-[11px] leading-snug text-[#86efac]">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{notice}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={busy !== null}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#7c3aed] text-xs font-semibold text-white shadow-[0_0_18px_rgba(124,58,237,0.35)] transition-colors hover:bg-[#6d28d9] disabled:opacity-60 land-short:h-8"
              >
                {busy === 'email' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {mode === 'signin'
                    ? 'Se connecter'
                    : mode === 'signup'
                      ? 'Créer mon compte'
                      : 'Envoyer le lien'}
                </span>
              </button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#9898b0]">
              {mode === 'signin' ? (
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="font-medium text-[#c4b5fd] hover:underline"
                >
                  Pas encore de compte ? S’inscrire
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="font-medium text-[#c4b5fd] hover:underline"
                >
                  Déjà un compte ? Se connecter
                </button>
              )}

              <button
                type="button"
                disabled={busy !== null}
                onClick={onContinueLocal}
                className="text-[#8e8ea8] underline-offset-2 hover:text-white hover:underline disabled:opacity-50"
              >
                Mode local
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
