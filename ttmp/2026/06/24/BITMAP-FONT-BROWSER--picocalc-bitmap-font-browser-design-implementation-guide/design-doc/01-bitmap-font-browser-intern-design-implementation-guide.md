---
Title: Bitmap Font Browser — Intern Design & Implementation Guide
Ticket: BITMAP-FONT-BROWSER
Status: active
Topics:
    - bitmap-fonts
    - picocalc
    - frontend
    - rendering
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles:
    - Path: AGENTS.md
      Note: Workflow conventions referenced by the guide
    - Path: assets/fonts/manifest.json
      Note: Generated font catalog the guide is built on (dims + heuristic slicing)
    - Path: ttmp/2026/06/24/BITMAP-FONT-BROWSER--picocalc-bitmap-font-browser-design-implementation-guide/scripts/02-build-manifest.py
      Note: Source of the slicing heuristic documented in §9.2
ExternalSources:
    - https://github.com/ianhan/BitmapFonts
    - https://www.clockworkpi.com/picocalc
Summary: End-to-end, intern-grade design & implementation guide for a Go+React+Vite+Redux web app that previews PicoCalc bitmap fonts with a pixel-perfect, firmware-portable blit.
LastUpdated: 0001-01-01T00:00:00Z
WhatFor: Onboard a new engineer to design and build the Bitmap Font Browser.
WhenToUse: Read in full before implementing any part of the app.
---


# Bitmap Font Browser — Intern Design & Implementation Guide

> Audience: a new intern who has never seen this project. Read top-to-bottom
> once, then use it as a reference. Every major claim points at a real file,
> a real API, or real measured data from the font collection.

---

## 1. Executive Summary

We are building a small web application — the **Bitmap Font Browser** — that lets
us *try out* pixel/bitmap fonts the way they will actually look on a **PicoCalc**,
a handheld computer with a fixed **320×320 pixel** display. We are writing a
text-oriented operating system for that device, and we need a fast, tactile way
to answer questions like: *"How does this font feel as a terminal? How many
columns and rows do I get? Is it readable at 1× on green phosphor?"*

The app does three things:

1. **Renders bitmap fonts pixel-perfectly** onto a configurable canvas (default
   320×320, with a dropdown of other sizes), using a **blit algorithm we will
   later port to C firmware**. What you see in the browser is, by construction,
   what the firmware will draw.
2. **Lets you type live text and pick presets** (boot logs, menus, code, prose)
   so you can feel the font in realistic OS screens.
3. **Slices glyphs out of inconsistent PNG sprite sheets** using start
   heuristics, then lets you **edit and save** the slicing per-sheet, because the
   817 fonts in our collection do not share a single layout.

The stack is **Go (static file + JSON API server) + React + Vite + Redux**, built
modularly so we can add comparison views, a character map, theming, and export
later without rewrites.

**Why this matters beyond a toy:** the rendering core is the reference
implementation for the firmware text driver. Getting the blit, the glyph model,
and the slicing config right here means we can copy the algorithm — not just the
look — onto the device.

---

## 2. The Target Device & The Problem

### 2.1 The PicoCalc

The PicoCalc (ClockworkPi) is a clamshell handheld with a Raspberry Pi Pico–class
MCU and a **320×320 IPS LCD**. Our OS is **text-oriented**: the screen is a grid
of character cells, like a classic terminal. The number of usable columns and
rows is therefore a direct function of the font's cell size:

```
columns = floor(screen_width  / cellW)
rows    = floor(screen_height / cellH)

320×320 with an 8×8  font → 40 × 40 cells
320×320 with a 16×16 font → 20 × 20 cells
320×320 with a 6×8   font → 53 × 40 cells
320×320 with an 8×16 font → 40 × 20 cells
```

That trade-off — **legibility vs. information density** — is the single most
important thing the tool helps us feel. So the UI must always show, next to each
font, its **cell dimensions** and the **resulting grid** on the current canvas.

### 2.2 The problem statement

> Given a large, messy collection of bitmap font sprite sheets, let me preview any
> of them on a 320×320 (or other) canvas, type text and load presets, see the
> exact cell size and grid, and trust that the rendering matches what the
> firmware will produce — and let me fix the inevitable cases where a sheet
> doesn't auto-slice correctly.

### 2.3 Scope

**In scope (v1):** font list with cell-size labels; canvas with size dropdown
(default 320×320); live text input; preset sample texts; pixel-perfect rendering
with integer zoom and fg/bg colors; per-sheet slicing config with heuristics +
manual override + persistence.

**Designed-for-but-later:** multi-font side-by-side comparison; character-map /
glyph inspector; theme presets (amber/green/mono); export (PNG / C header);
pointing the tool at the user's *own* fonts; eventually ingesting the *entire*
collection with curation.

**Out of scope:** editing glyph pixels; vector/TTF fonts; server-side rendering.

---

## 3. Glossary

- **Sheet / sprite sheet** — one PNG file containing many glyphs laid out in a
  grid. Our assets are sheets.
- **Glyph** — the bitmap for a single character.
- **Cell** — the fixed-size rectangle (`cellW×cellH`) in the sheet grid that holds
  one glyph. Cells are uniform within a sheet.
