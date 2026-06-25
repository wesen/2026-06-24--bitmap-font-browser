import type { RootState } from "./index";
import { guessSlicing } from "../core/heuristics";
import type { FontDescriptor, SlicingConfig } from "../core/types";
import type { FontOverride } from "./overridesSlice";

/** The currently selected font descriptor, or null. */
export function selectSelectedFont(s: RootState): FontDescriptor | null {
  const name = s.fonts.selected;
  if (!name) return null;
  return s.fonts.manifest.find((f) => f.name === name) ?? null;
}

const SLICING_KEYS: (keyof SlicingConfig)[] = [
  "cellW",
  "cellH",
  "offsetX",
  "offsetY",
  "gapX",
  "gapY",
  "columns",
  "firstCodepoint",
  "threshold",
  "invert",
  "charset",
];

/** Copy only known SlicingConfig fields from a (partial) override. */
function pickSlicing(ov: FontOverride): Partial<SlicingConfig> {
  const out: Partial<SlicingConfig> = {};
  for (const k of SLICING_KEYS) {
    if (ov[k] !== undefined) (out as Record<string, unknown>)[k] = ov[k];
  }
  return out;
}

/**
 * The effective slicing config for the selected font, by precedence:
 *   user localStorage override  >  shipped overrides.json (partial)  >  heuristic.
 */
export function selectEffectiveSlicing(s: RootState): SlicingConfig | null {
  const font = selectSelectedFont(s);
  if (!font) return null;
  const userOverride = s.slicing.byName[font.name];
  if (userOverride) return userOverride;
  const base = guessSlicing(font);
  const fileOverride = s.overrides.byName[font.name];
  return fileOverride ? { ...base, ...pickSlicing(fileOverride) } : base;
}
