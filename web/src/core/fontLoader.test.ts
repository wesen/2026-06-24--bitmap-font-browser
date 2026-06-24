import { describe, it, expect } from "vitest";
import { loadGlyphSet, gridDimensions, luminance, backgroundColor } from "./fontLoader";
import { getBit } from "./bits";
import { makeImage } from "./testutil";
import type { ImageDataLike } from "./fontLoader";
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

describe("colored ink (regression for low-luma ink like red)", () => {
  // Build a 3x3 single-cell sheet: black background, one saturated-red pixel.
  // Red (240,0,0) has luma ~72, so a luminance threshold would MISS it; the
  // background-distance model must catch it. (Reproduces the 08X08-F1 bug.)
  function redOnBlack(): ImageDataLike {
    const data = new Uint8ClampedArray(3 * 3 * 4);
    const set = (x: number, y: number, r: number, g: number, b: number) => {
      const i = (y * 3 + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    };
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) set(x, y, 0, 0, 0);
    set(1, 1, 240, 0, 0);
    return { width: 3, height: 3, data };
  }

  it("detects the background as black", () => {
    expect(backgroundColor(redOnBlack())).toEqual([0, 0, 0]);
  });

  it("treats the red pixel as ink despite its low luminance", () => {
    expect(luminance(redOnBlack(), 1, 1)).toBeLessThan(128); // would fail old model
    const gs = loadGlyphSet(redOnBlack(), { ...baseCfg, cellW: 3, cellH: 3 });
    expect(gs.has[0]).toBe(1);
    expect(getBit(gs.bits, 1 * 3 + 1)).toBe(1); // center pixel on
    expect(getBit(gs.bits, 0)).toBe(0); // corner stays off
  });
});
