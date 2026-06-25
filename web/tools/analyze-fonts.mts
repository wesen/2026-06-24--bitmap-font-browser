// Vision-assisted font analysis pipeline.
//
// For each font: take the manifest's cell-size hypothesis, render every glyph in
// standard ASCII-from-0x20 order (`@all`) using the exact core, stack our render
// UNDER the original sheet, and ask a vision model to COMPARE/CLASSIFY (not
// transcribe — transcription hallucinates; see the diary). The verdict is merged
// into assets/fonts/overrides.json and written to a markdown report.
//
// Usage (bundle with esbuild, see Makefile `analyze-fonts`):
//   node analyze-fonts.mjs [FONT ...]      # default: a small representative set
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { loadGlyphSet, type ImageDataLike } from "../src/core/fontLoader";
import { blitGlyphColor, createFramebuffer, fill } from "../src/core/renderer";
import type { SlicingConfig } from "../src/core/types";

const ROOT = "..";
const FONTS_DIR = `${ROOT}/assets/fonts`;
const OVERRIDES = `${FONTS_DIR}/overrides.json`;
const REPORT = `${ROOT}/ttmp/2026/06/24/BITMAP-FONT-BROWSER--picocalc-bitmap-font-browser-design-implementation-guide/various/00-font-analysis-report.md`;

interface ManifestFont {
  path: string;
  name: string;
  width: number;
  height: number;
  cellW: number | null;
  cellH: number | null;
  cellSource: string;
  columns: number | null;
  rows: number | null;
}

const manifest = JSON.parse(readFileSync(`${FONTS_DIR}/manifest.json`, "utf8")) as {
  fonts: ManifestFont[];
};

const DEFAULT_SAMPLE = ["16X16-F1", "08X08-F1", "32X32-F1", "DUKEFONT", "023_16"];
const targets = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT_SAMPLE;

function decode(path: string): ImageDataLike {
  const [w, h] = execFileSync("identify", ["-format", "%w %h", path]).toString().trim().split(/\s+/).map(Number);
  const raw = execFileSync("convert", [path, "-depth", "8", "RGBA:-"], { maxBuffer: 256 << 20 });
  return { width: w, height: h, data: new Uint8ClampedArray(raw) };
}

// Re-blit every glyph cell at its own position (RAW index -> position, no
// text-layout fallbacks), reproducing the sheet under the slicing hypothesis.
// This is a faithful slicing/alignment check; using renderText here would apply
// the lowercase->uppercase fallback and corrupt the comparison.
function renderAll(img: ImageDataLike, cfg: SlicingConfig, out: string): { cols: number; rows: number } {
  const glyphs = loadGlyphSet(img, cfg, true);
  const cols = cfg.columns || Math.floor(img.width / cfg.cellW);
  const rows = Math.ceil(glyphs.count / cols);
  const W = cols * cfg.cellW;
  const H = rows * cfg.cellH;
  const fb = createFramebuffer(W, H);
  fill(fb, [0, 0, 0]);
  for (let i = 0; i < glyphs.count; i++) {
    const cx = i % cols;
    const cy = Math.floor(i / cols);
    blitGlyphColor(fb, glyphs, i, cx * cfg.cellW, cy * cfg.cellH, 1);
  }
  const header = Buffer.from(`P6\n${W} ${H}\n255\n`, "ascii");
  const rgb = Buffer.alloc(W * H * 3);
  for (let i = 0, j = 0; i < fb.data.length; i += 4, j += 3) {
    rgb[j] = fb.data[i];
    rgb[j + 1] = fb.data[i + 1];
    rgb[j + 2] = fb.data[i + 2];
  }
  writeFileSync("/tmp/af.ppm", Buffer.concat([header, rgb]));
  execFileSync("convert", ["/tmp/af.ppm", out]);
  return { cols, rows };
}

function extractJson(s: string): Record<string, unknown> | null {
  // Prefer a line that is itself a JSON object (the model's final answer).
  const lines = s.split(/\r?\n/).map((l) => l.trim());
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i];
    if (l.startsWith("{") && l.endsWith("}")) {
      try {
        return JSON.parse(l);
      } catch {
        /* keep looking */
      }
    }
  }
  // Fallback: shortest brace-balanced spans (non-greedy, no nesting).
  const matches = s.match(/\{[^{}]*\}/g);
  if (matches) {
    for (let i = matches.length - 1; i >= 0; i--) {
      try {
        return JSON.parse(matches[i]);
      } catch {
        /* try previous */
      }
    }
  }
  return null;
}

const PROMPT = `You compare two stacked images of a bitmap font. TOP = the original font sheet (ground truth). BOTTOM = our software's re-render of that sheet ASSUMING the glyphs are in standard ASCII order starting at space (0x20), row by row, left-to-right. Both use the same cell grid.

Compare TOP vs BOTTOM cell-by-cell. Many fonts are uppercase-only and many cells are intentionally blank — do NOT assume a standard alphabet; report what you actually see. Answer with ONLY a single-line minified JSON object, no prose, no markdown fences:
{"match": <true if BOTTOM matches TOP glyph-for-glyph in the same cells>, "layout": "ascii-from-space" | "custom", "uppercaseOnly": <bool>, "alignment": "good" | "off", "firstCharGuess": <the character in TOP's first/top-left cell, e.g. " " or "A">, "confidence": <0..1 number>, "notes": <short string>}`;

