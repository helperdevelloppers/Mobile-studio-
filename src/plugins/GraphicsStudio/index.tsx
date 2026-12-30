import React, { useRef, useState } from 'react';
import {
  Type,
  LayoutTemplate,
  Image as ImageIcon,
  Timer,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  ScrollText,
  CheckCircle2,
  BookmarkPlus,
} from 'lucide-react';
import type { StudioPluginModule, StudioPluginPanelProps } from '../../core/types';
import { createSource, type StudioSource } from '../../types/scenes';

interface GraphicsTemplateSaved {
  id: string;
  label: string;
  title: string;
  subtitle: string;
  textColor: string;
  bgColor: string;
  animationMode: NonNullable<StudioSource['animationMode']>;
}

const DEFAULT_TEMPLATES: { templates: GraphicsTemplateSaved[] } = {
  templates: [
    {
      id: 'news-breaking',
      label: 'Flash Info Rouge',
      title: 'DERNIÈRE MINUTE',
      subtitle: 'Suivez notre édition spéciale en direct',
      textColor: '#ffffff',
      bgColor: '#dc2626',
      animationMode: 'slide_in',
    },
    {
      id: 'speaker-card',
      label: 'Intervenant Studio',
      title: 'Koffi Mensah',
      subtitle: 'Réalisateur · Studio Mobile Pro',
      textColor: '#f8fafc',
      bgColor: '#7c3aed',
      animationMode: 'pulse',
    },
  ],
};

