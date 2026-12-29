import type { LutPresetId } from '../types/videoFilters';

export interface ParsedLut3D {
  /** Cube edge size N (e.g. 16, 17, 33) */
  size: number;
  /** Packed RGBA 2D strip texture: width = size * size, height = size */
  data: Uint8Array;
  width: number;
  height: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/**
 * Generates a real 16x16x16 3D LUT packed as a 256x16 RGBA texture atlas
 * for each built-in color grading preset.
 */
export function buildPresetLut(preset: Exclude<LutPresetId, 'none' | 'custom'>): ParsedLut3D {
  const size = 16;
  const width = size * size;
  const height = size;
  const data = new Uint8Array(width * height * 4);

  for (let b = 0; b < size; b++) {
    for (let g = 0; g < size; g++) {
      for (let r = 0; r < size; r++) {
        let rf = r / (size - 1);
        let gf = g / (size - 1);
        let bf = b / (size - 1);

        if (preset === 'cinema') {
          const luma = 0.299 * rf + 0.587 * gf + 0.114 * bf;
          // Teal shadows, warm orange highlights + gentle S-curve contrast
          const shadowW = clamp01(1 - luma * 1.6);
          const highW = clamp01((luma - 0.35) * 1.5);
          rf = rf + highW * 0.11 - shadowW * 0.08;
          gf = gf + highW * 0.02 + shadowW * 0.02;
          bf = bf + shadowW * 0.12 - highW * 0.09;
          rf = clamp01(0.5 + (rf - 0.5) * 1.15);
          gf = clamp01(0.5 + (gf - 0.5) * 1.12);
          bf = clamp01(0.5 + (bf - 0.5) * 1.15);
        } else if (preset === 'bw') {
          let luma = 0.299 * rf + 0.587 * gf + 0.114 * bf;
          luma = clamp01(0.5 + (luma - 0.5) * 1.38);
          // Smooth S-curve
          luma = luma * luma * (3 - 2 * luma);
          rf = luma;
          gf = luma;
          bf = luma;
        } else if (preset === 'warm') {
          rf = clamp01(rf * 1.09 + 0.03);
          gf = clamp01(gf * 1.01 + 0.01);
          bf = clamp01(bf * 0.84);
        } else if (preset === 'cool') {
          rf = clamp01(rf * 0.86);
          gf = clamp01(gf * 0.98 + 0.01);
          bf = clamp01(bf * 1.15 + 0.04);
        } else if (preset === 'vintage') {
          // Lifted blacks, muted highlights, slight warm/magenta cast
          const luma = 0.299 * rf + 0.587 * gf + 0.114 * bf;
          rf = rf * 0.78 + luma * 0.22;
          gf = gf * 0.75 + luma * 0.25;
          bf = bf * 0.68 + luma * 0.32;
          rf = clamp01(0.06 + rf * 0.88 + 0.03);
          gf = clamp01(0.05 + gf * 0.86 + 0.01);
          bf = clamp01(0.07 + bf * 0.80);
        }

        // Pack: x = b * size + r, y = g (for easy GLSL slice lookup)
        const px = b * size + r;
        const py = g;
        const idx = (py * width + px) * 4;
        data[idx] = Math.round(clamp01(rf) * 255);
        data[idx + 1] = Math.round(clamp01(gf) * 255);
        data[idx + 2] = Math.round(clamp01(bf) * 255);
        data[idx + 3] = 255;
      }
    }
  }

  return { size, data, width, height };
}

/**
 * Parses a standard Adobe / DaVinci Resolve `.cube` 3D LUT file into a 2D RGBA texture atlas.
 */
export function parseCubeLut(text: string): ParsedLut3D {
  const lines = text.split(/\r?\n/);
  let size = 0;
  let domainMin = [0, 0, 0];
  let domainMax = [1, 1, 1];
  const entries: number[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('TITLE')) continue;
    if (line.startsWith('LUT_1D_SIZE')) {
      throw new Error('Les LUT 1D ne sont pas supportées. Importez une LUT 3D (.cube).');
    }
    if (line.startsWith('LUT_3D_SIZE')) {
      const parts = line.split(/\s+/);
      size = parseInt(parts[1] ?? '0', 10);
      continue;
    }
    if (line.startsWith('DOMAIN_MIN')) {
      const parts = line.split(/\s+/).slice(1).map(Number);
      if (parts.length === 3 && parts.every(Number.isFinite)) domainMin = parts;
      continue;
    }
    if (line.startsWith('DOMAIN_MAX')) {
      const parts = line.split(/\s+/).slice(1).map(Number);
      if (parts.length === 3 && parts.every(Number.isFinite)) domainMax = parts;
      continue;
    }

    const parts = line.split(/\s+/);
    if (parts.length >= 3) {
      const r = Number(parts[0]);
      const g = Number(parts[1]);
      const b = Number(parts[2]);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        entries.push(r, g, b);
      }
    }
  }

  if (size < 2 || size > 65) {
    throw new Error('En-tête LUT_3D_SIZE invalide dans le fichier .cube.');
  }

  const expected = size * size * size;
  if (entries.length < expected * 3) {
    throw new Error(`Fichier .cube incomplet (${Math.floor(entries.length / 3)} / ${expected} entrées).`);
  }

  const width = size * size;
  const height = size;
  const data = new Uint8Array(width * height * 4);
  const rangeR = domainMax[0] - domainMin[0] || 1;
  const rangeG = domainMax[1] - domainMin[1] || 1;
  const rangeB = domainMax[2] - domainMin[2] || 1;

  // Standard .cube order: R varies fastest, then G, then B
  for (let b = 0; b < size; b++) {
    for (let g = 0; g < size; g++) {
      for (let r = 0; r < size; r++) {
        const srcIdx = ((b * size + g) * size + r) * 3;
        const rf = clamp01((entries[srcIdx] - domainMin[0]) / rangeR);
        const gf = clamp01((entries[srcIdx + 1] - domainMin[1]) / rangeG);
        const bf = clamp01((entries[srcIdx + 2] - domainMin[2]) / rangeB);
        const px = b * size + r;
        const py = g;
        const dstIdx = (py * width + px) * 4;
        data[dstIdx] = Math.round(rf * 255);
        data[dstIdx + 1] = Math.round(gf * 255);
        data[dstIdx + 2] = Math.round(bf * 255);
        data[dstIdx + 3] = 255;
      }
    }
  }

  return { size, data, width, height };
}
