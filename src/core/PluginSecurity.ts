import {
  APP_PLUGIN_API_VERSION,
  type PluginCategory,
  type PluginManifest,
  type PluginPermission,
  type PluginSecurityReport,
} from './types';

export const ALLOWED_PERMISSIONS: readonly PluginPermission[] = [
  'scenes:read',
  'scenes:write',
  'sources:read',
  'sources:write',
  'audio:read',
  'audio:write',
  'transitions:control',
  'filters:write',
  'replay:control',
  'streaming:read',
  'streaming:configure',
  'camera:control',
  'recording:control',
  'commands:register',
  'ui:panel',
];

export const PERMISSION_LABELS: Record<PluginPermission, string> = {
  'scenes:read': 'Lire les scènes et leur structure',
  'scenes:write': 'Créer ou changer la scène active',
  'sources:read': 'Lire les sources vidéo et calques',
  'sources:write': 'Ajouter ou modifier des sources autorisées',
  'audio:read': 'Lire les réglages et niveaux audio',
  'audio:write': 'Contrôler le volume, le muet et les filtres audio',
  'transitions:control': 'Configurer et déclencher les transitions',
  'filters:write': 'Appliquer des filtres vidéo GPU aux sources',
  'replay:control': 'Contrôler le tampon et les replays instantanés',
  'streaming:read': 'Lire l’état du streaming',
  'streaming:configure': 'Configurer la destination de diffusion',
  'camera:control': 'Ajuster zoom, mise au point, exposition et balance des blancs',
  'recording:control': 'Démarrer/arrêter l’enregistrement et configurer l’encodeur',
  'commands:register': 'Enregistrer des commandes rapides',
  'ui:panel': 'Afficher un panneau d’interface dans le gestionnaire',
};

const VALID_CATEGORIES: readonly PluginCategory[] = [
  'audio',
  'transitions',
  'graphics',
  'multicam',
  'replay',
  'video_filters',
  'streaming',
  'camera',
  'recording',
  'subtitles',
  'network',
  'deck',
  'utility',
];

const PLUGIN_ID_RE = /^[a-z0-9][a-z0-9._-]{2,63}$/;
const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)(?:-[a-zA-Z0-9.-]+)?$/;
const SAFE_SCRIPT_EXT_RE = /\.(js|mjs|cjs|ts|tsx|jsx|wasm|html|htm)$/i;

export const MAX_PLUGIN_ZIP_BYTES = 5 * 1024 * 1024; // 5 Mo
export const MAX_PLUGIN_ZIP_ENTRIES = 64;

export function parseSemver(version: string): [number, number, number] | null {
  const match = SEMVER_RE.exec(version.trim());
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
  }
  return 0;
}

export function checkAppCompatibility(
  minAppVersion: string,
  maxAppVersion?: string,
  currentVersion: string = APP_PLUGIN_API_VERSION
): { compatible: boolean; reason: string | null } {
  if (!parseSemver(minAppVersion)) {
    return { compatible: false, reason: `Version minimale invalide (${minAppVersion}).` };
  }
  if (compareSemver(currentVersion, minAppVersion) < 0) {
    return {
      compatible: false,
      reason: `Requiert Studio Mobile ≥ v${minAppVersion} (version actuelle : v${currentVersion}).`,
    };
  }
  if (maxAppVersion) {
    if (!parseSemver(maxAppVersion)) {
      return { compatible: false, reason: `Version maximale invalide (${maxAppVersion}).` };
    }
    if (compareSemver(currentVersion, maxAppVersion) > 0) {
      return {
        compatible: false,
        reason: `Conçu pour Studio Mobile ≤ v${maxAppVersion} (version actuelle : v${currentVersion}).`,
      };
    }
  }
  return { compatible: true, reason: null };
}

export function isSafeZipEntryPath(entryPath: string): boolean {
  const normalized = entryPath.replace(/\\/g, '/').trim();
  if (!normalized) return false;
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) return false;
  if (normalized.includes('\0')) return false;
  const parts = normalized.split('/');
  if (parts.some((p) => p === '..')) return false;
  return true;
}

