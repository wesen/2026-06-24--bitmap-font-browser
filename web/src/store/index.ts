import { configureStore } from "@reduxjs/toolkit";
import fonts from "./fontsSlice";
import slicing, { STORAGE_PREFIX_EXPORT } from "./slicingSlice";
import canvas from "./canvasSlice";
import text from "./textSlice";
import theme from "./themeSlice";
import overrides from "./overridesSlice";

export const store = configureStore({
  reducer: { fonts, slicing, canvas, text, theme, overrides },
});

// Write slicing overrides through to localStorage whenever they change.
let lastSlicing = store.getState().slicing.byName;
store.subscribe(() => {
  const next = store.getState().slicing.byName;
  if (next === lastSlicing) return;
  lastSlicing = next;
  if (typeof localStorage === "undefined") return;
  // Upsert changed entries.
  for (const [name, cfg] of Object.entries(next)) {
    localStorage.setItem(STORAGE_PREFIX_EXPORT + name, JSON.stringify(cfg));
  }
  // Remove entries that were cleared.
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i);
    if (!key || !key.startsWith(STORAGE_PREFIX_EXPORT)) continue;
    const name = key.slice(STORAGE_PREFIX_EXPORT.length);
    if (!(name in next)) localStorage.removeItem(key);
  }
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
