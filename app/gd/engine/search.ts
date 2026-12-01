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
  alive: Uint8Array;
  loose: Uint8Array;
  /** Per frame: the (y, vy) cell size used when states were dropped, 0 if none were. */
  cellY: Float32Array;
  cellV: Float32Array;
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

/**
 * Open-addressing hash set of quantised states → index, on typed arrays.
 * (A Map keyed by 47-bit floats was a quarter of the search's run time.)
 */
class StateMap {
  private keys: Int32Array;
  private vals: Int32Array;
  private stamp: Uint32Array;
  private gen = 1;
  private mask: number;
  private count = 0;
  constructor(bits = 14) {
    const n = 1 << bits;
    this.mask = n - 1;
    this.keys = new Int32Array(n * 5);
    this.vals = new Int32Array(n);
    this.stamp = new Uint32Array(n);
  }
  clear() {
    this.gen++;
    this.count = 0;
  }
  private grow() {
    const oldKeys = this.keys,
      oldVals = this.vals,
      oldStamp = this.stamp,
      gen = this.gen;
    const n = (this.mask + 1) * 2;
    this.mask = n - 1;
    this.keys = new Int32Array(n * 5);
    this.vals = new Int32Array(n);
    this.stamp = new Uint32Array(n);
    this.count = 0;
    for (let i = 0; i < oldStamp.length; i++) {
      if (oldStamp[i] !== gen) continue;
      const o = i * 5;
      this.put(oldKeys[o], oldKeys[o + 1], oldKeys[o + 2], oldKeys[o + 3], oldKeys[o + 4], oldVals[i]);
    }
  }
  private put(k0: number, k1: number, k2: number, k3: number, k4: number, v: number): number {
    let h = Math.imul(k0, 0x9e3779b1) ^ Math.imul(k1, 0x85ebca77) ^ Math.imul(k2, 0xc2b2ae3d) ^ Math.imul(k3, 0x27d4eb2f) ^ Math.imul(k4, 0x165667b1);
    h ^= h >>> 15;
    let i = h & this.mask;
    const keys = this.keys,
      stamp = this.stamp,
      gen = this.gen;
    for (;;) {
      if (stamp[i] !== gen) {
        if (v < 0) return -1; // lookup miss
        stamp[i] = gen;
        const o = i * 5;
        keys[o] = k0;
        keys[o + 1] = k1;
        keys[o + 2] = k2;
        keys[o + 3] = k3;
        keys[o + 4] = k4;
        this.vals[i] = v;
        this.count++;
        return v;
      }
      const o = i * 5;
      if (keys[o] === k0 && keys[o + 1] === k1 && keys[o + 2] === k2 && keys[o + 3] === k3 && keys[o + 4] === k4)
        return this.vals[i];
      i = (i + 1) & this.mask;
    }
  }
  /** Index stored for this state's cell, or −1. */
  get(s: PState, by: number, bv: number): number {
    return this.put(Math.round(s.y / by), Math.round(s.vy / bv), Math.round(s.x * 4), flagsA(s), flagsB(s), -1);
  }
  /** Stores v (≥ 0) for this state's cell unless one is there; returns the stored index. */
  add(s: PState, by: number, bv: number, v: number): number {
    if (this.count * 2 > this.mask) this.grow();
    return this.put(Math.round(s.y / by), Math.round(s.vy / bv), Math.round(s.x * 4), flagsA(s), flagsB(s), v);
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
  const cellY = new Grow(Float32Array, 1 << 12);
  const cellV = new Grow(Float32Array, 1 << 12);

  const root = initialState(level);
  let frontier: PState[] = [root];
  // The input that produced each frontier state, and whether some parent
  // reached it without changing input (used to keep lineages continuous).
  let lastIn = new Uint8Array(1);
  const frameStart = [0];
  let total = 1;
  info.arr[0] = packInfo(root);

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
  let lastCell = 0.25;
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
      // Visit states in a random order so the survivor of each cell isn't
      // always the descendant of the same lineage (that bias starves narrow
      // passages). Cells start a notch below last frame's size.
      // States reached without an input change go first, so a cell keeps the
      // continuation of an existing lineage when it can: otherwise smooth
      // flying paths shatter into tick-by-tick toggling through the graph.
      if (order.length < next.length) order = new Int32Array(next.length * 2);
      let nk = 0;
      for (let i = 0; i < next.length; i++) if (nextKeep[i]) order[nk++] = i;
      let no = nk;
      for (let i = 0; i < next.length; i++) if (!nextKeep[i]) order[no++] = i;
      const shuffle = (lo: number, hi: number) => {
        for (let i = hi - 1; i > lo; i--) {
          rng = (Math.imul(rng, 1664525) + 1013904223) | 0;
          const j = lo + ((rng >>> 0) % (i - lo + 1));
          const tmp = order[i];
          order[i] = order[j];
          order[j] = tmp;
        }
      };
      shuffle(0, nk);
      shuffle(nk, next.length);
      let by = Math.max(0.25, lastCell / 1.5);
      let bv = by / 10;
      let remap: Int32Array | null = null;
      let kept: PState[] = [];
      for (;;) {
        m2.clear();
        remap = new Int32Array(next.length);
        kept = [];
        for (let o = 0; o < next.length; o++) {
          const i = order[o];
          const hit = m2.add(next[i], by, bv, kept.length);
          if (hit === kept.length) {
            remap[i] = hit;
            kept.push(next[i]);
          } else remap[i] = PRUNED_BASE - hit;
        }
        if (kept.length <= cap || by > 300) break;
        by *= 1.25;
        bv *= 1.25;
      }
      lastCell = by;
      pruned += next.length - kept.length;
      prunedFrames++;
      cellY.arr[t + 1] = by;
      cellV.arr[t + 1] = bv;
      for (let i = 0; i < frontier.length; i++) {
        if (local0[i] >= 0) local0[i] = remap[local0[i]];
        if (local1[i] >= 0) local1[i] = remap[local1[i]];
      }
      const keptIn = new Uint8Array(Math.max(16, kept.length));
      for (let i = 0; i < next.length; i++) if (remap[i] >= 0) keptIn[remap[i]] = nextIn[i];
      nextIn = keptIn;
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
    for (let i = 0; i < next.length; i++) info.arr[nextBase + i] = packInfo(next[i]);
    total = nextTotal;
    frontier = next;
    lastIn = nextIn;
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
    alive,
    loose,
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
}

export interface Path {
  /** Exact simulated trajectory, one entry per tick from the start. */
  xs: Float32Array;
  ys: Float32Array;
  info: Uint8Array;
  inputs: Uint8Array;
  events: ClickEvent[];
  won: boolean;
}

const childOf = (g: Graph, s: number, inp: number) => (inp ? g.child1[s] : g.child0[s]);
const ok = (g: Graph, c: number) => c === WON || (c >= 0 && g.alive[c] === 1);

/** Modes where only the press does anything (the release is bookkeeping). */
const tapMode = (m: Mode) =>
  m === Mode.Cube || m === Mode.Ball || m === Mode.Ufo || m === Mode.Spider || m === Mode.Robot || m === Mode.Swing;

const okLoose = (g: Graph, c: number) =>
  c === WON || (c >= 0 && g.loose[c] === 1) || (c <= PRUNED_BASE && g.loose[repOf(c)] === 1);

function exactStep(level: Level, s: PState, held: boolean): StepResult {
  const r = step(level, s, held);
  if (r !== null && r !== WIN) canonicalize(level, r);
  return r;
}

/**
 * Plays the level along the graph, choosing for every input change a tick
 * inside a survivable window: the last window before keeping the input
 * becomes fatal for tap modes (the jump the level demands), the middle of the
 * widest window for ship and wave, and an early release for taps. The path is
 * simulated exactly as it goes, so it is a real, replayable input sequence.
 */
export function analyse(g: Graph, maxBacktracks = 20000): Path {
  const level = g.level;
  const root = initialState(level);
  const xs: number[] = [root.x];
  const ys: number[] = [root.y];
  const infos: number[] = [packInfo(root)];
  const inputs: number[] = [];
  const events: ClickEvent[] = [];
  // Exact state and (possibly proxy) graph index at every tick of the path.
  const states: PState[] = [root];
  const gids: number[] = [0];
  const record = (s: PState, inp: number, gid: number) => {
    xs.push(s.x);
    ys.push(s.y);
    infos.push(packInfo(s));
    inputs.push(inp);
    states.push(s);
    gids.push(gid);
  };

  /** One input change still to be decided, with the ticks left to try. */
  interface Decision {
    st: PState[];
    idx: number[];
    proxyAt: boolean[];
    lsw: boolean[];
    gsw: boolean[];
    k: number;
    tick: number;
    mode: Mode;
    tapRelease: boolean;
    candidates: number[];
    /** candidates[i] is a real graph edge (from a non-proxy state). */
    exact: boolean[];
    next: number;
    pathLen: number;
    eventCount: number;
  }
  const stack: Decision[] = [];
  let backtracks = 0;
  // After a dead end, stick to real edges for a while instead of re-trying
  // generous ticks that drift into the same trap.
  let exactMode = 0;
  let failStreak = 0;
  let furthest = 0;
  let won = false;

  // The state the next decision starts from.
  let S = root,
    cur = 0,
    curProxy = false,
    k = 0,
    tick = 0;

  for (;;) {
    // Build the "keep the current input" chain and the verdicts on switching.
    const st: PState[] = [];
    const idx: number[] = [];
    const proxyAt: boolean[] = [];
    const gsw: boolean[] = [];
    const lsw: boolean[] = [];
    let keepWins = false;
    let u = cur,
      K = S,
      proxy = curProxy;
    for (;;) {
      if (g.loose[u] !== 1) break;
      st.push(K);
      idx.push(u);
      proxyAt.push(proxy);
      const sc = childOf(g, u, 1 - k);
      gsw.push(!proxy && ok(g, sc));
      lsw.push(okLoose(g, sc));
      const KN = exactStep(level, K, k === 1);
      if (KN === WIN) {
        keepWins = true;
        break;
      }
      if (KN === null) break;
      const nx = childOf(g, u, k);
      if (nx >= 0) u = nx;
      else if (nx <= PRUNED_BASE) {
        u = repOf(nx);
        proxy = true;
      } else break;
      K = KN;
    }

    let decision: Decision | null = null;
    if (keepWins) {
      for (let j = 1; j < st.length; j++) record(st[j], k, idx[j]);
      inputs.push(k);
      won = true;
      break;
    }

    if (lsw.some(Boolean)) {
      const mode = (g.info[cur] & 7) as Mode;
      const tapRelease = k === 1 && tapMode(mode);
      const steer = !tapMode(mode);
      let A = -1,
        B = -2;
      for (let j = 0; j < lsw.length; j++) {
        if (!lsw[j]) continue;
        let e = j;
        while (e + 1 < lsw.length && lsw[e + 1]) e++;
        if (!steer || e - j > B - A) {
          A = j;
          B = e;
        }
        if (tapRelease) break;
        j = e;
      }
      const target = tapRelease ? Math.min(A + Math.round(TPS * 0.06), B) : (A + B) >> 1;
      // Try the target first, then outward through the chosen block, then any
      // tick with a real edge (guaranteed to lead to a finish).
      // Loose ticks may not be finishable for real (they lean on a dropped
      // state's neighbour); real edges always are, and come after as fallbacks.
      const cand: number[] = [];
      const isExact: boolean[] = [];
      if (!gsw[target] && exactMode === 0) {
        // the target, then spreading out through the block
        for (const off of [0, -2, 2, -5, 5, -10, 10, -20, 20]) {
          const j = target + off;
          if (j < A || j > B || gsw[j] || cand.includes(j)) continue;
          cand.push(j);
          isExact.push(false);
        }
      }
      const exactTicks = gsw.map((v, j) => (v ? j : -1)).filter((j) => j >= 0);
      exactTicks.sort((p, q) => Math.abs(p - target) - Math.abs(q - target));
      for (const j of exactTicks.slice(0, 8)) {
        cand.push(j);
        isExact.push(true);
      }
      decision = {
        st,
        idx,
        proxyAt,
        lsw,
        gsw,
        k,
        tick,
        mode,
        tapRelease,
        candidates: cand,
        exact: isExact,
        next: 0,
        pathLen: inputs.length,
        eventCount: events.length,
      };
      stack.push(decision);
      if (exactMode > 0) exactMode--;
    }

    // Take the next untried candidate. At a dead end (no decision was pushed),
    // jump back to the latest decision that still has a real edge to try:
    // that is guaranteed to finish, so the walk keeps making progress.
    let advanced = false;
    // A dead end first backtracks normally (other timings of the last few
    // inputs usually get round a knife edge); only a long run of failures
    // falls back to real edges.
    const retreat = () => {
      backtracks++;
      failStreak++;
      if (failStreak < 48) {
        while (stack.length > 0 && stack[stack.length - 1].next >= stack[stack.length - 1].candidates.length) stack.pop();
        return;
      }
      failStreak = 0;
      exactMode = 12;
      while (stack.length > 0) {
        const d = stack[stack.length - 1];
        while (d.next < d.candidates.length && !d.exact[d.next]) d.next++;
        if (d.next < d.candidates.length) break;
        stack.pop();
      }
    };
    if (!decision) retreat();
    while (stack.length > 0 && !advanced) {
      const d = stack[stack.length - 1];
      if (d.next >= d.candidates.length) {
        stack.pop();
        retreat();
        continue;
      }
      if (backtracks > maxBacktracks) {
        stack.length = 0;
        break;
      }
      const at = d.candidates[d.next++];
      const nk = 1 - d.k;
      const nextS = exactStep(level, d.st[at], nk === 1);
      if (nextS === null) continue;
      // Roll the path back to this decision and replay up to the switch.
      xs.length = ys.length = infos.length = states.length = gids.length = d.pathLen + 1;
      inputs.length = d.pathLen;
      events.length = d.eventCount;
      for (let j = 1; j <= at; j++) record(d.st[j], d.k, d.idx[j]);

      let a = at,
        b = at;
      while (a - 1 >= 0 && d.lsw[a - 1]) a--;
      while (b + 1 < d.lsw.length && d.lsw[b + 1]) b++;
      let approx = false;
      for (let j = a; j <= b; j++) if (d.lsw[j] && !d.gsw[j]) approx = true;
      if (!d.lsw[at]) approx = true;
      events.push({
        tick: d.tick + at,
        kind: nk === 1 ? "press" : "release",
        earliest: d.tick + a,
        latest: d.tick + b,
        window: d.lsw[at] ? b - a + 1 : 1,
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
      const c = childOf(g, d.idx[at], nk);
      record(nextS, nk, c >= 0 ? c : c <= PRUNED_BASE ? repOf(c) : -1);
      S = nextS;
      k = nk;
      tick = d.tick + at + 1;
      if (c >= 0 && !d.proxyAt[at]) {
        cur = c;
        curProxy = false;
      } else if (c <= PRUNED_BASE) {
        cur = repOf(c);
        curProxy = true;
      } else if (c >= 0) {
        cur = c;
        curProxy = true;
      } else continue; // no graph state to steer by
      advanced = true;
      if (tick > furthest + 240) {
        furthest = tick;
        failStreak = 0;
      }
    }
    if (won || !advanced) {
      break;
    }
  }

  if (won) refineWindows(g, states, gids, inputs, events);

  return {
    xs: Float32Array.from(xs),
    ys: Float32Array.from(ys),
    info: Uint8Array.from(infos),
    inputs: Uint8Array.from(inputs),
    events,
    won,
  };
}

/**
 * Narrows each window to what a player means by it: moving this one input
 * to tick t, holding the new input until the next input of the route, and
 * still being able to finish from there. (The raw graph window also counts,
 * say, jumping a second early and then jumping again — an extra click.)
 */
function refineWindows(g: Graph, states: PState[], gids: number[], inputs: number[], events: ClickEvent[]) {
  const level = g.level;
  const step1 = (u: number, inp: number) => {
    const c = childOf(g, u, inp);
    return c >= 0 ? c : c <= PRUNED_BASE ? repOf(c) : -1;
  };
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (!e.decision) continue;
    const T = e.tick;
    const nk = e.kind === "press" ? 1 : 0;
    const k = 1 - nk;
    const prev = i > 0 ? events[i - 1].tick : -1;
    const next = i + 1 < events.length ? events[i + 1].tick : Infinity;
    const horizon = next === Infinity ? states.length + 480 : next;

    /** Switch at tick t from state s (graph u); hold nk until the next input. */
    const survives = (s0: PState, u0: number, t: number): boolean => {
      let s: PState = s0,
        u = u0;
      for (let tau = t; tau < horizon; tau++) {
        const r = exactStep(level, s, nk === 1);
        if (r === WIN) return true;
        if (r === null) return false;
        if (u >= 0) {
          u = step1(u, nk);
          if (u >= 0 && g.loose[u] !== 1) return false;
        }
        s = r;
      }
      return u < 0 || g.loose[u] === 1;
    };

    // Earlier: the route's own states before T, switching sooner.
    let a = T;
    for (let t = T - 1; t > prev && t >= 0; t--) {
      if (!survives(states[t], gids[t], t)) break;
      a = t;
    }
    // Later: keep the old input past T, then switch.
    let b = T;
    let s: PState | null = states[T];
    let u = gids[T];
    for (let t = T + 1; t < next && s; t++) {
      const r = exactStep(level, s, k === 1);
      if (r === null || r === WIN) break;
      if (u >= 0) u = step1(u, k);
      s = r;
      if (!survives(s, u, t)) break;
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
): { xs: number[]; ys: number[]; died: boolean } {
  let s = initialState(level);
  const shift = at - ev.tick;
  const xs: number[] = [],
    ys: number[] = [];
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
      return { xs, ys, died: true };
    }
    if (r === WIN) break;
    s = r;
    if (t >= start) {
      xs.push(s.x);
      ys.push(s.y);
    }
  }
  return { xs, ys, died: false };
}