- **Slicing config** — the parameters that turn a sheet into an indexed set of
  glyphs: cell size, offsets, gaps, columns, first codepoint, threshold.
- **Blit** (BLock Image Transfer) — copying a glyph's pixels into the output
  framebuffer at a position, scaled, recolored. The core rendering primitive.
- **Framebuffer** — a flat array of pixels representing the screen. On the device
  it's real memory; in the browser it's a canvas `ImageData` buffer.
- **Codepoint** — the numeric character value (ASCII here: `'A'` = 65 = `0x41`).
- **Monospace** — every glyph occupies the same cell width. All our fonts are
  monospace by construction (grid cells).

---

## 4. Anatomy of a Font Sheet (with real, measured data)

Everything below was measured from the actual collection (see
`assets/fonts/manifest.json`, generated by `scripts/02-build-manifest.py`).

### 4.1 What a sheet looks like

A sheet is a grid of equal cells, filled **row-major** with glyphs in **ASCII
order starting at `0x20` (space)**. Unsupported characters are left **blank**.

```
16X16-F1.png  →  320 × 48 px,  cell 16×16  →  20 cols × 3 rows = 60 glyphs

         col0   col1   col2   col3  ...        col19
        +------+------+------+------+   ...   +------+
 row0   | 0x20 | 0x21 | 0x22 | 0x23 |   ...   | 0x33 |   space ! " # ... 3
        | (sp) |  !   |  "   |  #   |         |  3   |
        +------+------+------+------+   ...   +------+
 row1   | 0x34 | ...                                 |   4 5 6 7 8 9 : ; ...
        +------+------+------+------+   ...   +------+
 row2   | 0x48 | ...                                 |   H I J K ...
        +------+------+------+------+   ...   +------+

codepoint(col, row) = firstCodepoint + row*columns + col     // = 0x20 + ...
```

I verified this ordering by thresholding `16X16-F1` to ASCII: cell 0 is blank
(space), cell 3 is a clean `#`, cells for `$ % &` are blank (font omits them),
and recognizable letters begin in the `@`/`A` region. This is the canonical
"BIOS/codepage" layout.

### 4.2 The collection is *not* uniform — this drives the whole design

| Property        | What we measured across 817 sheets                              |
|-----------------|-----------------------------------------------------------------|
| Count           | 487 in `fonts/` + 330 in `fonts/font-pack/` = **817**           |
| Width           | **701 are exactly 320px**; the rest range up to ~6000px         |
| Bit depth       | mixed **1-bit, 4-bit, 8-bit**                                   |
| Colour type     | **grayscale** or **palette** (no alpha in samples)              |
| Cell size       | filename-encoded for 70, divisor-inferred for 628, **unknown for 119** |
| Example glyphs  | 8×8 sheet (320×16) = 80 glyphs; 16×16 (320×48) = 60; 32×32 (320×192) = 60 |

Concrete examples from the manifest:

```json
{ "name":"08X08-F1", "width":320, "height":16,  "bitDepth":4, "colorType":"palette",
  "cellW":8,  "cellH":8,  "columns":40, "rows":2, "glyphCount":80, "cellSource":"filename" }
{ "name":"16x10r",   "width":320, "height":20,  "cellW":16, "cellH":10, "cellSource":"filename" }
{ "name":"20x20big", "width":320, "height":200, "bitDepth":1, "colorType":"grayscale",
  "cellW":20, "cellH":20, "columns":16, "rows":10, "glyphCount":160, "cellSource":"filename" }
```

**Takeaways that shape the architecture:**

- We cannot hardcode one layout. **Per-sheet slicing config is mandatory**, with a
  good first guess (heuristic) and a manual override (~15% of sheets need it).
- Sheets are grayscale/palette: a glyph pixel is "on" or "off" after a
  **threshold**. We binarize, then recolor with the user's fg/bg. This mirrors
  the firmware, which stores 1-bit glyphs.
- The font's intrinsic cell size ≠ the canvas. We may render an 8×8 font at 2× on
  a 320×320 canvas. **Integer scaling only** keeps pixels crisp.

### 4.3 The manifest

`assets/fonts/manifest.json` is the catalog the frontend loads at startup:

```jsonc
{
  "source": "https://github.com/ianhan/BitmapFonts",
  "count": 817,
  "fonts": [
    {
      "path": "16X16-F1.png",   // relative to assets/fonts/
      "name": "16X16-F1",
      "pack": "root",            // or "font-pack"
      "width": 320, "height": 48,
      "bitDepth": 8, "colorType": "grayscale",
      "cellW": 16, "cellH": 16,  // heuristic guess (may be null/unknown)
      "cellSource": "filename",  // "filename" | "divisor" | "unknown"
      "columns": 20, "rows": 3, "glyphCount": 60,
      "firstCodepoint": 32
    }
    // ... 816 more
  ]
}
```

---

## 5. System Architecture

