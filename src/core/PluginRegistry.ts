import type { PluginCategory, PluginManifest, StudioPluginModule } from './types';

export interface PluginFilterQuery {
  search?: string;
  category?: PluginCategory | 'all';
}

/**
 * Centralized catalog storing both official built-in modules and validated external manifests.
 */
export class PluginRegistry {
  private builtins = new Map<string, StudioPluginModule>();
  private externals = new Map<string, PluginManifest>();

  public registerBuiltin(mod: StudioPluginModule): void {
    this.builtins.set(mod.manifest.id, mod);
  }

  public registerBuiltins(mods: StudioPluginModule[]): void {
    for (const mod of mods) {
      this.registerBuiltin(mod);
    }
  }

  public registerExternal(manifest: PluginManifest): void {
    this.externals.set(manifest.id, { ...manifest, builtin: false });
  }

  public unregisterExternal(id: string): void {
    this.externals.delete(id);
  }

  public getBuiltinModule(id: string): StudioPluginModule | undefined {
    return this.builtins.get(id);
  }

  public getManifest(id: string): PluginManifest | undefined {
    return this.builtins.get(id)?.manifest ?? this.externals.get(id);
  }

  public isBuiltin(id: string): boolean {
    return this.builtins.has(id);
  }

  public getAllManifests(): PluginManifest[] {
    const out: PluginManifest[] = [];
    this.builtins.forEach((m) => out.push(m.manifest));
    this.externals.forEach((m) => out.push(m));
    return out;
  }

  public search(query: PluginFilterQuery): PluginManifest[] {
    const term = (query.search ?? '').trim().toLowerCase();
    const cat = query.category ?? 'all';
    return this.getAllManifests().filter((m) => {
      if (cat !== 'all' && m.category !== cat) return false;
      if (!term) return true;
      const haystack = [
        m.id,
        m.name,
        m.description,
        m.author,
        ...(m.tags ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(term);
    });
  }
}
