import { useEffect, useRef, useState } from "react";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { selectSelectedFont, selectEffectiveSlicing } from "../store/selectors";
import { setSlicing, clearSlicing } from "../store/slicingSlice";
import { loadImageData } from "../core/imageLoad";
import { gridDimensions } from "../core/fontLoader";
import { detectGrid } from "../core/detect";
import type { SlicingConfig } from "../core/types";

const FIELDS: { key: keyof SlicingConfig; label: string; min: number }[] = [
  { key: "cellW", label: "cellW", min: 1 },
  { key: "cellH", label: "cellH", min: 1 },
  { key: "offsetX", label: "offX", min: 0 },
  { key: "offsetY", label: "offY", min: 0 },
  { key: "gapX", label: "gapX", min: 0 },
  { key: "gapY", label: "gapY", min: 0 },
  { key: "columns", label: "cols(0=auto)", min: 0 },
  { key: "firstCodepoint", label: "firstCP", min: 0 },
  { key: "threshold", label: "thresh", min: 0 },
];

// Editable, persisted slicing config with a live grid overlay on the raw sheet.
// Any edit writes the full config into the slicing slice (keyed by font name),
// which the store persists to localStorage; "reset" drops the override back to
// the heuristic.
export default function SlicerEditor() {
  const dispatch = useAppDispatch();
  const font = useAppSelector(selectSelectedFont);
  const slicing = useAppSelector(selectEffectiveSlicing);
  const isOverride = useAppSelector((s) => (font ? !!s.slicing.byName[font.name] : false));
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<ImageData | null>(null);

  useEffect(() => {
    let cancelled = false;
    setImg(null);
    if (!font) return;
    loadImageData(`/assets/fonts/${font.path}`)
      .then((d) => {
        if (!cancelled) setImg(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [font?.path, font]);

  // Draw the sheet plus a grid overlay derived from the current slicing config.
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv || !img || !slicing) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    cv.width = img.width;
    cv.height = img.height;
    ctx.putImageData(img, 0, 0);
    const { cols, rows } = gridDimensions(img, slicing);
    ctx.strokeStyle = "rgba(90,200,255,0.7)";
    ctx.lineWidth = 1;
    for (let c = 0; c <= cols; c++) {
      const x = slicing.offsetX + c * (slicing.cellW + slicing.gapX) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, img.height);
      ctx.stroke();
    }
    for (let r = 0; r <= rows; r++) {
      const y = slicing.offsetY + r * (slicing.cellH + slicing.gapY) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(img.width, y);
      ctx.stroke();
    }
  }, [img, slicing]);

  if (!font || !slicing) return null;

  const update = (key: keyof SlicingConfig, value: number | boolean) => {
    dispatch(setSlicing({ name: font.name, config: { ...slicing, [key]: value } }));
  };

  const scale = img ? (img.width <= 200 ? 3 : img.width <= 400 ? 2 : 1) : 1;

  return (
    <details style={{ marginTop: 8 }}>
      <summary style={{ cursor: "pointer", fontSize: 12, opacity: 0.85 }}>
        Slicing editor — {font.name} {isOverride ? "(custom)" : "(heuristic)"}
      </summary>
      <div style={{ display: "flex", gap: 14, marginTop: 8, flexWrap: "wrap" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, maxWidth: 380, alignItems: "flex-end" }}>
          {FIELDS.map((f) => (
            <label key={f.key} style={{ fontSize: 11, display: "flex", flexDirection: "column" }}>
              <span style={{ opacity: 0.6 }}>{f.label}</span>
              <input
                type="number"
                min={f.min}
                value={slicing[f.key] as number}
                onChange={(e) => update(f.key, Number(e.target.value))}
                style={{ width: 64, fontSize: 12 }}
              />
            </label>
          ))}
          <label style={{ fontSize: 11, display: "flex", flexDirection: "column" }}>
            <span style={{ opacity: 0.6 }}>invert</span>
            <input
              type="checkbox"
              checked={slicing.invert}
              onChange={(e) => update("invert", e.target.checked)}
              style={{ width: 18, height: 18 }}
            />
          </label>
          <button
            onClick={() => dispatch(clearSlicing(font.name))}
            disabled={!isOverride}
            style={{ fontSize: 11, height: 22 }}
          >
            reset
          </button>
          <button
            onClick={() => {
              if (!img) return;
              const d = detectGrid(img);
              dispatch(
                setSlicing({
                  name: font.name,
                  config: { ...slicing, cellW: d.cellW, cellH: d.cellH, offsetX: 0, offsetY: 0, columns: 0 },
                }),
              );
            }}
            disabled={!img}
            title="Rough automatic cell-size guess — verify against the grid overlay and adjust"
            style={{ fontSize: 11, height: 22 }}
          >
            auto-detect (β)
          </button>
          <label
            style={{ fontSize: 11, display: "flex", flexDirection: "column", width: "100%" }}
          >
            <span style={{ opacity: 0.6 }}>
              charset (cell→char; blank = ASCII from firstCP)
            </span>
            <input
              type="text"
              spellCheck={false}
              value={slicing.charset ?? ""}
              placeholder="e.g. ABCDEFGHIJKLMNOPQRSTUVWXYZ for DUKEFONT-style"
              onChange={(e) =>
                dispatch(
                  setSlicing({
                    name: font.name,
                    config: { ...slicing, charset: e.target.value || undefined },
                  }),
                )
              }
              style={{
                width: "100%",
                fontSize: 12,
                fontFamily: "ui-monospace, monospace",
                background: "#0e1014",
                color: "#ddd",
                border: "1px solid #2a2e37",
              }}
            />
          </label>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div>
            <div style={{ fontSize: 10, opacity: 0.55, marginBottom: 2 }}>original</div>
            <div
              style={{
                overflow: "auto",
                maxWidth: 640,
                maxHeight: 200,
                border: "1px solid #2a2e37",
                background: "#000",
              }}
            >
              <img
                src={`/assets/fonts/${font.path}`}
                alt={font.name}
                style={{
                  imageRendering: "pixelated",
                  width: (img ? img.width : font.width) * scale,
                  height: (img ? img.height : font.height) * scale,
                  display: "block",
                }}
              />
            </div>
          </div>
          <div>
            <div style={{ fontSize: 10, opacity: 0.55, marginBottom: 2 }}>with slicing grid</div>
            <div
              style={{
                overflow: "auto",
                maxWidth: 640,
                maxHeight: 200,
                border: "1px solid #2a2e37",
                background: "#000",
              }}
            >
              <canvas
                ref={canvasRef}
                style={{
                  imageRendering: "pixelated",
                  width: (img ? img.width : 0) * scale,
                  height: (img ? img.height : 0) * scale,
                  display: "block",
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </details>
  );
}
