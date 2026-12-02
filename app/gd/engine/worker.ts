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
let path: Path | null = null;

const ctx = self as unknown as DedicatedWorkerGlobalScope;

ctx.onmessage = (ev: MessageEvent) => {
  const msg = ev.data;
  try {
    if (msg.type === "analyse") {
      level = parseLevel(msg.levelString);
      path = null;
      if (level.platformer) {
        ctx.postMessage({ type: "error", message: "Platformer levels can't be analysed: there's no fixed path to time clicks against." });
        return;
      }
      const t0 = performance.now();
      let g: Graph | null = null;
      let firstFailure: Graph["failure"] = null;
      let usedThorough = false;
      const attempts = msg.thorough ? THOROUGH_ATTEMPTS : ATTEMPTS;
      for (let a = 0; a < attempts.length; a++) {
        const { thorough, tol } = attempts[a];
        tolerance.hazard = tol;
        usedThorough = thorough;
        g = null; // let the previous attempt's graph be collected first
        g = explore(level, thorough ? THOROUGH_OPTIONS : DEFAULT_OPTIONS, (p) =>
          ctx.postMessage({ type: "progress", ...p, tolerance: tol, thorough, attempt: a }),
        );
        if (a === 0) firstFailure = g.failure;
        if (g.alive[0] === 1) break;
      }
      if (!g) return;
      const exploreMs = performance.now() - t0;
      const graphInfo = {
        states: g.total,
        ticks: g.frameStart.length - 1,
        pruned: g.pruned,
        prunedFrames: g.prunedFrames,
        exploreMs,
        failure: firstFailure ?? g.failure,
        truncated: g.truncated,
        possible: g.alive[0] === 1,
        tolerance: tolerance.hazard,
        thorough: usedThorough,
      };
      if (g.alive[0] !== 1) {
        ctx.postMessage({ type: "done", graph: graphInfo, path: null });
        return;
      }
      ctx.postMessage({ type: "routing", states: g.total });
      path = analyse(g);
      const p = path;
      // The graph is large; drop it before answering so it can be collected.
      ctx.postMessage(
        {
          type: "done",
          graph: graphInfo,
          path: {
            xs: p.xs,
            ys: p.ys,
            info: p.info,
            inputs: p.inputs,
            events: p.events,
            won: p.won,
          },
        },
      );
    } else if (msg.type === "variant") {
      if (!level || !path) return;
      const r = variant(level, path, msg.event, msg.at, msg.horizon);
      ctx.postMessage({ type: "variant", id: msg.id, ...r });
    }
  } catch (e) {
    ctx.postMessage({ type: "error", message: (e as Error).message || String(e) });
  }
};
