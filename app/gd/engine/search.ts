import { Level, Mode } from "./level";
import { canonicalize, deathInfo, initialState, PState, step, StepResult, TPS, WIN } from "./physics";

/**
 * Exploration of every input sequence, one 240 Hz physics tick at a time.
 *
 * Each tick every live state branches into "button up" and "button down".
 * Children that are the same state (to float noise) merge, which keeps cube,
 * ball and wave frontiers small. When a frame still has more states than the
 * budget allows (ship, UFO, swing: their vertical speed is continuous), one
 * state per small (y, vy) cell is kept and the rest are dropped. Every edge
 * left in the graph is real physics, so any path through it can be replayed.
 *
 * A backwards pass marks the states from which the level can still be
 * finished ("alive"). Timing windows are then measured by exact
 * re-simulation: a variant is alive if the graph says so, or — on frames
 * where states were dropped — if an alive graph state sits in the same cell.
 */

export const DEAD = -1;
export const WON = -2;
/**
 * A dropped child is stored as PRUNED_BASE − (index of the state kept in its
 * cell). Paths never follow such an edge; the "generous" alive verdict does.
 */
export const PRUNED_BASE = -10;
const repOf = (c: number) => PRUNED_BASE - c;

export interface SearchOptions {
  maxStates: number;
  maxPerFrame: number;
  maxTicks: number;
  /** Two-player levels run per icon: which one (see initialState). */
  player?: number;
}

export const DEFAULT_OPTIONS: SearchOptions = {
  maxStates: 24_000_000,
  maxPerFrame: 1000,
  maxTicks: TPS * 60 * 6,
};

/** Slower and hungrier: for levels where two routes compete for the budget. */
export const THOROUGH_OPTIONS: SearchOptions = {
  maxStates: 40_000_000,
  maxPerFrame: 2500,
  maxTicks: TPS * 60 * 6,
};

export interface Progress {
  tick: number;
  x: number;
  endX: number;
  states: number;
  frontier: number;
}

class Grow<T extends Int32Array | Float32Array | Uint8Array> {
  arr: T;
  constructor(
    private ctor: new (n: number) => T,
    cap: number,
  ) {
    this.arr = new ctor(cap);
  }
  ensure(n: number) {
    if (n <= this.arr.length) return;
    let cap = this.arr.length;
    // Grow by a quarter: these arrays reach hundreds of MB, and doubling
    // would briefly need three times what is in use.
    while (cap < n) cap = Math.ceil(cap * 1.25) + 1024;
    const next = new this.ctor(cap);
    next.set(this.arr as never);
    this.arr = next;
  }
}

/** Per-state flags packed into one byte: mode, upside down, held, mini, grounded. */
export function packInfo(s: PState): number {
  return s.mode | ((s.up < 0 ? 1 : 0) << 3) | ((s.held ? 1 : 0) << 4) | ((s.mini ? 1 : 0) << 5) | ((s.ground ? 1 : 0) << 6);
}

export interface Graph {
  level: Level;
  /** frameStart[t] = index of the first state at tick t (length ticks + 1). */
  frameStart: number[];
  total: number;
  child0: Int32Array; // button up
  child1: Int32Array; // button down
  info: Uint8Array;
  /** Each state's height and vertical speed, for matching exact states to graph states. */
  ys: Float32Array;
  vys: Float32Array;
  /** Dual mode: the second icon's height, speed and packInfo (NaN / 255 when single). */
  ys2: Float32Array;
  vys2: Float32Array;
  info2: Uint8Array;
  /** A byte hashed from the flags packInfo leaves out (orbs used, buffered click, …). */
  fhash: Uint8Array;
  alive: Uint8Array;
  loose: Uint8Array;
  /** Per frame: the (y, vy) cell size used when states were dropped, 0 if none were. */
  cellY: Float32Array;
  cellV: Float32Array;
  /** The player this graph was searched for (two-player levels), else undefined. */
  player?: number;
  /** Furthest progress if nothing survives. */
  failure: { tick: number; x: number; obj: number; reason: string } | null;
  truncated: string | null;
  pruned: number;
  prunedFrames: number;
}

/** Discrete part of a state's identity, as two int32 words. */
function flagsA(s: PState): number {
  return (
    s.mode |
    ((s.up < 0 ? 1 : 0) << 3) |
    ((s.mini ? 1 : 0) << 4) |
    ((s.held ? 1 : 0) << 5) |
    ((s.buf ? 1 : 0) << 6) |
    ((s.ground ? 1 : 0) << 7) |
    ((s.dashOn ? 1 : 0) << 8) |
    (s.speed << 9) |
    ((Math.min(s.boost, 63) >> 3) << 12) |
    ((Number.isNaN(s.pendVy) ? 0 : 1) << 15) |
    ((s.accel ? 1 : 0) << 16) |
    (((s.usedPortal + 1) & 0xff) << 17) |
    (((s.usedPad + 1) & 0x7f) << 25)
  );
}
function flagsB(s: PState): number {
  return ((s.usedOrb + 1) & 0xffff) | (((s.usedOrb2 + 1) & 0xffff) << 16);
}
function flagHash(s: PState): number {
  let h = Math.imul(flagsA(s), 0x9e3779b1) ^ Math.imul(flagsB(s), 0x85ebca77);
  if (s.p2) h ^= Math.imul(flagsA(s.p2) + 1, 0xc2b2ae3d) ^ Math.imul(flagsB(s.p2), 0x27d4eb2f);
  h ^= h >>> 16;
  h ^= h >>> 8;
  return h & 0xff;
}

/**
 * Open-addressing hash set of quantised states → index, on typed arrays.
 * (A Map keyed by 47-bit floats was a quarter of the search's run time.)
 */
class StateMap {
  /** Key words per entry: y, vy, x, flags ×2, and the dual icon's y, vy, flags ×2. */
  private static readonly W = 9;
  private keys: Int32Array;
  private vals: Int32Array;
  private stamp: Uint32Array;
  private gen = 1;
  private mask: number;
  private count = 0;
  private k = new Int32Array(StateMap.W);
  constructor(bits = 14) {
    const n = 1 << bits;
    this.mask = n - 1;
    this.keys = new Int32Array(n * StateMap.W);
    this.vals = new Int32Array(n);
    this.stamp = new Uint32Array(n);
  }
  clear() {
    this.gen++;
    this.count = 0;
  }
  private grow() {
    const W = StateMap.W;
    const oldKeys = this.keys,
      oldVals = this.vals,
      oldStamp = this.stamp,
      gen = this.gen;
    const n = (this.mask + 1) * 2;
    this.mask = n - 1;
    this.keys = new Int32Array(n * W);
    this.vals = new Int32Array(n);
    this.stamp = new Uint32Array(n);
    this.count = 0;
    for (let i = 0; i < oldStamp.length; i++) {
      if (oldStamp[i] !== gen) continue;
      this.k.set(oldKeys.subarray(i * W, i * W + W));
      this.put(oldVals[i]);
    }
  }
  /** Looks up (v < 0) or inserts the key in this.k. */
  private put(v: number): number {
    const W = StateMap.W,
      k = this.k;
    let h = 0;
    for (let j = 0; j < W; j++) h = Math.imul(h ^ k[j], 0x9e3779b1) ^ (h >>> 13);
    h ^= h >>> 15;
    let i = h & this.mask;
    const keys = this.keys,
      stamp = this.stamp,
      gen = this.gen;
    for (;;) {
      const o = i * W;
      if (stamp[i] !== gen) {
        if (v < 0) return -1; // lookup miss
        stamp[i] = gen;
        keys.set(k, o);
        this.vals[i] = v;
        this.count++;
        return v;
      }
      let eq = true;
      for (let j = 0; j < W && eq; j++) eq = keys[o + j] === k[j];
      if (eq) return this.vals[i];
      i = (i + 1) & this.mask;
    }
  }
  private key(s: PState, by: number, bv: number, bx: number) {
    const k = this.k;
    k[0] = Math.round(s.y / by);
    k[1] = Math.round(s.vy / bv);
    k[2] = Math.round(s.x / bx);
    k[3] = flagsA(s);
    k[4] = flagsB(s);
    const p = s.p2;
    if (p) {
      k[5] = Math.round(p.y / by);
      k[6] = Math.round(p.vy / bv);
      k[7] = flagsA(p);
      k[8] = flagsB(p);
    } else {
      k[5] = k[6] = k[8] = 0;
      k[7] = -1;
    }
  }
  /** Index stored for this state's cell, or −1. */
  get(s: PState, by: number, bv: number): number {
    this.key(s, by, bv, 0.25);
    return this.put(-1);
  }
  /** Stores v (≥ 0) for this state's cell unless one is there; returns the stored index. */
  add(s: PState, by: number, bv: number, v: number, bx = 0.25): number {
    if (this.count * 2 > this.mask) this.grow();
    this.key(s, by, bv, bx);
    return this.put(v);
  }
}

