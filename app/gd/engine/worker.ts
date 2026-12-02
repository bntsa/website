/// <reference lib="webworker" />
import { parseLevel, Level } from "./level";
import { tolerance } from "./physics";
import { analyse, DEFAULT_OPTIONS, explore, Graph, Path, THOROUGH_OPTIONS, variant } from "./search";

/**
 * Attempts, cheapest first, until one finds a route. A wider search helps
 * when two routes compete for the per-tick budget; hazard tolerance helps
 * when the re-implemented physics makes a passable gap impassable by a hair.
 * Each attempt is a full re-run, so only levels that fail pay for it.
 */
const ATTEMPTS: { thorough: boolean; tol: number }[] = [
  { thorough: false, tol: 0 },
  { thorough: true, tol: 0 },
  { thorough: false, tol: 1 },
  { thorough: false, tol: 2 },
  { thorough: false, tol: 3 },
];
const THOROUGH_ATTEMPTS = [0, 1, 2, 3].map((tol) => ({ thorough: true, tol }));

/**
 * Runs the search off the main thread. Messages in:
 *   { type: "analyse", levelString, thorough }
 *   { type: "variant", id, event, at, horizon }   (needs a finished analysis)
 * Messages out:
 *   { type: "progress", ... } | { type: "done", ... } | { type: "variant", ... } | { type: "error", message }
 */

let level: Level | null = null;
/** The finished route per player (one entry unless a two-player level is split). */
let paths: Path[] = [];

const ctx = self as unknown as DedicatedWorkerGlobalScope;

interface GraphInfo {
  states: number;
  ticks: number;
  pruned: number;
  prunedFrames: number;
  exploreMs: number;
  failure: Graph["failure"];
  truncated: string | null;
  possible: boolean;
  tolerance: number;
  thorough: boolean;
}

/** Searches until an attempt finds a way through, then routes it. */
function run(lv: Level, thoroughOnly: boolean, player?: number): { info: GraphInfo; path: Path | null } {
  const t0 = performance.now();
  let g: Graph | null = null;
  let firstFailure: Graph["failure"] = null;
  let usedThorough = false;
  const attempts = thoroughOnly ? THOROUGH_ATTEMPTS : ATTEMPTS;
  for (let a = 0; a < attempts.length; a++) {
    const { thorough, tol } = attempts[a];
    tolerance.hazard = tol;
    usedThorough = thorough;
    g = null; // let the previous attempt's graph be collected first
    g = explore(lv, { ...(thorough ? THOROUGH_OPTIONS : DEFAULT_OPTIONS), player }, (p) =>
      ctx.postMessage({ type: "progress", ...p, tolerance: tol, thorough, attempt: a, player }),
    );
    if (a === 0) firstFailure = g.failure;
    if (g.alive[0] === 1) break;
  }
  const gg = g!;
  const info: GraphInfo = {
    states: gg.total,
    ticks: gg.frameStart.length - 1,
    pruned: gg.pruned,
    prunedFrames: gg.prunedFrames,
    exploreMs: performance.now() - t0,
    failure: firstFailure ?? gg.failure,
    truncated: gg.truncated,
    possible: gg.alive[0] === 1,
    tolerance: tolerance.hazard,
    thorough: usedThorough,
  };
  if (!info.possible) return { info, path: null };
  ctx.postMessage({ type: "routing", states: gg.total, player });
  return { info, path: analyse(gg) };
}

ctx.onmessage = (ev: MessageEvent) => {
  const msg = ev.data;
  try {
    if (msg.type === "analyse") {
      level = parseLevel(msg.levelString);
      paths = [];
      if (level.platformer) {
        ctx.postMessage({ type: "error", message: "Platformer levels can't be analysed: there's no fixed path to time clicks against." });
        return;
      }
      // Two-player levels: each icon has its own button, so each is its own run.
      const players = level.splitPlayers ? [1, 2] : [undefined];
      const infos: GraphInfo[] = [];
      for (const pl of players) {
        const r = run(level, !!msg.thorough, pl);
        infos.push(r.info);
        if (!r.path) {
          ctx.postMessage({ type: "done", graph: { ...r.info, player: pl }, path: null });
          return;
        }
        paths.push(r.path);
      }
      const graphInfo = {
        ...infos[0],
        states: infos.reduce((n, i) => n + i.states, 0),
        exploreMs: infos.reduce((n, i) => n + i.exploreMs, 0),
        pruned: infos.reduce((n, i) => n + i.pruned, 0),
        tolerance: Math.max(...infos.map((i) => i.tolerance)),
        thorough: infos.some((i) => i.thorough),
      };
      const p = paths[0];
      const q = paths[1];
      const n = q ? Math.min(p.xs.length, q.xs.length) : p.xs.length;
      ctx.postMessage({
        type: "done",
        graph: graphInfo,
        path: q
          ? {
              xs: p.xs.slice(0, n),
              ys: p.ys.slice(0, n),
              info: p.info.slice(0, n),
              ys2: q.ys.slice(0, n),
              info2: q.info.slice(0, n),
              inputs: p.inputs,
              inputs2: q.inputs,
              events: [...p.events, ...q.events].sort((a, b) => a.tick - b.tick),
              won: p.won && q.won,
            }
          : {
              xs: p.xs,
              ys: p.ys,
              info: p.info,
              ys2: p.ys2,
              info2: p.info2,
              inputs: p.inputs,
              events: p.events,
              won: p.won,
            },
      });
    } else if (msg.type === "variant") {
      if (!level || paths.length === 0) return;
      const path = paths.find((p) => p.player === msg.event.player) ?? paths[0];
      const r = variant(level, path, msg.event, msg.at, msg.horizon);
      // A split second player's trajectory is drawn as the second icon.
      ctx.postMessage(
        path.player === 2 ? { type: "variant", id: msg.id, xs: r.xs, ys: r.ys.map(() => NaN), ys2: r.ys, died: r.died } : { type: "variant", id: msg.id, ...r },
      );
    }
  } catch (e) {
    ctx.postMessage({ type: "error", message: (e as Error).message || String(e) });
  }
};
