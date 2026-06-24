import type { GlyphSet, RGB } from "./types";
import { setBit, packedByteLength } from "./bits";
import type { Framebuffer } from "./renderer";
import type { ImageDataLike } from "./fontLoader";

// Build a GlyphSet from ASCII art rows ("#"=on, anything else=off). All glyphs
// must share cellW×cellH. Used by unit tests.
export function makeGlyphSet(glyphs: string[][], firstCodepoint = 65): GlyphSet {
  const cellH = glyphs[0].length;
  const cellW = glyphs[0][0].length;
  const count = glyphs.length;
  const bitsPerGlyph = cellW * cellH;
  const bits = new Uint8Array(packedByteLength(count * bitsPerGlyph));
  const has = new Uint8Array(count);
  glyphs.forEach((rows, idx) => {
    const base = idx * bitsPerGlyph;
    let any = false;
    rows.forEach((line, y) => {
      for (let x = 0; x < cellW; x++) {
        if (line[x] === "#") {
          setBit(bits, base + y * cellW + x, 1);
          any = true;
        }
      }
    });
    has[idx] = any ? 1 : 0;
  });
  return { cellW, cellH, firstCodepoint, count, bits, has };
}

/** Read an RGB pixel from a framebuffer. */
export function px(fb: Framebuffer, x: number, y: number): RGB {
  const i = (y * fb.w + x) * 4;
  return [fb.data[i], fb.data[i + 1], fb.data[i + 2]];
}

/** Build an ImageDataLike from ASCII art; "#" => white(255), else black(0). */
export function makeImage(rows: string[]): ImageDataLike {
  const height = rows.length;
  const width = rows[0].length;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = rows[y][x] === "#" ? 255 : 0;
      const i = (y * width + x) * 4;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}
