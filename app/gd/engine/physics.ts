import { Kind, Level, LevelObject, Mode, OrbType, PadType } from "./level";

/**
 * A from-scratch 240 Hz model of Geometry Dash's classic-mode player physics.
 *
 * Constants (speeds, gravity, jump strength, pad/orb strengths, hitbox sizes,
 * the 0.9 vertical time factor and the snap tolerances) follow the community
 * reverse-engineering in OpenGD and gd-simulate; the integration and collision
 * code here is a simplified re-implementation, so edge cases (slopes, robot,
 * swing, dash orbs) are approximate.
 *
 * Velocities are in GD's "60 fps frame" units: one physics tick at 240 Hz is a
 * quarter frame (DT), and vertical motion uses DT × 0.9 (DTS).
 */

export const TPS = 240;
const DT = 0.25;
const DTS = DT * 0.9;

const PLAYER_SPEED = [0.7, 0.9, 1.1, 1.3, 1.6];
const X_VEL = [5.98, 5.77, 5.87, 6.0, 6.0];
const JUMP = [10.62, 11.18, 11.42, 11.23, 11.23];
const GRAVITY = [0.9402, 0.9582, 0.9572, 0.9612, 0.9612];
export const SPEED_NAMES = ["0.5×", "1×", "2×", "3×", "4×"];

export function dxPerTick(speed: number): number {
  return X_VEL[speed] * PLAYER_SPEED[speed] * DT;
}

export interface PState {
  x: number;
  y: number;
  vy: number;
  mode: Mode;
  /** +1 for normal gravity, −1 upside down. */
  up: number;
  mini: boolean;
  speed: number;
  ground: boolean;
  held: boolean;
  /** A press that hasn't been spent on a jump or an orb yet (GD's queued hold). */
  buf: boolean;
  /** Set by pads and orbs; flyers skip their speed clamp until it wears off. */
  accel: boolean;
  floor: number;
  ceil: number;
  usedOrb: number;
  usedOrb2: number;
  usedPad: number;
  usedPortal: number;
  dashOn: boolean;
  dashAngle: number;
  /** Robot: ticks of jump boost left while the button stays held. */
  boost: number;
  /** Ship/UFO yellow pad: a second velocity applied one tick later. */
  pendVy: number;
  /** Height of the last mode portal taken (where a single icon's corridor sits). */
  portalY: number;
  /** Dual mode: the second icon (same input, its own physics), else null. */
  p2: PState | null;
  /** Height of the dual portal the corridor is centred on (NaN: started dual). */
  dualY: number;
  /** Which player this icon is (2 only when two-player icons are run separately). */
  player: number;
  /** One icon of a two-player dual run on its own: it keeps the dual corridor. */
  solo: boolean;
}

export const WIN: unique symbol = Symbol("win");
export type StepResult = PState | null | typeof WIN;

/** Why the last `step` call returned null (for diagnostics). */
export const deathInfo = { obj: -1, reason: "" };

/**
 * Units by which hazard hitboxes are shrunk. 0 is the game's own hitboxes;
 * the search raises it when a level is only impassable by a hair, because
 * this re-implementation is not exact to the sub-unit.
 */
export const tolerance = { hazard: 0 };

/**
 * The state at the start. With `player` (two-player levels run per icon), the
 * state is that icon alone: player 2 starts with opposite gravity, and both
 * keep the dual corridor.
 */
export function initialState(level: Level, player?: number): PState {
  const s: PState = {
    x: 0,
    y: 15,
    vy: 0,
    mode: level.startMode,
    up: level.startFlipped ? -1 : 1,
    mini: level.startMini,
    speed: level.startSpeed,
    ground: true,
    held: false,
    buf: false,
    accel: false,
    floor: 0,
    ceil: Infinity,
    usedOrb: -1,
    usedOrb2: -1,
    usedPad: -1,
    usedPortal: -1,
    dashOn: false,
    dashAngle: 0,
    boost: 0,
    pendVy: NaN,
    portalY: 15,
    p2: null,
    dualY: NaN,
    player: 1,
    solo: false,
  };
  setCorridor(s, s.mode, 15);
  s.y = s.floor + half(s);
  if (player !== undefined && level.splitPlayers) {
    s.player = player;
    s.solo = true;
    if (player === 2) s.up = -s.up;
    soloCorridor(s);
    s.y = s.floor + half(s);
    s.ground = player === 1;
  } else if (level.startDual) enterDual(s, NaN);
  return s;
}

// --- dual mode -------------------------------------------------------------------

/**
 * The second icon appears as a copy of the first with opposite gravity and
 * mirrored vertical speed (GD 2.2's dual portal; a level can start this way).
 */
function enterDual(s: PState, portalY: number, unlinked = false) {
  s.dualY = portalY;
  s.p2 = unlinked ? { ...s, ground: false, p2: null } : { ...s, up: -s.up, vy: -s.vy, ground: false, p2: null };
  dualCorridor(s);
}

