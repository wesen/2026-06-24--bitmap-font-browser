import type { GlyphSet, SlicingConfig } from "./types";
import { setBit, packedByteLength } from "./bits";

// Turns a decoded sheet (ImageData) into a packed 1-bit GlyphSet, per the
// SlicingConfig. Pixels are binarized by luminance threshold (with optional
// invert) — this is the browser equivalent of the firmware's 1-bit font store.

/** Structural shape of a canvas ImageData (so tests need no DOM). */
export interface ImageDataLike {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array | number[];
}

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

/** Slice + binarize a sheet into an indexed GlyphSet. */
export function loadGlyphSet(img: ImageDataLike, cfg: SlicingConfig): GlyphSet {
  const { cellW, cellH } = cfg;
  const { cols, rows } = gridDimensions(img, cfg);
  const count = cols * rows;
  const bitsPerGlyph = cellW * cellH;
  const bits = new Uint8Array(packedByteLength(count * bitsPerGlyph));
  const has = new Uint8Array(count);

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
        const lit = luminance(img, sx, sy) >= cfg.threshold;
        const on = lit !== cfg.invert; // XOR: invert flips on/off
        if (on) {
          setBit(bits, base + y * cellW + x, 1);
          any = true;
        }
      }
    }
    has[idx] = any ? 1 : 0;
  }

  return { cellW, cellH, firstCodepoint: cfg.firstCodepoint, count, bits, has };
}