/** States closer than this are the same state (float noise between paths). */
const EXACT_Y = 0.002;
const EXACT_V = 0.002;

export function explore(
  level: Level,
  opts: SearchOptions,
  onProgress?: (p: Progress) => void,
  onFrame?: (t: number, frontier: PState[]) => void,
): Graph {
  // Start near the expected size: ~400 states per tick of level.
  const guess = Math.min(opts.maxStates, Math.max(1 << 16, Math.round((level.endX / 1.3) * 400)));
  const child0 = new Grow(Int32Array, guess);
  const child1 = new Grow(Int32Array, guess);
  const info = new Grow(Uint8Array, guess);
  const ysG = new Grow(Float32Array, guess);
  const vysG = new Grow(Float32Array, guess);
  const fhG = new Grow(Uint8Array, guess);
  const ys2G = new Grow(Float32Array, guess);
  const vys2G = new Grow(Float32Array, guess);
  const info2G = new Grow(Uint8Array, guess);
  const cellY = new Grow(Float32Array, 1 << 12);
  const cellV = new Grow(Float32Array, 1 << 12);

  const root = initialState(level, opts.player);
  let frontier: PState[] = [root];
  // The input that produced each frontier state, and the fewest input
  // changes any path to it has made (used to keep smooth lineages).
  let lastIn = new Uint8Array(1);
  let lastCost = new Uint32Array(1);
  const frameStart = [0];
  let total = 1;
  info.arr[0] = packInfo(root);
  ysG.arr[0] = root.y;
  vysG.arr[0] = root.vy;
  fhG.arr[0] = flagHash(root);
  ys2G.arr[0] = root.p2 ? root.p2.y : NaN;
  vys2G.arr[0] = root.p2 ? root.p2.vy : NaN;
  info2G.arr[0] = root.p2 ? packInfo(root.p2) : 255;

  let failure: Graph["failure"] = null;
  let truncated: string | null = null;
  let pruned = 0,
    prunedFrames = 0;
  let lastReport = 0;
  let bestDeath = { tick: 0, x: 0, obj: -1, reason: "" };

  const map = new StateMap();
  const m2 = new StateMap();
  let order = new Int32Array(4096);
  let rng = 12345;
  /** Last cell size per form (mode | mini), so each starts near its own scale. */
  const lastCell = new Map<number, number>();
  for (let t = 0; ; t++) {
    const base = frameStart[t];
    const nextBase = base + frontier.length;
    child0.ensure(nextBase);
    child1.ensure(nextBase);

    map.clear();
    let next: PState[] = [];
    const local0 = new Int32Array(frontier.length);
    const local1 = new Int32Array(frontier.length);
    let nextIn = new Uint8Array(Math.max(16, frontier.length * 2));
    let nextCost = new Uint32Array(nextIn.length).fill(0xffffffff);
    let nextKeep = new Uint8Array(nextIn.length);

    for (let i = 0; i < frontier.length; i++) {
      const s = frontier[i];
      for (let inp = 0; inp < 2; inp++) {
        const r = step(level, s, inp === 1);
        let c: number;
        if (r === null) {
          c = DEAD;
          if (s.x > bestDeath.x) bestDeath = { tick: t, x: s.x, obj: deathInfo.obj, reason: deathInfo.reason };
        } else if (r === WIN) c = WON;
        else {
          canonicalize(level, r);
          c = map.add(r, EXACT_Y, EXACT_V, next.length);
          if (c === next.length) {
            next.push(r);
            nextIn[c] = inp;
          }
          if (inp === lastIn[i]) nextKeep[c] = 1;
          const cost = lastCost[i] + (inp === lastIn[i] ? 0 : 1);
          if (cost < nextCost[c]) {
            nextCost[c] = cost;
            nextIn[c] = inp;
          }
        }
        if (inp === 0) local0[i] = c;
        else local1[i] = c;
      }
    }

    // Over the per-frame cap: keep one state per (y, vy) cell, growing the
    // cells until it fits.
    const cap = opts.maxPerFrame;
    cellY.ensure(t + 2);
    cellV.ensure(t + 2);
    if (next.length > cap) {
      // States reached without an input change go first, so a cell keeps the
      // continuation of an existing lineage when it can (otherwise smooth
      // flying paths shatter into tick-by-tick toggling through the graph);
      // among those, lineages with fewer input changes so far go first.
      // Otherwise the order is random, so the survivor of a cell isn't always
      // the descendant of the same lineage (that bias starves narrow
      // passages). Ranking every state by its input changes does exactly
      // that. Cells start a notch below last frame's size.
      if (order.length < next.length) order = new Int32Array(next.length * 2);
      const shuffled = new Int32Array(next.length);
      for (let i = 0; i < next.length; i++) shuffled[i] = i;
      for (let i = next.length - 1; i > 0; i--) {
        rng = (Math.imul(rng, 1664525) + 1013904223) | 0;
        const j = (rng >>> 0) % (i + 1);
        const tmp = shuffled[i];
        shuffled[i] = shuffled[j];
        shuffled[j] = tmp;
      }
      let minCost = 0xffffffff;
      for (let i = 0; i < next.length; i++) minCost = Math.min(minCost, nextCost[i]);
      const BUCKETS = 64;
      const counts = new Int32Array(BUCKETS + 1);
      const bucket = (i: number) => (nextKeep[i] ? Math.min(BUCKETS - 2, nextCost[i] - minCost) : BUCKETS - 1);
      for (let i = 0; i < next.length; i++) counts[bucket(i) + 1]++;
      for (let b = 0; b < BUCKETS; b++) counts[b + 1] += counts[b];
      for (let o = 0; o < next.length; o++) {
        const i = shuffled[o];
        order[counts[bucket(i)]++] = i;
      }
      // The cap is shared fairly between forms (mode and size): a portal's
      // few new arrivals would otherwise be thinned at the scale of the many
      // states that skipped it, and die out before they can prove themselves.
      // Small groups keep everything; the rest split what is left.
      const formOf = (q: PState) => q.mode | (q.mini ? 8 : 0) | (q.p2 ? (16 + (q.p2.mode | (q.p2.mini ? 8 : 0))) << 4 : 0);
      const size = new Map<number, number>();
      for (const q of next) size.set(formOf(q), (size.get(formOf(q)) ?? 0) + 1);
      const allot = new Map<number, number>();
      const bys = new Map<number, number>();
      {
        const groups = [...size.entries()].sort((a, b) => a[1] - b[1]);
        let left = cap;
        groups.forEach(([form, n], k) => {
          const share = Math.max(1, Math.floor(left / (groups.length - k)));
          const a = Math.min(n, share);
          allot.set(form, a);
          left = Math.max(0, left - a);
          bys.set(form, a >= n ? EXACT_Y : Math.max(0.25, (lastCell.get(form) ?? 0.25) / 1.5));
        });
      }
      let remap: Int32Array | null = null;
      let kept: PState[] = [];
      const keptOf = new Map<number, number>();
      for (;;) {
        m2.clear();
        remap = new Int32Array(next.length);
        kept = [];
        keptOf.clear();
        for (let o = 0; o < next.length; o++) {
          const i = order[o];
          const form = formOf(next[i]);
          const by = bys.get(form)!;
          // x is coarsened too: rotated portals spread one tick's states over
          // many x positions, each of which would otherwise be its own cell.
          const hit = m2.add(next[i], by, by === EXACT_Y ? EXACT_V : by / 10, kept.length, Math.max(0.25, by));
          if (hit === kept.length) {
            remap[i] = hit;
            kept.push(next[i]);
            keptOf.set(form, (keptOf.get(form) ?? 0) + 1);
          } else remap[i] = PRUNED_BASE - hit;
        }
        let again = false;
        for (const [form, k] of keptOf) {
          const by = bys.get(form)!;
          if (k > allot.get(form)! && by <= 300) {
            bys.set(form, by === EXACT_Y ? 0.25 : by * 1.25);
            again = true;
          }
        }
        if (!again) break;
      }
      let by = 0.25;
      for (const [form, b] of bys) {
        if (b !== EXACT_Y) lastCell.set(form, b);
        by = Math.max(by, b);
      }
      const bv = by / 10;
      pruned += next.length - kept.length;
      prunedFrames++;
      cellY.arr[t + 1] = by;
      cellV.arr[t + 1] = bv;
      for (let i = 0; i < frontier.length; i++) {
        if (local0[i] >= 0) local0[i] = remap[local0[i]];
        if (local1[i] >= 0) local1[i] = remap[local1[i]];
      }
      const keptIn = new Uint8Array(Math.max(16, kept.length));
      const keptCost = new Uint32Array(Math.max(16, kept.length));
      for (let i = 0; i < next.length; i++)
        if (remap[i] >= 0) {
          keptIn[remap[i]] = nextIn[i];
          keptCost[remap[i]] = nextCost[i];
        }
      nextIn = keptIn;
      nextCost = keptCost;
      nextKeep = new Uint8Array(0);
      next = kept;
    }

    const glob = (c: number) => (c >= 0 ? nextBase + c : c <= PRUNED_BASE ? PRUNED_BASE - (nextBase + PRUNED_BASE - c) : c);
    for (let i = 0; i < frontier.length; i++) {
      child0.arr[base + i] = glob(local0[i]);
      child1.arr[base + i] = glob(local1[i]);
    }

    const nextTotal = nextBase + next.length;
    frameStart.push(nextBase);
    info.ensure(nextTotal);
    ysG.ensure(nextTotal);
    vysG.ensure(nextTotal);
    fhG.ensure(nextTotal);
    ys2G.ensure(nextTotal);
    vys2G.ensure(nextTotal);
    info2G.ensure(nextTotal);
    for (let i = 0; i < next.length; i++) {
      const q = next[i];
      info.arr[nextBase + i] = packInfo(q);
      ysG.arr[nextBase + i] = q.y;
      vysG.arr[nextBase + i] = q.vy;
      fhG.arr[nextBase + i] = flagHash(q);
      ys2G.arr[nextBase + i] = q.p2 ? q.p2.y : NaN;
      vys2G.arr[nextBase + i] = q.p2 ? q.p2.vy : NaN;
      info2G.arr[nextBase + i] = q.p2 ? packInfo(q.p2) : 255;
    }
    total = nextTotal;
    frontier = next;
    lastIn = nextIn;
    lastCost = nextCost;
    onFrame?.(t + 1, next);

    if (onProgress && (t - lastReport >= 120 || next.length === 0)) {
      lastReport = t;
      onProgress({ tick: t, x: next[0]?.x ?? bestDeath.x, endX: level.endX, states: total, frontier: next.length });
    }

    if (next.length === 0) break;
    if (total > opts.maxStates) {
      truncated = "The search ran out of its memory budget before reaching the end of the level.";
      break;
    }
    if (t >= opts.maxTicks) {
      truncated = "The level is longer than the analyser's time limit.";
      break;
    }
  }

  // The last frame's states have no children; they are dead ends.
  child0.ensure(total);
  child1.ensure(total);
  for (let i = frameStart[frameStart.length - 1]; i < total; i++) {
    child0.arr[i] = DEAD;
    child1.arr[i] = DEAD;
  }

  // alive: finishable along real edges. loose: also through a dropped child's
  // cell-mate — what the windows are measured with.
  const alive = new Uint8Array(total);
  const loose = new Uint8Array(total);
  const c0 = child0.arr,
    c1 = child1.arr;
  for (let i = total - 1; i >= 0; i--) {
    const a = c0[i],
      b = c1[i];
    alive[i] = a === WON || b === WON || (a >= 0 && alive[a] === 1) || (b >= 0 && alive[b] === 1) ? 1 : 0;
    loose[i] =
      alive[i] === 1 ||
      (a >= 0 && loose[a] === 1) ||
      (b >= 0 && loose[b] === 1) ||
      (a <= PRUNED_BASE && loose[repOf(a)] === 1) ||
      (b <= PRUNED_BASE && loose[repOf(b)] === 1)
        ? 1
        : 0;
  }
  if (!alive[0] && !truncated) failure = bestDeath;

  return {
    level,
    frameStart,
    total,
    child0: c0,
    child1: c1,
    info: info.arr,
    ys: ysG.arr,
    vys: vysG.arr,
    ys2: ys2G.arr,
    vys2: vys2G.arr,
    info2: info2G.arr,
    fhash: fhG.arr,
    alive,
    loose,
    player: opts.player,
    cellY: cellY.arr,
    cellV: cellV.arr,
    failure,
    truncated,
    pruned,
    prunedFrames,
  };
}

