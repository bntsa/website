"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Kind, Level, LevelObject, Mode, OrbType, PadType } from "./engine/level";
import type { ClickEvent } from "./engine/search";
import { rate } from "./engine/stats";
import styles from "./gd.module.css";

export interface PathData {
  xs: Float32Array;
  ys: Float32Array;
  info: Uint8Array;
  /** Dual mode: the second icon (NaN / 255 while there is only one). */
  ys2: Float32Array;
  info2: Uint8Array;
  inputs: Uint8Array;
  /** Two-player levels: the second icon's own button. */
  inputs2?: Uint8Array;
}

export interface Ghost {
  xs: number[];
  ys: number[];
  /** The second icon in dual mode (NaN where there is none). */
  ys2: number[];
  color: string;
  died: boolean;
}

interface Props {
  level: Level;
  path: PathData | null;
  events: ClickEvent[];
  selected: number | null;
  onSelect: (i: number | null) => void;
  ghosts: Ghost[];
  /** Bumped by the parent to recentre the camera on a tick. */
  focus: { tick: number; n: number } | null;
}

const MODE_COLORS = ["#7dff6b", "#ff7ad9", "#ff6b6b", "#ffb03b", "#5cd6ff", "#f2f2f2", "#b77dff", "#ffe45c"];
const MODE_LETTERS = ["C", "S", "B", "U", "W", "R", "Sp", "Sw"];
const ORB_COLORS: Record<number, string> = {
  [OrbType.Yellow]: "#ffd400",
  [OrbType.Pink]: "#ff6ad5",
  [OrbType.Red]: "#ff3b3b",
  [OrbType.Blue]: "#3bc4ff",
  [OrbType.Green]: "#3dff6e",
  [OrbType.Black]: "#1a1a1a",
  [OrbType.GreenDash]: "#3dff6e",
  [OrbType.PinkDash]: "#ff6ad5",
  [OrbType.Spider]: "#b77dff",
};
const PAD_COLORS: Record<number, string> = {
  [PadType.Yellow]: "#ffd400",
  [PadType.Pink]: "#ff6ad5",
  [PadType.Red]: "#ff3b3b",
  [PadType.Blue]: "#3bc4ff",
  [PadType.Spider]: "#b77dff",
};
const SPEED_COLORS = ["#ffb03b", "#5cd6ff", "#7dff6b", "#ff7ad9", "#ff4d4d"];

function lowerBound(arr: ArrayLike<number>, v: number): number {
  let lo = 0,
    hi = arr.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (arr[m] < v) lo = m + 1;
    else hi = m;
  }
  return lo;
}