const GraphicsStudioPanel: React.FC<StudioPluginPanelProps> = ({ api, host }) => {
  const [title, setTitle] = useState('Titre en direct');
  const [subtitle, setSubtitle] = useState('Animateur · Studio Mobile');
  const [textColor, setTextColor] = useState('#ffffff');
  const [bgColor, setBgColor] = useState('#7c3aed');
  const [animationMode, setAnimationMode] = useState<NonNullable<StudioSource['animationMode']>>('slide_in');
  const [timerMode, setTimerMode] = useState<'stopwatch' | 'countdown' | 'clock'>('countdown');
  const [countdownMin, setCountdownMin] = useState(5);
  const [status, setStatus] = useState<string | null>(null);
  const [, setTick] = useState(0);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const refresh = () => setTick((t) => t + 1);
  const activeScene = host.getActiveScene();
  const saved = api.getConfig<{ templates: GraphicsTemplateSaved[] }>(DEFAULT_TEMPLATES);

  const graphicLayers = activeScene.sources.filter(
    (s) => s.type === 'text' || s.type === 'browser' || s.type === 'image' || s.type === 'color'
  );

  const addLowerThird = () => {
    const src = createSource('browser', {
      name: `Lower Third · ${title.slice(0, 16) || 'Titre'}`,
      browserMode: 'html_card',
      browserTitle: title.trim() || 'En direct',
      browserSubtitle: subtitle.trim() || 'Studio Mobile',
      bgColor,
      textColor,
      animationMode,
      animationStartedAtMs: Date.now(),
      transform: {
        x: 0.5,
        y: 0.84,
        width: 0.68,
        height: 0.16,
        rotation: 0,
        cropTop: 0,
        cropRight: 0,
        cropBottom: 0,
        cropLeft: 0,
        opacity: 0.96,
      },
    });
    const res = api.addGraphicsSourceSafe(src);
    setStatus(res.ok ? `Lower Third ajouté à « ${activeScene.name} ».` : res.error ?? 'Erreur.');
    refresh();
  };

  const addAnimatedTitle = (mode: NonNullable<StudioSource['animationMode']>) => {
    const src = createSource('text', {
      name: mode === 'ticker' ? 'Bandeau défilant' : mode === 'credits' ? 'Générique' : `Titre · ${title.slice(0, 16)}`,
      textContent: title.trim() || 'Titre en direct',
      fontSize: mode === 'ticker' ? 30 : 44,
      textColor,
      bgColor,
      bgOpacity: mode === 'credits' ? 0.45 : 0.82,
      fontBold: true,
      textAlign: 'center',
      animationMode: mode,
      animationStartedAtMs: Date.now(),
      transform:
        mode === 'ticker'
          ? {
              x: 0.5,
              y: 0.93,
              width: 0.96,
              height: 0.08,
              rotation: 0,
              cropTop: 0,
              cropRight: 0,
              cropBottom: 0,
              cropLeft: 0,
              opacity: 1,
            }
          : mode === 'credits'
          ? {
              x: 0.5,
              y: 0.5,
              width: 0.72,
              height: 0.72,
              rotation: 0,
              cropTop: 0,
              cropRight: 0,
              cropBottom: 0,
              cropLeft: 0,
              opacity: 1,
            }
          : {
              x: 0.5,
              y: 0.16,
              width: 0.62,
              height: 0.13,
              rotation: 0,
              cropTop: 0,
              cropRight: 0,
              cropBottom: 0,
              cropLeft: 0,
              opacity: 1,
            },
    });
    const res = api.addGraphicsSourceSafe(src);
    setStatus(res.ok ? `Calque ajouté à « ${activeScene.name} ».` : res.error ?? 'Erreur.');
    refresh();
  };

  const addLiveTimer = () => {
    const src = createSource('text', {
      name:
        timerMode === 'clock'
          ? 'Horloge en direct'
          : timerMode === 'countdown'
          ? `Compte à rebours (${countdownMin} min)`
          : 'Chronomètre',
      textContent: '00:00',
      fontSize: 42,
      textColor,
      bgColor,
      bgOpacity: 0.82,
      fontBold: true,
      textAlign: 'center',
      timerConfig: {
        mode: timerMode,
        running: true,
        startedAtMs: Date.now(),
        accumulatedMs: 0,
        targetDurationMs: Math.max(1, countdownMin) * 60 * 1000,
        prefix: timerMode === 'countdown' ? 'DÉBUT DANS' : timerMode === 'stopwatch' ? 'CHRONO' : '',
      },
      transform: {
        x: 0.82,
        y: 0.12,
        width: 0.28,
        height: 0.11,
        rotation: 0,
        cropTop: 0,
        cropRight: 0,
        cropBottom: 0,
        cropLeft: 0,
        opacity: 1,
      },
    });
    const res = api.addGraphicsSourceSafe(src);
    setStatus(res.ok ? `Compteur en temps réel inséré.` : res.error ?? 'Erreur.');
    refresh();
  };

  const handleImportLogo = async (file: File) => {
    const src = createSource('image', {
      name: `Logo · ${file.name.slice(0, 18)}`,
      fileName: file.name,
      scaleMode: 'contain',
      transform: {
        x: 0.88,
        y: 0.14,
        width: 0.16,
        height: 0.16,
        rotation: 0,
        cropTop: 0,
        cropRight: 0,
        cropBottom: 0,
        cropLeft: 0,
        opacity: 1,
      },
    });
    api.addGraphicsSourceSafe(src);
    try {
      await host.loadSourceImageFile(src.id, file);
      setStatus(`Logo « ${file.name} » importé sur « ${activeScene.name} ».`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Erreur import logo.');
    }
    refresh();
  };

  const handleSaveTemplate = () => {
    const next: GraphicsTemplateSaved[] = [
      ...saved.templates,
      {
        id: `tpl-${Date.now().toString(36)}`,
        label: title.trim().slice(0, 22) || 'Template',
        title,
        subtitle,
        textColor,
        bgColor,
        animationMode,
      },
    ];
    api.saveConfig({ templates: next });
    setStatus('Template graphique sauvegardé.');
    refresh();
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-semibold text-white">Éditeur Graphique & Animations</h4>
          <span className="text-[11px] text-zinc-400">
            Scène cible : <strong className="text-zinc-200">{activeScene.name}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-xs text-zinc-300">Titre / Texte / Lignes générique</span>
            <textarea
              rows={2}
              maxLength={400}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0b0b12] px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs text-zinc-300">Sous-titre (Lower Third)</span>
            <input
              type="text"
              maxLength={120}
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0b0b12] px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-xs text-zinc-300">
            <span>Texte</span>
            <input type="color" value={textColor} onChange={(e) => setTextColor(e.target.value)} className="h-7 w-10 rounded border border-white/10 bg-transparent" />
          </label>
          <label className="flex items-center gap-2 text-xs text-zinc-300">
            <span>Fond</span>
            <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="h-7 w-10 rounded border border-white/10 bg-transparent" />
          </label>
          <label className="flex items-center gap-2 text-xs text-zinc-300">
            <span>Animation</span>
            <select
              value={animationMode}
              onChange={(e) => setAnimationMode(e.target.value as NonNullable<StudioSource['animationMode']>)}
              className="rounded-lg border border-white/10 bg-[#0b0b12] px-2.5 py-1.5 text-xs text-white"
            >
              <option value="none">Statique</option>
              <option value="slide_in">Glissement entrée</option>
              <option value="pulse">Pulsation douce</option>
              <option value="ticker">Bandeau défilant</option>
              <option value="credits">Générique vertical</option>
            </select>
          </label>
        </div>

        <input
          ref={logoInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleImportLogo(f);
            e.target.value = '';
          }}
        />

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button type="button" onClick={addLowerThird} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-medium text-white hover:bg-violet-500">
            <LayoutTemplate className="h-3.5 w-3.5" />
            Lower Third
          </button>
          <button type="button" onClick={() => addAnimatedTitle(animationMode)} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-white hover:bg-white/10">
            <Type className="h-3.5 w-3.5" />
            Titre animé
          </button>
          <button type="button" onClick={() => addAnimatedTitle('ticker')} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-white hover:bg-white/10">
            <ScrollText className="h-3.5 w-3.5" />
            Bandeau Info
          </button>
          <button type="button" onClick={() => logoInputRef.current?.click()} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-white hover:bg-white/10">
            <ImageIcon className="h-3.5 w-3.5" />
            Importer Logo
          </button>
        </div>
      </div>

      {/* Chronomètres & Compteurs temps réel */}
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Timer className="h-4 w-4 text-violet-400" />
          <span className="text-xs font-semibold text-white">Chronomètre / Compte à rebours / Horloge</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={timerMode}
            onChange={(e) => setTimerMode(e.target.value as 'stopwatch' | 'countdown' | 'clock')}
            className="rounded-lg border border-white/10 bg-[#0b0b12] px-2.5 py-1.5 text-xs text-white"
          >
            <option value="countdown">Compte à rebours</option>
            <option value="stopwatch">Chronomètre</option>
            <option value="clock">Horloge locale</option>
          </select>
          {timerMode === 'countdown' && (
            <input
              type="number"
              min={1}
              max={120}
              value={countdownMin}
              onChange={(e) => setCountdownMin(Number(e.target.value) || 1)}
              className="w-16 rounded-lg border border-white/10 bg-[#0b0b12] px-2 py-1.5 text-xs text-white font-mono"
              title="Minutes"
            />
          )}
          <button
            type="button"
            onClick={addLiveTimer}
            className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500"
          >
            Insérer compteur
          </button>
        </div>
      </div>

      {/* Templates graphiques */}
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            Templates graphiques
          </h4>
          <button
            type="button"
            onClick={handleSaveTemplate}
            className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-white/10"
          >
            <BookmarkPlus className="h-3 w-3" />
            Sauver template actuel
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {saved.templates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => {
                setTitle(tpl.title);
                setSubtitle(tpl.subtitle);
                setTextColor(tpl.textColor);
                setBgColor(tpl.bgColor);
                setAnimationMode(tpl.animationMode);
              }}
              className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:border-violet-500"
            >
              {tpl.label}
            </button>
          ))}
        </div>
      </div>

      {/* Gestion des calques graphiques de la scène */}
      <div className="rounded-xl border border-white/10 bg-[#101018] p-4 space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
          Calques graphiques ({graphicLayers.length})
        </h4>
        {graphicLayers.length === 0 ? (
          <p className="text-xs text-zinc-400">Aucun calque graphique dans la scène active.</p>
        ) : (
          <div className="space-y-1.5">
            {graphicLayers.map((layer) => (
              <div key={layer.id} className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs">
                <span className="truncate font-medium text-white">{layer.name}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      host.moveSourceOrder(layer.id, 1);
                      refresh();
                    }}
                    className="rounded p-1 text-zinc-300 hover:bg-white/10"
                    title="Monter le calque"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      host.moveSourceOrder(layer.id, -1);
                      refresh();
                    }}
                    className="rounded p-1 text-zinc-300 hover:bg-white/10"
                    title="Descendre le calque"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      api.updateSourceSafe(layer.id, { visible: !layer.visible });
                      refresh();
                    }}
                    className="rounded p-1 text-zinc-300 hover:bg-white/10"
                    title="Afficher / Masquer"
                  >
                    {layer.visible ? <Eye className="h-3.5 w-3.5 text-emerald-400" /> : <EyeOff className="h-3.5 w-3.5 text-zinc-500" />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {status && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{status}</span>
        </div>
      )}
    </div>
  );
};

