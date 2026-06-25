# Tasks

Implementation phases for the Bitmap Font Browser. Each phase is a focused,
committable unit with a diary entry. See the design guide §13 for rationale.

## Phase 0 — Asset pipeline & design docs (DONE)

- [x] Download font sheets from ianhan/BitmapFonts into assets/
- [x] Generate assets/fonts/manifest.json (dims + heuristic slicing)
- [x] Write intern design & implementation guide
- [x] Document slicer heuristics + editable config schema
- [x] Document pixel-perfect blit algorithm (firmware-portable)
- [x] Write AGENTS.md with docmgr/diary/commit conventions
- [x] Run docmgr doctor + upload bundle to reMarkable

## Phase 1 — Go server skeleton + build plumbing

- [x] `go.mod` (module) + `cmd/server/main.go` with net/http *ServeMux
- [x] Serve `GET /assets/fonts/` (static) and `GET /api/fonts` (manifest.json)
- [x] SPA handler with go:embed of `web/dist` (graceful when dist absent in dev)
- [x] Makefile targets: `run`, `build`, `build-web`, `test`
- [x] Verify `curl /api/fonts | jq .count` == 817

## Phase 2 — Vite + React + Redux scaffold

- [x] `web/` Vite + React + TS project; dev proxy to Go `:8080`
- [x] Redux Toolkit store + slices: fonts, slicing, canvas, text, theme
- [x] `App.tsx` 3-pane layout; load manifest into fontsSlice on boot

## Phase 3 — Core portable modules (+ unit tests)

- [x] `core/types.ts` — SlicingConfig, GlyphSet, RenderRequest, FontDescriptor
- [x] `core/heuristics.ts` — guessSlicing (matches script 02)
- [x] `core/fontLoader.ts` — ImageData → GlyphSet (slice + binarize)
- [x] `core/renderer.ts` — blitGlyph + renderText (integer-only)
- [x] Vitest: synthetic glyph render at 1×/2×, clipping, slicer on 16X16-F1

## Phase 4 — PreviewCanvas

- [x] Load selected sheet PNG → ImageData; memoized GlyphSet selector
- [x] Render to canvas via putImageData; `image-rendering: pixelated`
- [x] Default canvas 320×320

## Phase 5 — Controls + presets + dimensions

- [x] Canvas size dropdown (default 320×320) + custom W×H; zoom
- [x] fg/bg color controls; live text input
- [x] presets.ts sample texts + preset picker

## Phase 6 — FontList with dimension badges

- [x] Searchable list; row shows name + cell size + derived grid label
- [x] Select font → drives preview

## Phase 7 — SlicerEditor + persistence

- [x] Grid overlay on raw sheet; numeric controls + invert
- [x] localStorage override hydration/write-through (bfb.slicing.<name>)

## Phase 8 — Polish & later features (backlog)

- [ ] Multi-font comparison view
- [ ] Character-map / glyph inspector
- [ ] Theme presets (amber/green/mono); export (PNG / C header)
- [x] Phase 9a: overrides.json infra (Go serve + frontend merge precedence)
- [x] Phase 9b: deterministic cell detection + auto-detect button
- [x] Phase 9c: vision verifier pipeline (detect -> @all+source -> pinocchio -> overrides.json)
