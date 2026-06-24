import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { SlicingConfig } from "../core/types";

// Per-font slicing overrides. Keyed by font name. Hydrated from localStorage at
// startup and written through on every change (see store/index.ts subscription).
export interface SlicingState {
  byName: Record<string, SlicingConfig>;
}

const STORAGE_PREFIX = "bfb.slicing.";

function hydrate(): Record<string, SlicingConfig> {
  const out: Record<string, SlicingConfig> = {};
  if (typeof localStorage === "undefined") return out;
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key || !key.startsWith(STORAGE_PREFIX)) continue;
    try {
      const name = key.slice(STORAGE_PREFIX.length);
      out[name] = JSON.parse(localStorage.getItem(key)!) as SlicingConfig;
    } catch {
      // ignore malformed entries
    }
  }
  return out;
}

const initialState: SlicingState = { byName: hydrate() };

const slicingSlice = createSlice({
  name: "slicing",
  initialState,
  reducers: {
    setSlicing(state, action: PayloadAction<{ name: string; config: SlicingConfig }>) {
      state.byName[action.payload.name] = action.payload.config;
    },
    patchSlicing(
      state,
      action: PayloadAction<{ name: string; patch: Partial<SlicingConfig> }>,
    ) {
      const cur = state.byName[action.payload.name];
      if (cur) state.byName[action.payload.name] = { ...cur, ...action.payload.patch };
    },
    clearSlicing(state, action: PayloadAction<string>) {
      delete state.byName[action.payload];
    },
  },
});

export const STORAGE_PREFIX_EXPORT = STORAGE_PREFIX;
export const { setSlicing, patchSlicing, clearSlicing } = slicingSlice.actions;
export default slicingSlice.reducer;
