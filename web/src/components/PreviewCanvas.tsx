import { useEffect, useMemo, useRef, useState } from "react";
import { useAppSelector } from "../store/hooks";
import { selectSelectedFont, selectEffectiveSlicing } from "../store/selectors";
import { loadImageData } from "../core/imageLoad";
import { loadGlyphSet } from "../core/fontLoader";
import { renderText, gridFor } from "../core/renderer";

// How many CSS pixels per framebuffer pixel (integer, keeps it crisp).
const DISPLAY_SCALE = 2;

// Renders the selected font into a real framebuffer and blits it to a canvas.
// Pure pipeline: selected font -> sheet ImageData -> GlyphSet -> renderText ->
// putImageData. Re-slices only when the sheet or slicing changes; re-renders
// when text/canvas/theme/zoom change.
export default function PreviewCanvas() {
  const font = useAppSelector(selectSelectedFont);
  const slicing = useAppSelector(selectEffectiveSlicing);
  const canvas = useAppSelector((s) => s.canvas);
  const theme = useAppSelector((s) => s.theme);
  const text = useAppSelector((s) => s.text.value);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [image, setImage] = useState<ImageData | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Load the sheet image whenever the selected font changes.
  useEffect(() => {
    let cancelled = false;
    setImage(null);
    setError(null);
    if (!font) return;
    loadImageData(`/assets/fonts/${font.path}`)
      .then((data) => {
        if (!cancelled) setImage(data);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [font?.path, font]);

  // Re-slice when the sheet or slicing config changes. Capture source colors
  // when color-preserving mode is on.
  const glyphs = useMemo(() => {
    if (!image || !slicing) return null;
    return loadGlyphSet(image, slicing, theme.preserveColors);
  }, [image, slicing, theme.preserveColors]);

  // Render to the canvas whenever inputs change.
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv || !glyphs) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const out = ctx.createImageData(canvas.w, canvas.h);
    const fb = { w: canvas.w, h: canvas.h, data: out.data };
    renderText(
      {
        glyphs,
        text,
        canvasW: canvas.w,
        canvasH: canvas.h,
        zoom: canvas.zoom,
        fg: theme.fg,
        bg: theme.bg,
        wrap: true,
        colorMode: theme.preserveColors ? "source" : "mask",
      },
      fb,
    );
    ctx.putImageData(out, 0, 0);
  }, [glyphs, text, canvas.w, canvas.h, canvas.zoom, theme.fg, theme.bg, theme.preserveColors]);

  const grid =
    slicing && font ? gridFor(slicing, canvas.w, canvas.h, canvas.zoom) : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-start" }}>
      <div style={{ fontSize: 12, opacity: 0.75 }}>
        {font ? (
          <>
            <strong>{font.name}</strong> · cell {slicing?.cellW}×{slicing?.cellH}
            {slicing && font.cellSource === "unknown" ? " (guessed — edit slicing)" : ""} ·{" "}
            {canvas.w}×{canvas.h} canvas @{canvas.zoom}× ·{" "}
            {grid ? `${grid.cols}×${grid.rows} grid` : ""}
          </>
        ) : (
          "no font selected"
        )}
      </div>

      {error ? (
        <div style={{ color: "#ff6b6b", fontSize: 12 }}>error: {error}</div>
      ) : !glyphs ? (
        <div style={{ fontSize: 12, opacity: 0.6 }}>loading…</div>
      ) : null}

      <canvas
        ref={canvasRef}
        width={canvas.w}
        height={canvas.h}
        style={{
          imageRendering: "pixelated",
          width: canvas.w * DISPLAY_SCALE,
          height: canvas.h * DISPLAY_SCALE,
          border: "1px solid #2a2e37",
          background: `rgb(${theme.bg[0]},${theme.bg[1]},${theme.bg[2]})`,
        }}
      />
    </div>
  );
}
