import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { RGB } from "../core/types";

// Foreground/background colors used to recolor the binarized glyphs. Presets
// evoke classic phosphor/terminal looks.
export interface ThemeState {
  fg: RGB;
  bg: RGB;
  // When true (default), render the font's exact source colors. When false,
  // mask glyphs to fg/bg (the 1-bit/firmware look).
  preserveColors: boolean;
}

export interface ThemePreset {
  id: string;
  label: string;
  fg: RGB;
  bg: RGB;
}

export const THEME_PRESETS: ThemePreset[] = [
  { id: "green", label: "Green phosphor", fg: [80, 255, 120], bg: [4, 16, 8] },
  { id: "amber", label: "Amber", fg: [255, 176, 0], bg: [16, 8, 0] },
  { id: "mono", label: "Black on white", fg: [16, 16, 16], bg: [240, 240, 240] },
  { id: "white", label: "White on black", fg: [235, 235, 235], bg: [10, 10, 10] },
];

const initialState: ThemeState = {
  fg: THEME_PRESETS[0].fg,
  bg: THEME_PRESETS[0].bg,
  preserveColors: true,
};

const themeSlice = createSlice({
  name: "theme",
  initialState,
  reducers: {
    setFg(state, action: PayloadAction<RGB>) {
      state.fg = action.payload;
    },
    setBg(state, action: PayloadAction<RGB>) {
      state.bg = action.payload;
    },
    applyThemePreset(state, action: PayloadAction<string>) {
      const preset = THEME_PRESETS.find((p) => p.id === action.payload);
      if (preset) {
        state.fg = preset.fg;
        state.bg = preset.bg;
      }
    },
    setPreserveColors(state, action: PayloadAction<boolean>) {
      state.preserveColors = action.payload;
    },
  },
});

export const { setFg, setBg, applyThemePreset, setPreserveColors } = themeSlice.actions;
export default themeSlice.reducer;