// --- reading the graph ---------------------------------------------------------

export interface ClickEvent {
  /** First tick with the new input. */
  tick: number;
  kind: "press" | "release";
  /** Earliest and latest ticks the change could happen and still finish. */
  earliest: number;
  latest: number;
  window: number;
  x: number;
  y: number;
  mode: Mode;
  /** False for releases in tap modes, where the release timing rarely matters. */
  decision: boolean;
  /** The window touches a frame where states were dropped: it may be wider. */
  approx: boolean;
  /** Two-player levels: whose button this is. */
  player?: number;
}

export interface Path {
  /** Exact simulated trajectory, one entry per tick from the start. */
  xs: Float32Array;
  ys: Float32Array;
  info: Uint8Array;
  /** Dual mode: the second icon's height and packInfo per tick (NaN / 255 when single). */
  ys2: Float32Array;
  info2: Uint8Array;
  inputs: Uint8Array;
  events: ClickEvent[];
  won: boolean;
  /** Two-player levels run per icon: which player this path is for. */
  player?: number;
}


/** Modes where only the press does anything (the release is bookkeeping). */
const tapMode = (m: Mode) =>
  m === Mode.Cube || m === Mode.Ball || m === Mode.Ufo || m === Mode.Spider || m === Mode.Robot || m === Mode.Swing;

const okLoose = (g: Graph, c: number) =>
  c === WON || (c >= 0 && g.loose[c] === 1) || (c <= PRUNED_BASE && g.loose[repOf(c)] === 1);

// --- route values ----------------------------------------------------------------

/** Timing spread (in ticks) of the imagined player the route is chosen for. */
const ROUTE_SIGMA = 3;
/** Cost of an input change on top of its timing risk, so needless clicks are avoided. */
const CLICK_COST = 0.03;
/**
 * Cost per tick, so of two routes the one that keeps the level's pace wins:
 * without it the route would happily dodge a speed portal where nothing in the
 * simulation stops it, and play the rest slowed down.
 */
const TICK_COST = 0.001;
/**
 * Cost per tick of holding in a tap mode (cube, ball, …). Holding a cube
 * through a run of auto-jumps is legal but nobody plays that way, and it
 * would chain every later jump to one press.
 */
const HOLD_COST = 0.004;
/**
 * Cost per tick of a ship or swing resting on a surface (sliding along the
 * ground or riding a slope). It's legal, but players fly clear of the
 * scenery, so the route only scrapes along it when that is the only way.
 */
const CONTACT_COST = 0.01;
const contactCost = (inf: number) => {
  const m = (inf & 7) as Mode;
  return (m === Mode.Ship || m === Mode.Swing) && (inf & 64) !== 0 ? CONTACT_COST : 0;
};
/**
 * Reward for going through a mode or size portal. Levels funnel you into
 * their portals, but where this simulation leaves a gap (a slightly small
 * hitbox, a trigger or dual icon it doesn't run) the route would otherwise
 * slip past one and play the rest of the level in the wrong form. It outweighs
 * any section's clicks, so a portal is skipped only when every way through it
 * dies.
 */
const PORTAL_BONUS = 2;
/** packInfo bits that portals change: the mode (0–2) and mini (5). */
const FORM_BITS = 0x27;
/** A state's form: both icons' mode and size (dual on or off counts too). */
const formOfState = (s: PState) => (packInfo(s) & FORM_BITS) | ((s.p2 ? packInfo(s.p2) & FORM_BITS : 0xff) << 8);
const formOfNode = (g: Graph, u: number) => (g.info[u] & FORM_BITS) | ((g.info2[u] === 255 ? 0xff : g.info2[u] & FORM_BITS) << 8);
const NEG = -1e30;