/**
 * Both icons share one corridor: 10 blocks if either flies, otherwise 9
 * (dual widens the ball's 8 and gives the cube and robot one), centred on the
 * dual portal, or on the last mode portal when the level started dual.
 */
function dualCorridor(s: PState) {
  const p2 = s.p2!;
  const height = isFlyer(s.mode) || isFlyer(p2.mode) ? 300 : 270;
  const centre = Number.isNaN(s.dualY) ? s.portalY : s.dualY;
  s.floor = p2.floor = Math.max(0, Math.floor((centre - height / 2) / 30) * 30);
  s.ceil = p2.ceil = s.floor + height;
}

/** The options-trigger settings in force at x (both icons share one x). */
interface Options {
  unlinkGravity: boolean;
  disableP1: boolean;
  disableP2: boolean;
}
const optionCache = new WeakMap<Level, { xs: number[]; states: Options[] }>();
function optionsAt(level: Level, x: number): Options {
  let c = optionCache.get(level);
  if (!c) {
    const states: Options[] = [];
    let cur: Options = { unlinkGravity: false, disableP1: false, disableP2: false };
    for (const e of level.options) {
      cur = {
        unlinkGravity: e.unlinkGravity ?? cur.unlinkGravity,
        disableP1: e.disableP1 ?? cur.disableP1,
        disableP2: e.disableP2 ?? cur.disableP2,
      };
      states.push(cur);
    }
    c = { xs: level.options.map((e) => e.x), states };
    optionCache.set(level, c);
  }
  let lo = 0,
    hi = c.xs.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (c.xs[m] <= x) lo = m + 1;
    else hi = m;
  }
  return lo === 0 ? NO_OPTIONS : c.states[lo - 1];
}
const NO_OPTIONS: Options = { unlinkGravity: false, disableP1: false, disableP2: false };

/** Set when a gravity portal, orb or pad flips the icon (linked in dual mode). */
let layerFlip = false;

/** A two-player icon run alone keeps the dual corridor (10 blocks if it flies, else 9). */
function soloCorridor(s: PState) {
  const height = isFlyer(s.mode) ? 300 : 270;
  s.floor = Math.max(0, Math.floor((s.portalY - height / 2) / 30) * 30);
  s.ceil = s.floor + height;
}

/** Set by portalsAndPads when the icon touches a dual portal: 1 on, 0 off. */
let dualHit = -1;
let dualHitY = 0;

export function hitSize(s: PState): number {
  const base = s.mode === Mode.Wave ? 10 : s.mode === Mode.Spider ? 27 : 30;
  return s.mini ? base * 0.6 : base;
}
function half(s: PState): number {
  return hitSize(s) / 2;
}
const isFlyer = (m: Mode) => m === Mode.Ship || m === Mode.Ufo || m === Mode.Wave || m === Mode.Swing;

/**
 * Floor and ceiling a mode portal sets: 10 blocks for flying modes, 8 for the
 * ball, 9 for the spider; the cube and robot run free. The corridor is centred
 * on the portal, its floor snapped down to the block grid and never below the
 * ground (heights as in GD 2.2; dual mode, which widens them, isn't modelled).
 */
function setCorridor(s: PState, mode: Mode, portalY: number) {
  let height = 0;
  if (mode === Mode.Ship || mode === Mode.Ufo || mode === Mode.Wave || mode === Mode.Swing) height = 300;
  else if (mode === Mode.Ball) height = 240;
  else if (mode === Mode.Spider) height = 270;
  if (height === 0) {
    s.floor = 0;
    s.ceil = Infinity;
    return;
  }
  s.floor = Math.max(0, Math.floor((portalY - height / 2) / 30) * 30);
  s.ceil = s.floor + height;
}

// --- broad phase -------------------------------------------------------------

interface ColumnIndex {
  base: number;
  cols: (number[] | undefined)[];
}
const colCache = new WeakMap<Level, ColumnIndex>();
let lastLevel: Level | null = null;
let lastIndex: ColumnIndex | null = null;
function columnIndex(level: Level): ColumnIndex {
  if (level === lastLevel) return lastIndex!;
  let ci = colCache.get(level);
  if (ci) {
    lastLevel = level;
    lastIndex = ci;
    return ci;
  }
  let lo = Infinity,
    hi = -Infinity;
  for (const k of level.columns.keys()) {
    lo = Math.min(lo, k);
    hi = Math.max(hi, k);
  }
  if (!Number.isFinite(lo)) lo = hi = 0;
  const cols: (number[] | undefined)[] = new Array(hi - lo + 1);
  for (const [k, v] of level.columns) cols[k - lo] = v;
  ci = { base: lo, cols };
  colCache.set(level, ci);
  lastLevel = level;
  lastIndex = ci;
  return ci;
}

let scratch: LevelObject[] = [];
let memoLevel: Level | null = null;
let memoC0 = NaN,
  memoC1 = NaN;
/**
 * Objects whose bounds touch the columns covering [x0, x1]. Every state in a
 * frame sits at (nearly) the same x, so the last answer is memoised. Callers
 * must not modify the returned array.
 */