export function isSafePluginUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/assets/')) return true;
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validatePluginManifest(
  raw: unknown,
  inspectedFiles: string[] = []
): { manifest: PluginManifest | null; report: PluginSecurityReport } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const isolatedScripts: string[] = [];

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      manifest: null,
      report: {
        valid: false,
        errors: ['Le manifest JSON doit être un objet valide.'],
        warnings: [],
        isolatedScripts: [],
        grantedPermissions: [],
        inspectedFiles,
      },
    };
  }

  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  const description = typeof obj.description === 'string' ? obj.description.trim() : '';
  const author = typeof obj.author === 'string' ? obj.author.trim() : '';
  const version = typeof obj.version === 'string' ? obj.version.trim() : '';
  const minAppVersion = typeof obj.minAppVersion === 'string' ? obj.minAppVersion.trim() : '';
  const maxAppVersion = typeof obj.maxAppVersion === 'string' ? obj.maxAppVersion.trim() : undefined;
  const entry = typeof obj.entry === 'string' ? obj.entry.trim() : '';
  const categoryRaw = typeof obj.category === 'string' ? obj.category.trim() : '';

  if (!PLUGIN_ID_RE.test(id)) {
    errors.push(
      'Identifiant invalide : 3 à 64 caractères minuscules, chiffres, ".", "_" ou "-" uniquement.'
    );
  }
  if (!name || name.length > 80) {
    errors.push('Nom du plugin requis (80 caractères max).');
  }
  if (!description || description.length > 400) {
    errors.push('Description requise (400 caractères max).');
  }
  if (!author || author.length > 80) {
    errors.push('Auteur requis (80 caractères max).');
  }
  if (!parseSemver(version)) {
    errors.push('Version invalide : format attendu X.Y.Z (ex. 1.0.0).');
  }
  const compat = checkAppCompatibility(minAppVersion, maxAppVersion);
  if (!compat.compatible && compat.reason) {
    errors.push(compat.reason);
  }
  if (!VALID_CATEGORIES.includes(categoryRaw as PluginCategory)) {
    errors.push(`Catégorie invalide (${categoryRaw || 'vide'}).`);
  }
  if (!entry || !isSafeZipEntryPath(entry)) {
    errors.push('Chemin "entry" manquant ou non sécurisé.');
  }

  const rawPerms = Array.isArray(obj.permissions) ? obj.permissions : [];
  const validPerms: PluginPermission[] = [];
  for (const p of rawPerms) {
    if (typeof p === 'string' && ALLOWED_PERMISSIONS.includes(p as PluginPermission)) {
      if (!validPerms.includes(p as PluginPermission)) {
        validPerms.push(p as PluginPermission);
      }
    } else {
      warnings.push(`Permission inconnue ignorée : ${String(p)}`);
    }
  }

  const declaredFiles = Array.isArray(obj.files)
    ? obj.files.filter((f): f is string => typeof f === 'string')
    : [];
  for (const file of [...declaredFiles, ...inspectedFiles]) {
    if (!isSafeZipEntryPath(file)) {
      errors.push(`Chemin de fichier interdit : ${file}`);
    }
  }

  // Detect any executable code files inside ZIP or manifest so they are strictly isolated
  const allFiles = Array.from(new Set([...inspectedFiles, ...declaredFiles, entry].filter(Boolean)));
  for (const file of allFiles) {
    if (SAFE_SCRIPT_EXT_RE.test(file)) {
      isolatedScripts.push(file);
    }
  }
  if (isolatedScripts.length > 0) {
    warnings.push(
      `Code externe détecté (${isolatedScripts.length} fichier${isolatedScripts.length > 1 ? 's' : ''}) : isolé et NON exécuté automatiquement par sécurité.`
    );
  }

  // If ZIP contents were inspected, verify declared entry exists
  if (inspectedFiles.length > 0 && entry && !inspectedFiles.includes(entry)) {
    warnings.push(`Le fichier d’entrée "${entry}" est absent de l’archive.`);
  }

  // Sanitize declarative presets (safe JSON data only — never executable code)
  const declarativePresets: PluginManifest['declarativePresets'] = [];
  if (Array.isArray(obj.declarativePresets)) {
    for (const item of obj.declarativePresets.slice(0, 24)) {
      if (!item || typeof item !== 'object') continue;
      const p = item as Record<string, unknown>;
      const pid = typeof p.id === 'string' ? p.id.trim().slice(0, 64) : '';
      const label = typeof p.label === 'string' ? p.label.trim().slice(0, 80) : '';
      const kind = p.kind;
      if (
        !pid ||
        !label ||
        (kind !== 'filter' && kind !== 'transition' && kind !== 'graphics_text' && kind !== 'audio')
      ) {
        continue;
      }
      const payload: Record<string, string | number | boolean> = {};
      if (p.payload && typeof p.payload === 'object' && !Array.isArray(p.payload)) {
        for (const [k, v] of Object.entries(p.payload as Record<string, unknown>).slice(0, 20)) {
          if (typeof v === 'string') payload[k] = v.slice(0, 200);
          else if (typeof v === 'number' && Number.isFinite(v)) payload[k] = v;
          else if (typeof v === 'boolean') payload[k] = v;
        }
      }
      declarativePresets.push({ id: pid, label, kind, payload });
    }
  }

  const rawCommands = Array.isArray(obj.commands) ? obj.commands : [];
  const commands: PluginManifest['commands'] = rawCommands
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
    .slice(0, 16)
    .map((c) => ({
      id: typeof c.id === 'string' ? c.id.trim().slice(0, 64) : '',
      label: typeof c.label === 'string' ? c.label.trim().slice(0, 80) : '',
      description: typeof c.description === 'string' ? c.description.trim().slice(0, 200) : '',
      shortcut: typeof c.shortcut === 'string' ? c.shortcut.trim().slice(0, 24) : undefined,
    }))
    .filter((c) => c.id && c.label);

  if (errors.length > 0) {
    return {
      manifest: null,
      report: {
        valid: false,
        errors,
        warnings,
        isolatedScripts,
        grantedPermissions: validPerms,
        inspectedFiles: allFiles,
      },
    };
  }

  const manifest: PluginManifest = {
    id,
    name,
    description,
    author,
    version,
    latestVersion: typeof obj.latestVersion === 'string' ? obj.latestVersion.trim() : version,
    minAppVersion,
    maxAppVersion,
    category: categoryRaw as PluginCategory,
    permissions: validPerms,
    entry,
    files: declaredFiles,
    pricing: obj.pricing === 'pro' ? 'pro' : 'free',
    priceLabel: typeof obj.priceLabel === 'string' ? obj.priceLabel.trim().slice(0, 32) : undefined,
    tags: Array.isArray(obj.tags)
      ? obj.tags.filter((t): t is string => typeof t === 'string').slice(0, 8)
      : [],
    commands,
    releaseNotes:
      typeof obj.releaseNotes === 'string' ? obj.releaseNotes.trim().slice(0, 400) : undefined,
    declarativePresets,
    builtin: false,
  };

  return {
    manifest,
    report: {
      valid: true,
      errors,
      warnings,
      isolatedScripts,
      grantedPermissions: validPerms,
      inspectedFiles: allFiles,
    },
  };
}
