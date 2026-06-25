import type { GlyphSet, SlicingConfig } from "./types";
import { setBit, packedByteLength } from "./bits";

// Turns a decoded sheet (ImageData) into a packed 1-bit GlyphSet, per the
// SlicingConfig. A pixel is "ink" when it differs from the sheet's background
// color by at least `threshold` (per-channel max distance), optionally inverted.
// We detect the background as the most common color rather than thresholding
// luminance, because ink can be a saturated low-luma color (e.g. red glyphs on
// black): red (240,0,0) has luma ~72 and a fixed luminance threshold would miss
// it. This is the browser equivalent of the firmware's 1-bit font store.

/** Structural shape of a canvas ImageData (so tests need no DOM). */
export interface ImageDataLike {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array | number[];
}

export type RGBTuple = [number, number, number];

/** Rec. 601 luma at (x,y). Fully transparent pixels read as 0 (background). */
export function luminance(img: ImageDataLike, x: number, y: number): number {
  const i = (y * img.width + x) * 4;
  const a = img.data[i + 3];
  if (a === 0) return 0;
  const r = img.data[i];
  const g = img.data[i + 1];
  const b = img.data[i + 2];
  return (r * 299 + g * 587 + b * 114) / 1000;
}

/** Most frequent opaque color in the sheet — treated as the background. */
export function backgroundColor(img: ImageDataLike): RGBTuple {
  const counts = new Map<number, number>();
  let bestKey = 0;
  let bestCount = -1;
  for (let i = 0; i < img.data.length; i += 4) {
    if (img.data[i + 3] === 0) continue; // ignore transparent
    const key = (img.data[i] << 16) | (img.data[i + 1] << 8) | img.data[i + 2];
    const n = (counts.get(key) ?? 0) + 1;
    counts.set(key, n);
    if (n > bestCount) {
      bestCount = n;
      bestKey = key;
    }
  }
  return [(bestKey >> 16) & 255, (bestKey >> 8) & 255, bestKey & 255];
}

/** Per-channel max distance from `bg` at (x,y). Transparent reads as 0. */
export function inkDistance(img: ImageDataLike, x: number, y: number, bg: RGBTuple): number {
  const i = (y * img.width + x) * 4;
  if (img.data[i + 3] === 0) return 0;
  const dr = Math.abs(img.data[i] - bg[0]);
  const dg = Math.abs(img.data[i + 1] - bg[1]);
  const db = Math.abs(img.data[i + 2] - bg[2]);
  return Math.max(dr, dg, db);
}

/** How many whole cell-columns/rows fit given offsets and gaps. */
export function gridDimensions(
  img: ImageDataLike,
  cfg: SlicingConfig,
): { cols: number; rows: number } {
  const cols =
    cfg.columns > 0
      ? cfg.columns
      : Math.floor((img.width - cfg.offsetX + cfg.gapX) / (cfg.cellW + cfg.gapX));
  const rows = Math.floor((img.height - cfg.offsetY + cfg.gapY) / (cfg.cellH + cfg.gapY));
  return { cols: Math.max(0, cols), rows: Math.max(0, rows) };
}

/**
 * Slice + binarize a sheet into an indexed GlyphSet. When `captureColor` is set,
 * also build an `rgb` atlas of the original source colors (for the
 * color-preserving render mode).
 */
export function loadGlyphSet(
  img: ImageDataLike,
  cfg: SlicingConfig,
  captureColor = false,
): GlyphSet {
  const { cellW, cellH } = cfg;
  const { cols, rows } = gridDimensions(img, cfg);
  const count = cols * rows;
  const bitsPerGlyph = cellW * cellH;
  const bits = new Uint8Array(packedByteLength(count * bitsPerGlyph));
  const has = new Uint8Array(count);
  const rgb = captureColor ? new Uint8Array(count * bitsPerGlyph * 3) : undefined;
  const bg = backgroundColor(img);

  for (let idx = 0; idx < count; idx++) {
    const cx = idx % cols;
    const cy = Math.floor(idx / cols);
    const ox = cfg.offsetX + cx * (cellW + cfg.gapX);
    const oy = cfg.offsetY + cy * (cellH + cfg.gapY);
    const base = idx * bitsPerGlyph;
    let any = false;

    for (let y = 0; y < cellH; y++) {
      for (let x = 0; x < cellW; x++) {
        const sx = ox + x;
        const sy = oy + y;
        if (sx < 0 || sy < 0 || sx >= img.width || sy >= img.height) continue;
        const pixel = base + y * cellW + x;
        if (rgb) {
          const si = (sy * img.width + sx) * 4;
          rgb[pixel * 3] = img.data[si];
          rgb[pixel * 3 + 1] = img.data[si + 1];
          rgb[pixel * 3 + 2] = img.data[si + 2];
        }
        const lit = inkDistance(img, sx, sy, bg) >= cfg.threshold;
        const on = lit !== cfg.invert; // XOR: invert flips on/off
        if (on) {
          setBit(bits, pixel, 1);
          any = true;
        }
      }
    }
    has[idx] = any ? 1 : 0;
  }

  return {
    cellW,
    cellH,
    firstCodepoint: cfg.firstCodepoint,
    count,
    bits,
    has,
    rgb,
    charset: cfg.charset,
  };
}
