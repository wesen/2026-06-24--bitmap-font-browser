#!/usr/bin/env python3
"""02-build-manifest.py

Scan assets/fonts/**.png and emit assets/fonts/manifest.json describing each
sheet plus a best-guess slicing config. No third-party deps: PNG width/height/
bit-depth/colour-type are read straight from the IHDR chunk.

Slicing heuristic (documented in the design guide):
  1. If the filename encodes a size like `08X08`, `16x16`, `16x10r`, `20x20big`,
     parse (cellW, cellH) from it.
  2. Else fall back to a square cell that divides the 320px sheet width evenly
     and also divides the height (try common sizes 8,16,32,...).
  3. columns = floor(width / cellW); rows = floor(height / cellH).
  4. firstCodepoint defaults to 0x20 (space), row-major ASCII order.
The heuristic is a *starting point*; the app lets the user override and persist.
"""
import json
import os
import re
import struct
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../../../.."))
FONTS_DIR = os.path.join(ROOT, "assets", "fonts")

COLOR_TYPES = {0: "grayscale", 2: "rgb", 3: "palette", 4: "grayscale+a", 6: "rgba"}

SIZE_RE = re.compile(r"(\d{1,3})\s*[xX]\s*(\d{1,3})")


def png_header(path):
    with open(path, "rb") as fh:
        sig = fh.read(8)
        if sig[:4] != b"\x89PNG":
            return None
        fh.read(4)  # IHDR length
        fh.read(4)  # 'IHDR'
        w, h = struct.unpack(">II", fh.read(8))
        bitdepth = fh.read(1)[0]
        colortype = fh.read(1)[0]
    return w, h, bitdepth, colortype


def guess_cell(name, w, h):
    m = SIZE_RE.search(name)
    if m:
        cw, ch = int(m.group(1)), int(m.group(2))
        if 0 < cw <= w and 0 < ch <= h:
            return cw, ch, "filename"
    # fallback: square cell that divides both dims
    for s in (8, 16, 32, 12, 10, 24, 6, 64):
        if w % s == 0 and h % s == 0:
            return s, s, "divisor"
    return None, None, "unknown"


def main():
    entries = []
    for dirpath, _dirs, files in os.walk(FONTS_DIR):
        for fn in sorted(files):
            if not fn.lower().endswith(".png"):
                continue
            full = os.path.join(dirpath, fn)
            rel = os.path.relpath(full, FONTS_DIR)
            hdr = png_header(full)
            if not hdr:
                continue
            w, h, bd, ct = hdr
            cw, ch, src = guess_cell(fn, w, h)
            cols = (w // cw) if cw else None
            rows = (h // ch) if ch else None
            entries.append({
                "path": rel.replace(os.sep, "/"),
                "name": os.path.splitext(fn)[0],
                "pack": "font-pack" if "font-pack" in rel else "root",
                "width": w, "height": h,
                "bitDepth": bd, "colorType": COLOR_TYPES.get(ct, str(ct)),
                "cellW": cw, "cellH": ch, "cellSource": src,
                "columns": cols, "rows": rows,
                "glyphCount": (cols * rows) if (cols and rows) else None,
                "firstCodepoint": 32,
            })
    entries.sort(key=lambda e: e["path"])
    manifest = {
        "source": "https://github.com/ianhan/BitmapFonts",
        "count": len(entries),
        "fonts": entries,
    }
    out = os.path.join(FONTS_DIR, "manifest.json")
    with open(out, "w") as fh:
        json.dump(manifest, fh, indent=1)

    # stats to stderr
    by_src = {}
    widths = {}
    for e in entries:
        by_src[e["cellSource"]] = by_src.get(e["cellSource"], 0) + 1
        widths[e["width"]] = widths.get(e["width"], 0) + 1
    print(f"wrote {out} with {len(entries)} fonts", file=sys.stderr)
    print(f"cell source breakdown: {by_src}", file=sys.stderr)
    print(f"sheet widths: {dict(sorted(widths.items()))}", file=sys.stderr)


if __name__ == "__main__":
    main()
