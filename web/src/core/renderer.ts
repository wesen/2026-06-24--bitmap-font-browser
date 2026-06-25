import type { GlyphSet, RGB, RenderRequest } from "./types";
import { getBit } from "./bits";

// The pixel-perfect, integer-only blit. This is the reference implementation we
// will transliterate to C for the PicoCalc text driver: no floating point, no
// anti-aliasing, no blending; the only platform-specific call is setPixel.

/** Structural framebuffer (matches a canvas ImageData: RGBA, row-major). */
export interface Framebuffer {
  w: number;
  h: number;
  data: Uint8ClampedArray | Uint8Array;
}

export function createFramebuffer(
  w: number,
  h: number,
  data?: Uint8ClampedArray | Uint8Array,
): Framebuffer {
  return { w, h, data: data ?? new Uint8ClampedArray(w * h * 4) };
}

export function setPixel(fb: Framebuffer, x: number, y: number, c: RGB): void {
  const i = (y * fb.w + x) * 4;
  fb.data[i] = c[0];
  fb.data[i + 1] = c[1];
  fb.data[i + 2] = c[2];
  fb.data[i + 3] = 255;
}

export function fill(fb: Framebuffer, c: RGB): void {
  for (let y = 0; y < fb.h; y++) {
    for (let x = 0; x < fb.w; x++) setPixel(fb, x, y, c);
  }
}

/** Map a codepoint to a glyph index, falling back to index 0 (space). */
export function codepointToIndex(g: GlyphSet, cp: number): number {
  const i = cp - g.firstCodepoint;
  return i >= 0 && i < g.count ? i : 0;
}

/** True if glyph index `i` exists and is non-blank. */
function renderable(g: GlyphSet, i: number): boolean {
  return i >= 0 && i < g.count && g.has[i] === 1;
}

// Cache codepoint->cell-index maps per charset string (charsets are reused
// across every glyph of a render, so build once).
const charMapCache = new Map<string, Map<number, number>>();
function charMapFor(charset: string): Map<number, number> {
  let m = charMapCache.get(charset);
  if (!m) {
    m = new Map();
    for (let i = 0; i < charset.length; i++) {
      const cp = charset.codePointAt(i)!;
      if (!m.has(cp)) m.set(cp, i); // first occurrence wins
    }
    charMapCache.set(charset, m);
  }
  return m;
}

/**
 * Resolve a codepoint to a renderable glyph index, used for layout.
 *
 * - If the glyph set has an explicit `charset` (cell index -> character), look
 *   the codepoint up there (this handles non-ASCII-ordered sheets like DUKEFONT).
 * - Otherwise index by `firstCodepoint` + ASCII offset.
 * In both cases, an absent lowercase letter (a–z) falls back to its uppercase
 * form, since many of these fonts are uppercase-only.
 */
export function resolveGlyphIndex(g: GlyphSet, cp: number): number {
  if (g.charset) {
    const m = charMapFor(g.charset);
    const direct = m.get(cp);
    if (direct !== undefined && renderable(g, direct)) return direct;
    if (cp >= 0x61 && cp <= 0x7a) {
      const ui = m.get(cp - 0x20);
      if (ui !== undefined && renderable(g, ui)) return ui;
    }
    const space = m.get(0x20);
    return space ?? 0;
  }

  const i = cp - g.firstCodepoint;
  if (renderable(g, i)) return i;
  if (cp >= 0x61 && cp <= 0x7a) {
    // 'a'..'z' -> 'A'..'Z'
    const ui = cp - 0x20 - g.firstCodepoint;
    if (renderable(g, ui)) return ui;
  }
  return i >= 0 && i < g.count ? i : 0;
}

/**
 * Draw one glyph at (destX,destY), integer-scaled by `zoom`. When `drawBg` is
 * false, "off" pixels are left untouched (transparent background).
 */
