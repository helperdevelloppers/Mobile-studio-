import React, { useEffect, useRef, useState } from 'react';
import {
  Captions,
  Mic,
  MicOff,
  Languages,
  Send,
  Plus,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import type { StudioPluginModule, StudioPluginPanelProps } from '../../core/types';
import { createSource, type StudioSource } from '../../types/scenes';

type SubtitlesSavedConfig = {
  cues: string[];
  translationEndpoint: string;
  targetLang: string;
  speechLang: string;
};

const DEFAULT_SUB_CONFIG: SubtitlesSavedConfig = {
  cues: ['Bienvenue dans Studio Mobile !', 'Posez vos questions dans le chat.', 'Merci à tous de suivre ce direct.'],
  translationEndpoint: '',
  targetLang: 'en',
  speechLang: 'fr-FR',
};

interface BrowserSpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechConstructor(): (new () => BrowserSpeechRecognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  const ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return typeof ctor === 'function' ? (ctor as new () => BrowserSpeechRecognition) : null;
}

const SubtitlesProPanel: React.FC<StudioPluginPanelProps> = ({ api, host }) => {
  const saved = api.getConfig<SubtitlesSavedConfig>(DEFAULT_SUB_CONFIG);
  const [liveLine, setLiveLine] = useState('');
  const [newCue, setNewCue] = useState('');
  const [fontSize, setFontSize] = useState(34);
  const [textColor, setTextColor] = useState('#ffffff');
  const [bgColor, setBgColor] = useState('#09090b');
  const [bgOpacity, setBgOpacity] = useState(0.78);
  const [posY, setPosY] = useState(0.86);
  const [speechLang, setSpeechLang] = useState(saved.speechLang);
  const [translationUrl, setTranslationUrl] = useState(saved.translationEndpoint);
  const [targetLang, setTargetLang] = useState(saved.targetLang);
  const [translating, setTranslating] = useState(false);
  const [sttActive, setSttActive] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [, setTick] = useState(0);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const SpeechCtor = getSpeechConstructor();
  const activeScene = host.getActiveScene();
  const subSource: StudioSource | undefined = activeScene.sources.find(
    (s) => s.type === 'text' && s.name.startsWith('[Sous-titres]')
  );

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore stop errors on unmount
      }
    };
  }, []);

  const persistConfig = (patch: Partial<SubtitlesSavedConfig>) => {
    api.saveConfig({ ...saved, ...patch });
    setTick((t) => t + 1);
  };

  const pushSubtitleToScene = (text: string) => {
    const clean = text.trim();
    if (subSource) {
      const res = api.updateSourceSafe(subSource.id, {
        textContent: clean || ' ',
        visible: Boolean(clean),
        fontSize,
        textColor,
        bgColor,
        bgOpacity,
        outlineWidth: 2,
        outlineColor: '#000000',
        transform: { ...subSource.transform, y: posY },
      });
      if (!res.ok) setFeedback({ ok: false, text: res.error ?? 'Permission sources:write requise.' });
      setTick((t) => t + 1);
      return;
    }

    const created = createSource('text', {
      name: '[Sous-titres] Direct',
      textContent: clean || 'Sous-titres prêts',
      visible: Boolean(clean),
      fontSize,
      textColor,
      bgColor,
      bgOpacity,
      outlineWidth: 2,
      outlineColor: '#000000',
      transform: {
        x: 0.5,
        y: posY,
        width: 0.86,
        height: 0.14,
        rotation: 0,
        cropTop: 0,
        cropRight: 0,
        cropBottom: 0,
        cropLeft: 0,
        opacity: 1,
      },
    });
    const res = api.addGraphicsSourceSafe(created);
    if (!res.ok) {
      setFeedback({ ok: false, text: res.error ?? 'Permission sources:write requise.' });
      return;
    }
    setTick((t) => t + 1);
  };

  const maybeTranslateAndPush = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean) {
      pushSubtitleToScene('');
      return;
    }
    const endpoint = translationUrl.trim();
    if (!endpoint) {
      pushSubtitleToScene(clean);
      return;
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(endpoint);
      if (parsedUrl.protocol !== 'https:') {
        throw new Error('HTTPS requis pour le service de traduction.');
      }
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'URL de traduction invalide (https:// requis).',
      });
      pushSubtitleToScene(clean);
      return;
    }

    setTranslating(true);
    try {
      const resp = await fetch(parsedUrl.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          q: clean,
          source: speechLang.slice(0, 2) || 'fr',
          target: targetLang,
          format: 'text',
        }),
      });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status} depuis le service de traduction`);
      }
      const data = (await resp.json()) as { translatedText?: string };
      const out = typeof data.translatedText === 'string' && data.translatedText.trim()
        ? data.translatedText.trim()
        : clean;
      pushSubtitleToScene(out);
      setFeedback({ ok: true, text: `Sous-titre traduit (${targetLang}) affiché en direct.` });
    } catch (err) {
      setFeedback({
        ok: false,
        text: `Traduction indisponible (${err instanceof Error ? err.message : 'erreur réseau'}). Texte original affiché.`,
      });
      pushSubtitleToScene(clean);
    } finally {
      setTranslating(false);
    }
  };

  const toggleSpeechRecognition = () => {
    if (!SpeechCtor) {
      setFeedback({
        ok: false,
        text: 'La reconnaissance vocale Web Speech API n’est pas disponible dans ce navigateur.',
      });
      return;
    }
    if (sttActive && recognitionRef.current) {
      recognitionRef.current.stop();
      setSttActive(false);
      return;
    }

    try {
      const rec = new SpeechCtor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = speechLang;
      rec.onresult = (e) => {
        const idx = e.results.length - 1;
        if (idx < 0) return;
        const item = e.results[idx];
        const transcript = item[0]?.transcript?.trim() ?? '';
        if (!transcript) return;
        setLiveLine(transcript);
        if (item.isFinal) {
          void maybeTranslateAndPush(transcript);
        } else {
          pushSubtitleToScene(transcript);
        }
      };
      rec.onerror = (e) => {
        setFeedback({ ok: false, text: `Erreur reconnaissance vocale : ${e.error}` });
        setSttActive(false);
      };
      rec.onend = () => {
        setSttActive(false);
      };
      recognitionRef.current = rec;
      rec.start();
      setSttActive(true);
      setFeedback({ ok: true, text: `Reconnaissance vocale active (${speechLang}).` });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Impossible de démarrer le micro de dictée.',
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Saisie directe & reconnaissance vocale */}
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Captions className="h-4 w-4 text-violet-400" />
            <h4 className="text-sm font-semibold text-white">Sous-titres en direct & Voix-vers-Texte</h4>
          </div>
          {subSource && (
            <button
              type="button"
              onClick={() => {
                api.updateSourceSafe(subSource.id, { visible: !subSource.visible });
                setTick((t) => t + 1);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs text-zinc-200 hover:bg-white/10"
            >
              {subSource.visible ? <Eye className="h-3.5 w-3.5 text-emerald-400" /> : <EyeOff className="h-3.5 w-3.5" />}
              {subSource.visible ? 'Visible sur scène' : 'Masqué'}
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={liveLine}
            onChange={(e) => setLiveLine(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void maybeTranslateAndPush(liveLine);
            }}
            placeholder="Saisissez un sous-titre à afficher en direct..."
            className="flex-1 min-w-[200px] rounded-lg border border-white/10 bg-[#0b0b12] px-3 py-2 text-xs text-white"
          />
          <button
            type="button"
            disabled={translating}
            onClick={() => void maybeTranslateAndPush(liveLine)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-violet-500 disabled:opacity-45"
          >
            <Send className="h-3.5 w-3.5" />
            Afficher
          </button>
          <button
            type="button"
            onClick={() => {
              setLiveLine('');
              pushSubtitleToScene('');
            }}
            className="rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-zinc-300 hover:bg-white/10"
          >
            Effacer
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <select
            value={speechLang}
            onChange={(e) => {
              setSpeechLang(e.target.value);
              persistConfig({ speechLang: e.target.value });
            }}
            className="rounded-lg border border-white/10 bg-[#0b0b12] px-2.5 py-1.5 text-xs text-white"
          >
            <option value="fr-FR">Français (fr-FR)</option>
            <option value="en-US">English (en-US)</option>
            <option value="es-ES">Español (es-ES)</option>
            <option value="de-DE">Deutsch (de-DE)</option>
          </select>

          <button
            type="button"
            onClick={toggleSpeechRecognition}
            disabled={!SpeechCtor}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition disabled:opacity-40 ${
              sttActive
                ? 'border-red-500/40 bg-red-500/20 text-red-200'
                : 'border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10'
            }`}
          >
            {sttActive ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5 text-emerald-400" />}
            {sttActive ? 'Arrêter sous-titrage auto' : 'Sous-titres auto (Voix navigateur)'}
          </button>
          {!SpeechCtor && (
            <span className="text-[11px] text-amber-300">
              Moteur Web Speech absent sur ce navigateur : utilisez la saisie manuelle ou la file d’attente.
            </span>
          )}
        </div>
      </div>

      {/* Style & Position */}
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs text-zinc-300">
        <label className="space-y-1">
          <div className="flex justify-between">
            <span>Taille police</span>
            <span className="font-mono">{fontSize} px</span>
          </div>
          <input
            type="range"
            min={20}
            max={64}
            value={fontSize}
            onChange={(e) => {
              const v = Number(e.target.value);
              setFontSize(v);
              if (subSource) api.updateSourceSafe(subSource.id, { fontSize: v });
            }}
            className="w-full accent-violet-500"
          />
        </label>

        <label className="space-y-1">
          <span>Position verticale</span>
          <select
            value={posY}
            onChange={(e) => {
              const y = Number(e.target.value);
              setPosY(y);
              if (subSource) api.updateSourceSafe(subSource.id, { transform: { ...subSource.transform, y } });
            }}
            className="w-full rounded-lg border border-white/10 bg-[#0b0b12] px-2.5 py-1.5 text-xs text-white"
          >
            <option value={0.86}>Bas (Standard)</option>
            <option value={0.5}>Centre</option>
            <option value={0.14}>Haut</option>
          </select>
        </label>

        <label className="flex items-center justify-between gap-2">
          <span>Texte / Fond</span>
          <div className="flex gap-1.5">
            <input
              type="color"
              value={textColor}
              onChange={(e) => {
                setTextColor(e.target.value);
                if (subSource) api.updateSourceSafe(subSource.id, { textColor: e.target.value });
              }}
              className="h-7 w-9 bg-transparent"
            />
            <input
              type="color"
              value={bgColor}
              onChange={(e) => {
                setBgColor(e.target.value);
                if (subSource) api.updateSourceSafe(subSource.id, { bgColor: e.target.value });
              }}
              className="h-7 w-9 bg-transparent"
            />
          </div>
        </label>

        <label className="space-y-1">
          <div className="flex justify-between">
            <span>Opacité fond</span>
            <span className="font-mono">{Math.round(bgOpacity * 100)} %</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={bgOpacity}
            onChange={(e) => {
              const v = Number(e.target.value);
              setBgOpacity(v);
              if (subSource) api.updateSourceSafe(subSource.id, { bgOpacity: v });
            }}
            className="w-full accent-violet-500"
          />
        </label>
      </div>

      {/* File de répliques préparées + Traduction LibreTranslate HTTPS optionnelle */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-2.5">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            Répliques / Sous-titres préparés
          </h4>
          <div className="flex flex-wrap gap-1.5">
            {saved.cues.map((cue, idx) => (
              <button
                key={`${idx}-${cue}`}
                type="button"
                onClick={() => {
                  setLiveLine(cue);
                  void maybeTranslateAndPush(cue);
                }}
                className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-zinc-200 hover:border-violet-500/50 hover:bg-violet-500/10 text-left"
              >
                {cue}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newCue}
              onChange={(e) => setNewCue(e.target.value)}
              placeholder="Ajouter une réplique..."
              className="flex-1 rounded-lg border border-white/10 bg-[#0b0b12] px-2.5 py-1.5 text-xs text-white"
            />
            <button
              type="button"
              onClick={() => {
                if (!newCue.trim()) return;
                persistConfig({ cues: [...saved.cues, newCue.trim()] });
                setNewCue('');
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs text-white hover:bg-white/10"
            >
              <Plus className="h-3.5 w-3.5" />
              Ajouter
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <Languages className="h-4 w-4 text-violet-400" />
            <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
              Traduction automatique (service compatible HTTPS)
            </h4>
          </div>
          <input
            type="url"
            value={translationUrl}
            onChange={(e) => {
              setTranslationUrl(e.target.value);
              persistConfig({ translationEndpoint: e.target.value });
            }}
            placeholder="Optionnel : https://libretranslate.../translate"
            className="w-full rounded-lg border border-white/10 bg-[#0b0b12] px-2.5 py-1.5 text-xs text-white"
          />
          <div className="flex items-center gap-2 text-xs text-zinc-300">
            <span>Langue cible :</span>
            <select
              value={targetLang}
              onChange={(e) => {
                setTargetLang(e.target.value);
                persistConfig({ targetLang: e.target.value });
              }}
              className="rounded-lg border border-white/10 bg-[#0b0b12] px-2.5 py-1 text-xs text-white"
            >
              <option value="en">Anglais (en)</option>
              <option value="fr">Français (fr)</option>
              <option value="es">Espagnol (es)</option>
              <option value="de">Allemand (de)</option>
              <option value="pt">Portugais (pt)</option>
            </select>
          </div>
          <p className="text-[11px] text-zinc-400">
            Laissez vide pour afficher directement le texte sans appel réseau externe.
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
            feedback.ok
              ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-200'
              : 'border-red-500/30 bg-red-500/10 text-red-200'
          }`}
        >
          {feedback.ok ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}
    </div>
  );
};

export const SubtitlesProPlugin: StudioPluginModule = {
  manifest: {
    id: 'studio.subtitles',
    name: 'Titles & Subtitles Pro',
    description:
      'Système complet de sous-titres en direct : saisie instantanée, file de répliques, dictée vocale Web Speech API quand disponible, style personnalisable et traduction via service compatible.',
    author: 'Studio Mobile Core',
    version: '1.0.0',
    minAppVersion: '2.1.0',
    category: 'subtitles',
    permissions: ['scenes:read', 'sources:write', 'commands:register', 'ui:panel'],
    entry: 'src/plugins/SubtitlesPro/index.tsx',
    files: ['src/plugins/SubtitlesPro/index.tsx'],
    pricing: 'free',
    tags: ['sous-titres', 'titres', 'voix', 'traduction', 'accessibilite'],
    builtin: true,
    screenshots: [
      { title: 'Sous-titres directs', caption: 'Police, couleurs, fond et position temps réel', accent: '#7c3aed' },
      { title: 'Voix & Traduction', caption: 'Web Speech API et passerelle HTTPS optionnelle', accent: '#0ea5e9' },
    ],
    commands: [
      {
        id: 'clear-subtitles',
        label: 'Effacer le sous-titre actif',
        description: 'Vide ou masque le bandeau [Sous-titres] sur la scène active.',
      },
    ],
  },
  activate(api) {
    api.registerCommand(
      {
        id: 'clear-subtitles',
        label: 'Effacer le sous-titre actif',
        description: 'Vide ou masque le bandeau [Sous-titres] sur la scène active.',
      },
      () => {
        const res = api.getScenesSafe();
        if (!res.ok) return { ok: false, message: res.error ?? 'Permission refusée.' };
        for (const scn of res.scenes) {
          const s = scn.sources.find((x) => x.type === 'text' && x.name.startsWith('[Sous-titres]'));
          if (s) {
            api.updateSourceSafe(s.id, { visible: false, textContent: ' ' });
            return { ok: true, message: 'Sous-titre masqué.' };
          }
        }
        return { ok: false, message: 'Aucun calque [Sous-titres] actif.' };
      }
    );
  },
  PanelComponent: SubtitlesProPanel,
};
