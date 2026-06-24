import type { FontDescriptor, SlicingConfig } from "./types";

// Slicing heuristics. These mirror ttmp/.../scripts/02-build-manifest.py so the
// browser and the offline manifest agree on the starting guess. The manifest
// already carries a resolved cellW/cellH for ~85% of sheets; guessSlicing reuses
// it when present and otherwise recomputes from the name/dimensions.

const SIZE_RE = /(\d{1,3})\s*[xX]\s*(\d{1,3})/;
// Preference order: common pixel-font cell sizes first.
const DIVISOR_CANDIDATES = [8, 16, 32, 12, 10, 24, 6, 64];

export interface CellGuess {
  cellW: number | null;
  cellH: number | null;
  source: "filename" | "divisor" | "unknown";
}

/** Guess a cell size from the sheet name and dimensions. */
export function guessCell(name: string, width: number, height: number): CellGuess {
  const m = SIZE_RE.exec(name);
  if (m) {
    const cw = parseInt(m[1], 10);
    const ch = parseInt(m[2], 10);
    if (cw > 0 && cw <= width && ch > 0 && ch <= height) {
      return { cellW: cw, cellH: ch, source: "filename" };
    }
  }
  for (const s of DIVISOR_CANDIDATES) {
    if (width % s === 0 && height % s === 0) {
      return { cellW: s, cellH: s, source: "divisor" };
    }
  }
  return { cellW: null, cellH: null, source: "unknown" };
}

/**
 * Build a full SlicingConfig for a descriptor. Falls back to an 8×8 cell when
 * the size cannot be resolved, so the config is always usable (the user then
 * fixes it in the SlicerEditor).
 */
export function guessSlicing(d: FontDescriptor): SlicingConfig {
  let cellW = d.cellW;
  let cellH = d.cellH;
  if (cellW == null || cellH == null) {
    const g = guessCell(d.name, d.width, d.height);
    cellW = g.cellW;
    cellH = g.cellH;
  }
  const cw = cellW ?? 8;
  const ch = cellH ?? 8;
  return {
    cellW: cw,
    cellH: ch,
    offsetX: 0,
    offsetY: 0,
    gapX: 0,
    gapY: 0,
    columns: Math.floor(d.width / cw),
    firstCodepoint: d.firstCodepoint ?? 32,
    threshold: 128,
    invert: false,
  };
}
