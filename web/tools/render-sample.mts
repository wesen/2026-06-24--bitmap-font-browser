// Offline renderer: render text in a real bitmap font to a PNG, reusing the
// EXACT portable core (heuristics + fontLoader + renderer) that the browser and
// (later) the firmware use. Decodes the sheet with ImageMagick `convert`, runs
// the core, writes a binary PPM, and converts it to PNG.
//
// Bundle + run (see Makefile `render-sample`):
//   esbuild web/tools/render-sample.mts --bundle --platform=node --format=esm \
//     --outfile=/tmp/render-sample.mjs
//   node /tmp/render-sample.mjs <sheet.png> "<text>" <out.png> [zoom]
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { guessCell } from "../src/core/heuristics";
import { loadGlyphSet, type ImageDataLike } from "../src/core/fontLoader";
import { renderText } from "../src/core/renderer";
import type { SlicingConfig, RGB } from "../src/core/types";

const [, , sheet, text = "HELLO\nWORLD 0123", out = "/tmp/sample.png", zoomArg, modeArg] =
  process.argv;
if (!sheet) {
  console.error("usage: render-sample <sheet.png> [text] [out.png] [zoom] [color|mask]");
  process.exit(2);
}
const zoom = Number(zoomArg ?? "2");
// Default: color-preserving (copy exact source colors). "mask" = green phosphor.
const mode: "color" | "mask" = modeArg === "mask" ? "mask" : "color";

// Dimensions via identify.
const dims = execFileSync("identify", ["-format", "%w %h", sheet]).toString().trim();
const [w, h] = dims.split(/\s+/).map(Number);

// Decode to raw RGBA.
const raw = execFileSync("convert", [sheet, "-depth", "8", "RGBA:-"], {
  maxBuffer: 256 * 1024 * 1024,
});
const img: ImageDataLike = { width: w, height: h, data: new Uint8ClampedArray(raw) };

// Slice with the heuristic cell guess.
const name = sheet.replace(/^.*\//, "").replace(/\.png$/i, "");
const g = guessCell(name, w, h);
const cellW = g.cellW ?? 8;
const cellH = g.cellH ?? 8;
const cfg: SlicingConfig = {
  cellW,
  cellH,
  offsetX: 0,
  offsetY: 0,
  gapX: 0,
  gapY: 0,
  columns: Math.floor(w / cellW),
  firstCodepoint: 32,
  threshold: 128,
  invert: false,
};
const glyphs = loadGlyphSet(img, cfg, mode === "color");

// "@all" diagnostic: re-render every glyph in sheet order (firstCodepoint..),
// columns matching the slicing, so the output should mirror the source sheet —
// any misalignment/off-by-one in slicing shows up immediately.
let outText = text;
if (text === "@all") {
  let s = "";
  for (let i = 0; i < glyphs.count; i++) {
    s += String.fromCodePoint(cfg.firstCodepoint + i);
    if ((i + 1) % cfg.columns === 0) s += "\n";
  }
  outText = s;
}

// Render onto a 320x320 canvas. Color mode keeps source colors on black;
// mask mode uses green phosphor.
const canvasW = 320;
const canvasH = 320;
const fg: RGB = [80, 255, 120];
const bg: RGB = mode === "color" ? [0, 0, 0] : [4, 16, 8];
const fb = renderText({
  glyphs,
  text: outText,
  canvasW,
  canvasH,
  zoom,
  fg,
  bg,
  wrap: true,
  colorMode: mode === "color" ? "source" : "mask",
});

// Write binary PPM (P6) then convert to PNG.
const header = Buffer.from(`P6\n${canvasW} ${canvasH}\n255\n`, "ascii");
const rgb = Buffer.alloc(canvasW * canvasH * 3);
for (let i = 0, j = 0; i < fb.data.length; i += 4, j += 3) {
  rgb[j] = fb.data[i];
  rgb[j + 1] = fb.data[i + 1];
  rgb[j + 2] = fb.data[i + 2];
}
const ppm = "/tmp/render-sample.ppm";
writeFileSync(ppm, Buffer.concat([header, rgb]));
execFileSync("convert", [ppm, out]);
console.error(
  `rendered "${text.replace(/\n/g, "\\n")}" in ${name} (cell ${cellW}x${cellH}, ${glyphs.count} glyphs) -> ${out}`,
);