function nearby(level: Level, x0: number, x1: number): LevelObject[] {
  const ci = columnIndex(level);
  const c0 = Math.floor(x0 / 30) - ci.base,
    c1 = Math.floor(x1 / 30) - ci.base;
  if (c0 === memoC0 && c1 === memoC1 && level === memoLevel) return scratch;
  memoLevel = level;
  memoC0 = c0;
  memoC1 = c1;
  scratch = [];
  const objs = level.objects;
  for (let c = c0; c <= c1; c++) {
    const col = ci.cols[c];
    if (!col) continue;
    for (let k = 0; k < col.length; k++) {
      const o = objs[col[k]];
      if (c > c0 && Math.floor(o.minX / 30) - ci.base < c) continue; // added from an earlier column
      scratch.push(o);
    }
  }
  return scratch;
}

// Orbs within reach, for deciding whether a held button can still matter.
const orbCache = new WeakMap<Level, Float64Array>();
function orbXs(level: Level): Float64Array {
  let a = orbCache.get(level);
  if (!a) {
    a = Float64Array.from(
      level.objects.filter((o) => o.kind === Kind.Orb).map((o) => o.minX),
    ).sort();
    orbCache.set(level, a);
  }
  return a;
}

/**
 * Cube, ship and wave physics only look at the current input; the previous
 * input matters solely for queuing an orb press. Far from any orb, forget it,
 * so states that differ only there merge.
 */
export function canonicalize(level: Level, s: PState) {
  if (s.p2) canonicalize(level, s.p2);
  // Markers of orbs, pads and portals already passed can never matter again
  // (x only grows); left in place they split otherwise identical states.
  const behind = (i: number) => i >= 0 && level.objects[i].maxX < s.x - 16;
  if (behind(s.usedOrb)) s.usedOrb = -1;
  if (behind(s.usedOrb2)) s.usedOrb2 = -1;
  if (behind(s.usedPad)) s.usedPad = -1;
  if (behind(s.usedPortal)) s.usedPortal = -1;
  // The wave's speed is fixed by the input, so a pad boost flag means nothing.
  if (s.mode === Mode.Wave) s.accel = false;
  if (s.mode !== Mode.Cube && s.mode !== Mode.Ship && s.mode !== Mode.Wave) return;
  if (!s.held && !s.buf) return;
  const xs = orbXs(level);
  let lo = 0,
    hi = xs.length;
  const from = s.x - 60;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (xs[m] < from) lo = m + 1;
    else hi = m;
  }
  if (lo < xs.length && xs[lo] < s.x + 240) return;
  s.held = false;
  s.buf = false;
}

// --- overlap tests -----------------------------------------------------------

/** Player AABB (centre px,py, half-size ph) against an object hitbox. */
function touches(o: LevelObject, px: number, py: number, ph: number, eps = 0): boolean {
  if (o.circle > 0) {
    const dx = px - o.cx,
      dy = py - o.cy,
      r = o.circle + ph - eps;
    return dx * dx + dy * dy < r * r;
  }
  if (o.angle === 0) {
    return Math.abs(px - o.cx) < ph + o.hw - eps && Math.abs(py - o.cy) < ph + o.hh - eps;
  }
  // Separating axis test: world axes, then the object's own axes.
  if (px + ph <= o.minX + eps || px - ph >= o.maxX - eps || py + ph <= o.minY + eps || py - ph >= o.maxY - eps)
    return false;
  const c = Math.cos(o.angle),
    s = Math.sin(o.angle);
  const dx = px - o.cx,
    dy = py - o.cy;
  // axis u = (c, s)
  const pu = Math.abs(dx * c + dy * s),
    ru = ph * (Math.abs(c) + Math.abs(s));
  if (pu >= o.hw + ru - eps) return false;
  const pv = Math.abs(-dx * s + dy * c);
  if (pv >= o.hh + ru - eps) return false;
  return true;
}

/** Player box (centre px,py, half-size ph) overlapping a slope's solid triangle. */
function insideSlope(o: LevelObject, px: number, py: number, ph: number, eps: number): boolean {
  if (px + ph <= o.minX + eps || px - ph >= o.maxX - eps || py + ph <= o.minY + eps || py - ph >= o.maxY - eps)
    return false;
  const c = o.corner;
  const W = o.maxX - o.minX,
    H = o.maxY - o.minY;
  // The box corner nearest the right angle is the deepest one.
  const qx = c === 0 || c === 3 ? px - ph : px + ph;
  const qy = c <= 1 ? py - ph : py + ph;
  const line = c === 1 || c === 3 ? o.minY + (H * (qx - o.minX)) / W : o.maxY - (H * (qx - o.minX)) / W;
  // Distance into the solid side, measured vertically.
  return c <= 1 ? qy < line - eps : qy > line + eps;
}

// --- the step ------------------------------------------------------------------

