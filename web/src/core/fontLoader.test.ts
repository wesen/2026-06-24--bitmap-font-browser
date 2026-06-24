import { describe, it, expect } from "vitest";
import { loadGlyphSet, gridDimensions, luminance } from "./fontLoader";
import { getBit } from "./bits";
import { makeImage } from "./testutil";
import type { SlicingConfig } from "./types";

const baseCfg: SlicingConfig = {
  cellW: 3,
  cellH: 3,
  offsetX: 0,
  offsetY: 0,
  gapX: 0,
  gapY: 0,
  columns: 0, // auto
  firstCodepoint: 32,
  threshold: 128,
  invert: false,
};

describe("luminance", () => {
  it("treats transparent pixels as background", () => {
    const img = { width: 1, height: 1, data: [255, 255, 255, 0] };
    expect(luminance(img, 0, 0)).toBe(0);
  });
});

describe("gridDimensions", () => {
  it("auto-computes cols/rows from sheet size", () => {
    const img = makeImage(["......", "......", "......", "......", "......", "......"]);
    expect(gridDimensions(img, baseCfg)).toEqual({ cols: 2, rows: 2 });
  });
});

describe("loadGlyphSet", () => {
  // 6x6 sheet, 3x3 cells -> 4 glyphs.
  // cell 0 (top-left): solid; cell 1 (top-right): empty;
  // cell 2 (bottom-left): single pixel; cell 3: empty.
  const img = makeImage([
    "###...",
    "###...",
    "###...",
    "#.....",
    "......",
    "......",
  ]);

  it("slices into the expected glyph count", () => {
    const gs = loadGlyphSet(img, baseCfg);
    expect(gs.count).toBe(4);
    expect(gs.cellW).toBe(3);
  });

  it("marks blank vs non-blank glyphs via `has`", () => {
    const gs = loadGlyphSet(img, baseCfg);
    expect(gs.has[0]).toBe(1); // solid
    expect(gs.has[1]).toBe(0); // empty
    expect(gs.has[2]).toBe(1); // single pixel
    expect(gs.has[3]).toBe(0);
  });

  it("binarizes pixels correctly (glyph 0 fully on)", () => {
    const gs = loadGlyphSet(img, baseCfg);
    for (let i = 0; i < 9; i++) expect(getBit(gs.bits, i)).toBe(1);
  });

  it("places the single lit pixel of glyph 2 at (0,0)", () => {
    const gs = loadGlyphSet(img, baseCfg);
    const base = 2 * 9;
    expect(getBit(gs.bits, base + 0)).toBe(1); // (x0,y0)
    expect(getBit(gs.bits, base + 1)).toBe(0); // (x1,y0)
  });

  it("invert flips on/off", () => {
    const gs = loadGlyphSet(img, { ...baseCfg, invert: true });
    expect(gs.has[1]).toBe(1); // previously-empty cell is now fully on
    expect(getBit(gs.bits, 0)).toBe(0); // previously-solid pixel now off
  });
});
