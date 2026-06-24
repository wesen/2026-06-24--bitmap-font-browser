import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

// Canvas (the simulated screen). Default is the PicoCalc's 320x320 display.
export interface CanvasState {
  sizeId: string; // preset id or "custom"
  w: number;
  h: number;
  zoom: number; // integer >= 1
}

export interface CanvasPreset {
  id: string;
  label: string;
  w: number;
  h: number;
}

export const CANVAS_PRESETS: CanvasPreset[] = [
  { id: "320", label: "PicoCalc 320×320", w: 320, h: 320 },
  { id: "240", label: "240×240", w: 240, h: 240 },
  { id: "128", label: "128×128", w: 128, h: 128 },
  { id: "320x240", label: "320×240", w: 320, h: 240 },
];

const initialState: CanvasState = { sizeId: "320", w: 320, h: 320, zoom: 1 };

const canvasSlice = createSlice({
  name: "canvas",
  initialState,
  reducers: {
    setSize(state, action: PayloadAction<string>) {
      const preset = CANVAS_PRESETS.find((p) => p.id === action.payload);
      if (preset) {
        state.sizeId = preset.id;
        state.w = preset.w;
        state.h = preset.h;
      } else {
        state.sizeId = "custom";
      }
    },
    setCustomSize(state, action: PayloadAction<{ w: number; h: number }>) {
      state.sizeId = "custom";
      state.w = Math.max(1, Math.floor(action.payload.w));
      state.h = Math.max(1, Math.floor(action.payload.h));
    },
    setZoom(state, action: PayloadAction<number>) {
      state.zoom = Math.max(1, Math.floor(action.payload));
    },
  },
});

export const { setSize, setCustomSize, setZoom } = canvasSlice.actions;
export default canvasSlice.reducer;