export function step(level: Level, s: PState, held: boolean): StepResult {
  const opt = level.options.length ? optionsAt(level, s.x) : NO_OPTIONS;
  if (!s.p2) {
    dualHit = -1;
    const r = stepOne(level, s, held && !(s.player === 2 ? opt.disableP2 : opt.disableP1));
    if (r !== null && r !== WIN && dualHit === 1) enterDual(r, dualHitY, opt.unlinkGravity);
    return r;
  }
  // Dual: both icons get the input (unless an options trigger disabled one);
  // either dying ends the run.
  dualHit = -1;
  layerFlip = false;
  const r1 = stepOne(level, { ...s, p2: null }, held && !opt.disableP1);
  if (r1 === null) return null;
  const hit1 = dualHit,
    flip1 = layerFlip;
  dualHit = -1;
  layerFlip = false;
  const r2 = stepOne(level, s.p2, held && !opt.disableP2);
  if (r2 === null) return null;
  const hit2 = dualHit,
    flip2 = layerFlip;
  if (r1 === WIN || r2 === WIN) return WIN;
  if (hit1 === 0 || hit2 === 0) {
    // Dual off: the icon that took the portal carries on alone.
    const one = hit1 === 0 ? r1 : r2;
    // The corridor goes back to the last mode portal either icon took.
    const portalY = r2.portalY !== s.p2.portalY ? r2.portalY : r1.portalY;
    const out: PState = { ...one, p2: null, dualY: NaN, portalY };
    setCorridor(out, out.mode, portalY);
    return out;
  }
  if (!opt.unlinkGravity && r1.mode === r2.mode) {
    // A mode portal that leaves both icons in the same mode puts the one that
    // took it on the other's opposite gravity; a gravity portal, orb or pad
    // flipping one flips the other the opposite way.
    if (r1.mode !== s.mode) r1.up = -r2.up;
    else if (r2.mode !== s.p2.mode) r2.up = -r1.up;
    else if (flip1 && !flip2) r2.up = -r1.up;
    else if (flip2 && !flip1) r1.up = -r2.up;
  }
  if (r2.portalY !== s.p2.portalY) r1.portalY = r2.portalY;
  r2.portalY = r1.portalY;
  r1.p2 = r2;
  r1.dualY = s.dualY;
  dualCorridor(r1);
  return r1;
}

/** One icon's tick (dual portals are reported through dualHit). */
function stepOne(level: Level, s: PState, held: boolean): StepResult {
  const n: PState = { ...s };
  const press = held && !s.held;
  n.held = held;
  if (!held) n.buf = false;
  else if (press) n.buf = true;

  // Orbs fire on a (possibly queued) press while the icon overlaps them.
  if (held && n.buf) tryOrbs(level, n);

  if (n.dashOn && !held) {
    n.dashOn = false;
    n.vy = 0;
  }
  if (!n.dashOn) modePhysics(level, n, held);
  if (!Number.isNaN(n.pendVy)) {
    // the second half of a ship/UFO yellow pad, one tick after the first
    n.vy = n.pendVy;
    n.pendVy = NaN;
  }

  const dx = dxPerTick(n.speed);
  n.x += dx;
  if (n.dashOn) {
    n.y += dx * Math.tan(n.dashAngle);
    n.vy = 0;
  } else {
    n.y += n.vy * DTS;
  }

  portalsAndPads(level, n);
  if (!collide(level, n, dx, s.y)) return null;
  if (n.x >= level.endX) return WIN;
  return n;
}

function clampFall(n: PState, m: number) {
  if (n.up > 0) {
    if (n.vy < -m) n.vy = -m;
  } else if (n.vy > m) n.vy = m;
}

function clampFly(n: PState) {
  const size = n.mini ? 0.85 : 1;
  const upper = 8 / size,
    lower = -6.4 / size;
  if (n.accel) {
    // Pad/orb boosts aren't clamped until the speed drifts back into band.
    const v = n.vy * n.up;
    if (v < upper && v > lower) n.accel = false;
    else return;
  }
  if (n.up > 0) {
    if (n.vy < lower) n.vy = lower;
    if (n.vy > upper) n.vy = upper;
  } else {
    if (n.vy < -upper) n.vy = -upper;
    if (n.vy > -lower) n.vy = -lower;
  }
}