export function blitGlyph(
  fb: Framebuffer,
  glyphs: GlyphSet,
  glyphIndex: number,
  destX: number,
  destY: number,
  zoom: number,
  fg: RGB,
  bg: RGB,
  drawBg: boolean,
): void {
  if (glyphIndex < 0 || glyphIndex >= glyphs.count) return;
  const { cellW, cellH } = glyphs;
  const base = glyphIndex * cellW * cellH;
  for (let gy = 0; gy < cellH; gy++) {
    for (let gx = 0; gx < cellW; gx++) {
      const on = getBit(glyphs.bits, base + gy * cellW + gx);
      if (!on && !drawBg) continue;
      const color = on ? fg : bg;
      for (let sy = 0; sy < zoom; sy++) {
        for (let sx = 0; sx < zoom; sx++) {
          const px = destX + gx * zoom + sx;
          const py = destY + gy * zoom + sy;
          if (px >= 0 && px < fb.w && py >= 0 && py < fb.h) {
            setPixel(fb, px, py, color);
          }
        }
      }
    }
  }
}

/**
 * Draw one glyph copying its original source colors (color-preserving mode).
 * Off (background) pixels are left transparent. Requires `glyphs.rgb`.
 */
export function blitGlyphColor(
  fb: Framebuffer,
  glyphs: GlyphSet,
  glyphIndex: number,
  destX: number,
  destY: number,
  zoom: number,
): void {
  if (!glyphs.rgb || glyphIndex < 0 || glyphIndex >= glyphs.count) return;
  const { cellW, cellH } = glyphs;
  const base = glyphIndex * cellW * cellH;
  for (let gy = 0; gy < cellH; gy++) {
    for (let gx = 0; gx < cellW; gx++) {
      const pixel = base + gy * cellW + gx;
      if (getBit(glyphs.bits, pixel) === 0) continue; // transparent background
      const ci = pixel * 3;
      const color: RGB = [glyphs.rgb[ci], glyphs.rgb[ci + 1], glyphs.rgb[ci + 2]];
      for (let sy = 0; sy < zoom; sy++) {
        for (let sx = 0; sx < zoom; sx++) {
          const px = destX + gx * zoom + sx;
          const py = destY + gy * zoom + sy;
          if (px >= 0 && px < fb.w && py >= 0 && py < fb.h) {
            setPixel(fb, px, py, color);
          }
        }
      }
    }
  }
}

/**
 * Lay out and render `text` into a framebuffer. Honors `\n` and (when wrap is
 * set) wraps at the column boundary. Lowercase letters fall back to uppercase
 * when absent. With `colorMode: "source"` ink pixels keep their original colors;
 * otherwise they are masked to fg/bg. Returns the framebuffer it drew into.
 */
export function renderText(req: RenderRequest, fb?: Framebuffer): Framebuffer {
  const out = fb ?? createFramebuffer(req.canvasW, req.canvasH);
  fill(out, req.bg);

  const cw = req.glyphs.cellW * req.zoom;
  const ch = req.glyphs.cellH * req.zoom;
  const cols = Math.max(1, Math.floor(req.canvasW / cw));
  const useColor = req.colorMode === "source" && !!req.glyphs.rgb;

  let col = 0;
  let row = 0;
  for (const charStr of req.text) {
    if (charStr === "\n") {
      col = 0;
      row++;
      continue;
    }
    if (req.wrap && col >= cols) {
      col = 0;
      row++;
    }
    const cp = charStr.codePointAt(0) ?? 32;
    const gi = resolveGlyphIndex(req.glyphs, cp);
    if (useColor) {
      blitGlyphColor(out, req.glyphs, gi, col * cw, row * ch, req.zoom);
    } else {
      blitGlyph(out, req.glyphs, gi, col * cw, row * ch, req.zoom, req.fg, req.bg, false);
    }
    col++;
  }
  return out;
}

/** Convenience: columns/rows a glyph set yields on a canvas at a zoom level. */
export function gridFor(
  glyphs: { cellW: number; cellH: number },
  canvasW: number,
  canvasH: number,
  zoom: number,
): { cols: number; rows: number } {
  return {
    cols: Math.floor(canvasW / (glyphs.cellW * zoom)),
    rows: Math.floor(canvasH / (glyphs.cellH * zoom)),
  };
}
