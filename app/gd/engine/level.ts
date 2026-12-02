import { OBJECT_TABLE } from "./objectTable";

/**
 * Level parsing. Coordinates are GD editor units: 30 per block, the top of the
 * ground at y = 0, +y up. Object positions are sprite centres.
 */

export enum Kind {
  Solid,
  Hazard,
  Slope,
  ModePortal,
  GravityPortal,
  SizePortal,
  SpeedPortal,
  Teleport,
  Pad,
  Orb,
  Other,
  /** sub 1 = dual on (286), 0 = dual off (287). */
  DualPortal,
  /** The "D block" (1755): lets the wave slide along blocks while it overlaps one. */
  WaveSlide,
}

export enum Mode {
  Cube,
  Ship,
  Ball,
  Ufo,
  Wave,
  Robot,
  Spider,
  Swing,
}

export const MODE_NAMES = ["Cube", "Ship", "Ball", "UFO", "Wave", "Robot", "Spider", "Swing"];

export interface LevelObject {
  index: number;
  id: number;
  kind: Kind;
  x: number;
  y: number;
  rot: number; // degrees, clockwise (GD convention)
  flipX: boolean;
  flipY: boolean;
  scaleX: number;
  scaleY: number;
  /** Axis-aligned bounds of the hitbox (for broad-phase and drawing). */
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  /** Hitbox centre, half extents and rotation (radians, counter-clockwise). */
  cx: number;
  cy: number;
  hw: number;
  hh: number;
  angle: number;
  circle: number; // radius, 0 for boxes
  spiky: boolean;
  /** Slopes: which corner holds the right angle (0 BL, 1 BR, 2 TR, 3 TL). */
  corner: number;
  /** Portals/pads/orbs: the gameplay effect. */
  sub: number;
  /** Teleport exit y, for portal 747. */
  exitY: number;
}

export interface Level {
  objects: LevelObject[];
  startMode: Mode;
  startSpeed: number; // speed index 0..4 (0.5x, 1x, 2x, 3x, 4x)
  startMini: boolean;
  startFlipped: boolean;
  /** The level starts with two icons (dual mode). */
  startDual: boolean;
  /** Two-player mode: in dual, each icon has its own button. */
  twoPlayer: boolean;
  /**
   * The two icons can be analysed as separate single-icon runs: a two-player
   * level that starts dual and never toggles it (GD links nothing between
   * the icons in two-player mode, beyond their shared corridor).
   */
  splitPlayers: boolean;
  /**
   * Options triggers (2899), by x: each setting is true (on), false (off) or
   * undefined (left alone). Applied when the icon passes them.
   */
  options: { x: number; unlinkGravity?: boolean; disableP1?: boolean; disableP2?: boolean }[];
  endX: number;
  platformer: boolean;
  warnings: string[];
  unknownIds: { id: number; count: number }[];
  triggerCount: number;
  /** Bucketed broad-phase: objects whose x-extent touches each 30-unit column. */
  columns: Map<number, number[]>;
}

// --- gameplay object ids ---------------------------------------------------

const MODE_PORTALS: Record<number, Mode> = {
  12: Mode.Cube,
  13: Mode.Ship,
  47: Mode.Ball,
  111: Mode.Ufo,
  660: Mode.Wave,
  745: Mode.Robot,
  1331: Mode.Spider,
  1933: Mode.Swing,
};
// 0 = normal (down), 1 = flipped (up), 2 = toggle
const GRAVITY_PORTALS: Record<number, number> = { 10: 0, 11: 1, 2926: 2 };
const SIZE_PORTALS: Record<number, number> = { 99: 0, 101: 1 };
const SPEED_PORTALS: Record<number, number> = { 200: 0, 201: 1, 202: 2, 203: 3, 1334: 4 };

export enum PadType {
  Yellow,
  Pink,
  Red,
  Blue,
  Spider,
}
const PADS: Record<number, PadType> = {
  35: PadType.Yellow,
  140: PadType.Pink,
  1332: PadType.Red,
  67: PadType.Blue,
  3005: PadType.Spider,
};

