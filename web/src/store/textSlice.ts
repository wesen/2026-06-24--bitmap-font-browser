import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { PRESETS } from "../data/presets";

export interface TextState {
  value: string;
  presetId: string;
}

const initialState: TextState = {
  value: PRESETS[0].text,
  presetId: PRESETS[0].id,
};

const textSlice = createSlice({
  name: "text",
  initialState,
  reducers: {
    setText(state, action: PayloadAction<string>) {
      state.value = action.payload;
      state.presetId = "custom";
    },
    applyPreset(state, action: PayloadAction<string>) {
      const preset = PRESETS.find((p) => p.id === action.payload);
      if (preset) {
        state.presetId = preset.id;
        state.value = preset.text;
      }
    },
  },
});

export const { setText, applyPreset } = textSlice.actions;
export default textSlice.reducer;
