import {
  APP_PLUGIN_API_VERSION,
  type PluginCommandDefinition,
  type PluginHostBridge,
  type PluginPermission,
  type RegisteredCommandRuntime,
  type ScopedPluginAPI,
} from './types';

/**
 * Factory creating a permission-scoped Developer API handle for each plugin.
 * Every privileged action checks the plugin's granted permissions before touching Studio Mobile.
 */
export function createScopedPluginAPI(
  pluginId: string,
  grantedPermissions: PluginPermission[],
  host: PluginHostBridge,
  commandSink: {
    register: (cmd: RegisteredCommandRuntime) => void;
    listForPlugin: (pluginId: string) => RegisteredCommandRuntime[];
  },
  onNotice: (pluginId: string, message: string) => void,
  configStore?: {
    get: <T extends Record<string, unknown>>(pluginId: string, defaults: T) => T;
    set: <T extends Record<string, unknown>>(pluginId: string, next: T) => void;
  },
  onCriticalError?: (pluginId: string, message: string) => void
): ScopedPluginAPI {
  const permSet = new Set<PluginPermission>(grantedPermissions);

  const requirePerm = (perm: PluginPermission): { ok: true } | { ok: false; error: string } => {
    if (!permSet.has(perm)) {
      return {
        ok: false,
        error: `Permission refusée : "${perm}" n’est pas autorisée pour le plugin "${pluginId}".`,
      };
    }
    return { ok: true };
  };

  return {
    pluginId,
    apiVersion: APP_PLUGIN_API_VERSION,
    permissions: permSet,
    hasPermission: (p) => permSet.has(p),

    registerCommand: (command: PluginCommandDefinition, handler) => {
      if (!permSet.has('commands:register')) {
        onNotice(pluginId, `Commande "${command.label}" ignorée (permission commands:register manquante).`);
        return;
      }
      commandSink.register({
        pluginId,
        id: `${pluginId}:${command.id}`,
        label: command.label,
        description: command.description,
        shortcut: command.shortcut,
        run: handler,
      });
    },

    getRegisteredCommands: () => commandSink.listForPlugin(pluginId),

    getScenesSafe: () => {
      const check = requirePerm('scenes:read');
      if (!check.ok) return { ok: false, scenes: [], error: check.error };
      return { ok: true, scenes: host.getScenes() };
    },

    getActiveSourceSafe: () => {
      const check = requirePerm('sources:read');
      if (!check.ok) return { ok: false, source: null, error: check.error };
      return { ok: true, source: host.getSelectedSource() };
    },

    addGraphicsSourceSafe: (source, options) => {
      const check = requirePerm('sources:write');
      if (!check.ok) return check;
      host.addSourceToActiveScene(source, options);
      return { ok: true };
    },

    updateSourceSafe: (sourceId, patch) => {
      const check = requirePerm('sources:write');
      if (!check.ok) return check;
      host.updateSource(sourceId, patch);
      return { ok: true };
    },

    updateFiltersSafe: (patch) => {
      const check = requirePerm('filters:write');
      if (!check.ok) return check;
      return host.updateSelectedSourceFilters(patch);
    },

    updateSourceFiltersByIdSafe: (sourceId, patch) => {
      const check = requirePerm('filters:write');
      if (!check.ok) return check;
      return host.updateSourceFiltersById(sourceId, patch);
    },

    updateTransitionSafe: (patch) => {
      const check = requirePerm('transitions:control');
      if (!check.ok) return check;
      host.updateTransitionConfig(patch);
      return { ok: true };
    },

    setTransitionTypeSafe: (type) => {
      const check = requirePerm('transitions:control');
      if (!check.ok) return check;
      host.updateTransitionConfig({ type });
      return { ok: true };
    },

    triggerCutSafe: () => {
      const check = requirePerm('transitions:control');
      if (!check.ok) return check;
      host.triggerCut();
      return { ok: true };
    },

    triggerTransitionSafe: () => {
      const check = requirePerm('transitions:control');
      if (!check.ok) return check;
      host.triggerTransition();
      return { ok: true };
    },

    updateMicFiltersSafe: (patch) => {
      const check = requirePerm('audio:write');
      if (!check.ok) return check;
      host.updateMicFilters(patch);
      return { ok: true };
    },

    setMasterVolumeSafe: (gain) => {
      const check = requirePerm('audio:write');
      if (!check.ok) return check;
      host.setMasterGain(Math.max(0, Math.min(2, gain)));
      return { ok: true };
    },

    setMasterMutedSafe: (muted) => {
      const check = requirePerm('audio:write');
      if (!check.ok) return check;
      host.setMasterMuted(muted);
      return { ok: true };
    },

    configureStreamSafe: (patch) => {
      const check = requirePerm('streaming:configure');
      if (!check.ok) return check;
      host.updateStreamConfig(patch);
      return { ok: true };
    },

    controlReplaySafe: (action) => {
      const check = requirePerm('replay:control');
      if (!check.ok) return check;
      if (action === 'toggle') host.toggleReplayBuffer();
      else host.saveReplayClip();
      return { ok: true };
    },

    controlRecordingSafe: (action) => {
      const check = requirePerm('recording:control');
      if (!check.ok) return check;
      if (action === 'toggle') host.toggleRecording();
      else if (action === 'pause') host.togglePauseRecording();
      else void host.captureSnapshot();
      return { ok: true };
    },

    applyCameraConstraintsSafe: async (patch) => {
      const check = requirePerm('camera:control');
      if (!check.ok) return check;
      return host.applyActiveCameraConstraints(patch);
    },

    getConfig: (defaults) => {
      if (!configStore) return defaults;
      return configStore.get(pluginId, defaults);
    },

    saveConfig: (next) => {
      configStore?.set(pluginId, next);
    },

    reportCriticalError: (message) => {
      onCriticalError?.(pluginId, message);
    },

    logNotice: (message) => onNotice(pluginId, message),
  };
}

export const SAMPLE_PLUGIN_MANIFEST_JSON = JSON.stringify(
  {
    id: 'com.exemple.preset-studio',
    name: 'Pack Préréglages Cinéma',
    description:
      'Plugin déclaratif d’exemple apportant un filtre vidéo cinéma, une transition fondu lent et un bandeau texte prêt à l’emploi.',
    author: 'Communauté Studio Mobile',
    version: '1.0.0',
    minAppVersion: '2.0.0',
    category: 'graphics',
    permissions: ['sources:write', 'filters:write', 'transitions:control', 'commands:register', 'ui:panel'],
    entry: 'manifest.json',
    files: ['manifest.json', 'README.txt'],
    pricing: 'free',
    tags: ['exemple', 'déclaratif', 'cinéma'],
    commands: [
      {
        id: 'apply-cinema',
        label: 'Activer look Cinéma',
        description: 'Applique contraste + saturation cinéma sur la source sélectionnée',
      },
    ],
    declarativePresets: [
      {
        id: 'cinema-grade',
        label: 'Look Cinéma Doux',
        kind: 'filter',
        payload: { contrast: 1.18, saturation: 1.12, sharpen: 0.25 },
      },
      {
        id: 'slow-fade',
        label: 'Fondu Cinéma (1,5 s)',
        kind: 'transition',
        payload: { type: 'fade', durationMs: 1500 },
      },
      {
        id: 'lower-third',
        label: 'Bandeau Invité',
        kind: 'graphics_text',
        payload: { text: 'INVITÉ EN DIRECT', color: '#7c3aed' },
      },
    ],
  },
  null,
  2
);
