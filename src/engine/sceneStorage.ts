import { createDefaultCollection, type SceneCollection } from '../types/scenes';

const STORAGE_KEY = 'studio-mobile.collections.v1';

const FILE_BACKED_TYPES = new Set(['image', 'slideshow', 'video', 'audio']);

export function loadSceneCollections(): SceneCollection[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [createDefaultCollection()];
    const parsed = JSON.parse(raw) as SceneCollection[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createDefaultCollection()];
    }

    // Mark local-file sources as needing re-link since browser Object URLs don't persist
    return parsed.map((col) => ({
      ...col,
      scenes: col.scenes.map((scene) => ({
        ...scene,
        sources: scene.sources.map((src) => {
          const vf = src.videoFilters
            ? {
                ...src.videoFilters,
                lut:
                  src.videoFilters.lut?.preset === 'custom'
                    ? { ...src.videoFilters.lut, preset: 'cinema' as const, fileName: undefined }
                    : src.videoFilters.lut,
                mask:
                  src.videoFilters.mask?.shape === 'custom'
                    ? { ...src.videoFilters.mask, shape: 'rounded' as const, fileName: undefined }
                    : src.videoFilters.mask,
              }
            : undefined;
          return {
            ...src,
            videoFilters: vf,
            runtimeError: null,
            runtimeStatus: null,
            needsRelink: FILE_BACKED_TYPES.has(src.type) && Boolean(src.fileName),
          };
        }),
      })),
    }));
  } catch {
    return [createDefaultCollection()];
  }
}

export function saveSceneCollections(collections: SceneCollection[]) {
  try {
    const sanitized = collections.map((col) => ({
      ...col,
      scenes: col.scenes.map((scene) => ({
        ...scene,
        sources: scene.sources.map((src) => {
          const { runtimeError: _err, runtimeStatus: _status, ...persisted } = src;
          void _err;
          void _status;
          return persisted;
        }),
      })),
    }));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota errors
  }
}
