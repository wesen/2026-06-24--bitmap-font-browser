import { describe, it, expect } from "vitest";
import reducer, { setSlicing, patchSlicing, clearSlicing } from "./slicingSlice";
import { selectEffectiveSlicing } from "./selectors";
import type { SlicingConfig, FontDescriptor } from "../core/types";
import type { RootState } from "./index";

const cfg: SlicingConfig = {
  cellW: 16,
  cellH: 16,
  offsetX: 0,
  offsetY: 0,
  gapX: 0,
  gapY: 0,
  columns: 20,
  firstCodepoint: 32,
  threshold: 128,
  invert: false,
};

describe("slicingSlice", () => {
  it("sets, patches, and clears per-font overrides", () => {
    let state = reducer(undefined, { type: "@@init" });
    state = reducer(state, setSlicing({ name: "FOO", config: cfg }));
    expect(state.byName.FOO.cellW).toBe(16);

    state = reducer(state, patchSlicing({ name: "FOO", patch: { invert: true, threshold: 64 } }));
    expect(state.byName.FOO.invert).toBe(true);
    expect(state.byName.FOO.threshold).toBe(64);
    expect(state.byName.FOO.cellW).toBe(16); // unchanged

    state = reducer(state, clearSlicing("FOO"));
    expect(state.byName.FOO).toBeUndefined();
  });
});

describe("selectEffectiveSlicing", () => {
  const font: FontDescriptor = {
    path: "16X16-F1.png",
    name: "16X16-F1",
    pack: "root",
    width: 320,
    height: 48,
    bitDepth: 8,
    colorType: "grayscale",
    cellW: 16,
    cellH: 16,
    cellSource: "filename",
    columns: 20,
    rows: 3,
    glyphCount: 60,
    firstCodepoint: 32,
  };

  function stateWith(byName: Record<string, SlicingConfig>): RootState {
    return {
      fonts: { manifest: [font], selected: "16X16-F1", query: "", status: "ready", error: null },
      slicing: { byName },
      canvas: { sizeId: "320", w: 320, h: 320, zoom: 1 },
      text: { value: "", presetId: "custom" },
      theme: { fg: [0, 0, 0], bg: [0, 0, 0] },
    } as RootState;
  }

  it("returns the heuristic when there is no override", () => {
    const eff = selectEffectiveSlicing(stateWith({}));
    expect(eff?.cellW).toBe(16);
    expect(eff?.threshold).toBe(128);
  });

  it("returns the override when present", () => {
    const eff = selectEffectiveSlicing(stateWith({ "16X16-F1": { ...cfg, threshold: 200 } }));
    expect(eff?.threshold).toBe(200);
  });
});
