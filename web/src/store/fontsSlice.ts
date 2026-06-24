import { createSlice, createAsyncThunk, type PayloadAction } from "@reduxjs/toolkit";
import type { FontDescriptor, Manifest } from "../core/types";

export interface FontsState {
  manifest: FontDescriptor[];
  selected: string | null; // font name
  query: string;
  status: "idle" | "loading" | "ready" | "error";
  error: string | null;
}

const initialState: FontsState = {
  manifest: [],
  selected: null,
  query: "",
  status: "idle",
  error: null,
};

/** Load the font catalog from the Go backend (/api/fonts). */
export const loadManifest = createAsyncThunk<Manifest>("fonts/loadManifest", async () => {
  const res = await fetch("/api/fonts");
  if (!res.ok) throw new Error(`/api/fonts ${res.status}`);
  return (await res.json()) as Manifest;
});

const fontsSlice = createSlice({
  name: "fonts",
  initialState,
  reducers: {
    selectFont(state, action: PayloadAction<string>) {
      state.selected = action.payload;
    },
    setQuery(state, action: PayloadAction<string>) {
      state.query = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loadManifest.pending, (state) => {
        state.status = "loading";
        state.error = null;
      })
      .addCase(loadManifest.fulfilled, (state, action) => {
        state.status = "ready";
        state.manifest = action.payload.fonts;
        if (!state.selected && action.payload.fonts.length > 0) {
          // default to the first sheet that auto-resolved a cell size
          const firstResolved =
            action.payload.fonts.find((f) => f.cellSource !== "unknown") ??
            action.payload.fonts[0];
          state.selected = firstResolved.name;
        }
      })
      .addCase(loadManifest.rejected, (state, action) => {
        state.status = "error";
        state.error = action.error.message ?? "failed to load manifest";
      });
  },
});

export const { selectFont, setQuery } = fontsSlice.actions;
export default fontsSlice.reducer;
