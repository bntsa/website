import type { ClickEvent } from "./search";
import { TPS } from "./physics";

export const TICK_MS = 1000 / TPS;

export interface Rating {
  key: "perfect" | "extreme" | "tight" | "fair" | "easy";
  label: string;
  color: string;
}

/** Window buckets, in 240 Hz ticks. 4 ticks is one frame at 60 fps. */
export const RATINGS: (Rating & { max: number })[] = [
  { key: "perfect", label: "Frame-perfect", color: "#ff3b5c", max: 1 },
  { key: "extreme", label: "Extreme (≤ 1 frame at 60 fps)", color: "#ff7a3d", max: 4 },
  { key: "tight", label: "Tight (≤ 50 ms)", color: "#ffc23d", max: 12 },
  { key: "fair", label: "Fair (≤ 100 ms)", color: "#b6e35a", max: 24 },
  { key: "easy", label: "Comfortable", color: "#4fd1a1", max: Infinity },
];

export function rate(window: number): Rating {
  return RATINGS.find((r) => window <= r.max)!;
}

/** Standard normal CDF (Abramowitz–Stegun 7.1.26 via erf). */
function phi(z: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(z / Math.SQRT2));
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-(z * z) / 2);
  return z >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

/**
 * Chance of landing one input inside its window when aiming at its middle,
 * if the player's timing error is normal with spread `sigmaMs`.
 */
export function hitChance(e: ClickEvent, sigmaMs: number): number {
  if (sigmaMs <= 0) return 1;
  const half = (e.window / 2) * TICK_MS;
  return Math.max(0, 2 * phi(half / sigmaMs) - 1);
}

export interface Summary {
  decisions: number;
  presses: number;
  releases: number;
  min: number;
  median: number;
  mean: number;
  p10: number;
  buckets: { rating: Rating; count: number }[];
  hardest: ClickEvent[];
  byMode: Map<number, { count: number; median: number; min: number }>;
  approxShare: number;
}

export function summarise(events: ClickEvent[]): Summary {
  const d = events.filter((e) => e.decision);
  const w = d.map((e) => e.window).sort((a, b) => a - b);
  const q = (p: number) => (w.length ? w[Math.min(w.length - 1, Math.floor(p * w.length))] : 0);
  const byMode = new Map<number, number[]>();
  for (const e of d) {
    const arr = byMode.get(e.mode) ?? [];
    arr.push(e.window);
    byMode.set(e.mode, arr);
  }
  const modeStats = new Map<number, { count: number; median: number; min: number }>();
  for (const [m, arr] of byMode) {
    arr.sort((a, b) => a - b);
    modeStats.set(m, { count: arr.length, median: arr[arr.length >> 1], min: arr[0] });
  }
  return {
    decisions: d.length,
    presses: d.filter((e) => e.kind === "press").length,
    releases: d.filter((e) => e.kind === "release").length,
    min: w[0] ?? 0,
    median: q(0.5),
    mean: w.length ? w.reduce((s, x) => s + x, 0) / w.length : 0,
    p10: q(0.1),
    buckets: RATINGS.map((r, i) => ({
      rating: r,
      count: w.filter((x) => x <= r.max && (i === 0 || x > RATINGS[i - 1].max)).length,
    })),
    hardest: [...d].sort((a, b) => a.window - b.window || a.tick - b.tick).slice(0, 8),
    byMode: modeStats,
    approxShare: d.length ? d.filter((e) => e.approx).length / d.length : 0,
  };
}

/** Probability of passing every decision in one attempt. */
export function passChance(events: ClickEvent[], sigmaMs: number): number {
  let p = 1;
  for (const e of events) if (e.decision) p *= hitChance(e, sigmaMs);
  return p;
}

export function fmtMs(ticks: number): string {
  const ms = ticks * TICK_MS;
  return ms >= 100 ? `${Math.round(ms)} ms` : `${ms.toFixed(1)} ms`;
}

export function fmtTime(tick: number): string {
  const s = tick / TPS;
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(2).padStart(5, "0")}`;
}
