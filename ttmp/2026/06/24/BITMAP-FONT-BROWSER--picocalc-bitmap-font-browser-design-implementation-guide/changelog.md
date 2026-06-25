# Changelog

## 2026-06-24

- Initial workspace created


## 2026-06-24

Downloaded 817 font sheets, generated manifest, wrote intern design & implementation guide + diary Step 1 (commit 6069693)

### Related Files

- /home/manuel/code/wesen/2026-06-24--bitmap-font-browser/assets/fonts/manifest.json — Generated catalog


## 2026-06-24

Validated docs (doctor clean) and uploaded guide+diary bundle to reMarkable /ai/2026/06/24/BITMAP-FONT-BROWSER (commit pending)


## 2026-06-24

Phase 1: Go server skeleton (routes, embed SPA, manifest loader+test) (commit 380347d)

### Related Files

- /home/manuel/code/wesen/2026-06-24--bitmap-font-browser/cmd/server/main.go — server


## 2026-06-24

Phase 2: web scaffold (Vite+React+Redux store/slices, app shell, core types); integrated with Go embed (commit fd02ce6)

### Related Files

- /home/manuel/code/wesen/2026-06-24--bitmap-font-browser/web/src/store/index.ts — store


## 2026-06-24

Phase 3: portable core modules + 21 unit tests (commit 09cd6e2)

### Related Files

- /home/manuel/code/wesen/2026-06-24--bitmap-font-browser/web/src/core/renderer.ts — blit


## 2026-06-24

Phase 4: PreviewCanvas + offline renderer; fixed colored-ink binarization (background-distance) (commit b418017)

### Related Files

- /home/manuel/code/wesen/2026-06-24--bitmap-font-browser/web/src/core/fontLoader.ts — background-distance binarization


## 2026-06-24

Phase 5: Controls bar (size/zoom/theme/text/presets) (commit 3ef494d)

### Related Files

- /home/manuel/code/wesen/2026-06-24--bitmap-font-browser/web/src/components/Controls.tsx — controls


## 2026-06-24

Phase 6: FontList with dimension badges (commit 9e7d0c2)

### Related Files

- /home/manuel/code/wesen/2026-06-24--bitmap-font-browser/web/src/components/FontList.tsx — font list


## 2026-06-24

Phase 7: SlicerEditor + localStorage persistence (commit 8b78c08)

### Related Files

- /home/manuel/code/wesen/2026-06-24--bitmap-font-browser/web/src/components/SlicerEditor.tsx — slicer editor


## 2026-06-24

Investigation+fixes: lowercase->upper fallback, color-preserving mode, per-font charset; vision-model unreliable for transcription (commit fa02b95)

### Related Files

- /home/manuel/code/wesen/2026-06-24--bitmap-font-browser/web/src/core/renderer.ts — renderer


## 2026-06-24

Phase 9: overrides.json infra + detection(β) + vision verifier pipeline; original image in editor (commits 723d1a6,f2f778f,2953dbb)

### Related Files

- /home/manuel/code/wesen/2026-06-24--bitmap-font-browser/web/tools/analyze-fonts.mts — pipeline

