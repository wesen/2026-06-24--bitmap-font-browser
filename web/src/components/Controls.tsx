import { useAppDispatch, useAppSelector } from "../store/hooks";
import {
  CANVAS_PRESETS,
  setSize,
  setCustomSize,
  setZoom,
} from "../store/canvasSlice";
import {
  THEME_PRESETS,
  setFg,
  setBg,
  applyThemePreset,
  setPreserveColors,
} from "../store/themeSlice";
import { setText, applyPreset } from "../store/textSlice";
import { PRESETS } from "../data/presets";
import type { RGB } from "../core/types";

function rgbToHex([r, g, b]: RGB): string {
  const h = (n: number) => n.toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}
function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const label: React.CSSProperties = { fontSize: 11, opacity: 0.65, marginRight: 4 };
const group: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 6,
  paddingRight: 10,
  borderRight: "1px solid #2a2e37",
};

// The control bar: canvas size + zoom, theme colors, and live text + presets.
// Every control dispatches into the store; the preview reacts.
export default function Controls() {
  const dispatch = useAppDispatch();
  const canvas = useAppSelector((s) => s.canvas);
  const theme = useAppSelector((s) => s.theme);
  const text = useAppSelector((s) => s.text);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        {/* Canvas size */}
        <div style={group}>
          <span style={label}>canvas</span>
          <select
            value={canvas.sizeId}
            onChange={(e) => dispatch(setSize(e.target.value))}
            style={{ fontSize: 12 }}
          >
            {CANVAS_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
            <option value="custom">Custom…</option>
          </select>
          {canvas.sizeId === "custom" && (
            <>
              <input
                type="number"
                min={1}
                value={canvas.w}
                onChange={(e) =>
                  dispatch(setCustomSize({ w: Number(e.target.value), h: canvas.h }))
                }
                style={{ width: 56, fontSize: 12 }}
              />
              <span style={{ opacity: 0.5 }}>×</span>
              <input
                type="number"
                min={1}
                value={canvas.h}
                onChange={(e) =>
                  dispatch(setCustomSize({ w: canvas.w, h: Number(e.target.value) }))
                }
                style={{ width: 56, fontSize: 12 }}
              />
            </>
          )}
        </div>

        {/* Zoom */}
        <div style={group}>
          <span style={label}>zoom</span>
          <input
            type="number"
            min={1}
            max={8}
            value={canvas.zoom}
            onChange={(e) => dispatch(setZoom(Number(e.target.value)))}
            style={{ width: 48, fontSize: 12 }}
          />
        </div>

        {/* Theme */}
        <div style={{ ...group, borderRight: "none" }}>
          <span style={label}>theme</span>
          {THEME_PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => dispatch(applyThemePreset(p.id))}
              title={p.label}
              style={{
                width: 18,
                height: 18,
                padding: 0,
                cursor: "pointer",
                border: "1px solid #2a2e37",
                background: `rgb(${p.bg[0]},${p.bg[1]},${p.bg[2]})`,
                color: `rgb(${p.fg[0]},${p.fg[1]},${p.fg[2]})`,
                fontSize: 11,
              }}
            >
              A
            </button>
          ))}
          <input
            type="color"
            value={rgbToHex(theme.fg)}
            onChange={(e) => dispatch(setFg(hexToRgb(e.target.value)))}
            title="foreground"
          />
          <input
            type="color"
            value={rgbToHex(theme.bg)}
            onChange={(e) => dispatch(setBg(hexToRgb(e.target.value)))}
            title="background"
          />
        </div>

        {/* Color mode */}
        <label style={{ ...group, borderRight: "none", fontSize: 11, gap: 4 }}>
          <input
            type="checkbox"
            checked={theme.preserveColors}
            onChange={(e) => dispatch(setPreserveColors(e.target.checked))}
          />
          preserve font colors
        </label>
      </div>

      {/* Live text + presets */}
      <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
        <select
          value={text.presetId}
          onChange={(e) => dispatch(applyPreset(e.target.value))}
          style={{ fontSize: 12 }}
        >
          {PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
          <option value="custom">Custom</option>
        </select>
        <textarea
          value={text.value}
          onChange={(e) => dispatch(setText(e.target.value))}
          spellCheck={false}
          rows={3}
          style={{
            flex: 1,
            fontFamily: "ui-monospace, monospace",
            fontSize: 12,
            resize: "vertical",
            background: "#0e1014",
            color: "#ddd",
            border: "1px solid #2a2e37",
          }}
        />
      </div>
    </div>
  );
}