function modePhysics(level: Level, n: PState, held: boolean) {
  const g = GRAVITY[n.speed];
  const j = JUMP[n.speed];
  const up = n.up;
  const jumpScale = n.mini ? 0.8 : 1;
  switch (n.mode) {
    case Mode.Cube:
      if (n.ground && held) {
        n.vy = j * jumpScale * up;
        n.ground = false;
        n.buf = false;
      } else {
        n.vy -= g * DTS * up;
        clampFall(n, 15);
      }
      break;
    case Mode.Ball:
      if (n.ground && n.buf) {
        n.vy = j * 0.3 * jumpScale * up;
        n.up = -up;
        n.ground = false;
        n.buf = false;
      } else {
        n.vy -= g * 0.6 * DTS * up;
        clampFall(n, 15);
      }
      break;
    case Mode.Robot:
      if (n.ground && n.buf) {
        n.vy = j * 0.65 * jumpScale * up;
        n.boost = 48;
        n.ground = false;
        n.buf = false;
      } else if (held && n.boost > 0) {
        n.boost--;
      } else {
        n.boost = 0;
        // GD scales gravity per mode: robot 0.9, ball and spider 0.6.
        n.vy -= g * 0.9 * DTS * up;
        clampFall(n, 15);
      }
      break;
    case Mode.Spider:
      if (n.ground && n.buf) {
        spiderTeleport(level, n);
        n.buf = false;
      } else {
        n.vy -= g * 0.6 * DTS * up;
        clampFall(n, 15);
      }
      break;
    case Mode.Ship: {
      // Factors fitted to a real 2.2 trace by gd-simulate (OpenGD's 2.1 values
      // are 0.5 / 0.4 / 0.32 / 0.48): stronger hold while falling, weaker
      // pull when released while rising. Ship gravity ignores speed.
      const size = n.mini ? 0.85 : 1;
      const falling = up > 0 ? n.vy < 0.9582 : n.vy > -0.9582;
      const acc = held ? (falling ? -0.5376 : -0.3902) : falling ? 0.8 * 0.3978 : 1.2 * 0.3422;
      n.vy -= (0.9582 * DTS * up * acc) / size;
      clampFly(n);
      break;
    }
    case Mode.Ufo: {
      const size = n.mini ? 0.85 : 1;
      if (n.buf) {
        const v = (n.mini ? 6.8 : 7) * up;
        if (up > 0 ? n.vy < v : n.vy > v) n.vy = v;
        n.buf = false;
        n.ground = false;
      }
      const falling = up > 0 ? n.vy < g : n.vy > -g;
      n.vy -= (g * DTS * up * (falling ? 0.8 : 1.2) * 0.5) / size;
      clampFly(n);
      break;
    }
    case Mode.Wave:
      // The wave travels at exactly 45° (mini: 2:1) at every speed, so its
      // vertical step matches the horizontal one tick for tick.
      n.vy = (dxPerTick(n.speed) / DTS) * (n.mini ? 2 : 1) * (held ? 1 : -1) * up;
      break;
    case Mode.Swing: {
      if (n.buf) {
        n.up = -n.up;
        n.buf = false;
        n.ground = false;
      }
      n.vy -= g * 0.4 * DT * n.up;
      const lim = n.mini ? 8 / 0.8 : 8;
      if (n.vy > lim) n.vy = lim;
      if (n.vy < -lim) n.vy = -lim;
      break;
    }
  }
}

/** Spider click: flip gravity and snap straight to the surface in that direction. */
/**
 * Spider click (GD 2.2): look for the nearest surface in the new direction
 * under the front half of the icon (centre to front edge), else the corridor
 * edge; a hazard in an 8-unit strip on the way is where it ends up instead.
 * The icon is placed there, flipped, and drifts onto the surface on the next
 * tick rather than standing on it at once.
 */
function spiderTeleport(level: Level, n: PState) {
  const h = half(n);
  const goingUp = n.up > 0;
  let target = goingUp ? n.ceil - h : n.floor + h;
  const fx0 = n.x,
    fx1 = n.x + h + 1;
  for (const o of nearby(level, n.x - h, n.x + h + 1)) {
    if (o.kind !== Kind.Solid) continue;
    if (o.maxX <= fx0 || o.minX >= fx1) continue;
    if (goingUp) {
      const c = o.minY - h;
      if (c >= n.y - 10 && c < target) target = c;
    } else {
      const c = o.maxY + h;
      if (c <= n.y + 10 && c > target) target = c;
    }
  }
  const hw = (8 * (n.mini ? 0.6 : 1)) / 2;
  for (const o of nearby(level, n.x - hw, n.x + hw)) {
    if (o.kind !== Kind.Hazard) continue;
    if (o.maxX <= n.x - hw || o.minX >= n.x + hw) continue;
    if (goingUp) {
      if (o.minY >= n.y + h - 2 && o.cy < target) target = o.cy;
    } else if (o.maxY <= n.y - h + 2 && o.cy > target) target = o.cy;
  }
  if (!Number.isFinite(target) || Math.abs(target - n.y) > 3000) return;
  n.y = target;
  n.up = -n.up;
  n.vy = -n.up; // a nudge towards the new floor
  n.ground = false;
}

function dashAngleFor(rotDeg: number): number {
  let t = -rotDeg;
  t = ((((t + 180) % 360) + 360) % 360) - 180;
  if (t > 90) t = 180 - t;
  else if (t < -90) t = -180 - t;
  t = Math.max(-70, Math.min(70, t));
  return (t * Math.PI) / 180;
}