export enum OrbType {
  Yellow,
  Pink,
  Red,
  Blue,
  Green,
  Black,
  GreenDash,
  PinkDash,
  Spider,
}
const ORBS: Record<number, OrbType> = {
  36: OrbType.Yellow,
  141: OrbType.Pink,
  1333: OrbType.Red,
  84: OrbType.Blue,
  1022: OrbType.Green,
  1330: OrbType.Black,
  1704: OrbType.GreenDash,
  1751: OrbType.PinkDash,
  3004: OrbType.Spider,
};

/** Triggers that can move, hide or otherwise change gameplay objects at runtime. */
const STATEFUL_TRIGGERS = new Set([
  901, // move
  1346, // rotate
  1049, // toggle
  1268, // spawn
  1616, // stop
  1585, // animate
  1595, // touch
  1611, // count
  1811, // instant count
  1815, // collision
  1347, // follow
  1814, // follow player y
  2067, // scale
  3006, 3007, 3008, 3009, 3010, // area triggers
  1912, // random
  2068, // advanced random
  3016, // advanced follow
]);
const ALL_TRIGGERS_LOW = new Set([
  22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 55, 56, 57, 58, 59, 104, 105, 221, 717, 718, 743, 744, 899,
  900, 915, 1006, 1007, 1520, 1612, 1613, 1817, 1818, 1819, 1913, 1914, 1916, 1917, 1931, 1932, 1934, 1935, 2015,
  2016, 2062, 2701, 2702,
]);

// Default hitboxes (w, h) for gameplay objects that the 2.1 table lacks.
/**
 * Ids the hitbox table lists as blocks that the player passes through: the
 * collision block (1816) only exists for collision triggers.
 */
const NOT_SOLID = new Set([1816]);

const EXTRA_BOXES: Record<number, [number, number]> = {
  1933: [34, 86],
  2926: [25, 75],
  3004: [36, 36],
  3005: [25, 4],
  1594: [36, 36],
  747: [25, 90],
};

// Corner after one 90° clockwise turn: BL→TL, BR→BL, TR→BR, TL→TR.
const ROTATE_CORNER = [3, 0, 1, 2];

function num(v: string | undefined, d: number): number {
  if (v === undefined || v === "") return d;
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
}

function parsePairs(seg: string): Map<string, string> {
  const m = new Map<string, string>();
  const p = seg.split(",");
  for (let i = 0; i + 1 < p.length; i += 2) m.set(p[i], p[i + 1]);
  return m;
}

