import { createScopedPluginAPI } from './PluginAPI';
import { PluginLoader, type ExternalPluginInspection } from './PluginLoader';
import { PluginRegistry, type PluginFilterQuery } from './PluginRegistry';
import { checkAppCompatibility, compareSemver } from './PluginSecurity';
import {
  APP_PLUGIN_API_VERSION,
  type PersistedPluginState,
  type PluginHostBridge,
  type PluginManifest,
  type PluginPermission,
  type PluginRecord,
  type RegisteredCommandRuntime,
  type ScopedPluginAPI,
  type StudioPluginModule,
} from './types';

const STORAGE_KEY = 'studio-mobile.plugins.v1';

type ChangeListener = () => void;

export interface UpdateCheckResult {
  checkedAtMs: number;
  updatesAvailable: { id: string; name: string; currentVersion: string; latestVersion: string }[];
}

/**
 * Central Plugin Manager orchestrating install, uninstall, enable, disable,
 * version updates, compatibility checks, error tracking, and scoped APIs.
 */
export class PluginManager {
  public readonly registry = new PluginRegistry();
  public readonly loader = new PluginLoader();

  private host: PluginHostBridge | null = null;
  private states = new Map<string, PersistedPluginState>();
  private runtimeErrors = new Map<string, string>();
  private activeApis = new Map<string, ScopedPluginAPI>();
  private commands = new Map<string, RegisteredCommandRuntime>();
  private notices: { id: string; pluginId: string; message: string; atMs: number }[] = [];
  private listeners = new Set<ChangeListener>();
  private initialized = false;
  private lastUpdateCheck: UpdateCheckResult | null = null;

  constructor(builtins: StudioPluginModule[]) {
    this.registry.registerBuiltins(builtins);
    this.loadPersisted();
  }

  public subscribe(listener: ChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    this.listeners.forEach((l) => l());
  }