function tryOrbs(level: Level, n: PState) {
  const h = half(n);
  for (const o of nearby(level, n.x - h, n.x + h)) {
    if (o.kind !== Kind.Orb) continue;
    if (o.index === n.usedOrb || o.index === n.usedOrb2) continue;
    if (!touches(o, n.x, n.y, h)) continue;
    n.usedOrb2 = n.usedOrb;
    n.usedOrb = o.index;
    n.buf = false;
    n.ground = false;
    n.accel = true;
    applyOrb(level, n, o);
    return;
  }
}

function applyOrb(level: Level, n: PState, o: LevelObject) {
  const j = JUMP[n.speed];
  const cubeMini = n.mode === Mode.Cube && n.mini ? 0.8 : 1;
  const m = n.mode;
  const wave = m === Mode.Wave;
  const mult = (cube: number, ball: number, robot: number, ship: number, ufo: number, swing: number) =>
    m === Mode.Cube
      ? cube * cubeMini
      : m === Mode.Ball || m === Mode.Spider
        ? ball
        : m === Mode.Robot
          ? robot
          : m === Mode.Ship
            ? ship
            : m === Mode.Ufo
              ? ufo
              : swing;
  switch (o.sub as OrbType) {
    case OrbType.Yellow:
      if (wave) return;
      if (m === Mode.Ship || m === Mode.Ufo) n.vy = 8 * n.up;
      else n.vy = j * mult(1, 0.7, 0.9, 1, 1, 0.6) * n.up;
      return;
    case OrbType.Pink:
      if (!wave) n.vy = j * mult(0.72, 0.539, 0.72, 0.37, 0.42, 0.432) * n.up;
      return;
    case OrbType.Red:
      if (!wave) n.vy = j * mult(1.38, 0.938, 1.28, 1, 1.02, 0.828) * n.up;
      return;
    case OrbType.Blue:
      if (!wave) n.vy = j * mult(0.4, 0.28, 0.36, 0.4, 0.4, 0.24) * n.up;
      n.up = -n.up;
      layerFlip = true;
      return;
    case OrbType.Green:
      n.up = -n.up;
      layerFlip = true;
      if (wave) return;
      if (m === Mode.Ship || m === Mode.Ufo) n.vy = 8 * n.up;
      else n.vy = j * mult(1, 0.7, 0.9, 1, 1, 0.6) * n.up;
      return;
    case OrbType.Black:
      if (wave) return;
      n.vy =
        -n.up *
        (m === Mode.Cube ? 15 * cubeMini : m === Mode.Ship || m === Mode.Swing ? 14 : m === Mode.Ufo ? 11.2 : 15);
      return;
    case OrbType.GreenDash:
    case OrbType.PinkDash:
      n.dashOn = true;
      n.dashAngle = dashAngleFor(o.rot);
      n.vy = 0;
      if (o.sub === OrbType.PinkDash) {
        n.up = -n.up;
        layerFlip = true;
      }
      return;
    case OrbType.Spider:
      spiderTeleport(level, n);
      return;
  }
}

function portalsAndPads(level: Level, n: PState) {
  const h = half(n);
  for (const o of nearby(level, n.x - h, n.x + h)) {
    if (o.kind === Kind.DualPortal) {
      if (touches(o, n.x, n.y, h)) {
        dualHit = o.sub;
        dualHitY = o.y;
      }
      continue;
    }
    if (o.kind < Kind.ModePortal || o.kind > Kind.Pad) continue;
    if (!touches(o, n.x, n.y, h)) continue;
    switch (o.kind) {
      case Kind.ModePortal: {
        const mode = o.sub as Mode;
        if (mode !== n.mode) {
          if (mode === Mode.Ship) n.vy /= 2;
          n.mode = mode;
          n.ground = false;
          n.boost = 0;
          if (mode === Mode.Ufo || mode === Mode.Ship) n.buf = false;
        }
        n.portalY = o.y;
        if (n.solo) soloCorridor(n);
        else setCorridor(n, mode, o.y);
        break;
      }
      case Kind.GravityPortal: {
        let want = o.sub === 0 ? 1 : o.sub === 1 ? -1 : n.up;
        if (o.sub === 2) {
          if (n.usedPortal === o.index) break;
          n.usedPortal = o.index;
          want = -n.up;
        }
        if (want !== n.up) {
          n.up = want;
          layerFlip = true;
          n.vy /= 2;
          n.ground = false;
        }
        break;
      }
      case Kind.SizePortal:
        n.mini = o.sub === 1;
        break;
      case Kind.SpeedPortal:
        n.speed = o.sub;
        break;
      case Kind.Teleport:
        if (n.usedPortal !== o.index) {
          n.usedPortal = o.index;
          n.y = o.exitY;
          n.ground = false;
        }
        break;
      case Kind.Pad:
        if (n.usedPad === o.index) break;
        if (applyPad(level, n, o)) n.usedPad = o.index;
        break;
    }
  }
}