export default function LevelView({ level, path, events, selected, onSelect, ghosts, focus }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stripRef = useRef<HTMLCanvasElement>(null);
  /**
   * y: bottom edge of the view. dy: in follow mode, the viewer's offset from
   * the path-following framing. snap: frame the icon on the next draw.
   */
  const cam = useRef({ x: -120, zoom: 1.4, y: -40, dy: 0, snap: true });
  /** Follow mode: scrolling along the level keeps the icon framed vertically. */
  const [follow, setFollow] = useState(true);
  /** Bottom of the view from the automatic framing, as last drawn. */
  const autoY = useRef(-40);
  const [size, setSize] = useState({ w: 800, h: 380 });
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [showHitboxes, setShowHitboxes] = useState(false);
  const playhead = useRef(0);
  const [, force] = useState(0);
  const redraw = useCallback(() => force((n) => n + 1), []);
  const drag = useRef<{ x: number; y: number; camX: number; camY: number; moved: boolean } | null>(null);
  /** Where each decision marker was last drawn (CSS px), for hit-testing clicks. */
  const markers = useRef<{ k: number; x: number; y: number }[]>([]);

  const totalTicks = path ? path.xs.length - 1 : 0;
  const minXs = useMemo(() => Float64Array.from(level.objects, (o) => o.minX), [level]);
  const endX = level.endX;

  // Fit the canvas to its box.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const w = Math.max(320, Math.floor(el.clientWidth));
      setSize({ w, h: Math.round(Math.min(460, Math.max(280, w * 0.42))) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Recentre on request.
  useEffect(() => {
    if (!focus || !path) return;
    const t = Math.max(0, Math.min(totalTicks, focus.tick));
    playhead.current = t;
    cam.current.x = path.xs[t] - size.w / cam.current.zoom / 2.6;
    cam.current.snap = true;
    // No redraw needed: the drawing effect below runs after this one.
  }, [focus, path, size.w, totalTicks]);

  // Playback.
  useEffect(() => {
    if (!playing || !path) return;
    let raf = 0;
    let last = performance.now();
    const tickFn = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      playhead.current = Math.min(totalTicks, playhead.current + dt * 240 * speed);
      const t = Math.floor(playhead.current);
      cam.current.x = path.xs[t] - size.w / cam.current.zoom / 3;
      redraw();
      if (playhead.current >= totalTicks) setPlaying(false);
      else raf = requestAnimationFrame(tickFn);
    };
    raf = requestAnimationFrame(tickFn);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, path, totalTicks, size.w, redraw]);

  // --- main canvas ---------------------------------------------------------
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const W = size.w,
      H = size.h;
    if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
      canvas.width = W * dpr;
      canvas.height = H * dpr;
    }
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const { zoom } = cam.current;
    const camX = cam.current.x;
    const viewW = W / zoom;

    // Vertical framing follows the path around the centre of the view.
    let camY = -40;
    if (path && path.xs.length > 0) {
      const t = Math.min(path.xs.length - 1, lowerBound(path.xs, camX + viewW / 2));
      // average a little to avoid jitter
      let sum = 0,
        n = 0;
      for (let k = Math.max(0, t - 60); k <= Math.min(path.xs.length - 1, t + 60); k += 6) {
        // In dual mode frame the pair.
        const y2 = path.ys2[k];
        sum += Number.isNaN(y2) ? path.ys[k] : (path.ys[k] + y2) / 2;
        n++;
      }
      const py = n ? sum / n : 15;
      camY = Math.max(-40, py - (H / zoom) * 0.42);
    }
    autoY.current = camY;
    // Dragging pans freely in either mode; otherwise follow mode tracks the
    // icon (with the viewer's offset), and so does playback.
    {
      const c = cam.current;
      if (c.snap) {
        c.y = camY;
        c.dy = 0;
        c.snap = false;
      } else if ((follow || playing) && !drag.current) c.y = camY + c.dy;
      c.y = Math.max(-40, c.y);
      camY = c.y;
    }
    const sx = (x: number) => (x - camX) * zoom;
    const sy = (y: number) => H - (y - camY) * zoom;

    // background + ground
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#0b1530");
    bg.addColorStop(1, "#122452");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    // grid
    ctx.strokeStyle = "rgba(255,255,255,0.04)";
    ctx.lineWidth = 1;
    const gx0 = Math.floor(camX / 30) * 30;
    for (let x = gx0; x < camX + viewW; x += 30) {
      ctx.beginPath();
      ctx.moveTo(Math.round(sx(x)) + 0.5, 0);
      ctx.lineTo(Math.round(sx(x)) + 0.5, H);
      ctx.stroke();
    }
    const gy0 = Math.floor(camY / 30) * 30;
    for (let y = gy0; y < camY + H / zoom; y += 30) {
      ctx.beginPath();
      ctx.moveTo(0, Math.round(sy(y)) + 0.5);
      ctx.lineTo(W, Math.round(sy(y)) + 0.5);
      ctx.stroke();
    }
    const groundY = sy(0);
    if (groundY < H) {
      ctx.fillStyle = "#0a1a44";
      ctx.fillRect(0, groundY, W, H - groundY);
      ctx.fillStyle = "#4d7cff";
      ctx.fillRect(0, groundY, W, 2);
    }
    // end line
    if (endX >= camX && endX <= camX + viewW) {
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(sx(endX), 0);
      ctx.lineTo(sx(endX), H);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // objects
    const objs = level.objects;
    const i0 = lowerBound(minXs, camX - 400);
    const corners = (o: LevelObject): [number, number][] => {
      const c = Math.cos(o.angle),
        s = Math.sin(o.angle);
      return [
        [-o.hw, -o.hh],
        [o.hw, -o.hh],
        [o.hw, o.hh],
        [-o.hw, o.hh],
      ].map(([a, b]) => [o.cx + a * c - b * s, o.cy + a * s + b * c]);
    };
    const poly = (pts: [number, number][]) => {
      ctx.beginPath();
      pts.forEach(([x, y], k) => (k ? ctx.lineTo(sx(x), sy(y)) : ctx.moveTo(sx(x), sy(y))));
      ctx.closePath();
    };
    for (let i = i0; i < objs.length; i++) {
      const o = objs[i];
      if (o.minX > camX + viewW + 50) break;
      if (o.maxX < camX - 50) continue;
      switch (o.kind) {
        case Kind.Solid:
          ctx.fillStyle = "#16244a";
          ctx.strokeStyle = "#5b7fd6";
          ctx.lineWidth = 1;
          poly(corners(o));
          ctx.fill();
          ctx.stroke();
          break;
        case Kind.Slope: {
          const L = o.minX,
            R = o.maxX,
            B = o.minY,
            T = o.maxY;
          const pts: [number, number][] =
            o.corner === 0
              ? [[L, B], [R, B], [L, T]]
              : o.corner === 1
                ? [[L, B], [R, B], [R, T]]
                : o.corner === 2
                  ? [[R, B], [R, T], [L, T]]
                  : [[L, B], [L, T], [R, T]];
          ctx.fillStyle = "#16244a";
          ctx.strokeStyle = "#5b7fd6";
          poly(pts);
          ctx.fill();
          ctx.stroke();
          break;
        }
        case Kind.Hazard:
          ctx.fillStyle = "#ff3b5c";
          ctx.strokeStyle = "#ffd0d8";
          if (o.circle > 0) {
            ctx.globalAlpha = 0.55;
            ctx.beginPath();
            ctx.arc(sx(o.cx), sy(o.cy), o.circle * zoom, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
          } else if (o.spiky) {
            // Spike sprite: base on the bottom edge of its cell, apex at the top.
            const a = (-o.rot * Math.PI) / 180;
            const c = Math.cos(a),
              s = Math.sin(a);
            const hx = 15 * Math.abs(o.scaleX),
              hy = 15 * Math.abs(o.scaleY);
            const small = o.hh * 2 < 8 && o.hw * 2 < 8;
            const fy = o.flipY ? -1 : 1;
            const local: [number, number][] = [
              [-hx, -hy * fy],
              [hx, -hy * fy],
              [0, (small ? -hy * 0.1 : hy) * fy],
            ];
            poly(local.map(([p, q]) => [o.x + p * c - q * s, o.y + p * s + q * c]));
            ctx.globalAlpha = 0.85;
            ctx.fill();
            ctx.globalAlpha = 1;
          } else {
            poly(corners(o));
            ctx.globalAlpha = 0.75;
            ctx.fill();
            ctx.globalAlpha = 1;
          }
          break;
        case Kind.ModePortal:
        case Kind.GravityPortal:
        case Kind.SizePortal:
        case Kind.SpeedPortal:
        case Kind.DualPortal:
        case Kind.Teleport: {
          const col =
            o.kind === Kind.ModePortal
              ? MODE_COLORS[o.sub]
              : o.kind === Kind.GravityPortal
                ? o.sub === 0
                  ? "#3bc4ff"
                  : o.sub === 1
                    ? "#ffd400"
                    : "#3dff6e"
                : o.kind === Kind.SizePortal
                  ? o.sub === 1
                    ? "#ff6ad5"
                    : "#3dff6e"
                  : o.kind === Kind.SpeedPortal
                    ? SPEED_COLORS[o.sub]
                    : o.kind === Kind.DualPortal
                      ? o.sub === 1
                        ? "#ff9a3b"
                        : "#5c8dff"
                      : "#9ad0ff";
          ctx.strokeStyle = col;
          ctx.lineWidth = 2;
          ctx.globalAlpha = 0.9;
          poly(corners(o));
          ctx.stroke();
          ctx.globalAlpha = 0.15;
          ctx.fillStyle = col;
          ctx.fill();
          ctx.globalAlpha = 1;
          const label =
            o.kind === Kind.ModePortal
              ? MODE_LETTERS[o.sub]
              : o.kind === Kind.GravityPortal
                ? o.sub === 0
                  ? "↓"
                  : o.sub === 1
                    ? "↑"
                    : "↕"
                : o.kind === Kind.SizePortal
                  ? o.sub === 1
                    ? "mini"
                    : "big"
                  : o.kind === Kind.SpeedPortal
                    ? ["½×", "1×", "2×", "3×", "4×"][o.sub]
                    : o.kind === Kind.DualPortal
                      ? o.sub === 1
                        ? "dual"
                        : "single"
                      : "tp";
          if (zoom > 0.6) {
            ctx.fillStyle = col;
            ctx.font = `600 ${Math.max(9, Math.min(14, 11 * zoom))}px system-ui, sans-serif`;
            ctx.textAlign = "center";
            ctx.fillText(label, sx(o.cx), sy(o.maxY) - 4);
          }
          ctx.lineWidth = 1;
          break;
        }
        case Kind.Pad: {
          ctx.fillStyle = PAD_COLORS[o.sub] ?? "#fff";
          poly(corners(o));
          ctx.fill();
          break;
        }
        case Kind.Orb: {
          const r = Math.max(3, Math.min(o.hw, o.hh) * zoom * 0.75);
          ctx.beginPath();
          ctx.arc(sx(o.cx), sy(o.cy), r, 0, Math.PI * 2);
          ctx.fillStyle = ORB_COLORS[o.sub] ?? "#fff";
          ctx.globalAlpha = 0.85;
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.strokeStyle = o.sub === OrbType.Black ? "#ddd" : "rgba(255,255,255,0.8)";
          ctx.lineWidth = 2;
          ctx.stroke();
          if (o.sub === OrbType.GreenDash || o.sub === OrbType.PinkDash) {
            ctx.strokeStyle = "#fff";
            ctx.beginPath();
            const a = (-o.rot * Math.PI) / 180;
            ctx.moveTo(sx(o.cx), sy(o.cy));
            ctx.lineTo(sx(o.cx) + Math.cos(a) * r * 1.6, sy(o.cy) - Math.sin(a) * r * 1.6);
            ctx.stroke();
          }
          ctx.lineWidth = 1;
          break;
        }
      }
      if (showHitboxes && o.kind !== Kind.Slope) {
        ctx.strokeStyle = o.kind === Kind.Hazard ? "#ff5f7e" : o.kind === Kind.Solid ? "#62a8ff" : "#7dff6b";
        ctx.lineWidth = 1;
        if (o.circle > 0) {
          ctx.beginPath();
          ctx.arc(sx(o.cx), sy(o.cy), o.circle * zoom, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          poly(corners(o));
          ctx.stroke();
        }
      }
    }

    if (path) {
      const t0 = Math.max(0, lowerBound(path.xs, camX - 40) - 1);
      const t1 = Math.min(path.xs.length - 1, lowerBound(path.xs, camX + viewW + 40) + 1);

      // selected window: where along the path the input could change
      if (selected !== null && events[selected]) {
        const e = events[selected];
        ctx.strokeStyle = rate(e.window).color;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = Math.max(8, 14 * zoom * 0.5);
        ctx.lineCap = "round";
        ctx.beginPath();
        for (let t = Math.max(e.earliest, 0); t <= Math.min(e.latest, path.xs.length - 1); t++) {
          if (t === e.earliest) ctx.moveTo(sx(path.xs[t]), sy(path.ys[t]));
          else ctx.lineTo(sx(path.xs[t]), sy(path.ys[t]));
        }
        if (e.earliest === e.latest) ctx.lineTo(sx(path.xs[e.earliest]) + 0.1, sy(path.ys[e.earliest]));
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.lineCap = "butt";
      }

      // ghosts
      for (const g of ghosts) {
        ctx.strokeStyle = g.color;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        g.xs.forEach((x, k) => (k ? ctx.lineTo(sx(x), sy(g.ys[k])) : ctx.moveTo(sx(x), sy(g.ys[k]))));
        ctx.stroke();
        ctx.beginPath();
        let on = false;
        g.xs.forEach((x, k) => {
          const y2 = g.ys2[k];
          if (Number.isNaN(y2)) on = false;
          else if (on) ctx.lineTo(sx(x), sy(y2));
          else {
            ctx.moveTo(sx(x), sy(y2));
            on = true;
          }
        });
        ctx.stroke();
        ctx.setLineDash([]);
        if (g.died && g.xs.length) {
          const last = g.ys[g.ys.length - 1];
          const x = sx(g.xs[g.xs.length - 1]),
            y = sy(Number.isNaN(last) ? g.ys2[g.ys2.length - 1] : last);
          ctx.strokeStyle = g.color;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(x - 6, y - 6);
          ctx.lineTo(x + 6, y + 6);
          ctx.moveTo(x + 6, y - 6);
          ctx.lineTo(x - 6, y + 6);
          ctx.stroke();
        }
      }

      // the path, coloured by the button state (in dual mode, both icons)
      ctx.lineWidth = 2.5;
      ctx.lineJoin = "round";
      const trace = (ys: Float32Array, inputs: Uint8Array) => {
        let cur = -1;
        ctx.beginPath();
        for (let t = t0; t < t1; t++) {
          if (Number.isNaN(ys[t]) || Number.isNaN(ys[t + 1])) {
            if (cur !== -1) ctx.stroke();
            cur = -1;
            continue;
          }
          const held = inputs[t] ?? 0;
          if (held !== cur) {
            if (cur !== -1) {
              ctx.lineTo(sx(path.xs[t]), sy(ys[t]));
              ctx.stroke();
            }
            ctx.strokeStyle = held ? "#ffb347" : "#7fdcff";
            ctx.beginPath();
            ctx.moveTo(sx(path.xs[t]), sy(ys[t]));
            cur = held;
          }
          ctx.lineTo(sx(path.xs[t + 1]), sy(ys[t + 1]));
        }
        if (cur !== -1) ctx.stroke();
      };
      trace(path.ys, path.inputs);
      trace(path.ys2, path.inputs2 ?? path.inputs);

      // decision markers
      markers.current = [];
      for (let k = 0; k < events.length; k++) {
        const e = events[k];
        if (e.x < camX - 20 || e.x > camX + viewW + 20) continue;
        const x = sx(e.x),
          y = sy(e.y);
        if (!e.decision) {
          ctx.fillStyle = "rgba(255,255,255,0.35)";
          ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
          continue;
        }
        const col = rate(e.window).color;
        markers.current.push({ k, x, y });
        ctx.beginPath();
        ctx.arc(x, y, k === selected ? 7 : 5, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.strokeStyle = k === selected ? "#fff" : "#0b1530";
        ctx.lineWidth = k === selected ? 2.5 : 1.5;
        ctx.stroke();
        if (e.kind === "release") {
          ctx.fillStyle = "#0b1530";
          ctx.fillRect(x - 2.5, y - 0.75, 5, 1.5);
        }
      }

      // icon(s) at the playhead
      const t = Math.max(0, Math.min(path.xs.length - 1, Math.floor(playhead.current)));
      const icon = (inf: number, y: number) => {
        const mode = (inf & 7) as Mode;
        const mini = (inf >> 5) & 1;
        const sz = (mode === Mode.Wave ? 10 : mode === Mode.Spider ? 27 : 30) * (mini ? 0.6 : 1);
        ctx.fillStyle = MODE_COLORS[mode];
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 2;
        ctx.fillRect(sx(path.xs[t]) - (sz / 2) * zoom, sy(y) - (sz / 2) * zoom, sz * zoom, sz * zoom);
        ctx.strokeRect(sx(path.xs[t]) - (sz / 2) * zoom, sy(y) - (sz / 2) * zoom, sz * zoom, sz * zoom);
      };
      icon(path.info[t], path.ys[t]);
      if (!Number.isNaN(path.ys2[t])) icon(path.info2[t], path.ys2[t]);
    }
  });

  // --- overview strip --------------------------------------------------------
  useEffect(() => {
    const canvas = stripRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const W = size.w,
      H = 44;
    if (canvas.width !== W * dpr) {
      canvas.width = W * dpr;
      canvas.height = H * dpr;
    }
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#0a1330";
    ctx.fillRect(0, 0, W, H);
    const span = Math.max(1, endX + 60);
    const px = (x: number) => (x / span) * W;
    // object density
    ctx.fillStyle = "rgba(91,127,214,0.35)";
    for (const o of level.objects) {
      if (o.kind === Kind.Solid || o.kind === Kind.Slope) ctx.fillRect(px(o.minX), H - 10, Math.max(1, px(o.maxX) - px(o.minX)), 6);
      else if (o.kind === Kind.Hazard) {
        ctx.fillStyle = "rgba(255,59,92,0.45)";
        ctx.fillRect(px(o.cx), H - 14, 1, 4);
        ctx.fillStyle = "rgba(91,127,214,0.35)";
      }
    }
    for (const e of events) {
      if (!e.decision) continue;
      ctx.fillStyle = rate(e.window).color;
      const h = e.window <= 4 ? 26 : e.window <= 12 ? 18 : 10;
      ctx.fillRect(Math.floor(px(e.x)), 4 + (26 - h), 2, h);
    }
    // viewport
    const { zoom } = cam.current;
    ctx.strokeStyle = "rgba(255,255,255,0.8)";
    ctx.lineWidth = 1;
    ctx.strokeRect(px(cam.current.x) + 0.5, 0.5, Math.max(4, px(size.w / zoom)), H - 1);
  });

  // --- interaction -------------------------------------------------------------
  const hitEvent = (clientX: number, clientY: number): number | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const r = canvas.getBoundingClientRect();
    const mx = clientX - r.left,
      my = clientY - r.top;
    let best: number | null = null,
      bd = 12 * 12;
    for (const m of markers.current) {
      const d = (m.x - mx) ** 2 + (m.y - my) ** 2;
      if (d < bd) {
        bd = d;
        best = m.k;
      }
    }
    return best;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY, camX: cam.current.x, camY: cam.current.y, moved: false };
    try {
      (e.target as Element).setPointerCapture(e.pointerId);
    } catch {
      /* synthetic pointers can't always be captured; dragging still works inside the canvas */
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.x,
      dy = e.clientY - drag.current.y;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) drag.current.moved = true;
    cam.current.x = drag.current.camX - dx / cam.current.zoom;
    cam.current.y = Math.max(-40, drag.current.camY + dy / cam.current.zoom);
    redraw();
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    // Follow mode carries on from where the drag left the view.
    cam.current.dy = cam.current.y - autoY.current;
    if (d && !d.moved) {
      const hit = hitEvent(e.clientX, e.clientY);
      onSelect(hit);
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const c = cam.current;
      if (e.ctrlKey || e.metaKey) {
        const r = canvas.getBoundingClientRect();
        const wx = c.x + (e.clientX - r.left) / c.zoom;
        c.zoom = Math.max(0.15, Math.min(6, c.zoom * Math.exp(-e.deltaY * 0.0015)));
        c.x = wx - (e.clientX - r.left) / c.zoom;
      } else if (e.shiftKey) {
        // Shift + wheel pans vertically (some browsers report it as deltaX).
        const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        c.y = Math.max(-40, c.y - d / c.zoom);
        c.dy = c.y - autoY.current;
      } else {
        const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        c.x += d / c.zoom;
      }
      redraw();
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [redraw]);

  const stripNav = (e: React.PointerEvent) => {
    if (e.type === "pointermove" && e.buttons !== 1) return;
    const r = (e.currentTarget as HTMLCanvasElement).getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * (endX + 60);
    cam.current.x = x - size.w / cam.current.zoom / 2;
    cam.current.snap = true;
    if (path) playhead.current = Math.min(totalTicks, lowerBound(path.xs, x));
    redraw();
  };

  const zoomBy = (f: number) => {
    const c = cam.current;
    const mid = c.x + size.w / c.zoom / 2;
    c.zoom = Math.max(0.15, Math.min(6, c.zoom * f));
    c.x = mid - size.w / c.zoom / 2;
    redraw();
  };

  return (
    <div className={styles.viewer} ref={wrapRef}>
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        style={{ width: size.w, height: size.h }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        aria-label="Level view: drag to pan, Shift+wheel to scroll vertically, Ctrl+wheel to zoom, click a marker to inspect it"
      />
      <canvas
        ref={stripRef}
        className={styles.strip}
        style={{ width: size.w, height: 44 }}
        onPointerDown={(e) => {
          try {
            (e.target as Element).setPointerCapture(e.pointerId);
          } catch {
            /* see onPointerDown */
          }
          stripNav(e);
        }}
        onPointerMove={stripNav}
        aria-label="Whole-level overview: click to jump"
      />
      <div className={styles.viewerBar}>
        <button
          className={styles.btn}
          onClick={() => {
            if (!playing && playhead.current >= totalTicks) playhead.current = 0;
            setPlaying((p) => !p);
          }}
          disabled={!path}
        >
          {playing ? "Pause" : "Play"}
        </button>
        <div className={styles.segmented} role="group" aria-label="Playback speed">
          {[0.25, 0.5, 1].map((s) => (
            <button key={s} className={speed === s ? styles.segOn : undefined} onClick={() => setSpeed(s)}>
              {s}×
            </button>
          ))}
        </div>
        <button className={styles.btn} onClick={() => zoomBy(1 / 1.3)} aria-label="Zoom out">
          −
        </button>
        <button className={styles.btn} onClick={() => zoomBy(1.3)} aria-label="Zoom in">
          +
        </button>
        <label className={styles.check}>
          <input type="checkbox" checked={showHitboxes} onChange={(e) => setShowHitboxes(e.target.checked)} /> Hitboxes
        </label>
        <label className={styles.check} title="Keep the icon in view vertically while scrolling along the level">
          <input
            type="checkbox"
            checked={follow}
            onChange={(e) => {
              setFollow(e.target.checked);
              if (e.target.checked) cam.current.snap = true;
            }}
          />{" "}
          Follow icon
        </label>
        <span className={styles.legend}>
          <i style={{ background: "#7fdcff" }} /> released <i style={{ background: "#ffb347" }} /> held
        </span>
        <span className={styles.hint}>Drag to move · Shift + scroll for up/down · Ctrl + scroll to zoom · click a dot</span>
      </div>
    </div>
  );
}
