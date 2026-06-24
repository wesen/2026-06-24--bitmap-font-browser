import type { RootState } from "./index";
import { guessSlicing } from "../core/heuristics";
import type { FontDescriptor, SlicingConfig } from "../core/types";

/** The currently selected font descriptor, or null. */
export function selectSelectedFont(s: RootState): FontDescriptor | null {
  const name = s.fonts.selected;
  if (!name) return null;
  return s.fonts.manifest.find((f) => f.name === name) ?? null;
}

/**
 * The effective slicing config for the selected font: a saved per-font override
 * if present, otherwise the heuristic guess from the descriptor.
 */
export function selectEffectiveSlicing(s: RootState): SlicingConfig | null {
  const font = selectSelectedFont(s);
  if (!font) return null;
  const override = s.slicing.byName[font.name];
  return override ?? guessSlicing(font);
}
