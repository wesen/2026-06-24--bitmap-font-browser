import { describe, it, expect } from "vitest";
import {
  blitGlyph,
  blitGlyphColor,
  createFramebuffer,
  fill,
  gridFor,
  renderText,
  resolveGlyphIndex,
} from "./renderer";
import { loadGlyphSet } from "./fontLoader";
import type { ImageDataLike } from "./fontLoader";
import { makeGlyphSet, px } from "./testutil";
import type { RGB, SlicingConfig } from "./types";

const RED: RGB = [255, 0, 0];
const BLACK: RGB = [0, 0, 0];
const GREEN: RGB = [0, 255, 0];
const BLUE: RGB = [0, 0, 255];

// Glyph 0 ('A', cp 65) is an "L"; glyph 1 ('B', cp 66) is a "T".
const glyphs = makeGlyphSet(
  [
    ["#..", "#..", "###"], // L
    ["###", ".#.", ".#."], // T
  ],
  65,
);

describe("renderText", () => {
  it("draws a glyph at zoom 1 with exact pixels", () => {
    const fb = renderText(
      { glyphs, text: "A", canvasW: 3, canvasH: 3, zoom: 1, fg: RED, bg: BLACK, wrap: false },
    );
    const on = [
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 2],
      [2, 2],
    ];
    for (const [x, y] of on) expect(px(fb, x, y)).toEqual(RED);
    // a couple of off pixels
    expect(px(fb, 1, 0)).toEqual(BLACK);
    expect(px(fb, 2, 1)).toEqual(BLACK);
  });

  it("integer-scales by zoom (block expansion)", () => {
    const fb = renderText(
      { glyphs, text: "A", canvasW: 6, canvasH: 6, zoom: 2, fg: RED, bg: BLACK, wrap: false },
    );
    // top-left glyph pixel (0,0) on -> 2x2 block all red
    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ])
      expect(px(fb, x, y)).toEqual(RED);
    // glyph pixel (1,0) is off -> its block (2..3, 0..1) is bg
    expect(px(fb, 2, 0)).toEqual(BLACK);
    // bottom-right glyph pixel (2,2) on -> block (4..5,4..5) red
    expect(px(fb, 5, 5)).toEqual(RED);
  });

  it("clips at the canvas edge without error", () => {
    const fb = renderText(
      { glyphs, text: "A", canvasW: 2, canvasH: 2, zoom: 1, fg: RED, bg: BLACK, wrap: false },
    );
    expect(px(fb, 0, 0)).toEqual(RED);
    expect(px(fb, 0, 1)).toEqual(RED);
    expect(px(fb, 1, 1)).toEqual(BLACK);
  });

  it("handles newlines (B on the second row)", () => {
    const fb = renderText(
      { glyphs, text: "A\nB", canvasW: 3, canvasH: 6, zoom: 1, fg: RED, bg: BLACK, wrap: false },
    );
    // T's top row at y=3
    expect(px(fb, 0, 3)).toEqual(RED);
    expect(px(fb, 1, 3)).toEqual(RED);
    expect(px(fb, 2, 3)).toEqual(RED);
  });

  it("wraps at the column boundary when wrap is on", () => {
    // canvas 3 wide, cell 3 wide -> 1 column; "AB" should put B on row 1
    const fb = renderText(
      { glyphs, text: "AB", canvasW: 3, canvasH: 6, zoom: 1, fg: RED, bg: BLACK, wrap: true },
    );
    expect(px(fb, 0, 3)).toEqual(RED); // T top-left at row 1
  });
});

describe("blitGlyph drawBg", () => {
  it("leaves background untouched when drawBg is false", () => {
    const fb = createFramebuffer(3, 3);
    fill(fb, GREEN);
    blitGlyph(fb, glyphs, 0, 0, 0, 1, RED, BLUE, false);
    expect(px(fb, 0, 0)).toEqual(RED); // on pixel
    expect(px(fb, 1, 0)).toEqual(GREEN); // off pixel preserved
  });

  it("paints background when drawBg is true", () => {
    const fb = createFramebuffer(3, 3);
    fill(fb, GREEN);
    blitGlyph(fb, glyphs, 0, 0, 0, 1, RED, BLUE, true);
    expect(px(fb, 1, 0)).toEqual(BLUE); // off pixel painted with bg
  });
});