```
                          BROWSER (Vite dev / built SPA)
   ┌─────────────────────────────────────────────────────────────────────┐
   │  React UI                                                            │
   │  ┌───────────────┐  ┌──────────────┐  ┌───────────────────────────┐ │
   │  │ FontList       │  │ Controls     │  │ PreviewCanvas             │ │
   │  │ (name + cell   │  │ size dropdown│  │  <canvas>  pixel-perfect  │ │
   │  │  dims badge)   │  │ text/presets │  │  framebuffer blit         │ │
   │  └──────┬─────────┘  │ colors/zoom  │  └──────────▲────────────────┘ │
   │         │            │ slicer editor│             │                  │
   │         │            └──────┬───────┘             │                  │
   │         ▼                   ▼                      │                  │
   │  ┌───────────────────────────────────────────────┴────────────────┐ │
   │  │ Redux store: fonts / slicing / canvas / text / theme           │ │
   │  └───────────────┬───────────────────────────────────┬───────────┘ │
   │                  │                                   │              │
   │        ┌─────────▼─────────┐               ┌─────────▼──────────┐   │
   │        │ fontLoader        │               │ renderer (core)    │   │
   │        │ load PNG→ImageData│──glyph atlas──▶│ blit(): firmware-  │   │
   │        │ slice→GlyphSet    │               │ portable algorithm │   │
   │        └─────────▲─────────┘               └────────────────────┘   │
   └──────────────────┼──────────────────────────────────────────────────┘
                      │ HTTP (fetch)
   ┌──────────────────┴──────────────────────────────────────────────────┐
   │  Go server (net/http *ServeMux, std lib only)                        │
   │   GET /                      → SPA (embedded build, go:embed)        │
   │   GET /assets/fonts/*.png    → font sheets (static)                  │
   │   GET /api/fonts             → manifest.json                         │
   │   GET /api/slicing  (later)  → server-persisted overrides (optional) │
   └──────────────────────────────────────────────────────────────────────┘
```

Key idea: **the Go server is thin** (serve files + the manifest). All the
interesting logic — slicing and the blit — lives in plain, portable JavaScript
modules (`fontLoader`, `renderer`) that the React UI drives via Redux. Those two
modules are deliberately framework-free so the **renderer can be transliterated
to C** and the **fontLoader logic doubles as the firmware's asset-baking step**.

---

## 6. Tech Stack & Rationale

- **Go + `net/http` `*ServeMux` (std lib only)** — single static binary, trivial
  to run, embeds the SPA via `go:embed`. No third-party HTTP frameworks
  (no chi/gin/echo) per repo convention (`AGENTS.md`).
- **React** — component model fits the panel layout (list / controls / preview).
- **Vite** — fast dev server + HMR; simple production build that Go embeds.
- **Redux (Redux Toolkit)** — the app is a small state machine (selected font,
  slicing edits, canvas size, text, theme). A single observable store makes the
  preview a pure function of state, which is exactly what we want for a
  deterministic, "firmware-like" renderer.
- **Plain TS modules for `fontLoader` + `renderer`** — no framework imports, so
  they are unit-testable and portable.

> Decision records for these choices are in §15.

---

## 7. Repository Layout (target)

```
.
├── AGENTS.md                      # working conventions (docmgr/diary/commit/remarkable)
├── assets/
│   └── fonts/                     # 817 PNG sheets (downloaded; script 01)
│       ├── *.png
│       ├── font-pack/*.png
│       └── manifest.json          # generated catalog (script 02)
├── cmd/
│   └── server/
│       └── main.go                # net/http server; go:embed the SPA
├── internal/
│   └── manifest/                  # (optional) Go types mirroring manifest.json
├── web/                           # Vite + React + Redux app
│   ├── index.html
│   ├── vite.config.ts
│   ├── package.json
│   └── src/
│       ├── main.tsx               # React root + <Provider store>
│       ├── App.tsx                # 3-pane layout
│       ├── store/
│       │   ├── index.ts           # configureStore
│       │   ├── fontsSlice.ts      # manifest + selected font
│       │   ├── slicingSlice.ts    # per-sheet config + overrides (persisted)
│       │   ├── canvasSlice.ts     # size preset, zoom
│       │   ├── textSlice.ts       # live text + presets
│       │   └── themeSlice.ts      # fg/bg colors
│       ├── core/                  # FRAMEWORK-FREE, portable
│       │   ├── types.ts           # SlicingConfig, GlyphSet, RenderRequest
│       │   ├── fontLoader.ts      # PNG → ImageData → GlyphSet (slice)
│       │   ├── heuristics.ts      # guess slicing from sheet + filename
│       │   └── renderer.ts        # blit() — the firmware-portable core
│       ├── components/
│       │   ├── FontList.tsx
│       │   ├── Controls.tsx
│       │   ├── SlicerEditor.tsx
│       │   └── PreviewCanvas.tsx
│       └── data/
│           └── presets.ts         # sample texts
└── ttmp/...                       # docmgr ticket (this guide + diary + scripts)
```

---

## 8. Data Model (the contracts everything shares)

These types are the backbone. Defined once in `web/src/core/types.ts`; the Go
side mirrors the manifest subset.