function applyPad(level: Level, n: PState, o: LevelObject): boolean {
  const m = n.mode;
  const cubeMini = m === Mode.Cube && n.mini ? 0.8 : 1;
  const pick = (cube: number, robot: number, ship: number, ufo: number, ball: number, swing: number) =>
    m === Mode.Cube
      ? cube * cubeMini
      : m === Mode.Robot
        ? robot
        : m === Mode.Ship
          ? ship
          : m === Mode.Ufo
            ? ufo
            : m === Mode.Swing
              ? swing
              : m === Mode.Wave
                ? 0
                : ball;
  let v = 0;
  switch (o.sub as PadType) {
    case PadType.Yellow:
      v = pick(16, 16, 16, 16, 9.6, 9.6);
      if (m === Mode.Ship || m === Mode.Ufo) n.pendVy = 8 * n.up;
      break;
    case PadType.Pink:
      v = pick(10.4, 10.4, 5.6, 6.4, 6.72, 6.24);
      break;
    case PadType.Red:
      v = pick(20, 20, 10.08, 9.6, 12, 12);
      break;
    case PadType.Blue: {
      // A gravity pad only works from the side it faces.
      const r = ((Math.round(o.rot / 90) % 4) + 4) % 4;
      const facesUp = (r === 2) === o.flipY;
      if (facesUp !== n.up > 0) return false;
      v = pick(6.4, 6.4, 6.4, 6.4, 3.84, 3.84);
      n.vy = v * n.up;
      n.up = -n.up;
      layerFlip = true;
      n.ground = false;
      n.accel = true;
      return true;
    }
    case PadType.Spider:
      spiderTeleport(level, n);
      return true;
  }
  if (v === 0) return true;
  n.vy = v * n.up;
  n.ground = false;
  n.accel = true;
  return true;
}

