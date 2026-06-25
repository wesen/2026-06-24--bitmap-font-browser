import { describe, it, expect } from "vitest";
import { dominantPeriod, detectGrid } from "./detect";
import type { ImageDataLike } from "./fontLoader";

describe("dominantPeriod", () => {
  it("finds the fundamental period of a square wave", () => {
    // period 8: 4 on, 4 off, repeated
    const sig: number[] = [];
    for (let i = 0; i < 80; i++) sig.push(i % 8 < 4 ? 10 : 0);
    expect(dominantPeriod(sig, 4, 40).period).toBe(8);
  });

  it("returns score 0 for a flat signal", () => {
    expect(dominantPeriod(new Array(40).fill(5), 4, 20).score).toBe(0);
  });
});

describe("detectGrid", () => {
  // Build a synthetic sheet: a grid of CELL x CELL cells, each with a filled
  // 3x3 block in its top-left, so the ink projection is periodic with CELL.
  function gridSheet(cell: number, cols: number, rows: number): ImageDataLike {
    const w = cell * cols;
    const h = cell * rows;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) data[i * 4 + 3] = 255; // opaque black bg
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        for (let y = 0; y < 3; y++) {
          for (let x = 0; x < 3; x++) {
            const px = cx * cell + x;
            const py = cy * cell + y;
            const i = (py * w + px) * 4;
            data[i] = data[i + 1] = data[i + 2] = 255; // white ink
          }
        }
      }
    }
    return { width: w, height: h, data };
  }

  it("detects an 8x8 grid", () => {
    const d = detectGrid(gridSheet(8, 6, 4));
    expect(d.cellW).toBe(8);
    expect(d.cellH).toBe(8);
    expect(d.confidence).toBeGreaterThan(0.3);
  });

  it("detects a 16x12 grid", () => {
    const d = detectGrid(gridSheet(16, 5, 3));
    expect(d.cellW).toBe(16);
    // height: 3 rows of 16 -> period 16
    expect(d.cellH).toBe(16);
  });
});