```ts
// A sheet's catalog entry (from manifest.json).
interface FontDescriptor {
  path: string;            // "16X16-F1.png", relative to /assets/fonts/
  name: string;            // "16X16-F1"
  pack: "root" | "font-pack";
  width: number; height: number;
  bitDepth: number; colorType: string;
  cellW: number | null; cellH: number | null;  // heuristic guess
  cellSource: "filename" | "divisor" | "unknown";
  columns: number | null; rows: number | null;
  glyphCount: number | null;
  firstCodepoint: number;  // default 32
}

// How to cut a sheet into glyphs. Editable + persisted per font.
interface SlicingConfig {
  cellW: number; cellH: number;     // glyph cell size in source pixels
  offsetX: number; offsetY: number; // top-left of the first cell
  gapX: number; gapY: number;       // spacing between cells (usually 0)
  columns: number;                  // cells per row (0/auto = floor(width/cellW))
  firstCodepoint: number;           // usually 32 (space)
  threshold: number;                // 0..255; pixel "on" if luminance >= threshold
  invert: boolean;                  // some sheets are white-on-black vs black-on-white
}

// Result of slicing: an indexed, binarized glyph atlas. Portable representation.
interface GlyphSet {
  cellW: number; cellH: number;
  firstCodepoint: number;
  count: number;
  // 1 bit per pixel, row-major within a glyph, glyphs concatenated.
  // bit = bits[(glyphIndex*cellW*cellH) + (y*cellW + x)]
  bits: Uint8Array;        // packed: 8 pixels/byte
  has: Uint8Array;         // 1 if glyph index is non-blank (renderable)
}

// What the renderer needs to draw one frame.
interface RenderRequest {
  glyphs: GlyphSet;
  text: string;
  canvasW: number; canvasH: number; // e.g. 320×320
  zoom: number;                     // integer >= 1
  fg: [number, number, number];     // RGB
  bg: [number, number, number];
  wrap: boolean;                    // wrap at column boundary
}
```

**Go mirror (manifest subset)** in `internal/manifest/manifest.go`:

```go
type FontDescriptor struct {
    Path       string `json:"path"`
    Name       string `json:"name"`
    Pack       string `json:"pack"`
    Width      int    `json:"width"`
    Height     int    `json:"height"`
    CellW      *int   `json:"cellW"`
    CellH      *int   `json:"cellH"`
    CellSource string `json:"cellSource"`
    Columns    *int   `json:"columns"`
    Rows       *int   `json:"rows"`
    GlyphCount *int   `json:"glyphCount"`
    FirstCP    int    `json:"firstCodepoint"`
}

type Manifest struct {
    Source string           `json:"source"`
    Count  int              `json:"count"`
    Fonts  []FontDescriptor `json:"fonts"`
}
```

---

## 9. The Slicer: heuristics, editing, persistence

### 9.1 Why it exists

~15% of sheets (119/817) won't auto-resolve a cell size, and some that do still
need offset/threshold/invert tweaks. The slicer turns "this sheet looks wrong"
into a 30-second fix the user can save.

### 9.2 Start heuristic (matches `scripts/02-build-manifest.py`)

```text
guessSlicing(descriptor):
    # 1) filename token like "16x10", "08X08", "20x20big"
    if NNxNN found in name and 0 < cw <= width and 0 < ch <= height:
        cellW, cellH = cw, ch ; source = "filename"
    else:
        # 2) largest square that divides BOTH dims (prefer 8,16,32,...)
        for s in [8,16,32,12,10,24,6,64]:
            if width % s == 0 and height % s == 0:
                cellW = cellH = s ; source = "divisor" ; break
        else:
            cellW = cellH = null ; source = "unknown"   # needs user input

    return {
        cellW, cellH,
        offsetX:0, offsetY:0, gapX:0, gapY:0,
        columns: cellW ? floor(width / cellW) : 0,
        firstCodepoint: 32,
        threshold: 128,
        invert: false,
    }
```

### 9.3 The editor UX (`SlicerEditor.tsx`)

- Shows the raw sheet with a **grid overlay** drawn from the current config.
- Live numeric inputs for `cellW, cellH, offsetX, offsetY, gapX, gapY, columns,
  firstCodepoint, threshold`, plus an `invert` toggle.
- As the user drags numbers, the overlay and the preview update immediately
  (pure function of state → re-slice → re-render).
- A **"snap" helper**: auto-detect cell size by finding the most common row/column
  gutter spacing (advanced; v1 can ship with just manual + heuristic).

### 9.4 Persistence

- Overrides are keyed by font `name` and stored in **`localStorage`** under
  `bfb.slicing.<name>`. The `slicingSlice` hydrates from there on load and writes
  through on every change.