/** log P(|error| < m − ½ tick) for a player aiming at a tick with m safe ticks each side. */
const MARGIN_SCORE: Float64Array = (() => {
  const erf = (x: number) => {
    const t = 1 / (1 + 0.3275911 * x);
    return 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  };
  const a = new Float64Array(256);
  a[0] = NEG;
  for (let m = 1; m < 256; m++) a[m] = Math.log(Math.max(1e-12, erf((m - 0.5) / ROUTE_SIGMA / Math.SQRT2)));
  return a;
})();

/**
 * For every state and held input, how good the best way to the finish is: the
 * sum over its input changes of log(chance a player with ROUTE_SIGMA timing
 * hits it) minus CLICK_COST each. An input change's chance comes from how many
 * consecutive ticks either side of it would also have worked (the switch
 * "margin"). The walk follows these values, so the route is the one a player
 * would take — the comfortable way round, and long holds rather than jitter —
 * instead of whichever narrow gap is reached first.
 */
interface RouteValues {
  V0: Float32Array;
  V1: Float32Array;
  runB0: Uint8Array;
  runB1: Uint8Array;
  runF0: Uint8Array;
  runF1: Uint8Array;
}

/**
 * With `strict`, routes may only use real edges (states the graph kept), so
 * the best one can be replayed exactly; margins still count every tick the
 * generous verdict allows, as that is what a player experiences.
 */
export function routeValues(g: Graph, strict: boolean): RouteValues {
  const n = g.total;
  const c0 = g.child0,
    c1 = g.child1;
  const sw = (u: number, k: number) => okLoose(g, k ? c0[u] : c1[u]);
  const real = (c: number) => (c >= 0 ? c : c <= PRUNED_BASE ? repOf(c) : -1);
  // Consecutive switchable ticks before each state along the keep chain.
  const runB0 = new Uint8Array(n),
    runB1 = new Uint8Array(n);
  for (let u = 0; u < n; u++) {
    if (sw(u, 0)) {
      const c = real(c0[u]);
      if (c >= 0) runB0[c] = Math.max(runB0[c], Math.min(255, runB0[u] + 1));
    }
    if (sw(u, 1)) {
      const c = real(c1[u]);
      if (c >= 0) runB1[c] = Math.max(runB1[c], Math.min(255, runB1[u] + 1));
    }
  }
  const runF0 = new Uint8Array(n),
    runF1 = new Uint8Array(n);
  const V0 = new Float32Array(n),
    V1 = new Float32Array(n);
  const val = (c: number, V: Float32Array) =>
    c === WON ? 0 : c >= 0 ? V[c] : !strict && c <= PRUNED_BASE ? V[repOf(c)] : NEG;
  const may = (c: number) => (strict ? c === WON || (c >= 0 && g.alive[c] === 1) : true);
  const form = (c: number) => (c >= 0 ? formOfNode(g, c) : c <= PRUNED_BASE ? formOfNode(g, repOf(c)) : -1);
  for (let u = n - 1; u >= 0; u--) {
    const a = c0[u],
      b = c1[u];
    const f0 = formOfNode(g, u);
    const bonusA = form(a) >= 0 && form(a) !== f0 ? PORTAL_BONUS : 0;
    const bonusB = form(b) >= 0 && form(b) !== f0 ? PORTAL_BONUS : 0;
    // held input 0: keep → a, switch → b
    let keep = val(a, V0) + bonusA;
    let best = keep;
    if (sw(u, 0)) {
      const ka = real(a);
      const rf = Math.min(255, 1 + (ka >= 0 ? runF0[ka] : 0));
      runF0[u] = rf;
      const m = Math.min(runB0[u] + 1, rf);
      const s = MARGIN_SCORE[m] - CLICK_COST + val(b, V1) + bonusB;
      if (s > best && may(b)) best = s;
    }
    V0[u] = best - TICK_COST - contactCost(g.info[u]);
    keep = val(b, V1) + bonusB;
    best = keep;
    if (sw(u, 1)) {
      const kb = real(b);
      const rf = Math.min(255, 1 + (kb >= 0 ? runF1[kb] : 0));
      runF1[u] = rf;
      const m = Math.min(runB1[u] + 1, rf);
      const s = MARGIN_SCORE[m] - CLICK_COST + val(a, V0) + bonusA;
      if (s > best && may(a)) best = s;
    }
    V1[u] = best - TICK_COST - contactCost(g.info[u]) - (tapMode((g.info[u] & 7) as Mode) ? HOLD_COST : 0);
  }
  return { V0, V1, runB0, runB1, runF0, runF1 };
}

function exactStep(level: Level, s: PState, held: boolean): StepResult {
  const r = step(level, s, held);
  if (r !== null && r !== WIN) canonicalize(level, r);
  return r;
}

/**
 * Finds the graph state that stands for an exact state: the one in the same
 * frame with the same flags and the nearest (y, vy). Where nothing was
 * dropped that is the state itself; where states were dropped it is the
 * survivor of its cell (or a close neighbour). Re-anchoring every tick keeps
 * the walk's verdicts about the exact trajectory, instead of letting them
 * drift with a stand-in state's own path.
 */
class Anchor {
  private sorted = new Map<number, Int32Array>();
  constructor(private g: Graph) {}
  private frame(t: number): Int32Array {
    let a = this.sorted.get(t);
    if (!a) {
      const lo = this.g.frameStart[t],
        hi = t + 1 < this.g.frameStart.length ? this.g.frameStart[t + 1] : this.g.total;
      const ys = this.g.ys;
      a = Int32Array.from({ length: Math.max(0, hi - lo) }, (_, i) => lo + i).sort((p, q) => ys[p] - ys[q]);
      if (this.sorted.size > 4096) this.sorted.clear();
      this.sorted.set(t, a);
    }
    return a;
  }
  /** Graph index for s at tick t (−1 if none), and how far off it is. */
  find(t: number, s: PState): { u: number; d: number; same: boolean } {
    if (t >= this.g.frameStart.length) return { u: -1, d: Infinity, same: false };
    const a = this.frame(t);
    const ys = this.g.ys,
      vys = this.g.vys,
      info = this.g.info;
    const want = packInfo(s);
    // Dual: the second icon must match too, and its offset counts.
    const p2 = s.p2,
      want2 = p2 ? packInfo(p2) : 255,
      info2 = this.g.info2,
      ys2 = this.g.ys2,
      vys2 = this.g.vys2;
    let lo = 0,
      hi = a.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (ys[a[m]] < s.y) lo = m + 1;
      else hi = m;
    }
    // Distance is |dy| + 10·|dvy|, the shape of the cells states were kept by.
    // A state dropped from a cell was judged by any survivor of that cell, so
    // the nearest finishable state within a cell's reach wins over a nearer
    // dead one: a single unlucky neighbour shouldn't veto a tick.
    const reach = Math.max(SAME, 2 * this.g.cellY[t]);
    const loose = this.g.loose;
    let best = -1,
      bestD = Infinity,
      good = -1,
      goodD = Infinity;
    const consider = (u: number, dy: number) => {
      if (info[u] !== want || info2[u] !== want2) return;
      let d = dy + 10 * Math.abs(vys[u] - s.vy);
      if (p2) d += Math.abs(ys2[u] - p2.y) + 10 * Math.abs(vys2[u] - p2.vy);
      if (d < bestD) {
        bestD = d;
        best = u;
      }
      if (d <= reach && d < goodD && loose[u] === 1) {
        goodD = d;
        good = u;
      }
    };
    for (let i = lo; i < a.length && ys[a[i]] - s.y < Math.max(bestD, reach); i++) consider(a[i], ys[a[i]] - s.y);
    for (let i = lo - 1; i >= 0 && s.y - ys[a[i]] < Math.max(bestD, reach); i--) consider(a[i], s.y - ys[a[i]]);
    const u = good >= 0 ? good : best,
      d = good >= 0 ? goodD : bestD;
    return { u, d, same: u >= 0 && d < IDENTICAL && this.g.fhash[u] === flagHash(s) };
  }
}

/** Anchor distance below which no search could tell two states apart. */
const SAME = 0.05;
/** Closer than this, with the same flags, the graph state is the exact state (merges use 0.002). */
const IDENTICAL = 0.004;