interface Verdict {
  name: string;
  match?: boolean;
  layout?: string;
  uppercaseOnly?: boolean;
  alignment?: string;
  firstCharGuess?: string;
  confidence?: number;
  notes?: string;
  error?: string;
}

const overrides: Record<string, Record<string, unknown>> = JSON.parse(
  (() => {
    try {
      return readFileSync(OVERRIDES, "utf8");
    } catch {
      return "{}";
    }
  })(),
);

const verdicts: Verdict[] = [];

for (const name of targets) {
  const desc = manifest.fonts.find((f) => f.name === name);
  if (!desc) {
    verdicts.push({ name, error: "not in manifest" });
    continue;
  }
  if (desc.cellW == null || desc.cellH == null) {
    verdicts.push({ name, error: "no cell-size hypothesis (cellSource=unknown)" });
    continue;
  }
  const sheet = `${FONTS_DIR}/${desc.path}`;
  const img = decode(sheet);
  const cfg: SlicingConfig = {
    cellW: desc.cellW,
    cellH: desc.cellH,
    offsetX: 0,
    offsetY: 0,
    gapX: 0,
    gapY: 0,
    columns: desc.columns ?? 0,
    firstCodepoint: 32,
    threshold: 128,
    invert: false,
  };
  const renderPng = `/tmp/af-${name}-render.png`;
  const { cols, rows } = renderAll(img, cfg, renderPng);

  // Crop source to the same grid extent, upscale both, stack vertically w/ labels.
  const cropW = cols * desc.cellW;
  const cropH = rows * desc.cellH;
  const scale = cropW <= 160 ? 4 : cropW <= 360 ? 3 : 2;
  const srcUp = `/tmp/af-${name}-src.png`;
  execFileSync("convert", [sheet, "-crop", `${cropW}x${cropH}+0+0`, "+repage", "-filter", "point", "-resize", `${scale * 100}%`, srcUp]);
  const renUp = `/tmp/af-${name}-ren.png`;
  execFileSync("convert", [renderPng, "-filter", "point", "-resize", `${scale * 100}%`, renUp]);
  const composite = `/tmp/af-${name}-cmp.png`;
  // montage stacks with labels; fall back to -append if montage is missing.
  try {
    execFileSync("montage", ["-label", "TOP: ORIGINAL", srcUp, "-label", "BOTTOM: OUR RENDER (ASCII from 0x20)", renUp, "-tile", "1x2", "-geometry", "+4+4", "-background", "#222", composite]);
  } catch {
    execFileSync("convert", ["-background", "#222", srcUp, renUp, "-append", composite]);
  }

  process.stderr.write(`analyzing ${name} (cell ${desc.cellW}x${desc.cellH}, ${cols}x${rows}) ...\n`);
  let out = "";
  try {
    out = execFileSync("pinocchio", ["code", "professional", "--images", composite, PROMPT], {
      maxBuffer: 64 << 20,
      timeout: 180_000,
    }).toString();
  } catch (e) {
    verdicts.push({ name, error: `pinocchio failed: ${String(e).slice(0, 120)}` });
    continue;
  }
  const j = extractJson(out);
  if (!j) {
    verdicts.push({ name, error: "no JSON in vision output", notes: out.slice(-200) });
    continue;
  }
  const v: Verdict = { name, ...(j as Partial<Verdict>) };
  verdicts.push(v);

  // Merge verdict into overrides.json. Require agreement AND confidence.
  const conf = typeof v.confidence === "number" ? v.confidence : 0;
  const status =
    v.match && v.layout === "ascii-from-space" && conf >= 0.7 ? "verified" : "needs-review";
  overrides[name] = {
    ...(overrides[name] ?? {}),
    status,
    note: `[vision] layout=${v.layout} match=${v.match} upper=${v.uppercaseOnly} firstChar=${JSON.stringify(v.firstCharGuess)} conf=${v.confidence} — ${v.notes ?? ""}`,
  };
}

writeFileSync(OVERRIDES, JSON.stringify(overrides, null, 2) + "\n");

// Markdown report (docmgr-compliant frontmatter so `docmgr doctor` stays clean).
const lines = [
  "---",
  "Title: Font analysis report (vision-assisted)",
  "Ticket: BITMAP-FONT-BROWSER",
  "DocType: reference",
  "Status: active",
  "Topics:",
  "    - bitmap-fonts",
  "    - rendering",
  'Summary: "Generated verdicts from the vision verifier pipeline (analyze-fonts.mts)."',
  "---",
  "",
  "# Font analysis report (vision-assisted)",
  "",
  "Generated by `web/tools/analyze-fonts.mts`. Vision is used as a COMPARATOR",
  "(our ASCII-from-0x20 render vs the source sheet), not a transcriber.",
  "",
  "| font | match | layout | upperOnly | align | firstChar | conf | notes |",
  "|------|-------|--------|-----------|-------|-----------|------|-------|",
];
for (const v of verdicts) {
  if (v.error) {
    lines.push(`| ${v.name} | — | — | — | — | — | — | ERROR: ${v.error} |`);
  } else {
    lines.push(
      `| ${v.name} | ${v.match} | ${v.layout} | ${v.uppercaseOnly} | ${v.alignment} | ${JSON.stringify(v.firstCharGuess)} | ${v.confidence} | ${(v.notes ?? "").replace(/\|/g, "/")} |`,
    );
  }
}
writeFileSync(REPORT, lines.join("\n") + "\n");
process.stderr.write(`\nwrote ${OVERRIDES} and ${REPORT}\n`);
process.stdout.write(JSON.stringify(verdicts, null, 2) + "\n");