- Optional later: a Go endpoint `PUT /api/slicing/{name}` to persist overrides
  server-side (so they're shareable / committable). Designed for, not in v1.

---

## 10. The Pixel-Perfect Blit (the firmware-portable core)

This is the heart of the project. It must be **deterministic, integer-only, and
allocation-light**, because we will port it to C for the PicoCalc text driver.

### 10.1 The framebuffer model

A framebuffer is a flat pixel array, row-major, `canvasW*canvasH` pixels. In the
browser it's a `Uint8ClampedArray` of RGBA (4 bytes/pixel) backing a canvas
`ImageData`. On the device it'll be the LCD buffer (e.g. RGB565). The algorithm
is identical; only `setPixel` changes.

```
ImageData buffer (browser):  index = (y*canvasW + x) * 4
   data[index+0]=R  data[index+1]=G  data[index+2]=B  data[index+3]=255
```

### 10.2 Drawing one glyph (`blitGlyph`)

```text
blitGlyph(fb, glyphs, glyphIndex, destX, destY, zoom, fg, bg, drawBg):
    if glyphIndex < 0 or glyphIndex >= glyphs.count: return
    base = glyphIndex * glyphs.cellW * glyphs.cellH
    for gy in 0 .. glyphs.cellH-1:
        for gx in 0 .. glyphs.cellW-1:
            on = getBit(glyphs.bits, base + gy*glyphs.cellW + gx)
            color = on ? fg : bg
            if not on and not drawBg: continue          # transparent background
            # integer nearest-neighbor upscale by `zoom`
            for sy in 0 .. zoom-1:
                for sx in 0 .. zoom-1:
                    px = destX + gx*zoom + sx
                    py = destY + gy*zoom + sy
                    if 0 <= px < fb.w and 0 <= py < fb.h:
                        setPixel(fb, px, py, color)       # the only platform-specific call
```

No floating point, no anti-aliasing, no blending — that is *exactly* what makes
it pixel-perfect and portable. The `zoom` loop is the integer scaler.

### 10.3 Laying out text (`renderText`)

```text
renderText(req):
    fb = framebuffer(req.canvasW, req.canvasH); fill(fb, req.bg)
    cw = req.glyphs.cellW * req.zoom
    ch = req.glyphs.cellH * req.zoom
    cols = floor(req.canvasW / cw)
    col = 0; row = 0
    for ch_ in req.text:
        if ch_ == '\n': col=0; row++; continue
        if req.wrap and col >= cols: col=0; row++
        gIndex = codepointToIndex(req.glyphs, ord(ch_))   # ord - firstCodepoint
        blitGlyph(fb, req.glyphs, gIndex,
                  col*cw, row*ch, req.zoom, req.fg, req.bg, drawBg=false)
        col++
    return fb

codepointToIndex(glyphs, cp):
    i = cp - glyphs.firstCodepoint
    return (0 <= i < glyphs.count) ? i : SPACE_INDEX  # fallback to blank
```

### 10.4 Browser glue (`PreviewCanvas.tsx`)

```text
useEffect on [glyphs, text, canvasSize, zoom, fg, bg]:
    const img = ctx.createImageData(canvasW, canvasH)
    const fb  = { w:canvasW, h:canvasH, data: img.data }
    renderText({ glyphs, text, canvasW, canvasH, zoom, fg, bg, wrap:true })
    ctx.putImageData(img, 0, 0)
    // canvas CSS: image-rendering: pixelated;  (no browser smoothing)
```

> **Critical pixel-perfect rule:** never let the browser scale the canvas with
> interpolation. Set the canvas `width/height` attributes to the real pixel
> dimensions and use `image-rendering: pixelated` for any CSS upscale. All scaling
> happens inside `blitGlyph` via integer `zoom`.

### 10.5 Slicing a sheet into a `GlyphSet` (`fontLoader.ts`)

```text
loadGlyphSet(image, cfg):     # image = decoded ImageData of the PNG sheet
    cols = cfg.columns or floor(image.w / cfg.cellW)
    capacity = cols * floor(image.h / cfg.cellH)
    bits = packedBitArray(capacity * cfg.cellW * cfg.cellH)
    has  = new Uint8Array(capacity)
    bg   = backgroundColor(image)      # most common opaque color = background
    for idx in 0 .. capacity-1:
        cx = idx % cols ; cy = floor(idx / cols)
        ox = cfg.offsetX + cx*(cfg.cellW + cfg.gapX)
        oy = cfg.offsetY + cy*(cfg.cellH + cfg.gapY)
        any = false
        for y in 0..cfg.cellH-1: for x in 0..cfg.cellW-1:
            dist = maxChannelDistance(image, ox+x, oy+y, bg)   # |px - bg|, per channel, max
            on   = (dist >= cfg.threshold) XOR cfg.invert
            if on: setBit(bits, idx*..., 1); any = true
        has[idx] = any ? 1 : 0
    return { cellW:cfg.cellW, cellH:cfg.cellH, firstCodepoint:cfg.firstCodepoint,
             count:capacity, bits, has }
```

> **Why distance-from-background, not a luminance threshold?** Ink can be a
> saturated, *low-luminance* color. In the real collection, `08X08-F1` draws its
> glyphs in pure red `(240,0,0)`, whose luma is only ~72 — a `lum >= 128`
> threshold would discard the entire font and render blank. Detecting the
> background as the most common color and marking any pixel that differs from it
> by `>= threshold` handles white-on-black, black-on-white, and colored ink
> uniformly. (Found during Phase 4 visual verification; see the diary.)

This `GlyphSet` (packed 1-bit) is also the natural **on-device font format** — the
firmware asset-baker can emit exactly this byte layout as a C array.

---

## 11. Frontend Architecture (React + Redux)

### 11.1 Component tree

```
<App>
 ├─ <FontList>        // left: searchable list; each row shows name + "16×16" badge
 │                    //       and "20×20 grid @1×" for the current canvas
 ├─ <Controls>        // top-right: canvas size dropdown, zoom, fg/bg, preset picker
 │   └─ <SlicerEditor> (collapsible) // cell size/offset/threshold/invert + grid overlay
 └─ <PreviewCanvas>   // center: the 320×320 (×zoom) canvas, pixel-perfect
```

### 11.2 Redux store shape

```ts
interface RootState {
  fonts:   { manifest: FontDescriptor[]; selected: string | null; query: string };
  slicing: { byName: Record<string, SlicingConfig> };  // persisted to localStorage
  canvas:  { sizeId: "320" | "240" | "128" | "custom"; w: number; h: number; zoom: number };
  text:    { value: string; presetId: string };
  theme:   { fg: [number,number,number]; bg: [number,number,number] };
}
```

### 11.3 Data flow (one-way, deterministic)

```
 user action ──dispatch──▶ slice reducer ──▶ store update
        │                                        │
        │                                selector recompute
        ▼                                        ▼
  (e.g. drag cellW)                      PreviewCanvas useEffect
                                                 │
                            getEffectiveSlicing(font) ─▶ loadGlyphSet ─▶ renderText ─▶ putImageData
```

- **Selectors** (memoized) derive: the effective `SlicingConfig` (override ?? from
  manifest ?? heuristic), the `GlyphSet` (re-sliced only when sheet or config
  changes), and the grid dimensions label.
- Because the preview is a pure function of `(GlyphSet, text, canvas, theme)`,
  rendering is reproducible and easy to test.

### 11.4 The "dimensions" UX (what the user asked for first)

- **Canvas size dropdown** defaults to **320×320**; options include other device
  sizes and a custom W×H. Lives in `canvasSlice`.
- Every `FontList` row shows the **font cell size** ("16×16") and the **derived
  grid** for the current canvas+zoom ("20×20 @1×, 10×10 @2×"). This is the
  immediate, at-a-glance "dimensions" feedback.

### 11.5 Presets (`data/presets.ts`)

Seed presets to feel real OS screens (extensible later):

```ts
export const PRESETS = [
  { id: "pangram", label: "Pangram", text: "The quick brown fox jumps over 13 lazy dogs." },
  { id: "ascii",   label: "ASCII map", text: /* full 0x20..0x7E table */ },
  { id: "boot",    label: "Boot log", text: "PICO-OS 0.1\n[ ok ] mount /\n[ ok ] tty0\n> _" },
  { id: "menu",    label: "Menu UI",  text: "┌─ MAIN ─┐\n│ Files  │\n│ Term   │\n│ Setup  │\n└────────┘" },
  { id: "code",    label: "Code",     text: "for i in 0..n {\n  sum += a[i];\n}" },
];
```

(Box-drawing glyphs will only render if the selected font defines them — itself a
useful thing to discover.)

---

## 12. Backend (Go) API Reference

Thin std-lib server. All handlers on a single `*http.ServeMux` (Go 1.22 pattern
syntax). No third-party router.

| Method & Path             | Purpose                                  | Response                    |
|---------------------------|------------------------------------------|-----------------------------|
| `GET /`                   | Serve the SPA (embedded build)           | `text/html`                 |
| `GET /assets/fonts/{f}`   | Serve a font sheet PNG                    | `image/png`                 |
| `GET /api/fonts`          | Return the manifest                      | `application/json` Manifest |
| `PUT /api/slicing/{name}` | *(later)* persist a slicing override     | `204`                       |

```go
func main() {
    mux := http.NewServeMux()
    mux.Handle("GET /assets/fonts/", http.StripPrefix("/assets/fonts/",
        http.FileServer(http.Dir("assets/fonts"))))
    mux.HandleFunc("GET /api/fonts", serveManifest)        // reads assets/fonts/manifest.json
    mux.Handle("GET /", spaHandler(embeddedSPA))           // go:embed web/dist
    log.Fatal(http.ListenAndServe(":8080", mux))
}
```

Production: `go generate` builds the Vite app into `web/dist`, `//go:embed web/dist`
bundles it, `go build` yields a single binary. Dev: run Vite (`:5173`) with a
proxy to the Go API, or just run Go and point Vite's dev proxy at `:8080`.

---

## 13. Phased Implementation Plan (file-level)

1. **Asset pipeline (DONE).** `scripts/01-download-fonts.sh`,
   `scripts/02-build-manifest.py` → `assets/fonts/` + `manifest.json`.
2. **Go server skeleton (DONE).** `cmd/server/main.go`: serve `/assets/fonts/*`,
   `/api/fonts`. Verified `curl /api/fonts | jq .count` == 817.
3. **Vite + React + Redux scaffold (DONE).** `web/` with `store/` slices and
   `App.tsx` 3-pane layout; loads manifest into `fontsSlice`.
4. **Core (portable) modules (DONE).** `core/{types,heuristics,fontLoader,renderer}.ts`
   + 26 Vitest tests (incl. a real-sheet integration test).
5. **PreviewCanvas (DONE).** selected font → load PNG → `loadGlyphSet` → `renderText`
   → `putImageData`; default 320×320, `image-rendering: pixelated`.
6. **Controls + presets (DONE).** Canvas size dropdown, zoom, fg/bg, preset
   picker, live text.
7. **FontList with dimension badges (DONE).** Name + cell size + derived grid;
   search/filter.
8. **SlicerEditor + persistence (DONE).** Live grid overlay, numeric controls,
   `localStorage` override hydration/write-through.
9. **Polish & later features (BACKLOG).** Comparison view, char map, export
   (PNG / C header), list virtualization.

Each numbered step is a commit (or a few), with a diary entry and a
`docmgr changelog update` referencing the commit hash. Steps 1–8 are implemented;
see the diary for the chronological record and the `08X08-F1` colored-ink fix.

> **Offline renderer.** `web/tools/render-sample.mts` (run via
> `make render-sample`) renders text in any sheet to a PNG using the *exact*
> portable core. It's the headless verification path (the sandboxed browser
> can't run) and the seed of the firmware preview. Sample outputs live in the
> ticket's `various/` directory.

---

## 14. Testing & Validation Strategy

- **Renderer unit tests** (Vitest): build a 3×3 synthetic `GlyphSet` (e.g. an "L"
  shape), assert exact pixel coordinates set in the framebuffer at `zoom=1` and
  `zoom=2`; assert clipping at canvas edges; assert `drawBg=false` leaves
  background untouched.
- **Slicer tests**: feed a known sheet (`16X16-F1`) + heuristic config, assert
  `count`, `has['#']==1`, `has['$']==0` (font omits `$`).
- **Heuristic tests**: assert `guessSlicing` returns 16×16/filename for `16X16-F1`,
  and `unknown` for a named sheet with no size token.
- **Manifest invariant** (Go test): `count == 817`; every entry has positive
  `width/height`; `16X16-F1` resolves 16/filename.
- **Real-sheet integration** (DONE): `fontLoader.integration.test.ts` decodes
  `16X16-F1` via ImageMagick and asserts 60 glyphs, `has[' ']==0`, `has['#']==1`,
  `has['$']==0`, and that "ABC" renders >0 foreground pixels.
- **Colored-ink regression** (DONE): red `(240,0,0)` on black is detected as ink
  despite luma < 128 (the `08X08-F1` bug).
- **Visual verification** (DONE, offline): `make render-sample` renders fonts to
  PNGs via the real core (browser blocked in the sandbox); eyeballed against the
  research ASCII dumps. Current suite: **29 Vitest + Go tests**, all green.
- **Cross-check vs firmware (future)**: golden-image the JS renderer output and
  the C port for the same `GlyphSet` + text; bytes must match after format
  conversion.

---

## 15. Decision Records

**ADR-1: Pixel-perfect integer blit, no AA.**
*Context:* output must equal the device. *Options:* (a) CSS/`font-face` rendering;
(b) canvas `drawImage` with smoothing; (c) manual integer blit. *Decision:* (c).
*Rationale:* only a manual integer blit is bit-identical to a firmware text driver
and free of browser font/AA variance. *Consequences:* we write our own scaler;
gain portability + determinism. *Status:* accepted.

**ADR-2: Per-sheet editable + persisted slicing config.**
*Context:* 817 non-uniform sheets, ~15% unresolved. *Options:* (a) hardcode
layouts; (b) heuristic-only; (c) heuristic + manual override + persistence.
*Decision:* (c). *Rationale:* heuristic covers ~85%, manual handles the tail,
persistence makes fixes stick. *Status:* accepted.

**ADR-3: Framework-free `core/` (renderer + loader).**
*Context:* renderer must port to C. *Decision:* keep `core/` free of React/Redux
imports; UI calls it via selectors. *Consequences:* clean unit tests; the blit is
a transliteration target. *Status:* accepted.

**ADR-4: Go std-lib `net/http` only; embed SPA.**
*Context:* simple deploy. *Decision:* `*ServeMux` + `go:embed`, no chi/gin/echo.
*Rationale:* single binary, repo convention, minimal surface. *Status:* accepted.

**ADR-5: 1-bit packed `GlyphSet` as the glyph representation.**
*Context:* sheets are grayscale/palette; device stores 1-bit. *Decision:* binarize
on load into packed bits. *Rationale:* matches firmware memory; threshold/invert
absorb sheet variance. *Consequences:* loses anti-aliased source nuance (intended).
*Status:* accepted.

---

## 16. Firmware Portability Notes

The renderer is written so a C port is mechanical:

- `GlyphSet.bits` (packed 1-bit, row-major) is already a valid C `const uint8_t[]`.
  The asset-baker can emit each chosen font as a header.
- `blitGlyph` uses only integer arithmetic and a single `setPixel`. On-device,
  `setPixel` writes RGB565 to the LCD buffer instead of RGBA to `ImageData`.
- No dynamic allocation inside the hot loop; buffers are sized once.
- `codepointToIndex` and the text layout loop are pure integer logic.
- Keep the JS and C versions in lock-step via golden tests (§14).

---

## 16b. Per-Font Settings at Scale: Detection + Vision Verification

Determining correct slicing/charset for 817 fonts by hand is infeasible, and both
naive automation paths have known limits (below). The shipped pipeline triages:

```
manifest cell hypothesis (filename/divisor — reliable ~85%)
        │
        ├─ render @all (RAW cell blit) ──┐
        │                                ▼
   original sheet ───────────►  stack [source | our render]
                                         │
                                  vision COMPARE/CLASSIFY  (pinocchio --images)
                                         │  {match, layout, uppercaseOnly, confidence, ...}
                                         ▼
                     match & ascii-from-space & conf≥0.7 ? ── verified
                                         else ────────────── needs-review (triage in SlicerEditor)
                                         ▼
                          assets/fonts/overrides.json  (merged: user > file > heuristic)
```

- **Tool:** `web/tools/analyze-fonts.mts` (`make analyze-fonts ARGS="NAME ..."`).
  Writes `overrides.json` + `various/font-analysis-report.md`.
- **Why comparison, not transcription:** vision *transcription* hallucinates a
  canonical codepage (§17). Vision *comparison* ("does our render match the
  source? standard or custom?") is reliable and confidence-bearing — verified
  16X16-F1/023_16 at 0.92, flagged 08X08-F1 at 0.42.
- **Deterministic detection (`core/detect.ts`)** is **β only**: projection
  autocorrelation is dominated by intra-glyph structure (true height-16 scores
  ~0.03 vs period-4 at 0.53 on 16X16-F1), so it's a square-biased starting guess
  the user verifies against the live grid overlay, not a trusted source.
- **Override precedence** (`selectEffectiveSlicing`): user localStorage edit >
  shipped `overrides.json` (partial) > heuristic. Fields: any of `SlicingConfig`
  plus `status`/`note` metadata.

## 17. Risks & Open Questions

- **Charset assumption.** *Partially resolved.* Inspecting real sheets confirmed
  most are standard ASCII-from-`0x20` but **uppercase-only** (no `a–z`); a minority
  (e.g. `DUKEFONT`) start at `'A'` with a custom set. Handled by: a lowercase→
  uppercase render fallback, and an optional per-font `SlicingConfig.charset`
  (cell→char) with reverse lookup, editable in the SlicerEditor. Open: determining
  the charset for the custom minority at scale (see vision note below).
- **Vision-based layout detection (for scale).** Using an LLM vision model to
  *transcribe* glyphs proved **unreliable** — on a ground-truth sheet it
  hallucinated a canonical codepage (invented lowercase; read `H…[` as `A…T`;
  mis-stated the grid). Recommended pipeline instead: detect cell size
  deterministically, render `@all`, and ask vision only to *classify/compare*
  (standard vs custom, uppercase-only, does rendered match source?) — verification,
  not transcription. Persist results to a per-font overrides file.
- **Non-320 / huge sheets.** ~116 sheets are wider than 320 (up to ~6000px) and
  many `font-pack` entries are decorative banners, not text fonts. v1 should
  surface but de-prioritize these (filter to "looks like a text grid").
- **Threshold for palette sheets.** *Resolved (Phase 4):* binarization now keys
  off distance from the detected background color, so colored ink (e.g. red
  glyphs) is handled. Remaining edge: sheets that are mostly ink (background
  mis-detected) — mitigated by the `invert` toggle and, later, a background picker.
- **Committing 6 MB of assets.** Chosen to commit (regenerable via script); revisit
  if the repo should treat them as a fetched cache instead.
- **Box-drawing/extended glyphs** in presets won't exist in most fonts — fine as a
  discovery signal, but don't mistake it for a render bug.

---

## 18. How to Get Started (intern checklist)

1. Read this doc and skim `assets/fonts/manifest.json`.
2. Render a sheet yourself: open `assets/fonts/16X16-F1.png`; confirm the grid.
3. Implement §13 step 2 (Go server), verify `/api/fonts` returns 817.
4. Implement the `core/` modules and their unit tests *before* the UI — they're
   the portable heart and the easiest to get right in isolation.
5. Wire `PreviewCanvas`, then `Controls`, then `FontList`, then `SlicerEditor`.
6. Keep a diary entry + commit per step (see `AGENTS.md`).

---

## 19. References

**Files (this repo):**
- `assets/fonts/manifest.json` — the font catalog (generated).
- `ttmp/.../scripts/01-download-fonts.sh` — asset download (shallow clone).
- `ttmp/.../scripts/02-build-manifest.py` — manifest + slicing heuristic (source of §9.2).
- `AGENTS.md` — workflow conventions.
- `ttmp/.../reference/01-diary.md` — investigation diary.

**External:**
- ianhan/BitmapFonts — the font collection: https://github.com/ianhan/BitmapFonts
- PicoCalc (ClockworkPi) — the target device (320×320 display).

**Future target files (to be created, §7):**
- `cmd/server/main.go`, `web/src/core/{types,heuristics,fontLoader,renderer}.ts`,
  `web/src/store/*Slice.ts`, `web/src/components/*.tsx`.
