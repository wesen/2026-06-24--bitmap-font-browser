import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { loadGlyphSet, type ImageDataLike } from "./fontLoader";
import { renderText, codepointToIndex } from "./renderer";
import { guessSlicing } from "./heuristics";
import type { FontDescriptor, RGB } from "./types";

// Integration: decode a REAL sheet (16X16-F1.png) to raw RGBA via ImageMagick
// and run it through the actual slicing + render pipeline. Skipped where
// `convert` is unavailable so the suite stays hermetic.

function hasConvert(): boolean {
  try {
    execFileSync("convert", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function decodeRGBA(pngPath: string, w: number, h: number): ImageDataLike {
  const buf = execFileSync("convert", [pngPath, "-depth", "8", "RGBA:-"], {
    maxBuffer: 64 * 1024 * 1024,
  });
  expect(buf.length).toBe(w * h * 4);
  return { width: w, height: h, data: new Uint8ClampedArray(buf) };
}

const descriptor: FontDescriptor = {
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

describe.skipIf(!hasConvert())("real sheet pipeline (16X16-F1)", () => {
  const pngPath = resolve(process.cwd(), "..", "assets", "fonts", "16X16-F1.png");

  it("the sheet exists", () => {
    expect(existsSync(pngPath)).toBe(true);
  });

  it("slices into 60 glyphs with the expected blank/non-blank pattern", () => {
    const img = decodeRGBA(pngPath, descriptor.width, descriptor.height);
    const gs = loadGlyphSet(img, guessSlicing(descriptor));
    expect(gs.count).toBe(60);

    const idx = (ch: string) => codepointToIndex(gs, ch.codePointAt(0)!);
    // From the research ASCII dump: space blank, '#' present, '$ % &' omitted.
    expect(gs.has[idx(" ")]).toBe(0);
    expect(gs.has[idx("#")]).toBe(1);
    expect(gs.has[idx("$")]).toBe(0);
    // Letters are present.
    expect(gs.has[idx("A")]).toBe(1);
  });

  it("renders visible foreground pixels for text", () => {
    const img = decodeRGBA(pngPath, descriptor.width, descriptor.height);
    const gs = loadGlyphSet(img, guessSlicing(descriptor));
    const fg: RGB = [255, 0, 0];
    const bg: RGB = [0, 0, 0];
    const fb = renderText({
      glyphs: gs,
      text: "ABC",
      canvasW: 320,
      canvasH: 320,
      zoom: 1,
      fg,
      bg,
      wrap: true,
    });
    // Count red pixels — must be > 0 (glyphs actually drew).
    let red = 0;
    for (let i = 0; i < fb.data.length; i += 4) {
      if (fb.data[i] === 255 && fb.data[i + 1] === 0 && fb.data[i + 2] === 0) red++;
    }
    expect(red).toBeGreaterThan(0);
  });
});
