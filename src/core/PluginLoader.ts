import JSZip from 'jszip';
import {
  isSafeZipEntryPath,
  MAX_PLUGIN_ZIP_BYTES,
  MAX_PLUGIN_ZIP_ENTRIES,
  validatePluginManifest,
} from './PluginSecurity';
import type {
  PluginManifest,
  PluginSecurityReport,
  ScopedPluginAPI,
  StudioPluginModule,
} from './types';

export interface ExternalPluginInspection {
  manifest: PluginManifest | null;
  report: PluginSecurityReport;
  fileName: string;
}

/**
 * Safely inspects external plugin packages (.json or .zip) without executing any untrusted code.
 * Only validates metadata, permissions, file paths, and declarative presets.
 */
export class PluginLoader {
  public async inspectFile(file: File): Promise<ExternalPluginInspection> {
    const lower = file.name.toLowerCase();

    if (file.size > MAX_PLUGIN_ZIP_BYTES) {
      return {
        fileName: file.name,
        manifest: null,
        report: {
          valid: false,
          errors: [
            `Fichier trop volumineux (${(file.size / 1024 / 1024).toFixed(1)} Mo). Limite : 5 Mo.`,
          ],
          warnings: [],
          isolatedScripts: [],
          grantedPermissions: [],
          inspectedFiles: [],
        },
      };
    }

    if (lower.endsWith('.json')) {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as unknown;
        const result = validatePluginManifest(parsed, ['manifest.json']);
        return { fileName: file.name, ...result };
      } catch (err) {
        return {
          fileName: file.name,
          manifest: null,
          report: {
            valid: false,
            errors: [
              err instanceof Error ? `JSON invalide : ${err.message}` : 'JSON invalide.',
            ],
            warnings: [],
            isolatedScripts: [],
            grantedPermissions: [],
            inspectedFiles: [file.name],
          },
        };
      }
    }

    if (lower.endsWith('.zip')) {
      try {
        const buf = await file.arrayBuffer();
        const zip = await JSZip.loadAsync(buf);
        const entries = Object.keys(zip.files).filter((k) => !zip.files[k].dir);

        if (entries.length > MAX_PLUGIN_ZIP_ENTRIES) {
          return {
            fileName: file.name,
            manifest: null,
            report: {
              valid: false,
              errors: [`Archive trop complexe (${entries.length} fichiers, max ${MAX_PLUGIN_ZIP_ENTRIES}).`],
              warnings: [],
              isolatedScripts: [],
              grantedPermissions: [],
              inspectedFiles: [],
            },
          };
        }

        const unsafe = entries.filter((p) => !isSafeZipEntryPath(p));
        if (unsafe.length > 0) {
          return {
            fileName: file.name,
            manifest: null,
            report: {
              valid: false,
              errors: [`Chemins interdits détectés dans l’archive : ${unsafe.slice(0, 3).join(', ')}`],
              warnings: [],
              isolatedScripts: [],
              grantedPermissions: [],
              inspectedFiles: entries,
            },
          };
        }

        // Support manifest.json at archive root or inside a single top-level folder
        const manifestEntryName =
          entries.find((e) => e.toLowerCase() === 'manifest.json') ??
          entries.find((e) => e.toLowerCase().endsWith('/manifest.json'));

        if (!manifestEntryName) {
          return {
            fileName: file.name,
            manifest: null,
            report: {
              valid: false,
              errors: ['Aucun fichier manifest.json trouvé dans l’archive ZIP.'],
              warnings: [],
              isolatedScripts: [],
              grantedPermissions: [],
              inspectedFiles: entries,
            },
          };
        }

        const manifestText = await zip.files[manifestEntryName].async('text');
        const parsed = JSON.parse(manifestText) as unknown;

        // Normalize paths relative to manifest directory if zipped inside a wrapper folder
        const prefix = manifestEntryName.includes('/')
          ? manifestEntryName.slice(0, manifestEntryName.lastIndexOf('/') + 1)
          : '';
        const normalizedEntries = entries.map((e) =>
          prefix && e.startsWith(prefix) ? e.slice(prefix.length) : e
        );

        const result = validatePluginManifest(parsed, normalizedEntries);
        return { fileName: file.name, ...result };
      } catch (err) {
        return {
          fileName: file.name,
          manifest: null,
          report: {
            valid: false,
            errors: [
              err instanceof Error
                ? `Impossible de lire l’archive ZIP : ${err.message}`
                : 'Archive ZIP invalide ou corrompue.',
            ],
            warnings: [],
            isolatedScripts: [],
            grantedPermissions: [],
            inspectedFiles: [],
          },
        };
      }
    }

    return {
      fileName: file.name,
      manifest: null,
      report: {
        valid: false,
        errors: ['Format non supporté. Importez un fichier .zip contenant manifest.json ou un fichier .json.'],
        warnings: [],
        isolatedScripts: [],
        grantedPermissions: [],
        inspectedFiles: [],
      },
    };
  }

  /**
   * Generates a valid sample plugin ZIP package so users can test external import immediately.
   */
  public async buildSamplePluginZip(manifestJson: string): Promise<Blob> {
    const zip = new JSZip();
    zip.file('manifest.json', manifestJson);
    zip.file(
      'README.txt',
      'Exemple de plugin déclaratif pour Studio Mobile.\nAucun code externe n’est exécuté : seuls le manifest JSON, les permissions et les préréglages déclaratifs sont importés.\n'
    );
    return zip.generateAsync({ type: 'blob' });
  }

  /**
   * Activates a trusted built-in plugin inside a try/catch isolation boundary.
   */
  public safeActivate(
    mod: StudioPluginModule,
    api: ScopedPluginAPI
  ): { ok: boolean; error: string | null } {
    try {
      mod.activate?.(api);
      return { ok: true, error: null };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Erreur inconnue à l’activation du plugin.',
      };
    }
  }

  public safeDeactivate(mod: StudioPluginModule): void {
    try {
      mod.deactivate?.();
    } catch {
      // Prevent a faulty plugin from crashing the host application during unload
    }
  }
}