/** Where an exact state sits in the graph: exact when the graph state is that very state. */
interface Loc {
  u: number;
  exact: boolean;
  /** Distance to that graph state (0 when reached along real edges). */
  d: number;
}

/**
 * The graph state for s (at tick t), reached from `from` with input `inp`.
 * Real edges are followed while the walk is on the graph — they are precise,
 * flags and all; only a dropped child or an off-graph parent falls back to
 * the nearest kept state.
 */
function locate(g: Graph, anchor: Anchor, t: number, s: PState, from: Loc, inp: number): Loc {
  if (from.exact && from.u >= 0) {
    const c = inp ? g.child1[from.u] : g.child0[from.u];
    if (c >= 0) return { u: c, exact: true, d: 0 };
  }
  const f = anchor.find(t, s);
  return { u: f.u, exact: f.same, d: f.d };
}

/**
 * Plays the level by exact simulation, steered by the graph: at every input
 * change it picks the tick with the best route value (see routeValues) among
 * those the graph says are survivable, backtracking when a choice dead-ends.
 *
 * Those verdicts lean on states the search dropped, so in heavily thinned
 * sections a choice can look fine and still be doomed far later. When the
 * walk gets stuck it rewinds to the last point where it sat exactly on a
 * graph state and follows the best route over real graph edges past the
 * trouble — that route is exact physics and always finishes — then carries on
 * steering. The path is a real, replayable input sequence.
 */
