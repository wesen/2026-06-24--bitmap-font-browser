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
 * Lay out and render `text` into a framebuffer. Honors `\n` and (when wrap is
 * set) wraps at the column boundary. Returns the framebuffer it drew into.
 */
export function renderText(req: RenderRequest, fb?: Framebuffer): Framebuffer {
  const out = fb ?? createFramebuffer(req.canvasW, req.canvasH);
  fill(out, req.bg);

  const cw = req.glyphs.cellW * req.zoom;
  const ch = req.glyphs.cellH * req.zoom;
  const cols = Math.max(1, Math.floor(req.canvasW / cw));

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
    const gi = codepointToIndex(req.glyphs, cp);
    blitGlyph(out, req.glyphs, gi, col * cw, row * ch, req.zoom, req.fg, req.bg, false);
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
