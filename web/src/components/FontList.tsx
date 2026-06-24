import { useMemo } from "react";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { selectFont, setQuery } from "../store/fontsSlice";
import { gridFor } from "../core/renderer";
import type { FontDescriptor } from "../core/types";

// Cap rendered rows so a pathological filter ("" -> 817 rows) stays snappy.
const MAX_ROWS = 400;

function dimsBadge(f: FontDescriptor, canvasW: number, canvasH: number, zoom: number): string {
  if (f.cellW == null || f.cellH == null) return "?×?";
  const grid = gridFor({ cellW: f.cellW, cellH: f.cellH }, canvasW, canvasH, zoom);
  return `${f.cellW}×${f.cellH} · ${grid.cols}×${grid.rows} grid`;
}

// The left pane: search box + scrollable list. Each row shows the font name,
// its cell size, and the grid it yields on the current canvas/zoom — the
// at-a-glance "dimensions" feedback from the brief.
export default function FontList() {
  const dispatch = useAppDispatch();
  const manifest = useAppSelector((s) => s.fonts.manifest);
  const query = useAppSelector((s) => s.fonts.query);
  const selected = useAppSelector((s) => s.fonts.selected);
  const canvas = useAppSelector((s) => s.canvas);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return manifest;
    return manifest.filter((f) => f.name.toLowerCase().includes(q));
  }, [manifest, query]);

  const shown = filtered.slice(0, MAX_ROWS);

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <input
        type="search"
        placeholder={`search ${manifest.length} fonts…`}
        value={query}
        onChange={(e) => dispatch(setQuery(e.target.value))}
        style={{
          fontSize: 12,
          padding: "4px 6px",
          marginBottom: 6,
          background: "#0e1014",
          color: "#ddd",
          border: "1px solid #2a2e37",
        }}
      />
      <div style={{ fontSize: 10, opacity: 0.5, marginBottom: 4 }}>
        {filtered.length} match{filtered.length === 1 ? "" : "es"}
        {filtered.length > MAX_ROWS ? ` (showing ${MAX_ROWS})` : ""}
      </div>
      <div style={{ overflow: "auto", flex: 1 }}>
        {shown.map((f) => {
          const isSel = f.name === selected;
          return (
            <button
              key={f.path}
              onClick={() => dispatch(selectFont(f.name))}
              title={f.path}
              style={{
                display: "block",
                width: "100%",
                textAlign: "left",
                cursor: "pointer",
                border: "none",
                borderLeft: isSel ? "3px solid #5cf" : "3px solid transparent",
                padding: "4px 6px",
                background: isSel ? "#1c2230" : "transparent",
                color: "#ddd",
                fontFamily: "ui-monospace, monospace",
              }}
            >
              <div style={{ fontSize: 12, display: "flex", justifyContent: "space-between" }}>
                <span>{f.name}</span>
                {f.pack === "font-pack" && (
                  <span style={{ opacity: 0.4, fontSize: 10 }}>pack</span>
                )}
              </div>
              <div
                style={{
                  fontSize: 10,
                  opacity: 0.6,
                  color: f.cellSource === "unknown" ? "#e0a060" : undefined,
                }}
              >
                {dimsBadge(f, canvas.w, canvas.h, canvas.zoom)}
                {f.cellSource === "unknown" ? " · needs slicing" : ""}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