export function analyse(g: Graph, maxBacktracks = 60000): Path {
  const level = g.level;
  const anchor = new Anchor(g);
  const { V0, V1 } = routeValues(g, false);
  let strictR: RouteValues | null = null;
  const root = initialState(level, g.player);
  const xs: number[] = [root.x];
  const ys: number[] = [root.y];
  const infos: number[] = [packInfo(root)];
  const inputs: number[] = [];
  const events: ClickEvent[] = [];
  // Exact state and its place in the graph at every tick of the path.
  const states: PState[] = [root];
  const locs: Loc[] = [{ u: 0, exact: true, d: 0 }];
  const record = (s: PState, inp: number, loc: Loc) => {
    xs.push(s.x);
    ys.push(s.y);
    infos.push(packInfo(s));
    inputs.push(inp);
    states.push(s);
    locs.push(loc);
  };
  const truncate = (t: number) => {
    xs.length = ys.length = infos.length = states.length = locs.length = t + 1;
    inputs.length = t;
    let n = events.length;
    while (n > 0 && events[n - 1].tick >= t) n--;
    events.length = n;
  };

  /** One input change still to be decided, with the ticks left to try. */
  interface Decision {
    st: PState[];
    at: Loc[];
    swAt: Loc[];
    lsw: boolean[];
    certain: boolean[];
    k: number;
    tick: number;
    mode: Mode;
    tapRelease: boolean;
    candidates: number[];
    next: number;
    pathLen: number;
  }
  const stack: Decision[] = [];
  let backtracks = 0;
  let failStreak = 0;
  let furthest = 0;
  let won = false;

  // The state the next decision starts from.
  let S = root,
    SL: Loc = { u: 0, exact: true, d: 0 },
    k = 0,
    tick = 0;

  /**
   * Rewinds to the last tick at or before `tick` that sits exactly on a
   * finishable graph state, and follows the best real-edge route from there
   * until tick `until` (or the finish). False if there is no such tick.
   */
  const followStrict = (until: number): boolean => {
    let t0 = Math.min(tick, states.length - 1);
    while (t0 > 0 && !(locs[t0].exact && locs[t0].u >= 0 && g.alive[locs[t0].u] === 1)) t0--;
    const l0 = locs[t0];
    if (!(l0.exact && l0.u >= 0 && g.alive[l0.u] === 1)) return false;
    strictR ??= routeValues(g, true);
    const R = strictR;
    const val = (c: number, V: Float32Array) => (c === WON ? 0 : c >= 0 ? V[c] : NEG);
    let kk = t0 > 0 ? inputs[t0 - 1] : 0;
    let u = l0.u;
    let s = states[t0];
    truncate(t0);
    for (let t = t0; ; t++) {
      const c0 = g.child0[u],
        c1 = g.child1[u];
      const keepC = kk ? c1 : c0,
        swC = kk ? c0 : c1;
      const runB = kk ? R.runB1 : R.runB0,
        runF = kk ? R.runF1 : R.runF0;
      const edge = (c: number) => (c >= 0 && formOfNode(g, c) !== formOfNode(g, u) ? PORTAL_BONUS : 0);
      const keepV = val(keepC, kk ? R.V1 : R.V0) + edge(keepC);
      let swV = NEG;
      if (runF[u] > 0 && (swC === WON || (swC >= 0 && g.alive[swC] === 1)))
        swV = MARGIN_SCORE[Math.min(runB[u] + 1, runF[u])] - CLICK_COST + val(swC, kk ? R.V0 : R.V1) + edge(swC);
      const flip = swV > keepV;
      const inp = flip ? 1 - kk : kk;
      const c = flip ? swC : keepC;
      if (c !== WON && c < 0) return false;
      if (flip) {
        events.push({
          tick: t,
          kind: inp === 1 ? "press" : "release",
          earliest: t - runB[u],
          latest: t + runF[u] - 1,
          window: runB[u] + runF[u],
          x: s.x,
          y: s.y,
          mode: s.mode,
          decision: !(inp === 0 && tapMode(s.mode)),
          approx: true,
        });
      }
      const r = exactStep(level, s, inp === 1);
      if (r === WIN) {
        if (c !== WON) return false;
        inputs.push(inp);
        won = true;
        return true;
      }
      if (r === null || c === WON) return false;
      // The graph state should be this very state; if not, the starting point
      // only looked identical. Never start from it again, and hand back to
      // the steering walk.
      const off2 = r.p2 ? Math.abs(g.ys2[c] - r.p2.y) + Math.abs(g.vys2[c] - r.p2.vy) : 0;
      if (!(Math.abs(g.ys[c] - r.y) + Math.abs(g.vys[c] - r.vy) + off2 <= IDENTICAL * 4)) {
        locs[t0] = { ...locs[t0], exact: false };
        record(r, inp, { u: -1, exact: false, d: Infinity });
        const f = anchor.find(t + 1, r);
        locs[locs.length - 1] = { u: f.u, exact: false, d: f.d };
        S = r;
        SL = locs[locs.length - 1];
        k = inp;
        tick = t + 1;
        return true;
      }
      const loc = { u: c, exact: true, d: 0 };
      record(r, inp, loc);
      s = r;
      u = c;
      kk = inp;
      if (t + 1 >= until) {
        S = s;
        SL = loc;
        k = kk;
        tick = t + 1;
        return true;
      }
    }
  };

  /**
   * Re-searches the stretch from tick t0 of the current path to tick `until`
   * with fresh exact states only: both inputs every tick, one state per small
   * (y, vy) cell, keeping in each cell the lineage with the fewest input
   * changes. From the survivors it continues from the one the graph rates
   * best. False if nothing survives to `until` in a finishable place.
   */
  const LOCAL_CAP = 1500;
  const localSearch = (t0: number, until: number): boolean => {
    if (t0 < 0 || t0 >= states.length || until <= t0) return false;
    interface Node {
      s: PState;
      k: number;
      parent: number;
      inp: number;
      cost: number;
      /** Portal bonuses earned on the way, so they count as in the route values. */
      bonus: number;
    }
    const nodes: Node[][] = [[{ s: states[t0], k: t0 > 0 ? inputs[t0 - 1] : 0, parent: -1, inp: -1, cost: 0, bonus: 0 }]];
    let won0: { t: number; i: number; inp: number } | null = null;
    let by = 0.25;
    for (let t = t0; t < until && !won0; t++) {
      const cur = nodes[nodes.length - 1];
      const cells = new Map<string, number>();
      let next: Node[] = [];
      const add = (n: Node, cy: number) => {
        const q = n.s.p2;
        const key = `${Math.round(n.s.y / cy)},${Math.round(n.s.vy / (cy / 10))},${packInfo(n.s)},${flagHash(n.s)},${Math.round(n.s.x * 4)}${q ? `,${Math.round(q.y / cy)},${Math.round(q.vy / (cy / 10))},${packInfo(q)}` : ""}`;
        const at = cells.get(key);
        if (at === undefined) {
          cells.set(key, next.length);
          next.push(n);
        } else if (n.cost < next[at].cost) next[at] = n;
      };
      const children: Node[] = [];
      for (let i = 0; i < cur.length && !won0; i++) {
        const p = cur[i];
        for (const inp of [p.k, 1 - p.k]) {
          const r = exactStep(level, p.s, inp === 1);
          if (r === WIN) {
            won0 = { t, i, inp };
            break;
          }
          if (r === null) continue;
          const bonus = p.bonus + (formOfState(r) !== formOfState(p.s) ? PORTAL_BONUS : 0);
          children.push({ s: r, k: inp, parent: i, inp, cost: p.cost + (inp === p.k ? 0 : 1), bonus });
        }
      }
      if (won0) break;
      // Cheapest lineages claim cells first; grow the cells until it fits.
      children.sort((a, b) => a.cost - b.cost);
      for (;;) {
        cells.clear();
        next = [];
        for (const n of children) add(n, by);
        if (next.length <= LOCAL_CAP || by > 300) break;
        by *= 1.25;
      }
      by = Math.max(0.25, by / 1.25);
      if (next.length === 0) return false;
      nodes.push(next);
    }
    // Pick the end point.
    let endT: number, endI: number, lastInp: number;
    if (won0) {
      endT = won0.t;
      endI = won0.i;
      lastInp = won0.inp;
    } else {
      const last = nodes[nodes.length - 1];
      let best = -1,
        bestV = NEG;
      for (let i = 0; i < last.length; i++) {
        const f = anchor.find(until, last[i].s);
        if (f.u < 0 || g.loose[f.u] !== 1) continue;
        const v = (last[i].k ? V1 : V0)[f.u] + last[i].bonus - 0.3 * last[i].cost;
        if (v > bestV) {
          bestV = v;
          best = i;
        }
      }
      if (best < 0) return false;
      endT = until;
      endI = best;
      lastInp = -1;
    }
    // Rebuild the inputs and replay them onto the path.
    const seq: number[] = [];
    for (let lvl = endT - t0, i = endI; lvl > 0; lvl--) {
      const n = nodes[lvl][i];
      seq.push(n.inp);
      i = n.parent;
    }
    seq.reverse();
    if (lastInp >= 0) seq.push(lastInp);
    truncate(t0);
    let st = states[t0],
      kk = t0 > 0 ? inputs[t0 - 1] : 0;
    let loc = locs[t0];
    for (let j = 0; j < seq.length; j++) {
      const t = t0 + j;
      const inp = seq[j];
      if (inp !== kk)
        events.push({
          tick: t,
          kind: inp === 1 ? "press" : "release",
          earliest: t,
          latest: t,
          window: 1,
          x: st.x,
          y: st.y,
          mode: st.mode,
          decision: !(inp === 0 && tapMode(st.mode)),
          approx: true,
        });
      const r = exactStep(level, st, inp === 1);
      if (r === WIN) {
        inputs.push(inp);
        won = true;
        return true;
      }
      if (r === null) return false; // cannot happen: the same steps survived above
      loc = locate(g, anchor, t + 1, r, loc, inp);
      record(r, inp, loc);
      st = r;
      kk = inp;
    }
    S = st;
    SL = loc;
    k = kk;
    tick = t0 + seq.length;
    return true;
  };
  let localTried = -1;

  for (;;) {
    // Build the "keep the current input" chain and the verdicts on switching.
    const st: PState[] = [];
    const at: Loc[] = [];
    const swAt: Loc[] = [];
    const certain: boolean[] = [];
    const lsw: boolean[] = [];
    const swVal: number[] = [];
    const Vn = k === 1 ? V0 : V1;
    // Portal bonuses earned along the keep chain count towards switching
    // after them, as they do in the route values; otherwise every switch past
    // a portal looks worse than one before it and the walk defers it forever.
    const formOf = formOfState;
    let earned = 0;
    let keepWins = false;
    let K = S,
      KL = SL,
      t = tick;
    for (;;) {
      if (KL.u < 0 || g.loose[KL.u] !== 1) break;
      st.push(K);
      at.push(KL);
      const SW = exactStep(level, K, k === 0);
      if (SW === WIN) {
        lsw.push(true);
        certain.push(true);
        swVal.push(0);
        swAt.push({ u: -1, exact: false, d: Infinity });
      } else if (SW === null) {
        lsw.push(false);
        certain.push(false);
        swVal.push(NEG);
        swAt.push({ u: -1, exact: false, d: Infinity });
      } else {
        const b = locate(g, anchor, t + 1, SW, KL, 1 - k);
        const ok = b.u >= 0 && g.loose[b.u] === 1;
        lsw.push(ok);
        certain.push(ok && b.exact && g.alive[b.u] === 1);
        swVal.push(ok ? Vn[b.u] + earned + (formOf(SW) !== formOf(K) ? PORTAL_BONUS : 0) : NEG);
        swAt.push(b);
      }
      const KN = exactStep(level, K, k === 1);
      if (KN === WIN) {
        keepWins = true;
        break;
      }
      if (KN === null) break;
      KL = locate(g, anchor, t + 1, KN, KL, k);
      if (formOf(KN) !== formOf(K)) earned += PORTAL_BONUS;
      K = KN;
      t++;
    }

    if (keepWins) {
      for (let j = 1; j < st.length; j++) record(st[j], k, at[j]);
      inputs.push(k);
      won = true;
      break;
    }

    let decision: Decision | null = null;
    if (lsw.some(Boolean)) {
      const mode = st[0].mode;
      // Score every switchable tick: its margin inside this chain's run of
      // switchable ticks, plus the value of where switching there leads.
      const score = new Float64Array(lsw.length).fill(NEG);
      for (let j = 0; j < lsw.length; j++) {
        if (!lsw[j]) continue;
        let e = j;
        while (e + 1 < lsw.length && lsw[e + 1]) e++;
        for (let q = j; q <= e; q++) score[q] = MARGIN_SCORE[Math.min(255, q - j + 1, e - q + 1)] + swVal[q];
        j = e;
      }
      const ranked: number[] = [];
      for (let j = 0; j < score.length; j++) if (score[j] > NEG / 2) ranked.push(j);
      ranked.sort((p, q) => score[q] - score[p] || p - q);
      decision = {
        st,
        at,
        swAt,
        lsw,
        certain,
        k,
        tick,
        mode,
        tapRelease: k === 1 && tapMode(mode),
        candidates: ranked.slice(0, 16),
        next: 0,
        pathLen: inputs.length,
      };
      stack.push(decision);
    }

    // Take the next untried candidate. A dead end backtracks (other timings
    // of the last few inputs usually get round a knife edge); a long run of
    // dead ends, or running out of options, splices in the real-edge route.
    let advanced = false;
    /** Returns true if the walk moved on by splicing. */
    const retreat = (): boolean => {
      backtracks++;
      failStreak++;
      if (failStreak < 400 && backtracks <= maxBacktracks && stack.length > 0) {
        while (stack.length > 0 && stack[stack.length - 1].next >= stack[stack.length - 1].candidates.length) stack.pop();
        if (stack.length > 0) return false;
      }
      // Past the furthest point reached, plus a little: the doomed choice
      // was made somewhere before it.
      stack.length = 0;
      failStreak = 0;
      const until = Math.max(furthest, tick) + 240;
      // First a fresh local search from a second and a half back; if that
      // was already tried here, the real-edge route.
      if (localTried !== furthest) {
        localTried = furthest;
        const t0 = Math.max(0, Math.min(tick, furthest - 360));
        if (localSearch(t0, until)) {
          furthest = Math.max(furthest, tick);
          return true;
        }
      }
      const ok = followStrict(until);
      if (ok) furthest = tick;
      return ok;
    };
    if (!decision && retreat()) {
      if (won) break;
      continue;
    }
    while (stack.length > 0 && !advanced) {
      const d = stack[stack.length - 1];
      if (d.next >= d.candidates.length) {
        stack.pop();
        if (retreat()) {
          advanced = true;
          break;
        }
        continue;
      }
      const at = d.candidates[d.next++];
      const nk = 1 - d.k;
      const nextS = exactStep(level, d.st[at], nk === 1);
      if (nextS === null) continue;
      // Roll the path back to this decision and replay up to the switch.
      truncate(d.pathLen);
      for (let j = 1; j <= at; j++) record(d.st[j], d.k, d.at[j]);

      let a = at,
        b = at;
      while (a - 1 >= 0 && d.lsw[a - 1]) a--;
      while (b + 1 < d.lsw.length && d.lsw[b + 1]) b++;
      let approx = false;
      for (let j = a; j <= b; j++) if (d.lsw[j] && !d.certain[j]) approx = true;
      events.push({
        tick: d.tick + at,
        kind: nk === 1 ? "press" : "release",
        earliest: d.tick + a,
        latest: d.tick + b,
        window: b - a + 1,
        x: d.st[at].x,
        y: d.st[at].y,
        mode: d.mode,
        decision: !d.tapRelease,
        approx,
      });
      if (nextS === WIN) {
        inputs.push(nk);
        won = true;
        break;
      }
      record(nextS, nk, d.swAt[at]);
      S = nextS;
      SL = d.swAt[at];
      k = nk;
      tick = d.tick + at + 1;
      advanced = true;
      if (tick > furthest + 240) {
        furthest = tick;
        failStreak = 0;
      }
    }
    if (won || !advanced) break;
  }

  // Last resort: the real-edge route from the start.
  if (!won) {
    tick = 0;
    followStrict(Infinity);
  }
  if (won) {
    dropBursts(g, anchor, states, locs, inputs, events);
    smoothWave(g, anchor, states, locs, inputs, events);
    releaseEarly(g, states, locs, inputs, events);
    for (let t = 0; t < states.length; t++) {
      xs[t] = states[t].x;
      ys[t] = states[t].y;
      infos[t] = packInfo(states[t]);
    }
    refineWindows(g, anchor, states, locs, inputs, events);
  }

  return {
    xs: Float32Array.from(xs),
    ys: Float32Array.from(ys),
    info: Uint8Array.from(infos),
    ys2: Float32Array.from(states, (q) => (q.p2 ? q.p2.y : NaN)),
    info2: Uint8Array.from(states, (q) => (q.p2 ? packInfo(q.p2) : 255)),
    inputs: Uint8Array.from(inputs),
    events: g.player ? events.map((e) => ({ ...e, player: g.player })) : events,
    won,
    player: g.player,
  };
}


