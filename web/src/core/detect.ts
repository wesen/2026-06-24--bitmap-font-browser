import { backgroundColor, inkDistance, type ImageDataLike } from "./fontLoader";

// Deterministic cell-size detection for sheets the filename/divisor heuristic
// can't resolve. We project ink onto the X and Y axes and find the dominant
// period via normalized autocorrelation — the glyph grid repeats with the cell
// size, so the projection is (approximately) periodic with period = cell size.
// Offsets default to 0 (cell 0 is usually a blank space at the top-left).

export interface GridDetection {
  cellW: number;
  cellH: number;
  offsetX: number;
  offsetY: number;
  confidence: number; // 0..1, the weaker of the two axis autocorrelation scores
}

/** Ink-count projection onto the X axis (per column) and Y axis (per row). */
export function projections(
  img: ImageDataLike,
  threshold = 128,
): { col: number[]; row: number[] } {
  const bg = backgroundColor(img);
  const col = new Array<number>(img.width).fill(0);
  const row = new Array<number>(img.height).fill(0);
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      if (inkDistance(img, x, y, bg) >= threshold) {
        col[x]++;
        row[y]++;
      }
    }
  }
  return { col, row };
}

/**
 * Dominant period of a 1-D signal via normalized autocorrelation, searching
 * [min,max]. Returns the SMALLEST period within 95% of the best score (so we
 * pick the fundamental, not a harmonic) plus that score.
 */
export function dominantPeriod(
  signal: number[],
  min: number,
  max: number,
): { period: number; score: number } {
  const n = signal.length;
  if (n < min * 2) return { period: Math.max(min, n), score: 0 };
  const mean = signal.reduce((a, b) => a + b, 0) / n;
  const c = signal.map((v) => v - mean);
  let energy = 0;
  for (let i = 0; i < n; i++) energy += c[i] * c[i];
  if (energy === 0) return { period: min, score: 0 };

  const scores: { period: number; score: number }[] = [];
  const hi = Math.min(max, Math.floor(n / 2));
  for (let p = min; p <= hi; p++) {
    let s = 0;
    for (let i = 0; i + p < n; i++) s += c[i] * c[i + p];
    scores.push({ period: p, score: s / energy });
  }
  if (scores.length === 0) return { period: min, score: 0 };
  const best = scores.reduce((a, b) => (b.score > a.score ? b : a));
  // prefer the smallest period that is "as good as" the best (fundamental)
  const fundamental = scores.find((s) => s.score >= best.score * 0.95) ?? best;
  return { period: fundamental.period, score: best.score };
}

function centered(signal: number[]): { c: number[]; energy: number } {
  const n = signal.length;
  const mean = signal.reduce((a, b) => a + b, 0) / n;
  const c = signal.map((v) => v - mean);
  let energy = 0;
  for (let i = 0; i < n; i++) energy += c[i] * c[i];
  return { c, energy };
}

function autocorrAtLag(c: number[], energy: number, p: number): number {
  if (energy === 0 || p >= c.length) return 0;
  let s = 0;
  for (let i = 0; i + p < c.length; i++) s += c[i] * c[i + p];
  return s / energy;
}

function divisorsInRange(n: number, min: number, max: number): number[] {
  const out: number[] = [];
  for (let d = min; d <= Math.min(max, n); d++) if (n % d === 0) out.push(d);
  return out;
}

/**
 * Best cell period along one axis: the divisor of `fullLen` (so the grid tiles
 * the sheet exactly) with the strongest autocorrelation. Constraining to
 * divisors avoids latching onto intra-glyph harmonics (a real problem on short,
 * gutterless sheets — see the diary).
 */
function bestDivisorPeriod(
  signal: number[],
  fullLen: number,
  min = 4,
  max = 64,
): { period: number; score: number } {
  const { c, energy } = centered(signal);
  const cands = divisorsInRange(fullLen, min, max);
  let bestScore = -Infinity;
  const scored = cands.map((d) => {
    const score = autocorrAtLag(c, energy, d);
    if (score > bestScore) bestScore = score;
    return { period: d, score };
  });
  // Prefer the SMALLEST divisor within 90% of the best (the fundamental, not a
  // harmonic / multiple).
  const fundamental = scored.find((s) => s.score >= bestScore * 0.9);
  return fundamental ?? { period: cands[0] ?? min, score: bestScore };
}

/**
 * Detect the glyph grid (cell size) of a sheet — BEST EFFORT ONLY. On real
 * bitmap fonts the projection signal is dominated by intra-glyph structure
 * (e.g. for 16X16-F1 the true height-16 autocorrelation is ~0.03 while period-4
 * scores 0.53), so this is unreliable; it exists as a rough starting guess for
 * the ~15% of sheets the filename/divisor heuristic can't resolve. We bias to a
 * square cell (the common case) and let the user verify against the live grid
 * overlay. For trustworthy results use the manifest heuristic + vision verify
 * pipeline; see the diary.
 */
export function detectGrid(img: ImageDataLike, threshold = 128): GridDetection {
  const { col, row } = projections(img, threshold);
  const cw = bestDivisorPeriod(col, img.width);
  // Height autocorrelation is unreliable; default to a square cell when the
  // width divides the height, else fall back to the row estimate.
  let ch: { period: number; score: number };
  if (img.height % cw.period === 0) {
    ch = { period: cw.period, score: cw.score };
  } else {
    ch = bestDivisorPeriod(row, img.height);
  }
  return {
    cellW: cw.period,
    cellH: ch.period,
    offsetX: 0,
    offsetY: 0,
    confidence: Math.max(0, cw.score),
  };
}
