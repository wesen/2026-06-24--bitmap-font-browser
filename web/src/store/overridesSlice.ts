import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import type { SlicingConfig } from "../core/types";

// Per-font slicing overrides shipped with the assets (assets/fonts/overrides.json),
// produced by the analysis pipeline (deterministic detection + vision verify) or
// curated by hand. Each value is a PARTIAL slicing config merged over the
// heuristic; a user's localStorage override still wins over this (see selectors).
export type FontOverride = Partial<SlicingConfig> & {
  note?: string;
  status?: "verified" | "vision" | "manual" | "needs-review";
};

export interface OverridesState {
  byName: Record<string, FontOverride>;
  status: "idle" | "loading" | "ready" | "absent";
}

const initialState: OverridesState = { byName: {}, status: "idle" };

/** Load assets/fonts/overrides.json; tolerate a missing file (404 -> empty). */
export const loadOverrides = createAsyncThunk<Record<string, FontOverride>>(
  "overrides/load",
  async () => {
    const res = await fetch("/assets/fonts/overrides.json");
    if (!res.ok) return {};
    try {
      return (await res.json()) as Record<string, FontOverride>;
    } catch {
      return {};
    }
  },
);

const overridesSlice = createSlice({
  name: "overrides",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(loadOverrides.pending, (state) => {
        state.status = "loading";
      })
      .addCase(loadOverrides.fulfilled, (state, action) => {
        state.byName = action.payload;
        state.status = Object.keys(action.payload).length > 0 ? "ready" : "absent";
      })
      .addCase(loadOverrides.rejected, (state) => {
        state.status = "absent";
      });
  },
});

export default overridesSlice.reducer;
