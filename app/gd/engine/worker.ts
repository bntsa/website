/// <reference lib="webworker" />
import { parseLevel, Level } from "./level";
import { analyse, DEFAULT_OPTIONS, explore, Path, THOROUGH_OPTIONS, variant } from "./search";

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
      const opts = msg.thorough ? THOROUGH_OPTIONS : DEFAULT_OPTIONS;
      const g = explore(level, opts, (p) => ctx.postMessage({ type: "progress", ...p }));
      const exploreMs = performance.now() - t0;
      const graphInfo = {
        states: g.total,
        ticks: g.frameStart.length - 1,
        pruned: g.pruned,
        prunedFrames: g.prunedFrames,
        exploreMs,
        failure: g.failure,
        truncated: g.truncated,
        possible: g.alive[0] === 1,
      };
      if (g.alive[0] !== 1) {
        ctx.postMessage({ type: "done", graph: graphInfo, path: null });
        return;
      }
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