/** Resolve solids, slopes, the corridor and hazards. Returns false on death. */
function collide(level: Level, n: PState, dx: number, prevY: number): boolean {
  const h = half(n);
  const flyer = isFlyer(n.mode);
  const wave = n.mode === Mode.Wave;
  const scale = n.mini ? 0.6 : 1;
  const tol = wave ? Math.abs(n.vy * DTS) + 1 : (n.mode === Mode.Ship ? 6 : 10) * scale;
  // Blocks kill only through the inner hitbox (30% of the icon; for the wave
  // that is 3 units, which is why a wave can graze a corner).
  const inner = h * 0.3;
  const toward = n.dashOn ? 0 : n.vy * n.up; // > 0 means moving against gravity
  n.ground = false;

  const objs = nearby(level, n.x - h - 1, n.x + h + 1);
  // The wave never lands on or slides along blocks and slopes (only the
  // corridor floor and ceiling) unless it is inside a D block.
  let solidResponse = true;
  if (wave) {
    solidResponse = false;
    for (const o of objs) if (o.kind === Kind.WaveSlide && touches(o, n.x, n.y, h, 0)) solidResponse = true;
  }
  let land = NaN,
    ceil = NaN,
    slopeVy = NaN;
  for (const o of objs) {
    if (!solidResponse) break;
    if (o.kind === Kind.Solid) {
      if (!touches(o, n.x, n.y, h, 0)) continue;
      const mid = (o.minY + o.maxY) / 2;
      if (n.up > 0) {
        if (toward <= 0 && n.y - h + tol >= o.maxY && n.y + h >= mid) {
          const t = o.maxY + h;
          if (!(t <= land)) {
            land = t;
            slopeVy = NaN;
          }
        } else if (flyer && toward > 0 && n.y + h - tol <= o.minY && n.y - h <= mid) {
          const t = o.minY - h;
          if (!(t >= ceil)) ceil = t;
        }
      } else {
        if (toward <= 0 && n.y + h - tol <= o.minY && n.y - h <= mid) {
          const t = o.minY - h;
          if (!(t >= land)) {
            land = t;
            slopeVy = NaN;
          }
        } else if (flyer && toward > 0 && n.y - h + tol >= o.maxY && n.y + h >= mid) {
          const t = o.maxY + h;
          if (!(t <= ceil)) ceil = t;
        }
      }
    } else if (o.kind === Kind.Slope) {
      if (n.x + h <= o.minX || n.x - h >= o.maxX) continue;
      const W = o.maxX - o.minX,
        H = o.maxY - o.minY;
      const c = o.corner;
      // A "floor" slope has its sloped face towards the icon's feet.
      const floorSlope = n.up > 0 ? c <= 1 : c >= 2;
      const rises = c === 1 || c === 3; // surface y increases with x
      const slope = (rises ? 1 : -1) * (H / W);
      const surfAt = (x: number) => {
        const f = (Math.min(o.maxX, Math.max(o.minX, x)) - o.minX) / W;
        return rises ? o.minY + H * f : o.maxY - H * f;
      };
      const stol = 10 * scale + Math.abs(slope) * dx * 2;
      // Only an icon arriving from the open side gets caught: last tick it
      // was no deeper than the surface's own movement since then.
      const reach = Math.abs(slope) * dx + Math.abs(n.vy * DTS) + 1;
      // The flat leg opposite the sloped face behaves like a block's face.
      const flatLow = c <= 1; // right angle at the bottom: flat bottom, sloped top
      if (floorSlope) {
        // Rising-to-the-right slopes are met by the icon's leading corner,
        // falling ones by its trailing corner.
        const surf = surfAt(rises === n.up > 0 ? n.x + h : n.x - h);
        if (n.up > 0) {
          const bottom = n.y - h;
          if (bottom <= surf + 0.01 && bottom >= surf - stol && prevY - h >= surf - reach && toward <= Math.max(0, slope * dx / DTS) + 0.5) {
            const t = surf + h;
            if (!(t <= land)) {
              land = t;
              slopeVy = (slope * dx) / DTS;
            }
          }
        } else {
          const top = n.y + h;
          if (top >= surf - 0.01 && top <= surf + stol && prevY + h <= surf + reach && toward <= Math.max(0, -slope * dx / DTS) + 0.5) {
            const t = surf - h;
            if (!(t >= land)) {
              land = t;
              slopeVy = (slope * dx) / DTS;
            }
          }
        }
        // Flying up into the flat underside.
        if (flyer && toward > 0 && touches(o, n.x, n.y, h, 0)) {
          if (n.up > 0 && flatLow && n.y + h - tol <= o.minY) {
            const t = o.minY - h;
            if (!(t >= ceil)) ceil = t;
          } else if (n.up < 0 && !flatLow && n.y - h + tol >= o.maxY) {
            const t = o.maxY + h;
            if (!(t <= ceil)) ceil = t;
          }
        }
      } else {
        // Sloped face overhead: a flyer slides along it as along a ceiling.
        if (flyer && toward > 0) {
          const surf = surfAt(rises === n.up > 0 ? n.x - h : n.x + h);
          if (n.up > 0) {
            const top = n.y + h;
            if (top >= surf - 0.01 && top <= surf + stol && prevY + h <= surf + reach) {
              const t = surf - h;
              if (!(t >= ceil)) ceil = t;
            }
          } else {
            const bottom = n.y - h;
            if (bottom <= surf + 0.01 && bottom >= surf - stol && prevY - h >= surf - reach) {
              const t = surf + h;
              if (!(t <= ceil)) ceil = t;
            }
          }
        }
        // Landing on the flat top (or, upside down, the flat bottom).
        if (toward <= 0 && touches(o, n.x, n.y, h, 0)) {
          if (n.up > 0 && !flatLow && n.y - h + tol >= o.maxY) {
            const t = o.maxY + h;
            if (!(t <= land)) {
              land = t;
              slopeVy = NaN;
            }
          } else if (n.up < 0 && flatLow && n.y + h - tol <= o.minY) {
            const t = o.minY - h;
            if (!(t >= land)) {
              land = t;
              slopeVy = NaN;
            }
          }
        }
      }
    }
  }

  if (!Number.isNaN(land)) {
    n.y = land;
    // Riding a slope carries the icon along it (and off the top).
    if (Number.isNaN(slopeVy)) n.vy = 0;
    else if (flyer) {
      // GD keeps a flyer's own speed only if it is already climbing hard;
      // the slope moves it by position, not by velocity.
      if (!(n.vy * n.up > 5)) n.vy = 0;
    } else n.vy = slopeVy;
    n.ground = true;
    if (!flyer) n.accel = false;
    if (n.dashOn) n.dashOn = false;
  } else if (!Number.isNaN(ceil)) {
    n.y = ceil;
    n.vy = 0;
  }

  // Corridor floor and ceiling (always solid, never deadly).
  if (n.y - h <= n.floor) {
    n.y = n.floor + h;
    if (n.vy < 0) n.vy = 0;
    if (n.up > 0) {
      n.ground = true;
      if (!flyer) n.accel = false;
    }
  }
  if (n.y + h >= n.ceil) {
    n.y = n.ceil - h;
    if (n.vy > 0) n.vy = 0;
    if (n.up < 0) {
      n.ground = true;
      if (!flyer) n.accel = false;
    }
  }

  // Inner hitbox against solids, and the full hitbox against hazards.
  for (const o of objs) {
    if (o.kind === Kind.Solid) {
      if (touches(o, n.x, n.y, inner, 0.01)) {
        deathInfo.obj = o.index;
        deathInfo.reason = "crashed into a block";
        return false;
      }
    } else if (o.kind === Kind.Slope) {
      if (insideSlope(o, n.x, n.y, inner, 0.01)) {
        deathInfo.obj = o.index;
        deathInfo.reason = "crashed into a slope";
        return false;
      }
    } else if (o.kind === Kind.Hazard) {
      if (touches(o, n.x, n.y, h, tolerance.hazard)) {
        deathInfo.obj = o.index;
        deathInfo.reason = "hit a hazard";
        return false;
      }
    }
  }
  if (n.y > n.floor + 3000 || n.y < n.floor - 600) {
    deathInfo.obj = -1;
    deathInfo.reason = "fell out of the level";
    return false;
  }
  return true;
}