/** Everything about two states except whether the button is held. */
function sameButHeld(a: PState, b: PState): boolean {
  return (
    Math.abs(a.x - b.x) < 1e-6 &&
    Math.abs(a.y - b.y) < 1e-6 &&
    Math.abs(a.vy - b.vy) < 1e-6 &&
    (flagsA(a) | 32) === (flagsA(b) | 32) &&
    flagsB(a) === flagsB(b)
  );
}

/**
 * A tap's release usually changes nothing, so the route may hold a tap far
 * longer than anyone would — and the held button then caps the next press's
 * window. Moves each tap release to the earliest tick after its press that
 * leads to exactly the same state at the original release tick (so the rest
 * of the route is untouched).
 */
/** Two exact states that will behave identically from here on. */
function sameState(a: PState, b: PState): boolean {
  if (Math.abs(a.y - b.y) > 1e-3 || Math.abs(a.vy - b.vy) > 1e-3 || Math.abs(a.x - b.x) > 1e-3) return false;
  if (packInfo(a) !== packInfo(b) || flagHash(a) !== flagHash(b)) return false;
  if (!a.p2 || !b.p2) return !a.p2 && !b.p2;
  return Math.abs(a.p2.y - b.p2.y) <= 1e-3 && Math.abs(a.p2.vy - b.p2.vy) <= 1e-3 && packInfo(a.p2) === packInfo(b.p2);
}

/**
 * Removes needless bursts from steering sections: a press and release (or
 * release and press) a few ticks apart that the walk added to nudge itself
 * back onto the graph. Each burst is dropped and the neighbouring input moved
 * to compensate; the edit is kept only if exact simulation rejoins the very
 * same trajectory, so the rest of the route is untouched and still finishes.
 */
const PULSE = 48;
function dropBursts(g: Graph, anchor: Anchor, states: PState[], locs: Loc[], inputs: number[], events: ClickEvent[]) {
  const level = g.level;
  for (let i = 0; i + 1 < events.length; i++) {
    const e1 = events[i],
      e2 = events[i + 1];
    if (!e1.decision || !e2.decision || tapMode(e1.mode) || e1.mode !== e2.mode) continue;
    const len = e2.tick - e1.tick;
    if (len >= PULSE) continue;
    const before = e1.tick > 0 ? inputs[e1.tick - 1] : 0;
    let done = false;
    // Compensate by moving the next input, else the previous one.
    for (const j of [i + 2, i - 1]) {
      if (done || j < 0 || j >= events.length || !events[j].decision || tapMode(events[j].mode)) continue;
      const ej = events[j];
      const lo = j < i ? (j > 0 ? events[j - 1].tick + 1 : 1) : e2.tick + 1;
      const hi = j < i ? e1.tick - 1 : j + 1 < events.length ? events[j + 1].tick - 1 : inputs.length - 1;
      for (let d = 0; d <= 2 * len && !done; d++) {
        for (const sgn of d === 0 ? [1] : [-1, 1]) {
          const nt = ej.tick + sgn * d;
          if (nt < lo || nt > hi) continue;
          // The edited inputs over the touched span.
          const from = Math.min(e1.tick, nt, ej.tick);
          const to = Math.max(e2.tick, nt, ej.tick);
          const inp = (t: number): number => {
            if (t < from || t >= to) return inputs[t];
            if (j < i) {
              // previous change moved to nt; burst gone: input is `before` from nt on
              return t < nt ? (inputs[from - 1] ?? 0) : before;
            }
            // burst gone; next change moved to nt
            return t < nt ? before : 1 - before;
          };
          let st = states[from];
          let ok = false;
          const seq: PState[] = [];
          const limit = Math.min(inputs.length, to + 4 * len + 240);
          for (let t = from; t < limit; t++) {
            const nx = exactStep(level, st, inp(t) === 1);
            if (nx === null) break;
            if (nx === WIN) {
              ok = t + 1 >= inputs.length;
              break;
            }
            seq.push(nx);
            st = nx;
            if (t + 1 >= to && sameState(nx, states[t + 1])) {
              ok = true;
              break;
            }
          }
          if (!ok) continue;
          // Apply: inputs, states and anchors over the span, then the events.
          for (let t = from; t < from + seq.length; t++) {
            inputs[t] = inp(t);
            states[t + 1] = seq[t - from];
            const f = anchor.find(t + 1, seq[t - from]);
            locs[t + 1] = { u: f.u, exact: f.same, d: f.d };
          }
          const moved = states[nt];
          ej.tick = nt;
          ej.x = moved.x;
          ej.y = moved.y;
          events.splice(i, 2);
          if (j < i) i -= 2;
          else i -= 1;
          i = Math.max(-1, i);
          done = true;
          break;
        }
      }
    }
  }
}

/**
 * Re-plays clusters of wave inputs (the walk steering through a squeeze it
 * only got into because thinned graph states promised an easier way) with
 * exact states only: from a second before the cluster, every input sequence
 * is tried, merging identical states, and the one with the fewest input
 * changes that lands on the very same state shortly after the cluster
 * replaces it. Wave heights sit on a lattice, so the search stays small.
 */
