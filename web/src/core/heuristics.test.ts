import { describe, it, expect } from "vitest";
import { guessCell, guessSlicing } from "./heuristics";
import type { FontDescriptor } from "./types";

describe("guessCell", () => {
  it("parses an NNxNN token from the name", () => {
    expect(guessCell("16X16-F1", 320, 48)).toEqual({
      cellW: 16,
      cellH: 16,
      source: "filename",
    });
    expect(guessCell("16x10r", 320, 20)).toEqual({ cellW: 16, cellH: 10, source: "filename" });
  });

  it("falls back to a common square divisor", () => {
    expect(guessCell("ACESFONT", 320, 64)).toEqual({ cellW: 8, cellH: 8, source: "divisor" });
  });

  it("returns unknown when nothing resolves", () => {
    expect(guessCell("WEIRD", 17, 17)).toEqual({
      cellW: null,
      cellH: null,
      source: "unknown",
    });
  });

  it("ignores filename sizes larger than the sheet", () => {
    // "999" would not fit; should fall through to divisor/unknown
    const g = guessCell("BIG999", 320, 200);
    expect(g.source).toBe("divisor");
  });
});

describe("guessSlicing", () => {
  const base: FontDescriptor = {
    path: "16X16-F1.png",
    name: "16X16-F1",
    pack: "root",
    width: 320,
    height: 48,
    bitDepth: 8,
    colorType: "grayscale",
    cellW: 16,
    cellH: 16,
    cellSource: "filename",
    columns: 20,
    rows: 3,
    glyphCount: 60,
    firstCodepoint: 32,
  };

  it("reuses the manifest cell size and computes columns", () => {
    const cfg = guessSlicing(base);
    expect(cfg.cellW).toBe(16);
    expect(cfg.columns).toBe(20);
    expect(cfg.firstCodepoint).toBe(32);
    expect(cfg.threshold).toBe(128);
  });

  it("falls back to 8x8 for unresolved sheets", () => {
    const unknown: FontDescriptor = {
      ...base,
      name: "WEIRD",
      width: 17,
      height: 17,
      cellW: null,
      cellH: null,
      cellSource: "unknown",
    };
    const cfg = guessSlicing(unknown);
    expect(cfg.cellW).toBe(8);
    expect(cfg.cellH).toBe(8);
  });
});