  private loadPersisted(): void {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as PersistedPluginState[];
      if (!Array.isArray(parsed)) return;
      for (const item of parsed) {
        if (!item || typeof item.id !== 'string') continue;
        this.states.set(item.id, item);
        if (item.source === 'external' && item.externalManifest) {
          this.registry.registerExternal(item.externalManifest);
        }
      }
    } catch {
      // Ignore corrupt localStorage payload
    }
  }

  private savePersisted(): void {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(Array.from(this.states.values()))
      );
    } catch {
      // Ignore storage quota restrictions
    }
  }

  public attachHost(host: PluginHostBridge): void {
    this.host = host;
    if (!this.initialized) {
      this.initialized = true;
      const now = Date.now();
      let changed = false;
      // Install/register any official built-in plugins not yet present in persisted state
      for (const manifest of this.registry.getAllManifests()) {
        if (manifest.builtin && !this.states.has(manifest.id)) {
          this.states.set(manifest.id, {
            id: manifest.id,
            installed: true,
            enabled: true,
            installedVersion: manifest.version,
            grantedPermissions: [...manifest.permissions],
            installedAtMs: now,
            updatedAtMs: now,
            source: 'builtin',
          });
          changed = true;
        }
      }
      if (changed) {
        this.savePersisted();
      }
      // Activate all enabled plugins safely
      for (const st of this.states.values()) {
        if (st.installed && st.enabled) {
          this.activateRuntime(st.id);
        }
      }
      this.emit();
    }
  }

  public getApi(pluginId: string): ScopedPluginAPI | null {
    const existing = this.activeApis.get(pluginId);
    if (existing) return existing;
    if (!this.host) return null;
    const st = this.states.get(pluginId);
    if (!st || !st.installed || !st.enabled) return null;
    return this.buildApi(pluginId, st.grantedPermissions);
  }

  private buildApi(pluginId: string, granted: PluginPermission[]): ScopedPluginAPI {
    const host = this.host!;
    return createScopedPluginAPI(
      pluginId,
      granted,
      host,
      {
        register: (cmd) => {
          this.commands.set(cmd.id, cmd);
        },
        listForPlugin: (id) =>
          Array.from(this.commands.values()).filter((c) => c.pluginId === id),
      },
      (pid, message) => {
        this.notices = [
          { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, pluginId: pid, message, atMs: Date.now() },
          ...this.notices,
        ].slice(0, 20);
        this.emit();
      },
      {
        get: <T extends Record<string, unknown>>(pid: string, defaults: T): T =>
          this.getPluginConfig(pid, defaults),
        set: <T extends Record<string, unknown>>(pid: string, next: T): void =>
          this.setPluginConfig(pid, next),
      },
      (pid, errMessage) => {
        this.disableOnCriticalError(pid, errMessage);
      }
    );
  }

  private clearCommandsForPlugin(pluginId: string): void {
    for (const [key, cmd] of this.commands.entries()) {
      if (cmd.pluginId === pluginId) {
        this.commands.delete(key);
      }
    }
  }

  private activateRuntime(pluginId: string): void {
    if (!this.host) return;
    const st = this.states.get(pluginId);
    const manifest = this.registry.getManifest(pluginId);
    if (!st || !manifest) return;

    const compat = checkAppCompatibility(manifest.minAppVersion, manifest.maxAppVersion);
    if (!compat.compatible) {
      this.runtimeErrors.set(pluginId, compat.reason ?? 'Version incompatible.');
      return;
    }

    this.clearCommandsForPlugin(pluginId);
    const api = this.buildApi(pluginId, st.grantedPermissions);
    this.activeApis.set(pluginId, api);

    const builtinMod = this.registry.getBuiltinModule(pluginId);
    if (builtinMod) {
      const res = this.loader.safeActivate(builtinMod, api);
      if (!res.ok && res.error) {
        // Automatic isolation & disable on critical startup error
        st.enabled = false;
        this.savePersisted();
        this.runtimeErrors.set(pluginId, res.error);
        this.activeApis.delete(pluginId);
        return;
      }
    } else if (manifest.commands && manifest.commands.length > 0) {
      // External declarative plugins register safe, non-code commands only
      for (const cmd of manifest.commands) {
        api.registerCommand(cmd, () => ({
          ok: true,
          message: `Commande déclarative "${cmd.label}" (aucun script externe exécuté).`,
        }));
      }
    }

    this.runtimeErrors.delete(pluginId);
  }

  private deactivateRuntime(pluginId: string): void {
    const builtinMod = this.registry.getBuiltinModule(pluginId);
    if (builtinMod) {
      this.loader.safeDeactivate(builtinMod);
    }
    this.clearCommandsForPlugin(pluginId);
    this.activeApis.delete(pluginId);
  }

  public install(pluginId: string, customPermissions?: PluginPermission[]): { ok: boolean; error?: string } {
    const manifest = this.registry.getManifest(pluginId);
    if (!manifest) return { ok: false, error: 'Plugin introuvable dans le catalogue.' };

    const compat = checkAppCompatibility(manifest.minAppVersion, manifest.maxAppVersion);
    if (!compat.compatible) {
      this.runtimeErrors.set(pluginId, compat.reason ?? 'Incompatible.');
      this.emit();
      return { ok: false, error: compat.reason ?? 'Incompatible.' };
    }

    const now = Date.now();
    const granted = customPermissions ?? [...manifest.permissions];
    const isBuiltin = this.registry.isBuiltin(pluginId);
    this.states.set(pluginId, {
      id: pluginId,
      installed: true,
      enabled: true,
      installedVersion: manifest.version,
      grantedPermissions: granted,
      installedAtMs: now,
      updatedAtMs: now,
      source: isBuiltin ? 'builtin' : 'external',
      externalManifest: isBuiltin ? undefined : manifest,
    });
    this.savePersisted();
    this.activateRuntime(pluginId);
    this.emit();
    return { ok: true };
  }

  public installExternal(
    inspection: ExternalPluginInspection,
    approvedPermissions: PluginPermission[]
  ): { ok: boolean; error?: string } {
    const { manifest, report } = inspection;
    if (!manifest || !report.valid) {
      return { ok: false, error: report.errors[0] ?? 'Manifest invalide.' };
    }
    if (this.registry.isBuiltin(manifest.id)) {
      return {
        ok: false,
        error: `Impossible de remplacer un plugin officiel intégré (${manifest.id}).`,
      };
    }

    this.registry.registerExternal(manifest);
    const now = Date.now();
    this.states.set(manifest.id, {
      id: manifest.id,
      installed: true,
      enabled: true,
      installedVersion: manifest.version,
      grantedPermissions: approvedPermissions,
      installedAtMs: now,
      updatedAtMs: now,
      source: 'external',
      externalManifest: manifest,
      securityWarnings: report.warnings,
      isolatedScripts: report.isolatedScripts,
    });
    this.savePersisted();
    this.activateRuntime(manifest.id);
    this.emit();
    return { ok: true };
  }

  public uninstall(pluginId: string): { ok: boolean; error?: string } {
    const st = this.states.get(pluginId);
    if (!st) return { ok: false, error: 'Plugin non installé.' };
    this.deactivateRuntime(pluginId);
    this.runtimeErrors.delete(pluginId);
    if (st.source === 'external') {
      this.registry.unregisterExternal(pluginId);
    }
    this.states.delete(pluginId);
    this.savePersisted();
    this.emit();
    return { ok: true };
  }

  public setEnabled(pluginId: string, enabled: boolean): { ok: boolean; error?: string } {
    const st = this.states.get(pluginId);
    if (!st || !st.installed) {
      return { ok: false, error: 'Installez ce plugin avant de l’activer.' };
    }
    st.enabled = enabled;
    st.updatedAtMs = Date.now();
    this.savePersisted();
    if (enabled) {
      this.activateRuntime(pluginId);
    } else {
      this.deactivateRuntime(pluginId);
    }
    this.emit();
    return { ok: true };
  }

  public disableOnCriticalError(pluginId: string, errorMessage: string): void {
    const st = this.states.get(pluginId);
    if (st) {
      st.enabled = false;
      st.updatedAtMs = Date.now();
      this.savePersisted();
    }
    this.deactivateRuntime(pluginId);
    this.runtimeErrors.set(pluginId, `Désactivé automatiquement (erreur critique) : ${errorMessage}`);
    this.emit();
  }

  public updatePermissions(pluginId: string, permissions: PluginPermission[]): { ok: boolean; error?: string } {
    const st = this.states.get(pluginId);
    if (!st || !st.installed) {
      return { ok: false, error: 'Plugin non installé.' };
    }
    st.grantedPermissions = [...permissions];
    st.updatedAtMs = Date.now();
    this.savePersisted();
    if (st.enabled) {
      this.activateRuntime(pluginId);
    }
    this.emit();
    return { ok: true };
  }

  public getPluginConfig<T extends Record<string, unknown>>(pluginId: string, defaults: T): T {
    const st = this.states.get(pluginId);
    if (!st?.config || typeof st.config !== 'object') return defaults;
    return { ...defaults, ...(st.config as Partial<T>) };
  }

  public setPluginConfig<T extends Record<string, unknown>>(pluginId: string, next: T): void {
    const st = this.states.get(pluginId);
    if (!st) return;
    st.config = { ...next };
    st.updatedAtMs = Date.now();
    this.savePersisted();
    this.emit();
  }

  public updatePlugin(pluginId: string): { ok: boolean; error?: string } {
    const st = this.states.get(pluginId);
    const manifest = this.registry.getManifest(pluginId);
    if (!st || !manifest) return { ok: false, error: 'Plugin introuvable.' };
    const latest = manifest.latestVersion ?? manifest.version;
    if (compareSemver(latest, st.installedVersion) <= 0) {
      return { ok: false, error: 'Déjà à jour.' };
    }
    st.installedVersion = latest;
    st.updatedAtMs = Date.now();
    this.savePersisted();
    if (st.enabled) {
      this.activateRuntime(pluginId);
    }
    this.emit();
    return { ok: true };
  }

  public checkForUpdates(): UpdateCheckResult {
    const updatesAvailable: UpdateCheckResult['updatesAvailable'] = [];
    for (const rec of this.getAllRecords()) {
      if (rec.installed && rec.availableUpdate && rec.installedVersion) {
        updatesAvailable.push({
          id: rec.manifest.id,
          name: rec.manifest.name,
          currentVersion: rec.installedVersion,
          latestVersion: rec.availableUpdate,
        });
      }
    }
    this.lastUpdateCheck = { checkedAtMs: Date.now(), updatesAvailable };
    this.emit();
    return this.lastUpdateCheck;
  }

  public getLastUpdateCheck(): UpdateCheckResult | null {
    return this.lastUpdateCheck;
  }

  public getCommands(): RegisteredCommandRuntime[] {
    return Array.from(this.commands.values());
  }

  public getNotices() {
    return this.notices;
  }

  public clearNotices(): void {
    this.notices = [];
    this.emit();
  }

  public getRecord(id: string): PluginRecord | null {
    const manifest = this.registry.getManifest(id);
    if (!manifest) return null;
    const st = this.states.get(id);
    const compat = checkAppCompatibility(manifest.minAppVersion, manifest.maxAppVersion);
    const latest = manifest.latestVersion ?? manifest.version;
    const installedVersion = st?.installedVersion ?? null;
    const availableUpdate =
      installedVersion && compareSemver(latest, installedVersion) > 0 ? latest : null;

    return {
      manifest,
      source: this.registry.isBuiltin(id) ? 'builtin' : 'external',
      installed: Boolean(st?.installed),
      enabled: Boolean(st?.installed && st?.enabled),
      installedVersion,
      availableUpdate,
      compatible: compat.compatible,
      compatibilityReason: compat.reason,
      lastError: this.runtimeErrors.get(id) ?? null,
      grantedPermissions: st?.grantedPermissions ?? [],
      securityWarnings: st?.securityWarnings ?? [],
      isolatedScripts: st?.isolatedScripts ?? [],
      installedAtMs: st?.installedAtMs ?? null,
      updatedAtMs: st?.updatedAtMs ?? null,
    };
  }

  public getAllRecords(query?: PluginFilterQuery): PluginRecord[] {
    const manifests = query ? this.registry.search(query) : this.registry.getAllManifests();
    return manifests
      .map((m) => this.getRecord(m.id))
      .filter((r): r is PluginRecord => r !== null);
  }

  public getInstalledCount(): number {
    let count = 0;
    this.states.forEach((st) => {
      if (st.installed) count += 1;
    });
    return count;
  }

  public getActiveCount(): number {
    let count = 0;
    this.states.forEach((st) => {
      if (st.installed && st.enabled && !this.runtimeErrors.has(st.id)) count += 1;
    });
    return count;
  }

  public getApiVersion(): string {
    return APP_PLUGIN_API_VERSION;
  }
}
