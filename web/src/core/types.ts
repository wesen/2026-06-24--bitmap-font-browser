// Shared, framework-free contracts used by the portable core (fontLoader,
// heuristics, renderer) and by the Redux store. Keep this file dependency-free:
// the renderer and loader are intended to be transliterated to C firmware.

/** One sheet's catalog entry, as produced by assets/fonts/manifest.json. */
export interface FontDescriptor {
  path: string; // e.g. "16X16-F1.png", relative to /assets/fonts/
  name: string; // e.g. "16X16-F1"
  pack: "root" | "font-pack";
  width: number;
  height: number;
  bitDepth: number;
  colorType: string;
  cellW: number | null; // heuristic guess; null when unresolved
  cellH: number | null;
  cellSource: "filename" | "divisor" | "unknown";
  columns: number | null;
  rows: number | null;
  glyphCount: number | null;
  firstCodepoint: number; // default 32 (space)
}

export interface Manifest {
  source: string;
  count: number;
  fonts: FontDescriptor[];
}

/** How to cut a sheet into glyphs. Editable in the UI and persisted per font. */
export interface SlicingConfig {
  cellW: number;
  cellH: number;
  offsetX: number;
  offsetY: number;
  gapX: number;
  gapY: number;
  columns: number; // 0 = auto (floor(width / (cellW + gapX)))
  firstCodepoint: number;
  threshold: number; // 0..255; pixel "on" if its per-channel distance from the
  // detected background color >= threshold (handles colored ink, both polarities)
  invert: boolean;
  // Optional explicit charset: the i-th character is the glyph drawn in cell i,
  // overriding the firstCodepoint + ASCII-order assumption. Needed for sheets
  // whose layout isn't standard ASCII-from-space (e.g. DUKEFONT starts at 'A').
  charset?: string;
}

/** An indexed, binarized glyph atlas. `bits` is packed 1bpp (8 px/byte). */
export interface GlyphSet {
  cellW: number;
  cellH: number;
  firstCodepoint: number;
  count: number;
  bits: Uint8Array; // packed: bit i = pixel; see fontLoader for index math
  has: Uint8Array; // 1 if glyph index is non-blank
  // Optional original-color atlas (3 bytes/pixel, same indexing as bits*3),
  // present when the sheet was sliced with captureColor. Used by the
  // color-preserving render mode to copy exact source colors to the output.
  rgb?: Uint8Array;
  // Optional explicit charset (cell index -> character); see SlicingConfig.
  charset?: string;
}

/** RGB triple, 0..255. */
export type RGB = [number, number, number];

/** Everything the renderer needs to draw one frame. */
export interface RenderRequest {
  glyphs: GlyphSet;
  text: string;
  canvasW: number;
  canvasH: number;
  zoom: number; // integer >= 1
  fg: RGB;
  bg: RGB;
  wrap: boolean;
  // "mask" (default): ink pixels painted with fg, background with bg — the
  // firmware/1-bit path. "source": ink pixels keep their exact original colors
  // (requires glyphs.rgb); background stays transparent over the canvas bg.
  colorMode?: "mask" | "source";
}