const CLUSTER_SPAN = 60;
function smoothWave(g: Graph, anchor: Anchor, states: PState[], locs: Loc[], inputs: number[], events: ClickEvent[]) {
  const level = g.level;
  const n = inputs.length;
  const changeTicks = () => {
    const out: number[] = [];
    for (let t = 1; t < n; t++) if (inputs[t] !== inputs[t - 1]) out.push(t);
    return out;
  };
  let ch = changeTicks();
  for (let c = 0; c + 2 < ch.length; c++) {
    if (ch[c + 2] - ch[c] > CLUSTER_SPAN) continue;
    if (states[ch[c]].mode !== Mode.Wave) continue;
    let e = c + 2;
    while (e + 1 < ch.length && ch[e + 1] - ch[e] <= CLUSTER_SPAN / 2) e++;
    const t0 = Math.max(1, ch[c] - 240);
    const t1 = Math.min(n - 1, ch[e] + 240);
    let allWave = true;
    for (let t = t0; t <= t1 && allWave; t++) if (states[t].mode !== Mode.Wave) allWave = false;
    if (!allWave) continue;
    // Exact search over [t0, t1).
    interface Node {
      s: PState;
      k: number;
      parent: number;
      cost: number;
    }
    const levels: Node[][] = [[{ s: states[t0], k: inputs[t0 - 1], parent: -1, cost: 0 }]];
    let ok = true;
    for (let t = t0; t < t1 && ok; t++) {
      const cur = levels[levels.length - 1];
      const seen = new Map<string, number>();
      const next: Node[] = [];
      for (let i = 0; i < cur.length; i++) {
        const p = cur[i];
        for (const inp of [p.k, 1 - p.k]) {
          const r = exactStep(level, p.s, inp === 1);
          if (r === null || r === WIN) continue;
          const q = r.p2;
          const key = `${r.y.toFixed(3)},${r.vy.toFixed(3)},${packInfo(r)},${flagHash(r)},${r.x.toFixed(2)}${q ? `,${q.y.toFixed(3)},${q.vy.toFixed(3)},${packInfo(q)}` : ""}`;
          const cost = p.cost + (inp === p.k ? 0 : 1);
          const at = seen.get(key);
          if (at === undefined) {
            seen.set(key, next.length);
            next.push({ s: r, k: inp, parent: i, cost });
          } else if (cost < next[at].cost) next[at] = { s: r, k: inp, parent: i, cost };
        }
      }
      if (next.length === 0 || next.length > 20000) ok = false;
      levels.push(next);
    }
    if (!ok) continue;
    // Original cost over the same span, including a change at t1 itself.
    let orig = 0;
    for (let t = t0; t <= t1; t++) if (inputs[t] !== inputs[t - 1]) orig++;
    let best = -1,
      bestCost = Infinity;
    const last = levels[levels.length - 1];
    for (let i = 0; i < last.length; i++) {
      if (!sameState(last[i].s, states[t1])) continue;
      const cost = last[i].cost + (inputs[t1] !== last[i].k ? 1 : 0);
      if (cost < bestCost) {
        bestCost = cost;
        best = i;
      }
    }
    if (best < 0 || bestCost >= orig) continue;
    // Apply the cheaper stretch.
    for (let lv = levels.length - 1, i = best; lv > 0; lv--) {
      const node = levels[lv][i];
      const t = t0 + lv - 1;
      inputs[t] = node.k;
      states[t + 1] = node.s;
      const fnd = anchor.find(t + 1, node.s);
      locs[t + 1] = { u: fnd.u, exact: fnd.same, d: fnd.d };
      i = node.parent;
    }
    // Rebuild the events inside the stretch.
    const keep = events.filter((ev) => ev.tick < t0 || ev.tick > t1);
    const fresh: ClickEvent[] = [];
    for (let t = t0; t <= t1; t++) {
      if (inputs[t] === inputs[t - 1]) continue;
      const st = states[t];
      fresh.push({
        tick: t,
        kind: inputs[t] === 1 ? "press" : "release",
        earliest: t,
        latest: t,
        window: 1,
        x: st.x,
        y: st.y,
        mode: st.mode,
        decision: true,
        approx: !locs[t].exact,
        ...(g.player ? { player: g.player } : {}),
      });
    }
    events.length = 0;
    events.push(...[...keep, ...fresh].sort((a, b) => a.tick - b.tick));
    ch = changeTicks();
    c = -1;
    while (c + 1 < ch.length && ch[c + 1] <= t1) c++;
  }
}

function releaseEarly(g: Graph, states: PState[], locs: Loc[], inputs: number[], events: ClickEvent[]) {
  const level = g.level;
  for (let i = 1; i < events.length; i++) {
    const e = events[i],
      p = events[i - 1];
    if (e.decision || e.kind !== "release" || p.kind !== "press") continue;
    const R = e.tick;
    for (let t = p.tick + 1; t < R; t++) {
      let s: PState | null = states[t];
      const trail: PState[] = [];
      for (let tau = t; tau < R && s; tau++) {
        const r = exactStep(level, s, false);
        s = r === null || r === WIN ? null : r;
        if (s) trail.push(s);
      }
      if (!s || !sameButHeld(s, states[R])) continue;
      for (let tau = t; tau < R; tau++) inputs[tau] = 0;
      for (let j = 0; j < trail.length; j++) {
        states[t + 1 + j] = trail[j];
        locs[t + 1 + j] = { u: -1, exact: false, d: Infinity };
      }
      e.tick = e.earliest = e.latest = t;
      e.window = 1;
      e.x = states[t].x;
      e.y = states[t].y;
      break;
    }
  }
}

/**
 * Narrows each window to what a player means by it: moving this one input
 * to tick t, holding the new input until the next input of the route, and
 * still being able to finish from there. (The raw graph window also counts,
 * say, jumping a second early and then jumping again — an extra click.)
 */
function refineWindows(g: Graph, anchor: Anchor, states: PState[], locs: Loc[], inputs: number[], events: ClickEvent[]) {
  const level = g.level;
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (!e.decision) continue;
    const T = e.tick;
    const nk = e.kind === "press" ? 1 : 0;
    const k = 1 - nk;
    const prev = i > 0 ? events[i - 1].tick : -1;
    const next = i + 1 < events.length ? events[i + 1].tick : Infinity;
    const horizon = next === Infinity ? inputs.length + 480 : next;

    /** Switch at tick t from state s; hold nk until the next input; still finishable? */
    const survives = (s0: PState, l0: Loc, t: number): boolean => {
      let s: PState = s0,
        l = l0;
      for (let tau = t; tau < horizon; tau++) {
        const r = exactStep(level, s, nk === 1);
        if (r === WIN) return true;
        if (r === null) return false;
        // Follow real edges while possible; past a dropped state, re-anchor only at the end.
        l = l.exact ? locate(g, anchor, tau + 1, r, l, nk) : l;
        s = r;
      }
      if (!l.exact) {
        const f = anchor.find(horizon, s);
        l = { u: f.u, d: f.d, exact: false };
      }
      return l.u >= 0 && g.loose[l.u] === 1;
    };

    // Earlier: the route's own states before T, switching sooner.
    let a = T;
    for (let t = T - 1; t > prev && t >= 0; t--) {
      if (!survives(states[t], locs[t], t)) break;
      a = t;
    }
    // Later: keep the old input past T, then switch.
    let b = T;
    let s: PState | null = states[T];
    let l = locs[T];
    for (let t = T + 1; t < next && s; t++) {
      const r = exactStep(level, s, k === 1);
      if (r === null || r === WIN) break;
      l = locate(g, anchor, t, r, l, k);
      s = r;
      if (!survives(s, l, t)) break;
      b = t;
    }
    e.earliest = a;
    e.latest = b;
    e.window = b - a + 1;
  }
}

/**
 * Re-simulates the path's inputs, changing input event `ev` to happen at tick
 * `at` instead, and then holding the original inputs (shifted by the same
 * amount, so the next decision keeps its distance) for at most `horizon` ticks.
 * Returns the trajectory and whether it died.
 */
export function variant(
  level: Level,
  path: Path,
  ev: ClickEvent,
  at: number,
  horizon: number,
): { xs: number[]; ys: number[]; ys2: number[]; died: boolean } {
  let s = initialState(level, path.player);
  const shift = at - ev.tick;
  const xs: number[] = [],
    ys: number[] = [],
    ys2: number[] = [];
  const start = Math.min(at, ev.tick) - 1;
  const end = Math.max(at, ev.tick) + horizon;
  const before = path.inputs[ev.tick - 1] ?? 0;
  for (let t = 0; t <= end; t++) {
    let inp: number;
    if (t < Math.min(at, ev.tick)) inp = path.inputs[t] ?? 0;
    else if (t < at) inp = before;
    else inp = path.inputs[t - shift] ?? path.inputs[path.inputs.length - 1] ?? 0;
    const r = exactStep(level, s, inp === 1);
    if (r === null) {
      xs.push(s.x);
      ys.push(s.y);
      ys2.push(s.p2 ? s.p2.y : NaN);
      return { xs, ys, ys2, died: true };
    }
    if (r === WIN) break;
    s = r;
    if (t >= start) {
      xs.push(s.x);
      ys.push(s.y);
      ys2.push(s.p2 ? s.p2.y : NaN);
    }
  }
  return { xs, ys, ys2, died: false };
}