describe("resolveGlyphIndex (lowercase -> uppercase fallback)", () => {
  // Uppercase-only set: 'A'(65) and 'B'(66), both non-blank.
  const upper = makeGlyphSet(
    [
      ["#..", "#..", "###"],
      ["###", ".#.", ".#."],
    ],
    65,
  );

  it("maps absent lowercase to its uppercase glyph", () => {
    expect(resolveGlyphIndex(upper, "a".codePointAt(0)!)).toBe(0); // -> A
    expect(resolveGlyphIndex(upper, "b".codePointAt(0)!)).toBe(1); // -> B
  });

  it("uses the real glyph for present codepoints", () => {
    expect(resolveGlyphIndex(upper, "A".codePointAt(0)!)).toBe(0);
    expect(resolveGlyphIndex(upper, "B".codePointAt(0)!)).toBe(1);
  });

  it("falls back to 0 for anything else out of range", () => {
    expect(resolveGlyphIndex(upper, "~".codePointAt(0)!)).toBe(0);
  });

  it("renders lowercase text using uppercase glyphs", () => {
    const fb = renderText({
      glyphs: upper,
      text: "a",
      canvasW: 3,
      canvasH: 3,
      zoom: 1,
      fg: RED,
      bg: BLACK,
      wrap: false,
    });
    // Same pixels as the 'A' (L-shape) test.
    expect(px(fb, 0, 0)).toEqual(RED);
    expect(px(fb, 2, 2)).toEqual(RED);
    expect(px(fb, 1, 0)).toEqual(BLACK);
  });
});

describe("explicit charset mapping (non-ASCII layouts)", () => {
  // DUKEFONT-style: cell 0 = 'A', cell 1 = 'B', ... no leading space.
  const dukeGlyphs = makeGlyphSet(
    [
      ["#..", "#..", "###"], // cell 0 -> 'A'
      ["###", ".#.", ".#."], // cell 1 -> 'B'
      ["###", "#..", "###"], // cell 2 -> 'C'
    ],
    65,
  );
  // Attach an explicit charset overriding firstCodepoint ordering.
  const withCharset = { ...dukeGlyphs, charset: "ABC" };

  it("maps characters via the charset, not firstCodepoint offset", () => {
    expect(resolveGlyphIndex(withCharset, "A".codePointAt(0)!)).toBe(0);
    expect(resolveGlyphIndex(withCharset, "B".codePointAt(0)!)).toBe(1);
    expect(resolveGlyphIndex(withCharset, "C".codePointAt(0)!)).toBe(2);
  });

  it("applies the lowercase->uppercase fallback within the charset", () => {
    expect(resolveGlyphIndex(withCharset, "c".codePointAt(0)!)).toBe(2);
  });

  it("falls back to 0 for characters absent from the charset", () => {
    expect(resolveGlyphIndex(withCharset, "Z".codePointAt(0)!)).toBe(0);
  });
});

describe("color-preserving mode", () => {
  // 3x3 sheet: black background, red center pixel.
  function redCenter(): ImageDataLike {
    const data = new Uint8ClampedArray(3 * 3 * 4);
    for (let i = 0; i < 9; i++) data[i * 4 + 3] = 255; // opaque
    const ci = (1 * 3 + 1) * 4;
    data[ci] = 240; // R
    return { width: 3, height: 3, data };
  }
  const cfg: SlicingConfig = {
    cellW: 3,
    cellH: 3,
    offsetX: 0,
    offsetY: 0,
    gapX: 0,
    gapY: 0,
    columns: 0,
    firstCodepoint: 65,
    threshold: 128,
    invert: false,
  };

  it("captures an rgb atlas when requested", () => {
    const gs = loadGlyphSet(redCenter(), cfg, true);
    expect(gs.rgb).toBeDefined();
  });

  it("blitGlyphColor copies the exact source color and leaves bg transparent", () => {
    const gs = loadGlyphSet(redCenter(), cfg, true);
    const fb = createFramebuffer(3, 3); // zeroed -> [0,0,0]
    blitGlyphColor(fb, gs, 0, 0, 0, 1);
    expect(px(fb, 1, 1)).toEqual([240, 0, 0]); // ink keeps red
    expect(px(fb, 0, 0)).toEqual([0, 0, 0]); // background untouched
  });

  it("renderText colorMode:source uses source colors instead of fg", () => {
    const gs = loadGlyphSet(redCenter(), cfg, true);
    const fb = renderText({
      glyphs: gs,
      text: "A",
      canvasW: 3,
      canvasH: 3,
      zoom: 1,
      fg: GREEN,
      bg: BLACK,
      wrap: false,
      colorMode: "source",
    });
    expect(px(fb, 1, 1)).toEqual([240, 0, 0]); // red from source, NOT green fg
  });
});

describe("gridFor", () => {
  it("computes columns/rows for a canvas at a zoom", () => {
    expect(gridFor({ cellW: 16, cellH: 16 }, 320, 320, 1)).toEqual({ cols: 20, rows: 20 });
    expect(gridFor({ cellW: 8, cellH: 8 }, 320, 320, 1)).toEqual({ cols: 40, rows: 40 });
    expect(gridFor({ cellW: 8, cellH: 8 }, 320, 320, 2)).toEqual({ cols: 20, rows: 20 });
  });
});