export const GraphicsStudioPlugin: StudioPluginModule = {
  manifest: {
    id: 'studio.graphics-studio',
    name: 'Graphics Studio Pro',
    description:
      'Titres animés, Lower Thirds, bandeaux d’information défilants, logos importés, chronomètres/compteurs en direct, génériques, gestion des calques et templates.',
    author: 'Studio Mobile Core',
    version: '2.0.0',
    minAppVersion: '2.0.0',
    category: 'graphics',
    permissions: ['scenes:read', 'sources:write', 'commands:register', 'ui:panel'],
    entry: 'src/plugins/GraphicsStudio/index.tsx',
    files: ['src/plugins/GraphicsStudio/index.tsx'],
    pricing: 'free',
    tags: ['lower-third', 'logos', 'chronomètre', 'bandeau', 'générique'],
    builtin: true,
    screenshots: [
      { title: 'Titres & Lower Thirds', caption: 'Animations entrée, ticker info & générique', accent: '#7c3aed' },
      { title: 'Compteurs & Calques', caption: 'Chrono, compte à rebours et import de logos PNG', accent: '#2563eb' },
    ],
    commands: [
      {
        id: 'add-breaking-banner',
        label: 'Insérer bandeau « EN DIRECT »',
        description: 'Ajoute un Lower Third animé rouge en bas de la scène active.',
      },
    ],
  },
  activate(api) {
    api.registerCommand(
      {
        id: 'add-breaking-banner',
        label: 'Insérer bandeau « EN DIRECT »',
        description: 'Ajoute un bandeau rouge animé en bas de la scène active.',
      },
      () => {
        const res = api.addGraphicsSourceSafe(
          createSource('browser', {
            name: 'Bandeau EN DIRECT',
            browserMode: 'html_card',
            browserTitle: 'EN DIRECT',
            browserSubtitle: 'Diffusion en cours · Studio Mobile',
            bgColor: '#dc2626',
            textColor: '#ffffff',
            animationMode: 'slide_in',
            animationStartedAtMs: Date.now(),
            transform: {
              x: 0.5,
              y: 0.86,
              width: 0.62,
              height: 0.14,
              rotation: 0,
              cropTop: 0,
              cropRight: 0,
              cropBottom: 0,
              cropLeft: 0,
              opacity: 0.96,
            },
          })
        );
        return res.ok
          ? { ok: true, message: 'Bandeau « EN DIRECT » ajouté à la scène active.' }
          : { ok: false, message: res.error ?? 'Échec.' };
      }
    );
  },
  PanelComponent: GraphicsStudioPanel,
};
