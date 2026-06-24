import { describe, it, expect } from "vitest";
import {
  blitGlyph,
  createFramebuffer,
  fill,
  gridFor,
  renderText,
} from "./renderer";
import { makeGlyphSet, px } from "./testutil";
import type { RGB } from "./types";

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

describe("gridFor", () => {
  it("computes columns/rows for a canvas at a zoom", () => {
    expect(gridFor({ cellW: 16, cellH: 16 }, 320, 320, 1)).toEqual({ cols: 20, rows: 20 });
    expect(gridFor({ cellW: 8, cellH: 8 }, 320, 320, 1)).toEqual({ cols: 40, rows: 40 });
    expect(gridFor({ cellW: 8, cellH: 8 }, 320, 320, 2)).toEqual({ cols: 20, rows: 20 });
  });
});