export function parseLevel(levelString: string): Level {
  const segs = levelString.split(";");
  const header = parsePairs(segs[0] ?? "");
  const warnings: string[] = [];

  const startMode = num(header.get("kA2"), 0) as Mode;
  const startSpeedRaw = num(header.get("kA4"), 0);
  // kA4: 0 = 1x, 1 = 0.5x, 2 = 2x, 3 = 3x, 4 = 4x
  const startSpeed = [1, 0, 2, 3, 4][startSpeedRaw] ?? 1;
  const startMini = header.get("kA3") === "1";
  const startFlipped = header.get("kA11") === "1";
  const platformer = header.get("kA22") === "1";
  const startDual = header.get("kA8") === "1";
  const twoPlayer = header.get("kA10") === "1";

  const objects: LevelObject[] = [];
  const unknown = new Map<number, number>();
  let triggerCount = 0;
  let statefulTriggers = 0;
  let endTriggerX = -Infinity;
  let mirror = false;
  const options: Level["options"] = [];

  for (let s = 1; s < segs.length; s++) {
    const seg = segs[s];
    if (!seg) continue;
    const o = parsePairs(seg);
    const id = num(o.get("1"), -1);
    if (id < 0) continue;
    const x = num(o.get("2"), 0);
    const y = num(o.get("3"), 0);

    if (id === 2899) {
      // Game options: keys 160 unlink dual gravity, 165/199 disable P1/P2
      // controls; 1 = on, -1 = off, absent = unchanged.
      const opt = (k: string) => (o.get(k) === "1" ? true : o.get(k) === "-1" ? false : undefined);
      const e = { x, unlinkGravity: opt("160"), disableP1: opt("165"), disableP2: opt("199") };
      if (e.unlinkGravity !== undefined || e.disableP1 !== undefined || e.disableP2 !== undefined) options.push(e);
      continue;
    }
    if (id === 3600) {
      endTriggerX = Math.max(endTriggerX, x);
      continue;
    }
    if (STATEFUL_TRIGGERS.has(id)) {
      triggerCount++;
      statefulTriggers++;
      continue;
    }
    if (ALL_TRIGGERS_LOW.has(id)) {
      triggerCount++;
      continue;
    }
    if (id === 45 || id === 46) mirror = true;
    if (o.get("134") === "1") continue; // passable
    if (NOT_SOLID.has(id)) continue;

    let kind: Kind | -1 = -1;
    let sub = 0;
    let w = 0,
      h = 0,
      ox = 0,
      oy = 0,
      radius = 0,
      spiky = false;
    const row = OBJECT_TABLE[id];

    if (id in MODE_PORTALS) {
      kind = Kind.ModePortal;
      sub = MODE_PORTALS[id];
    } else if (id in GRAVITY_PORTALS) {
      kind = Kind.GravityPortal;
      sub = GRAVITY_PORTALS[id];
    } else if (id in SIZE_PORTALS) {
      kind = Kind.SizePortal;
      sub = SIZE_PORTALS[id];
    } else if (id in SPEED_PORTALS) {
      kind = Kind.SpeedPortal;
      sub = SPEED_PORTALS[id];
    } else if (id in PADS) {
      kind = Kind.Pad;
      sub = PADS[id];
    } else if (id in ORBS) {
      kind = Kind.Orb;
      sub = ORBS[id];
    } else if (id === 747) {
      kind = Kind.Teleport;
    } else if (id === 1755) {
      kind = Kind.WaveSlide;
    } else if (id === 286 || id === 287) {
      kind = Kind.DualPortal;
      sub = id === 286 ? 1 : 0;
    } else if (row) {
      kind = row[0] === 0 ? Kind.Solid : row[0] === 3 ? Kind.Slope : row[0] === 4 ? Kind.Other : Kind.Hazard;
    }

    if (kind === -1 || kind === Kind.Other) {
      // Decoration ids are unknown to the table too; only count ids that look
      // like 2.2 gameplay blocks so the warning isn't drowned in decoration.
      if (!row && id > 1911) unknown.set(id, (unknown.get(id) ?? 0) + 1);
      continue;
    }

    if (row) {
      if (row[0] === 2) radius = row[1];
      else {
        w = row[1];
        h = row[2];
        ox = row[3];
        oy = row[4];
        spiky = row[5] === 1;
      }
    } else if (EXTRA_BOXES[id]) {
      [w, h] = EXTRA_BOXES[id];
    } else {
      w = h = 30;
    }

    const flipX = o.get("4") === "1";
    const flipY = o.get("5") === "1";
    const rot = num(o.get("6"), 0);
    const base = num(o.get("32"), 1);
    const scaleX = num(o.get("128"), 1) * base;
    const scaleY = num(o.get("129"), 1) * base;

    // Offsets mirror with flips, then scale, then rotate (clockwise in GD).
    let offX = (flipX ? -ox : ox) * scaleX;
    let offY = (flipY ? -oy : oy) * scaleY;
    const a = (-rot * Math.PI) / 180; // counter-clockwise radians
    const cos = Math.cos(a),
      sin = Math.sin(a);
    const rx = offX * cos - offY * sin;
    const ry = offX * sin + offY * cos;
    offX = rx;
    offY = ry;
    const cx = x + offX,
      cy = y + offY;

    let hw = (w * Math.abs(scaleX)) / 2;
    let hh = (h * Math.abs(scaleY)) / 2;
    let angle = 0;
    const quarter = ((Math.round(rot / 90) % 4) + 4) % 4;
    const axisAligned = Math.abs(rot - Math.round(rot / 90) * 90) < 0.01;
    if (axisAligned) {
      if (quarter % 2 === 1) [hw, hh] = [hh, hw];
    } else {
      angle = a;
    }

    let minX: number, maxX: number, minY: number, maxY: number;
    const r = radius * Math.max(Math.abs(scaleX), Math.abs(scaleY));
    if (r > 0) {
      minX = cx - r;
      maxX = cx + r;
      minY = cy - r;
      maxY = cy + r;
    } else if (angle === 0) {
      minX = cx - hw;
      maxX = cx + hw;
      minY = cy - hh;
      maxY = cy + hh;
    } else {
      const ex = Math.abs(hw * cos) + Math.abs(hh * sin);
      const ey = Math.abs(hw * sin) + Math.abs(hh * cos);
      minX = cx - ex;
      maxX = cx + ex;
      minY = cy - ey;
      maxY = cy + ey;
    }

    // Slopes: the default sprite rises to the right, solid underneath, so the
    // right angle sits bottom-right. Flips mirror it; rotation turns it.
    let corner = 1;
    if (kind === Kind.Slope) {
      let c = 1; // BR
      if (flipX) c = [1, 0, 3, 2][c];
      if (flipY) c = [3, 2, 1, 0][c];
      for (let i = 0; i < quarter; i++) c = ROTATE_CORNER[c];
      corner = c;
      if (!axisAligned) continue; // free-rotated slopes aren't simulated
    }

    objects.push({
      index: objects.length,
      id,
      kind,
      x,
      y,
      rot,
      flipX,
      flipY,
      scaleX,
      scaleY,
      minX,
      maxX,
      minY,
      maxY,
      cx,
      cy,
      hw,
      hh,
      angle,
      circle: r,
      spiky,
      corner,
      sub,
      exitY: kind === Kind.Teleport ? y + num(o.get("54"), 0) : 0,
    });
  }

  // Teleport exits: prefer the stored offset (key 54), otherwise the nearest
  // orange portal (749) by x.
  const exits: { x: number; y: number }[] = [];
  for (let s = 1; s < segs.length; s++) {
    if (!segs[s].startsWith("1,749,")) continue;
    const o = parsePairs(segs[s]);
    exits.push({ x: num(o.get("2"), 0), y: num(o.get("3"), 0) });
  }
  for (const ob of objects) {
    if (ob.kind !== Kind.Teleport || ob.exitY !== ob.y) continue;
    let best: { x: number; y: number } | null = null;
    for (const e of exits) if (!best || Math.abs(e.x - ob.x) < Math.abs(best.x - ob.x)) best = e;
    if (best) ob.exitY = best.y;
  }

  objects.sort((p, q) => p.minX - q.minX);
  objects.forEach((o, i) => (o.index = i));

  let lastX = 0;
  for (const o of objects) {
    if (o.kind === Kind.Solid || o.kind === Kind.Hazard || o.kind === Kind.Slope) lastX = Math.max(lastX, o.x);
  }
  const endX = Number.isFinite(endTriggerX) && endTriggerX > 0 ? Math.min(endTriggerX, lastX + 60) : lastX + 60;

  const columns = new Map<number, number[]>();
  for (const o of objects) {
    const c0 = Math.floor(o.minX / 30),
      c1 = Math.floor(o.maxX / 30);
    for (let c = c0; c <= c1; c++) {
      let arr = columns.get(c);
      if (!arr) columns.set(c, (arr = []));
      arr.push(o.index);
    }
  }

  if (platformer) warnings.push("This is a platformer level. Only classic (auto-scrolling) levels can be analysed.");
  if (statefulTriggers > 0)
    warnings.push(
      `The level has ${statefulTriggers} trigger${statefulTriggers === 1 ? "" : "s"} (move, toggle, spawn, …) that can change objects while it runs. Triggers aren't simulated, so objects are analysed where the editor placed them.`,
    );
  if (mirror) warnings.push("Mirror portals only flip the screen, so they're ignored.");
  const hasDualPortals = objects.some((o) => o.kind === Kind.DualPortal);
  const splitPlayers = twoPlayer && startDual && !hasDualPortals;
  if (splitPlayers)
    warnings.push("Two-player level: each icon has its own button, so the two icons are analysed separately (inputs are marked P1 and P2).");
  else if (twoPlayer && (startDual || hasDualPortals))
    warnings.push("Two-player level with dual portals: both icons are given the same input here, which can make it look harder or impossible.");
  const unknownIds = [...unknown.entries()].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count);
  const unknownTotal = unknownIds.reduce((s, u) => s + u.count, 0);
  if (unknownTotal > 0)
    warnings.push(
      `${unknownTotal} object${unknownTotal === 1 ? " uses an id" : "s use ids"} from Geometry Dash 2.2 that the hitbox table doesn't cover; they are treated as decoration.`,
    );

  return {
    objects,
    startMode,
    startSpeed,
    startMini,
    startFlipped,
    startDual,
    twoPlayer,
    splitPlayers,
    options: options.sort((a, b) => a.x - b.x),
    endX,
    platformer,
    warnings,
    unknownIds,
    triggerCount,
    columns,
  };
}
