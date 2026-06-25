---
Title: Diary
Ticket: BITMAP-FONT-BROWSER
Status: active
Topics:
    - bitmap-fonts
    - picocalc
    - frontend
    - rendering
DocType: reference
Intent: long-term
Owners: []
RelatedFiles:
    - Path: assets/fonts/manifest.json
      Note: Manifest produced in Step 1
    - Path: assets/fonts/overrides.json
      Note: Per-font overrides (vision-verified)
    - Path: cmd/server/main.go
      Note: Phase 1 server (routes + SPA fallback)
    - Path: internal/manifest/manifest.go
      Note: Typed manifest loader/validator
    - Path: ttmp/2026/06/24/BITMAP-FONT-BROWSER--picocalc-bitmap-font-browser-design-implementation-guide/scripts/01-download-fonts.sh
      Note: Asset download script (Step 1)
    - Path: web/src/components/Controls.tsx
      Note: Phase 5 interactive controls
    - Path: web/src/components/FontList.tsx
      Note: Phase 6 searchable font list
    - Path: web/src/components/PreviewCanvas.tsx
      Note: Phase 4 preview pipeline
    - Path: web/src/components/SlicerEditor.tsx
      Note: Phase 7 editable slicer + overlay
    - Path: web/src/core/detect.ts
      Note: Deterministic cell detection (β
    - Path: web/src/core/fontLoader.ts
      Note: Phase 3 sheet->GlyphSet slicer
    - Path: web/src/core/renderer.ts
      Note: |-
        Phase 3 pixel-perfect blit (firmware reference)
        lowercase fallback + color blit + charset reverse lookup
    - Path: web/src/core/types.ts
      Note: Shared core contracts
    - Path: web/src/store/index.ts
      Note: Phase 2 Redux store + localStorage persistence
    - Path: web/tools/analyze-fonts.mts
      Note: Vision verifier pipeline (Phase 9c)
    - Path: web/tools/render-sample.mts
      Note: |-
        Offline renderer (verification + firmware seed)
        offline diagnostics (@all
ExternalSources:
    - https://github.com/ianhan/BitmapFonts
Summary: Chronological investigation/implementation diary for the PicoCalc Bitmap Font Browser ticket.
LastUpdated: 0001-01-01T00:00:00Z
WhatFor: Record what was done, why, what worked/failed, and how to continue.
WhenToUse: Read before resuming work on BITMAP-FONT-BROWSER.
---











# Diary

## Goal

Capture the step-by-step journey of designing the PicoCalc Bitmap Font Browser:
scoping with the user, downloading and characterizing the font assets, and
authoring the intern-grade design & implementation guide. Includes the concrete
commands run, the real data discovered about the font sheets, and the decisions
that shaped the design.

## Step 1: Scope the tool, characterize the font assets, scaffold the ticket

We turned an open-ended request ("a little webapp to try out my pixel bitmap
fonts for my PicoCalc text OS") into a concrete design. After a brainstorm round
the user fixed the key constraints: default canvas is the PicoCalc's 320×320
display with a pixel-size dropdown; each font is shown next to its cell
dimensions; slicing is editable and persisted with start heuristics; rendering
must be a pixel-perfect blit we can later port to firmware; live text + presets
to start; stack is Go + React + Vite + Redux, built modularly.

Before writing anything I characterized the actual assets, because the whole
slicing design depends on their real shape. The fonts are **PNG sprite sheets**
(not BDF/TTF), 817 of them, mostly 320px wide, laid out as a uniform `cellW×cellH`
grid in row-major ASCII order starting at `0x20` (space). I confirmed the charset
ordering by rendering a couple of sheets to ASCII art. I then downloaded the full
collection into `assets/fonts/` and generated a `manifest.json` with dimensions
and a heuristic slicing guess per sheet.

### Prompt Context

**User prompt (verbatim):** "Create a new docmgr to create a little webapp to try out my pixel bitmap fonts, for the text oriented operating system i'm building for my picocalc. I need dimensions, and then typing text / having previews / presets to get a feel for the font. The fonts I want to test are at https://github.com/ianhan/BitmapFonts/blob/main/previews.md . Before we get into it, ask me brainstorm questions to figure out precisely what to build. When ready I'll tell you how to proceed. Download the fonts in the assets/ folder."

Follow-up (verbatim): "Now in the docmgr ticket, Create a detailed analysis / design / implementation guide that is for a new intern, explaining all the parts of the system needed to understand what it is, with prose paragraphs and bullet points and pseudocode and diagrams and api references and file references. It should be very clear and technical. Store in the ticket and the nupload to remarkable. Make sure to read skills on keeping a diary and docmgr and intern research guides. Keep a detailed diary as you work, always commit at appropriate intervals. (store the docmgr + diary keeping (+ following format from skill) + committing at appropriate intervals concisely in the AGENTS.md so we don't forget going forward."

**Assistant interpretation:** Brainstorm to pin down requirements, then produce a comprehensive intern-facing design/implementation guide inside a docmgr ticket, download the fonts into `assets/`, keep a strict-format diary, commit in focused increments, record the workflow conventions in `AGENTS.md`, and upload the guide to reMarkable.

**Inferred user intent:** Get a clear, technical, onboarding-quality design package for a font-preview tool that doubles as a firmware-rendering reference — produced under a repeatable, well-documented workflow.

**Commit (code):** 6069693 — "Scaffold ticket, download font assets, add AGENTS.md conventions"

### What I did
- Read the `docmgr`, `diary`, and `ticket-research-docmgr-remarkable` skills.
- Fetched `github.com/ianhan/BitmapFonts` structure; confirmed assets are PNG sheets in `fonts/` + `fonts/font-pack/`.
- Downloaded sample sheets to `/tmp` and parsed PNG IHDR: `08X08-F1` = 320×16 (4-bit palette), `16X16-F1` = 320×48 (8-bit gray), `32X32-F1` = 320×192, etc.
- Rendered `08X08-F1` and `16X16-F1` to ASCII to confirm row-major ASCII-from-space ordering and blank glyphs for unsupported codepoints.
- Created docmgr ticket `BITMAP-FONT-BROWSER` with a design-doc and a diary; added 4 vocab topics (`bitmap-fonts`, `picocalc`, `frontend`, `rendering`); seeded the task list.
- Wrote ticket script `scripts/01-download-fonts.sh` (shallow clone → copy `fonts/` into `assets/fonts/`) and ran it: 487 root + 330 font-pack = **817** PNGs.
- Wrote ticket script `scripts/02-build-manifest.py` (dependency-free IHDR parse + slicing heuristic) → `assets/fonts/manifest.json`.
- Wrote `AGENTS.md` recording the docmgr/diary/commit/reMarkable conventions.
- Committed the scaffold + assets + AGENTS.md (6069693).

### Why
- The slicing UX is the hard part; designing it without measuring the real sheets would be guesswork. Measuring first means the heuristic and the editable-config schema are grounded in actual data.
- Scripts live in the ticket's `scripts/` so the asset pipeline is reproducible and traceable.

### What worked
- Shallow clone fetched all 817 sheets reliably and fast (vs. 817 contents-API calls).
- Dependency-free PNG header parsing avoided needing Pillow.
- Manifest stats validated the heuristic: cell size resolved by filename for 70 sheets, by divisor for 628, **unknown for 119**; 701/817 sheets are exactly 320px wide.

### What didn't work
- N/A this step (no hard failures; `WebFetch` on the GitHub HTML page returned thin structure, so I switched to the contents API + raw downloads, which worked).

### What I learned
- Charset ordering is ASCII-from-`0x20`, row-major; unsupported glyphs are simply blank cells. Glyph counts vary per sheet (e.g. 80 for an 8×8 sheet that's 40×2).
- Sheets are not uniform: bit depth is 1/4/8-bit, colour type is grayscale or palette; ~15% of sheets won't auto-slice cleanly — confirming the need for an editable, persisted per-sheet slicing config.

### What was tricky to build
- Inferring cell size: filenames like `16x10r` and `20x20big` embed non-square sizes, while many named fonts (`ACESFONT`) embed nothing. The heuristic parses an `NNxNN` token first, then falls back to the largest common square divisor of width and height. ~119 sheets remain ambiguous and must rely on user override.

### What warrants a second pair of eyes
- Whether to commit all 6.0 MB / 817 PNGs into the repo (chosen: yes — they are app assets with a regenerating script) vs. gitignoring and treating them as a fetched cache.

### What should be done in the future
- Build the actual Go + React + Vite + Redux app per the design guide (separate step once the user approves the design).

### Code review instructions
- Start at `AGENTS.md` (conventions) and `ttmp/.../scripts/02-build-manifest.py` (heuristic).
- Validate assets: `python3 -c "import json;d=json.load(open('assets/fonts/manifest.json'));print(d['count'])"` → 817.
- Re-run the pipeline: `bash ttmp/.../scripts/01-download-fonts.sh && python3 ttmp/.../scripts/02-build-manifest.py`.

### Technical details
- Sheet width histogram (top): 320→701, 640→7, 856→7, 352→7, 336→5. Most non-320 sheets are the decorative `font-pack` entries.
- Confirmed ASCII ordering from `16X16-F1`: cell 0 = space, cell 3 = `#`, with `$ % &` blank; letters begin around the `@`/`A` region two rows down.

## Step 2: Author the intern guide, validate, deliver to reMarkable

Wrote the comprehensive intern design & implementation guide and delivered the
package. The guide covers the device/problem framing, a measured "anatomy of a
font sheet" section, the full system architecture (ASCII diagrams), the shared
data model (TS + Go), the slicer heuristics + editable/persisted config, the
pixel-perfect blit pseudocode (the firmware-portable core), the React/Redux
frontend, the Go API reference, five decision records, a phased file-level plan,
testing strategy, and firmware-portability notes. Then ran `docmgr doctor`
(clean) and bundled the guide + diary to reMarkable.

### Prompt Context

**User prompt (verbatim):** (see Step 1 follow-up)

**Assistant interpretation:** Produce the actual long-form intern guide, store it
in the ticket, validate docmgr hygiene, and upload to reMarkable.

**Inferred user intent:** A finished, navigable onboarding deliverable on paper.

**Commit (code):** 8c5f972 — "Add intern design & implementation guide + diary Step 1"

### What I did
- Wrote `design-doc/01-...intern-design-implementation-guide.md` (19 sections).
- Related files to the design doc and diary; updated changelog; checked tasks 1–5.
- `docmgr doctor --ticket BITMAP-FONT-BROWSER` → all checks passed.
- `remarquee upload bundle <guide> <diary> --name "BITMAP-FONT-BROWSER Intern Design Guide" --remote-dir /ai/2026/06/24/BITMAP-FONT-BROWSER --toc-depth 2` → `OK: uploaded`.

### Why
- The guide is the requested deliverable; reMarkable is the user's read surface.

### What worked
- Single bundle upload produced one ToC'd PDF; doctor passed first try.

### What didn't work
- N/A.

### What I learned
- docmgr's linter rewrote both docs' frontmatter (RelatedFiles expanded to
  Path/Note objects, `LastUpdated` reset) on `doc relate` — expected, harmless.

### What was tricky to build
- Keeping the blit pseudocode genuinely portable (integer-only, single
  `setPixel`) while still readable as a spec — resolved by isolating all
  platform specifics to `setPixel` and the framebuffer index math.

### What warrants a second pair of eyes
- The charset assumption (ASCII-from-`0x20`) and threshold-on-palette handling
  (see guide §17) before we commit firmware to them.

### What should be done in the future
- Scaffold the app (Go server → `core/` modules + tests → UI) per guide §13.

### Code review instructions
- Read the guide top-to-bottom; start at §4 (asset anatomy) and §10 (blit).
- Validate: `docmgr doctor --ticket BITMAP-FONT-BROWSER` is clean.

### Technical details
- reMarkable path: `/ai/2026/06/24/BITMAP-FONT-BROWSER/BITMAP-FONT-BROWSER Intern Design Guide.pdf`.

## Step 3: Phase 1 — Go server skeleton + build plumbing

Implemented the backend per guide §12. It is a standard-library `net/http`
`*ServeMux` server (no third-party router, per `AGENTS.md`) with three routes:
static font sheets under `/assets/fonts/`, the catalog at `/api/fonts`, and the
embedded SPA at `/`. The SPA is embedded from `internal/spa/dist` via `go:embed`
with a committed placeholder `index.html`, so `go build` works before the web app
exists; a `-web-dist` flag serves the UI from disk in dev. Added a typed manifest
loader that validates the catalog on startup, a Go test asserting the real
manifest has 817 fonts, and a Makefile.

I smoke-tested the running server: `/api/fonts` returns `count: 817`, a sheet PNG
is served as `image/png`, and `/` returns the placeholder. This closes Phase 1.

### Prompt Context

**User prompt (verbatim):** "add phases and tasks to the ticket, then implement them one by one, keeping a detailed diary as you work, committing at appropriate intervals."

**Assistant interpretation:** Restructure the ticket into implementation phases, then build the app phase-by-phase with a diary entry and commit per phase.

**Inferred user intent:** Drive the project from design into a working, well-documented implementation in reviewable increments.

**Commit (code):** (this step) — see changelog.

### What I did
- `go mod init github.com/wesen/bitmap-font-browser` (Go 1.25.5).
- `cmd/server/main.go`: ServeMux routes; SPA file-server with index.html fallback; flags `-addr`, `-assets`, `-web-dist`.
- `internal/spa/spa.go` + placeholder `dist/index.html` (`//go:embed all:dist`).
- `internal/manifest/manifest.go`: typed `Manifest`/`FontDescriptor` + `Load` with validation.
- `internal/manifest/manifest_test.go`: asserts real manifest count == 817 and `16X16-F1` resolves 16/filename.
- `Makefile` (run/build/build-web/dev-web/test/fmt/manifest/assets) and `.gitignore`.
- `go build ./...`, `go vet ./...`, `go test ./...` all clean.

### Why
- A thin, std-lib server keeps the deploy a single binary and matches the design's "backend is thin; logic lives in portable JS" split.

### What worked
- `go:embed all:dist` with a committed placeholder lets the Go build succeed independently of the web build — important for CI ordering.
- Startup manifest validation surfaces asset problems immediately (logs "loaded manifest: 817 fonts").

### What didn't work
- First compile failed: I used `path.Clean` in `spaHandler` but had only imported `path/filepath`. Fix: add `"path"` to imports. (`go build` error: `undefined: path`.)

### What was tricky to build
- `go:embed` paths are relative to the Go source file and the target dir must contain ≥1 embeddable file, or the build fails with `cannot embed directory dist: contains no embeddable files`. Solved by committing `internal/spa/dist/index.html` and pointing the directive at `all:dist`.
- SPA fallback: distinguishing "serve this real static file" from "fall back to index.html for client routes" without leaking 404s — done by `fsys.Open(clean)` probing existence before delegating to `http.FileServer`.

### What warrants a second pair of eyes
- `.gitignore` keeps the placeholder `index.html` tracked but ignores other `internal/spa/dist/*`; after `make build-web` the placeholder is overwritten by real output and will show as modified. Acceptable (build artifact) but worth confirming the team is fine with it.

### What should be done in the future
- Phase 2: Vite + React + Redux scaffold; wire `dev-web` proxy to `:8080`.

### Code review instructions
- Start at `cmd/server/main.go` (routes + SPA fallback), then `internal/manifest/manifest.go`.
- Validate: `go test ./...`; then `go run ./cmd/server -addr :8099` and `curl -s localhost:8099/api/fonts | jq .count` → 817.

### Technical details
- Routes use Go 1.22 method patterns (`GET /api/fonts`, `GET /assets/fonts/`).
- Verified: `Content-Type: image/png` for `/assets/fonts/16X16-F1.png` (1548 bytes); manifest `fonts[0].name == "08X08-F1"`.

## Step 4: Phase 2 — Vite + React + Redux scaffold

Scaffolded the frontend per guide §11/§7. Created a Vite + React + TypeScript app
under `web/` with a Redux Toolkit store split into five slices — `fonts`
(manifest + selection + async load), `slicing` (per-font overrides, localStorage
hydrate/write-through), `canvas` (size presets, default 320×320, zoom), `text`
(value + presets), and `theme` (fg/bg with phosphor presets). The app shell
(`App.tsx`) loads the catalog from `/api/fonts` on boot and lays out the three
panes; pane contents come in later phases. I also added `core/types.ts` now
because it is the shared contract every slice and (soon) the renderer import.

I verified the whole chain: `pnpm typecheck` and `pnpm build` are clean, and the
built SPA, when embedded into the Go binary, is served at `/` with its hashed JS
asset reachable (`text/javascript`, 200) while `/api/fonts` still returns 817.
This proves the dev/prod integration story end-to-end.

### Prompt Context

**User prompt (verbatim):** (see Step 3)

**Assistant interpretation:** Build Phase 2 (frontend scaffold + store) and verify it integrates with the Phase 1 Go server.

**Inferred user intent:** A runnable app skeleton with the state model in place, ready for rendering features.

**Commit (code):** (this step) — see changelog.

### What I did
- `web/` Vite project: `package.json`, `tsconfig.json`, `vite.config.ts` (dev proxy `/api`+`/assets` → `:8080`; Vitest jsdom), `index.html`, `main.tsx`.
- Redux store (`store/index.ts`) + slices: `fontsSlice` (thunk `loadManifest`), `slicingSlice`, `canvasSlice`, `textSlice`, `themeSlice`; typed `hooks.ts`.
- `core/types.ts` (FontDescriptor, Manifest, SlicingConfig, GlyphSet, RGB, RenderRequest); `data/presets.ts`.
- `App.tsx` 3-pane shell; loads manifest on mount, shows status/count/selection.
- `pnpm typecheck` clean; `pnpm build` clean (45 modules, 175 kB JS).
- Integration: copied `web/dist` → `internal/spa/dist`, `go build`, served real SPA + assets; restored placeholder before committing.

### Why
- A single Redux store makes the preview a pure function of state (deterministic, firmware-like). Slices map 1:1 to the UI control groups.

### What didn't work
- `pnpm install` failed with `ERR_PNPM_EROFS … read-only file system`: the global `store-dir` pointed at another workspace's `.pnpm-store` on a read-only mount. Setting `store-dir=/home/manuel/.pnpm-store` also failed — `/home/manuel/` is read-only in this sandbox; only the project dir and `/tmp` are writable. Fixed by pointing `web/.npmrc` `store-dir` at an in-project path (`<repo>/.pnpm-store`, gitignored).
- pnpm 10 skipped esbuild's build script ("Ignored build scripts: esbuild"); Vite needs it. Fixed by adding `pnpm.onlyBuiltDependencies: ["esbuild"]` to `package.json` and reinstalling.
- A first integration check showed the placeholder served instead of the built index — a stale test binary; a clean `go build` then served the real SPA correctly.

### What was tricky to build
- The embed/build artifact boundary: `make build-web` overwrites `internal/spa/dist/`, but we must NOT commit hashed build output. Resolution: commit only the placeholder `index.html`; `.gitignore` ignores `internal/spa/dist/*` except that file, and I `git checkout` it + delete `assets/` after integration tests.

### What warrants a second pair of eyes
- `web/.npmrc` `store-dir` is machine/sandbox-specific (gitignored). On a normal machine, the default global store works; document this in the web README later.

### What should be done in the future
- Phase 3: implement `core/heuristics.ts`, `core/fontLoader.ts`, `core/renderer.ts` + Vitest unit tests (the portable heart).

### Code review instructions
- Start at `web/src/store/index.ts` (store + persistence) and `web/src/store/fontsSlice.ts` (async load).
- Validate: `cd web && pnpm install && pnpm typecheck && pnpm build`.
- Integration: `make build-web && make build && ./bfb` then open `/` — SPA loads and shows the font count.

### Technical details
- Versions: React 18.3, @reduxjs/toolkit 2.x, react-redux 9.3, Vite 6.4, TypeScript 5.9, Vitest 2.1.
- Default selection picks the first sheet whose `cellSource !== "unknown"` so the preview opens on a renderable font.

## Step 5: Phase 3 — portable core modules (heuristics, loader, renderer) + tests

Implemented the framework-free heart of the app per guide §9/§10, with unit
tests. `bits.ts` holds the packed-1bpp helpers (the exact byte layout the
firmware baker will emit). `heuristics.ts` ports the manifest's slicing guess
(filename `NNxNN` → common-divisor → unknown). `fontLoader.ts` slices a sheet
`ImageData` into a binarized `GlyphSet` (luminance threshold + invert). And
`renderer.ts` is the integer-only blit: `blitGlyph` (nearest-neighbor zoom,
clipping, optional transparent background) and `renderText` (newline + column
wrap layout), plus `gridFor` for the dimensions label.

I wrote 21 Vitest tests covering exact pixel placement at zoom 1 and 2, edge
clipping, newline/wrap layout, `drawBg` transparency, slicer `has`/bit output
with invert, and the heuristic's three resolution paths. All pass; `pnpm
typecheck` (which includes the test files) is clean.

### Prompt Context

**User prompt (verbatim):** (see Step 3)

**Assistant interpretation:** Implement Phase 3 — the portable rendering/slicing core — with thorough unit tests, since it is both the visual engine and the firmware reference.

**Inferred user intent:** A correct, test-backed rendering core that can be trusted and later ported to C.

**Commit (code):** (this step) — see changelog.

### What I did
- `core/bits.ts`: `getBit`/`setBit`/`packedByteLength`.
- `core/heuristics.ts`: `guessCell` + `guessSlicing` (mirrors script 02).
- `core/fontLoader.ts`: `luminance`, `gridDimensions`, `loadGlyphSet`.
- `core/renderer.ts`: `Framebuffer`, `setPixel`, `fill`, `codepointToIndex`, `blitGlyph`, `renderText`, `gridFor`.
- `core/testutil.ts` + `heuristics.test.ts` + `fontLoader.test.ts` + `renderer.test.ts` (21 tests).
- `pnpm test --run` → 21 passed; `pnpm typecheck` clean.

### Why
- Building and testing the core in isolation (no React/canvas) keeps it portable and makes correctness cheap to verify before any UI exists.

### What worked
- Structural `ImageDataLike`/`Framebuffer` interfaces let tests run headless (no jsdom canvas) while matching the real `ImageData` shape exactly.
- ASCII-art test helpers (`makeGlyphSet`, `makeImage`) make pixel expectations readable.

### What didn't work
- N/A — tests passed on first run after writing the helpers.

### What was tricky to build
- The XOR for `invert`: a pixel is "on" when `(luminance >= threshold) !== invert`. Easy to get backwards; the `invert flips on/off` test pins it (previously-solid pixel → off, previously-empty cell → fully on).
- Row-count math with offsets/gaps: `rows = floor((height - offsetY + gapY) / (cellH + gapY))` so the last row needs no trailing gap. Verified by `gridDimensions` test.

### What warrants a second pair of eyes
- `codepointToIndex` falls back to index 0 (space) for out-of-range codepoints; confirm that matches the intended firmware behavior (vs. drawing nothing).

### What should be done in the future
- Phase 4: wire `PreviewCanvas` — fetch the selected sheet PNG → `ImageData` → `loadGlyphSet` → `renderText` → `putImageData`, with memoized selectors.

### Code review instructions
- Start at `web/src/core/renderer.ts` (blit) and `web/src/core/fontLoader.ts` (slice).
- Validate: `cd web && pnpm test --run` (21 tests) and `pnpm typecheck`.

### Technical details
- Bit index for glyph `g`, pixel `(x,y)`: `g*cellW*cellH + y*cellW + x`; byte `>>3`, bit `&7`.
- `gridFor(8×8, 320,320, 1) = 40×40`; `(16×16,320,320,1) = 20×20` — the cell→grid mapping surfaced in the UI.

## Step 6: Phase 4 — PreviewCanvas, plus a real-sheet bug fix found by eyeballing output

Wired the rendering pipeline end-to-end and, in doing so, caught and fixed a real
binarization bug. `PreviewCanvas` loads the selected sheet PNG → `ImageData`
(`core/imageLoad.ts`), re-slices to a `GlyphSet` via a memoized selector
(`store/selectors.ts` resolves override ?? heuristic), renders with `renderText`
into a canvas `ImageData`, and `putImageData`s it — with `image-rendering:
pixelated` and an integer display scale so it stays crisp. A header line shows the
font name, cell size, canvas size, zoom, and the derived grid.

Because the sandbox can't run a browser (Chrome dies on the read-only profile/GPU),
I built an **offline renderer** (`web/tools/render-sample.mts`) that reuses the
*exact* portable core to render text in a real font to a PNG. This is both a
verification tool and the seed of the firmware-preview path. Rendering `16X16-F1`
looked right; rendering `08X08-F1` came out **completely blank** — a genuine bug.

The cause: `08X08-F1` draws glyphs in saturated red `(240,0,0)`, whose Rec.601
luma is only ~72, so the `luminance >= 128` threshold classified every ink pixel
as "off". I replaced luminance thresholding with **distance from the detected
background color** (background = most common opaque color; a pixel is ink if any
channel differs by `>= threshold`). This handles white-on-black, black-on-white,
and colored ink uniformly. After the fix `08X08-F1` renders cleanly. I added a
regression unit test and updated the design guide (§10.5 + the §17 risk, now
marked resolved).

### Prompt Context

**User prompt (verbatim):** (see Step 3)

**Assistant interpretation:** Implement Phase 4 (PreviewCanvas) and verify it renders real fonts.

**Inferred user intent:** A working visual preview that faithfully shows fonts as the device would.

**Commit (code):** (this step) — see changelog.

### What I did
- `core/imageLoad.ts` (PNG → ImageData), `store/selectors.ts` (selected font + effective slicing), `components/PreviewCanvas.tsx`; wired into `App.tsx`.
- `web/tools/render-sample.mts` offline renderer + `pnpm render-sample` script + `make render-sample`; added `esbuild` as a dev dep.
- Rendered `16X16-F1` and `08X08-F1` to PNGs under the ticket `various/`.
- Diagnosed the blank red font; switched `fontLoader` to background-distance binarization (`backgroundColor` + `inkDistance`).
- Added a colored-ink regression test; suite now 26 tests, all green; `pnpm typecheck` clean.
- Updated the design guide §10.5 pseudocode and §17 risk.

### Why
- A faithful preview is the whole point; verifying on real sheets (not just synthetic) is what surfaced the polarity/luma problem.

### What worked
- The offline renderer reuses the real core, so the bug it exposed was a *real* bug, not a test artifact. Visual check >> green unit tests here.

### What didn't work
- Browser verification via Playwright/Chrome: the sandbox is read-only for Chrome's profile/crash dirs and has no GPU, so it crashes on launch (`viz_main_impl … Exiting GPU process`, `crashpad … Read-only file system`). Worked around with the offline PNG renderer.
- First blank render of `08X08-F1` (the bug above). Confirmed via a pixel histogram: top ink colors `(240,0,0)`,`(144,0,0)`,`(64,0,0)`, all luma < 128.
- `pnpm exec esbuild` failed until `esbuild` was added as a *direct* devDependency; and `pnpm render-sample -- "multi\nline"` mangles newline args (use `node /tmp/bfb-render-sample.mjs …` directly, as `make render-sample` does).

### What was tricky to build
- Binarization polarity: luminance is the obvious metric but wrong for saturated ink. The fix required deciding what "background" means; "most common opaque color" is robust for these sheets (space cell + gutters dominate) but would fail on a mostly-ink sheet — documented, with `invert` as the escape hatch.

### What warrants a second pair of eyes
- `backgroundColor` scans the whole sheet each slice (O(pixels)); fine at load time, but confirm it's never called per-frame. The render effect depends only on `glyphs` (re-sliced) so it is not.
- The firmware baker must use the same background-distance rule (or bake from these GlyphSets directly) to stay byte-identical.

### What should be done in the future
- Phase 5: Controls (canvas-size dropdown, zoom, fg/bg, presets, live text) so the preview is interactive, not just default-driven.

### Code review instructions
- Start at `web/src/components/PreviewCanvas.tsx` and `web/src/core/fontLoader.ts` (`backgroundColor`/`inkDistance`).
- Validate: `cd web && pnpm test --run` (26) and `make render-sample ARGS="assets/fonts/08X08-F1.png 'ABC 123' /tmp/o.png 3"`.

### Technical details
- Pixel histogram `08X08-F1`: `(0,0,0)`×3011 (bg), `(64,0,0)`×899, `(240,0,0)`×737, `(144,0,0)`×473 — zero pixels with luma ≥ 128.
- Sample artifacts: `various/sample-16X16-F1.png`, `various/sample-08X08-F1.png` (green-phosphor, zoom 2–3).

## Step 7: Phase 5 — Controls (canvas size, zoom, theme, live text + presets)

Built the `Controls` bar so the preview is fully interactive. It exposes the
canvas-size dropdown (PicoCalc 320×320 default, other presets, and a Custom W×H),
an integer zoom, theme controls (four phosphor/terminal preset swatches plus
native fg/bg color pickers), and a live `textarea` paired with a preset dropdown.
Every control is a thin dispatcher into the existing slices; because the preview
is a pure function of store state (Phase 3/4), the canvas updates immediately with
no extra plumbing. This realizes the "dimensions" and "typing text / presets"
asks from the original brief.

### Prompt Context

**User prompt (verbatim):** (see Step 3)

**Assistant interpretation:** Implement Phase 5 — the interactive controls.

**Inferred user intent:** Be able to actually drive the preview (size, zoom, colors, text) to get a feel for a font.

**Commit (code):** (this step) — see changelog.

### What I did
- `components/Controls.tsx`: canvas size + custom W×H, zoom, theme presets + color pickers, preset dropdown + live textarea.
- Wired `Controls` into `App.tsx`; `pnpm typecheck` + `pnpm build` clean.

### Why
- The store already modeled every control (Phase 2); Phase 5 is the thin UI over it, keeping the render path unchanged.

### What didn't work
- N/A (pure wiring; typecheck/build green first try).

### What was tricky to build
- Minor: bridging HTML `<input type=color>` hex ↔ our `RGB` tuples (`rgbToHex`/`hexToRgb`).

### What warrants a second pair of eyes
- UX only: the controls are functional but unstyled; visual polish is deferred to Phase 8.

### What should be done in the future
- Phase 6: `FontList` (searchable, with cell-size + derived-grid badges) so any of the 817 fonts can be selected, not just the default.

### Code review instructions
- Start at `web/src/components/Controls.tsx`; confirm each control dispatches the right slice action.
- Validate: `cd web && pnpm build`; run the app (`make build && ./bfb`) and change size/zoom/theme/text.

### Technical details
- Custom size selects `sizeId="custom"` and shows W×H inputs (clamped ≥1 in the slice).

## Step 8: Phase 6 — FontList with dimension badges

Added the left-pane `FontList`: a search box over all 817 fonts and a scrollable
list where each row shows the font name, its cell size, and the grid it yields on
the current canvas/zoom (e.g. `16×16 · 20×20 grid`). Unknown-cell sheets are
flagged in amber with "needs slicing". Clicking a row selects the font and drives
the preview. This is the at-a-glance "dimensions" surface from the brief, now for
the whole collection rather than just the default font.

### Prompt Context

**User prompt (verbatim):** (see Step 3)

**Assistant interpretation:** Implement Phase 6 — the searchable font list with cell/grid badges.

**Inferred user intent:** Browse and pick any of the 817 fonts and immediately see its dimensions.

**Commit (code):** (this step) — see changelog.

### What I did
- `components/FontList.tsx`: search (dispatches `setQuery`), filtered list, per-row `dimsBadge` via `gridFor`, select on click, unknown-cell flag.
- Wired into `App.tsx`; `pnpm typecheck` + `pnpm build` clean.

### Why
- The grid badge recomputes from the current canvas/zoom, so switching size/zoom updates every row's dimensions live — exactly the legibility-vs-density feel the tool is for.

### What didn't work
- N/A (typecheck/build green first try).

### What was tricky to build
- Performance hedge: filtering re-renders the list on each keystroke. Capped rendered rows at `MAX_ROWS = 400` with a "showing 400" note to avoid a pathological 817-row DOM churn; full virtualization is deferred (Phase 8).

### What warrants a second pair of eyes
- The row cap is a simple guard, not real windowing; if users need to scroll past 400 matches, add react-window or similar.

### What should be done in the future
- Phase 7: `SlicerEditor` + persistence — fix the ~15% unknown/incorrect sheets and save overrides to localStorage.

### Code review instructions
- Start at `web/src/components/FontList.tsx`; confirm `dimsBadge` and selection.
- Validate: `make build && ./bfb`, search e.g. "16X16", pick a font, watch the preview + badge update with canvas/zoom.

### Technical details
- `dimsBadge` returns `?×?` and a "needs slicing" amber note when `cellW/cellH` are null (`cellSource === "unknown"`).

## Step 9: Phase 7 — SlicerEditor + persistence (completes v1 functionality)

Built the collapsible `SlicerEditor`: numeric inputs for cellW/cellH, offsets,
gaps, columns, firstCodepoint, threshold, an invert toggle, and a **live grid
overlay** drawn on the raw sheet (sky-blue cell lines from the current config) so
the user can see the slicing and nudge it until the grid lands on the glyphs.
Editing writes the full config into the slicing slice keyed by font name; the
store subscription (Phase 2) persists it to `localStorage`, and "reset" drops the
override back to the heuristic. This closes the loop on the ~15% of sheets that
don't auto-slice and finishes the v1 feature set.

I added a unit test for the slicing reducers and the effective-slicing selector
(override vs. heuristic), the persistence-critical path. Suite is now 29 tests.

### Prompt Context

**User prompt (verbatim):** (see Step 3)

**Assistant interpretation:** Implement Phase 7 — the editable, persisted slicer with a visual overlay.

**Inferred user intent:** Be able to correct any mis-sliced sheet and have the fix stick.

**Commit (code):** (this step) — see changelog.

### What I did
- `components/SlicerEditor.tsx`: field inputs + invert + reset, sheet canvas with grid overlay from `gridDimensions`.
- Wired into `App.tsx` under the controls; `setSlicing`/`clearSlicing` dispatchers.
- `store/slicing.test.ts`: reducers + `selectEffectiveSlicing`. 29 tests green; typecheck/build clean.

### Why
- Persisting to `localStorage` (per the design's ADR-2) makes corrections durable without a backend; the optional server endpoint stays a future option.

### What didn't work
- N/A (typecheck/build/tests green).

### What was tricky to build
- The overlay's grid math must match the slicer exactly, so I reused `gridDimensions` from `fontLoader` rather than re-deriving cols/rows — single source of truth, no drift between the overlay and the actual cut.

### What warrants a second pair of eyes
- First edit promotes the heuristic config to a stored override (so the heuristic value is now "frozen"); confirm that's the desired semantics vs. storing only changed fields.

### What should be done in the future
- Phase 8 (backlog): multi-font comparison, character-map inspector, export (PNG / C header), list virtualization.

### Code review instructions
- Start at `web/src/components/SlicerEditor.tsx` (overlay + dispatch) and `web/src/store/slicingSlice.ts` (persistence shape).
- Validate: `cd web && pnpm test --run` (29). In the app: pick a "needs slicing" font, adjust cellW/offset until the grid aligns, reload — the override persists.

### Technical details
- Overlay lines drawn at `offset + n*(cell+gap) + 0.5` (half-pixel for crisp 1px lines) in sheet coordinates; canvas is CSS-scaled (`pixelated`) by 1–3× based on sheet width.

## Step 10: Diagnose rendering via images; lowercase fallback, color mode, per-font charset; vision-model reliability finding

The user asked to screenshot a few fonts, look, and figure out what's wrong, and
to (a) map lowercase→uppercase when lowercase is absent, (b) add a default
color-preserving render mode, and (c) recognize that the *charset layout differs
per font* and must be mapped per font — suggesting an external vision model
(`pinocchio code professional --images`) for large-scale analysis.

Playwright/Chrome can't run in this sandbox (forced `--user-data-dir` under
read-only `/home/manuel`, no GPU → instant crash), so I diagnosed with the
offline renderer (the exact `renderer.ts`/`fontLoader.ts` the canvas uses) plus
ImageMagick upscales and grid overlays, and viewed the PNGs directly. Three
concrete problems surfaced, all now fixed, plus a sharp finding about vision
models.

### Prompt Context

**User prompt (verbatim):** "extract screenshots for a few fonts and the font, look at the images and figure out what is wrong (playwright?)" — followed by: "also map lowercase to uppercase if they are not present"; "also add a version that (by default) copies the exact input colors and to the output , not masking"; "also, not all fonts have the same letters in the same spot, that needs to be mapped for each as well. you can use `pinocchio code professional --images a.jpg,b.jpg \"prompt\"` to use an external vision model … cross verify … large scale analysis …"

**Assistant interpretation:** Visually inspect real sheets, fix the lowercase and color-masking issues, add a per-font charset mapping, and evaluate whether a vision model can reliably read sheet layouts for an automated large-scale pipeline.

**Inferred user intent:** Make the preview faithful to each font (case, color, charset), and find a trustworthy way to determine per-font settings across 817 sheets.

**Commit (code):** fa02b95 — "Renderer: lowercase->uppercase fallback, color-preserving mode, per-font charset"

### What I did
- Added an `@all` mode to the offline renderer (re-renders every glyph in sheet order) and rendered/compared against the source sheets with a blue grid overlay.
- Inspected `16X16-F1`, `023_16` (font-pack), `08X08-F1`, `DUKEFONT`.
- **Lowercase fallback** (`resolveGlyphIndex`): absent `a–z` → uppercase.
- **Color mode**: `loadGlyphSet(.., captureColor)` builds an `rgb` atlas; `blitGlyphColor` + `RenderRequest.colorMode:"source"` copy exact colors; default on in app + offline tool.
- **Per-font charset**: `SlicingConfig.charset`/`GlyphSet.charset`; `resolveGlyphIndex` does reverse-lookup when present. UI: SlicerEditor charset field; Controls "preserve font colors" toggle.
- Ran `pinocchio code professional --images` on the sheets (3 prompts) to test vision transcription.
- 39 tests passing; build clean.

### Why
- Faithfulness: most sheets are uppercase-only and several are colored; the preview must show that. Charset varies, so a `firstCodepoint`-only model is insufficient.

### What worked
- The offline renderer + grid overlay is a reliable, browser-free way to verify slicing and rendering. `16X16-F1` and `023_16` confirmed pixel-correct (standard ASCII-from-0x20, uppercase-only). Lowercase+color render verified ("Hello World" → red "HELLO WORLD").

### What didn't work — and the key finding
- **The vision model hallucinated font layouts**, repeatedly and confidently. On ground-truth `16X16-F1` (which I'd read by eye = 20×3 cells, 16×16, uppercase-only, ends at `Z[`):
  1. Free-form prompt → claimed **16×6 cells of 32×32 with lowercase a–z** (all wrong; invented lowercase that doesn't exist).
  2. Grounded prompt (told it 20×3, "don't assume standard, many cells blank") → it **honestly refused**, asking for higher-res per-row crops (good — no hallucination).
  3. High-res single-row crop of the `H…[` row → read it as **`ABCDEFGHIJKLMNOPQRST`** (imposed the "caps start at A" prior; actual is `HIJKLMNOPQRSTUVWXYZ[`).
- Conclusion: **open-ended vision transcription of these bitmap glyphs is unreliable** — the model pattern-matches to a canonical codepage instead of reading pixels. For large-scale analysis, vision must be used as a *verifier/classifier*, not a blind reader (see "future").

### What I learned
- Charset variance is real and significant: `DUKEFONT` starts at **`A`** (26 letters + a little punctuation, no space-first), while `16X16-F1`/`023_16` are standard ASCII-from-`0x20`. So the collection is mostly-standard with a non-trivial custom minority.

### What was tricky to build
- Color mode without a second data structure churn: I extended `GlyphSet` with an optional `rgb` atlas (same indexing as `bits`), captured only when asked, so the 1-bit firmware path is untouched and color is purely additive.
- Charset reverse lookup: cache `char→index` per charset string (built once per render) to avoid rebuilding for every glyph.

### What warrants a second pair of eyes
- The lowercase→uppercase fallback is always on; if any font ever ships distinct lowercase, it already takes precedence (only falls back when lowercase is blank/missing), so this is safe — but worth confirming on a font that has both.

### What should be done in the future (the large-scale vision pipeline)
- Don't ask vision to transcribe glyphs. Instead:
  1. **Auto-detect cell size** deterministically (projection profiles / gutter detection), then **render `@all` under that hypothesis**.
  2. Ask vision a *comparison/classification* question on the rendered-vs-source pair: "do these match glyph-for-glyph? is the layout standard ASCII-from-space, or custom? uppercase-only?" — yes/no/label is far more reliable than transcription.
  3. For flagged customs, fall back to higher-res per-row crops or template-matching against a reference TTF to recover the charset, then store it in `SlicingConfig.charset`.
- Add an `assets/fonts/overrides.json` (or extend the manifest) to persist per-font `{cellW,cellH,offset,charset}` once determined, so the work is done once.

### Code review instructions
- Start at `web/src/core/renderer.ts` (`resolveGlyphIndex`, `blitGlyphColor`) and `web/src/core/fontLoader.ts` (captureColor + charset).
- Validate: `cd web && pnpm test --run` (39). Visual: `make render-sample ARGS="assets/fonts/08X08-F1.png 'Hello World' /tmp/o.png 3 color"` → uppercase red text.

### Technical details
- Evidence images committed under the ticket `various/`: `diag-16X16-F1-grid.png` (correct slicing overlay), `diag-DUKEFONT-sheet.png` (custom 'A'-first layout), `sample-lowercase-color.png` / `-mask.png`.
- Vision tool: `pinocchio code professional --images <files> "<prompt>"` (confirmed `--images` flag).

## Step 11: Phase 9 — per-font overrides, deterministic detection (β), and the vision verifier pipeline

Built the infrastructure to determine and persist per-font settings at scale,
plus showed the original sheet image in the editor (a small UX ask). Three parts:
(9a) `overrides.json` shipped with the assets, merged under user edits and over
the heuristic; (9b) a best-effort deterministic cell detector; (9c) a vision
pipeline that *verifies* our slicing/charset hypothesis rather than transcribing.

The headline result: **vision as a comparator works** where vision as a
transcriber failed. Feeding the model a stacked [source | our-render] image and
asking "do these match? standard or custom?" gave correct, confident verdicts on
clean fonts (16X16-F1 and 023_16: match=true, 0.92 → `verified`) and a flagged
low-confidence miss on the hardest case (08X08-F1: 0.42 → `needs-review`). That
is exactly the human-in-the-loop behavior we want.

### Prompt Context

**User prompt (verbatim):** "yes" (to: build out the vision verifier pipeline + overrides.json) — earlier in the thread: "show the original image (without grid) in the UI as well".

**Assistant interpretation:** Implement deterministic detection + `@all` render + vision classification + `overrides.json` persistence, and add the raw sheet image to the SlicerEditor.

**Inferred user intent:** A trustworthy, scalable way to discover and store correct per-font slicing/charset, and a clearer slicing UI.

**Commits (code):** 723d1a6 (9a), f2f778f (9b), 2953dbb (9c).

### What I did
- 9a: `overridesSlice` loads `assets/fonts/overrides.json` (404-tolerant); `selectEffectiveSlicing` precedence = user > overrides.json(partial) > heuristic; SlicerEditor shows the original sheet next to the grid overlay; merge unit tests.
- 9b: `core/detect.ts` (ink projections + autocorrelation-at-divisors, square bias) + tests; "auto-detect (β)" button.
- 9c: `web/tools/analyze-fonts.mts` — render `@all` (raw-cell blit) under the manifest cell hypothesis, stack under the source, `pinocchio` compare→JSON, gate on match+ascii+conf≥0.7, write `overrides.json` + `various/font-analysis-report.md`. `make analyze-fonts`.

### Why
- Determining 817 fonts by hand is infeasible; vision *verification* (cheap, reliable yes/no/label) plus confidence-gating turns it into a triage: auto-verify the clean majority, queue the rest for the editor.

### What worked
- The comparator framing: 16X16-F1 and 023_16 verified at 0.92. Confidence is meaningful and separates verified (0.92) from needs-review (0.42).
- Showing the original image in the editor makes the live grid overlay genuinely useful for manual fixes.

### What didn't work
- **Deterministic detection is unreliable on real fonts.** Autocorrelation of the projections is dominated by intra-glyph structure: for 16X16-F1 the *true* height-16 score is ~0.03 while period-4 is 0.53; width ties across 8/16/32. So `detectGrid` is shipped as β only (square-biased starting guess; user verifies via overlay). The manifest's filename/divisor heuristic remains the best automated cell guess.
- 08X08-F1 vision false-negative (0.42): the 8px glyphs are too small for the model to confirm a match; correctly flagged rather than mis-verified.

### What was tricky to build
- **The verifier was testing the wrong thing.** My first `@all` went through `renderText`, whose lowercase→uppercase fallback substituted `A..O` glyphs into the blank `a..o` cells of an uppercase-only font — so the bottom row showed spurious letters and vision (correctly) reported a mismatch. Fix: render `@all` by re-blitting raw cell indices (`blitGlyphColor` over `0..count-1`), so it faithfully reproduces the sheet. Lesson: a verification render must bypass display-time fallbacks.
- Parsing the model output: it interleaves "thinking" with the answer; I extract the last line that is a parseable JSON object (with a non-greedy brace fallback).

### What warrants a second pair of eyes
- Threshold for dim anti-aliased ink: 08X08-F1 has `(64,0,0)` edge pixels that the default threshold 128 drops, thinning strokes slightly vs source. A per-font lower threshold (or storing it in overrides) would tighten the match. Candidate follow-up.
- `detectGrid` should probably not auto-apply for fonts the manifest already resolved; consider gating the β button to `cellSource==="unknown"`.

### What should be done in the future
- Batch-run `analyze-fonts` over all 817 (rate-limited), commit the resulting `overrides.json`; triage the `needs-review` queue in the editor. For `unknown`-cell fonts, a stronger detector (gutter detection / template-match vs a reference TTF) is needed before vision can verify them.

### Code review instructions
- Start at `web/tools/analyze-fonts.mts` (pipeline) and `web/src/store/selectors.ts` (merge precedence).
- Reproduce: `make analyze-fonts ARGS="16X16-F1 023_16 08X08-F1"` → inspect `assets/fonts/overrides.json` + `various/font-analysis-report.md`.
- Tests: `cd web && pnpm test --run` (45).

### Technical details
- overrides.json precedence keys merged: only `SlicingConfig` fields (`status`/`note` are metadata, ignored by `pickSlicing`).
- Verdict schema: `{match, layout: ascii-from-space|custom, uppercaseOnly, alignment, firstCharGuess, confidence, notes}`.
- Report: `various/font-analysis-report.md`. Composites in `/tmp/af-*-cmp.png`.
