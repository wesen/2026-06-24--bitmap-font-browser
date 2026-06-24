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
    - Path: ttmp/2026/06/24/BITMAP-FONT-BROWSER--picocalc-bitmap-font-browser-design-implementation-guide/scripts/01-download-fonts.sh
      Note: Asset download script (Step 1)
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
