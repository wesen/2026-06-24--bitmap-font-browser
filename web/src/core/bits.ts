// Packed 1-bit-per-pixel helpers. A GlyphSet stores all glyphs as one bit
// array; pixel (x,y) of glyph g is bit (g*cellW*cellH + y*cellW + x). This is
// the same byte layout the firmware asset-baker will emit as a C array, so the
// indexing must stay trivial (shift + mask, no division beyond >>3).

export function getBit(bits: Uint8Array, i: number): number {
  return (bits[i >> 3] >> (i & 7)) & 1;
}

export function setBit(bits: Uint8Array, i: number, v: 0 | 1): void {
  const byte = i >> 3;
  const mask = 1 << (i & 7);
  if (v) bits[byte] |= mask;
  else bits[byte] &= ~mask;
}

/** Number of bytes needed to pack `numBits` bits (8 per byte, rounded up). */
export function packedByteLength(numBits: number): number {
  return (numBits + 7) >> 3;
}
