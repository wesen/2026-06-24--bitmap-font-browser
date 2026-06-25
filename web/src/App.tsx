import { useEffect } from "react";
import { useAppDispatch, useAppSelector } from "./store/hooks";
import { loadManifest } from "./store/fontsSlice";
import { loadOverrides } from "./store/overridesSlice";
import PreviewCanvas from "./components/PreviewCanvas";
import Controls from "./components/Controls";
import FontList from "./components/FontList";
import SlicerEditor from "./components/SlicerEditor";

// Phase 2 app shell: 3-pane layout that loads the font catalog on boot. The
// panes are filled in by later phases (FontList, Controls, PreviewCanvas,
// SlicerEditor); for now they show wiring/status so the scaffold is runnable.
export default function App() {
  const dispatch = useAppDispatch();
  const status = useAppSelector((s) => s.fonts.status);
  const error = useAppSelector((s) => s.fonts.error);
  const count = useAppSelector((s) => s.fonts.manifest.length);
  const selected = useAppSelector((s) => s.fonts.selected);

  useEffect(() => {
    dispatch(loadManifest());
    dispatch(loadOverrides());
  }, [dispatch]);

  return (
    <div
      style={{
        fontFamily: "ui-monospace, Menlo, Consolas, monospace",
        display: "grid",
        gridTemplateColumns: "260px 1fr",
        gridTemplateRows: "auto 1fr",
        height: "100vh",
        color: "#ddd",
        background: "#15171c",
      }}
    >
      <header
        style={{
          gridColumn: "1 / 3",
          padding: "8px 12px",
          borderBottom: "1px solid #2a2e37",
          display: "flex",
          gap: 12,
          alignItems: "baseline",
        }}
      >
        <strong>Bitmap Font Browser</strong>
        <span style={{ opacity: 0.6, fontSize: 12 }}>
          {status === "ready"
            ? `${count} fonts · selected: ${selected ?? "—"}`
            : status === "error"
              ? `error: ${error}`
              : "loading catalog…"}
        </span>
      </header>

      <aside style={{ borderRight: "1px solid #2a2e37", overflow: "hidden", padding: 8 }}>
        {status === "ready" ? (
          <FontList />
        ) : (
          <div style={{ opacity: 0.6, fontSize: 12 }}>loading…</div>
        )}
      </aside>

      <main style={{ display: "grid", gridTemplateRows: "auto 1fr", overflow: "hidden" }}>
        <div style={{ padding: 8, borderBottom: "1px solid #2a2e37" }}>
          {status === "ready" ? (
            <>
              <Controls />
              <SlicerEditor />
            </>
          ) : (
            <span style={{ opacity: 0.6, fontSize: 12 }}>Controls</span>
          )}
        </div>
        <div style={{ overflow: "auto", padding: 12 }}>
          {status === "ready" ? (
            <PreviewCanvas />
          ) : (
            <span style={{ opacity: 0.6, fontSize: 12 }}>waiting for catalog…</span>
          )}
        </div>
      </main>
    </div>
  );
}
