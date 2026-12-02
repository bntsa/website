"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Level, MODE_NAMES, parseLevel } from "./engine/level";
import { TPS } from "./engine/physics";
import type { ClickEvent } from "./engine/search";
import { fmtMs, fmtTime, hitChance, passChance, rate, RATINGS, summarise, TICK_MS } from "./engine/stats";
import LevelView, { Ghost, PathData } from "./LevelView";
import styles from "./gd.module.css";

interface Meta {
  id: number | null;
  name: string;
  difficulty?: string;
  stars?: number;
  length?: string;
  downloads?: number;
  likes?: number;
}

interface GraphInfo {
  states: number;
  ticks: number;
  pruned: number;
  prunedFrames: number;
  exploreMs: number;
  failure: { tick: number; x: number; obj: number; reason: string } | null;
  truncated: string | null;
  possible: boolean;
  /** Units hazards had to shrink by before a route existed (0 = exact). */
  tolerance: number;
  thorough: boolean;
}

interface Progress {
  tolerance?: number;
  thorough?: boolean;
  attempt?: number;
  tick: number;
  x: number;
  endX: number;
  states: number;
  frontier: number;
}

type Phase = "idle" | "fetching" | "analysing" | "done" | "error";

/** Whole numbers up to a billion in full; beyond that as a power of ten. */
function fmtOdds(n: number): string {
  if (n < 1e9) return Math.round(n).toLocaleString();
  const e = Math.floor(Math.log10(n));
  const m = n / 10 ** e;
  const sup = String(e).replace(/\d/g, (d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(d)]);
  return `${m.toFixed(1)} × 10${sup}`;
}

/** A .gmd export is a plist: the level string is the <s> after <k>k4</k>, the name after k2. */
function unwrapGmd(text: string): { data: string; name: string | null } {
  const field = (k: string) => text.match(new RegExp(`<k>${k}</k>\\s*<s>([^<]*)</s>`))?.[1] ?? null;
  const data = field("k4");
  return data ? { data, name: field("k2") } : { data: text, name: null };
}

async function decodePasted(text: string): Promise<string> {
  const t = text.trim();
  if (t.startsWith("kS") || t.includes(";1,")) return t;
  // Base64 (URL-safe) gzip, as stored in the save file and on the servers.
  const b64 = t.replace(/-/g, "+").replace(/_/g, "/").replace(/\s/g, "");
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const ds = new DecompressionStream("gzip");
  const out = await new Response(new Blob([bin]).stream().pipeThrough(ds)).text();
  return out;
}

export default function Analyzer({ className }: { className?: string }) {
  const [idInput, setIdInput] = useState("");
  const [pasted, setPasted] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [meta, setMeta] = useState<Meta | null>(null);
  const [level, setLevel] = useState<Level | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [routing, setRouting] = useState<number | null>(null);
  const [graph, setGraph] = useState<GraphInfo | null>(null);
  const [path, setPath] = useState<PathData | null>(null);
  const [events, setEvents] = useState<ClickEvent[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [ghosts, setGhosts] = useState<Ghost[]>([]);
  const [focus, setFocus] = useState<{ tick: number; n: number } | null>(null);
  const [sigma, setSigma] = useState(12);
  const [sortBy, setSortBy] = useState<"time" | "window">("time");
  const [thorough, setThorough] = useState(false);
  const [lastRun, setLastRun] = useState<{ levelString: string; meta: Meta } | null>(null);
  const [blockedId, setBlockedId] = useState<string | null>(null);
  const pasteRef = useRef<HTMLDetailsElement>(null);
  const workerRef = useRef<Worker | null>(null);
  const variantSeq = useRef(0);
  const pending = useRef(new Map<number, (g: { xs: number[]; ys: number[]; ys2: number[]; died: boolean }) => void>());
  const startedAt = useRef(0);

  const stopWorker = () => {
    workerRef.current?.terminate();
    workerRef.current = null;
    pending.current.clear();
  };
  useEffect(() => stopWorker, []);

  const startAnalysis = useCallback((levelString: string, m: Meta, deep: boolean) => {
    stopWorker();
    setLastRun({ levelString, meta: m });
    let parsed: Level;
    try {
      parsed = parseLevel(levelString);
    } catch {
      setPhase("error");
      setError("That level data couldn't be read.");
      return;
    }
    setMeta(m);
    setLevel(parsed);
    setGraph(null);
    setPath(null);
    setEvents([]);
    setSelected(null);
    setGhosts([]);
    setProgress(null);
    setRouting(null);
    setPhase("analysing");
    startedAt.current = performance.now();
    const w = new Worker(new URL("./engine/worker.ts", import.meta.url));
    workerRef.current = w;
    w.onmessage = (ev: MessageEvent) => {
      const d = ev.data;
      if (d.type === "progress") setProgress(d);
      else if (d.type === "routing") setRouting(d.states);
      else if (d.type === "done") {
        setGraph(d.graph);
        if (d.path) {
          setPath({
            xs: d.path.xs,
            ys: d.path.ys,
            info: d.path.info,
            ys2: d.path.ys2,
            info2: d.path.info2,
            inputs: d.path.inputs,
            inputs2: d.path.inputs2,
          });
          setEvents(d.path.events);
        }
        setPhase("done");
        setFocus({ tick: 0, n: Date.now() });
      } else if (d.type === "variant") {
        pending.current.get(d.id)?.(d);
        pending.current.delete(d.id);
      } else if (d.type === "error") {
        setPhase("error");
        setError(d.message);
      }
    };
    w.onerror = (e) => {
      setPhase("error");
      setError(e.message || "The analyser crashed (most likely it ran out of memory).");
    };
    w.postMessage({ type: "analyse", levelString, thorough: deep });
  }, []);

  const runId = useCallback(
    async (raw: string) => {
      const id = raw.trim();
      if (!/^\d+$/.test(id)) {
        setPhase("error");
        setError("Enter a numeric level ID.");
        return;
      }
      stopWorker();
      setPhase("fetching");
      setError("");
      setBlockedId(null);
      window.history.replaceState(null, "", `?id=${id}`);
      try {
        const res = await fetch(`/api/gd/level/${id}`);
        const j = await res.json();
        if (!res.ok) {
          if (j.blocked) {
            setBlockedId(id);
            if (pasteRef.current) pasteRef.current.open = true;
          }
          throw new Error(j.error || `HTTP ${res.status}`);
        }
        startAnalysis(j.levelString, {
          id: j.id,
          name: j.name,
          difficulty: j.difficulty,
          stars: j.stars,
          length: j.length,
          downloads: j.downloads,
          likes: j.likes,
        }, thorough);
      } catch (e) {
        setPhase("error");
        setError((e as Error).message);
      }
    },
    [startAnalysis, thorough],
  );

  // Share links: /gd?id=123 starts straight away.
  const autoRan = useRef(false);
  useEffect(() => {
    if (autoRan.current) return;
    autoRan.current = true;
    const id = new URLSearchParams(window.location.search).get("id");
    if (id && /^\d+$/.test(id)) {
      const t = setTimeout(() => {
        setIdInput(id);
        runId(id);
      }, 0);
      return () => clearTimeout(t);
    }
  }, [runId]);

  const analysePasted = useCallback(
    async (text: string, fileName: string | null) => {
      setBlockedId(null);
      try {
        const { data, name } = unwrapGmd(text);
        startAnalysis(await decodePasted(data), { id: null, name: name ?? fileName ?? "Pasted level" }, thorough);
      } catch {
        setPhase("error");
        setError("That doesn't look like Geometry Dash level data.");
      }
    },
    [startAnalysis, thorough],
  );

  const requestVariant = useCallback((e: ClickEvent, at: number, horizon: number) => {
    return new Promise<{ xs: number[]; ys: number[]; ys2: number[]; died: boolean }>((resolve) => {
      const w = workerRef.current;
      if (!w) return;
      const id = ++variantSeq.current;
      pending.current.set(id, resolve);
      w.postMessage({ type: "variant", id, event: e, at, horizon });
    });
  }, []);

  const select = useCallback(
    (i: number | null) => {
      setSelected(i);
      setGhosts([]);
      if (i === null || !events[i]) return;
      const e = events[i];
      setFocus({ tick: e.tick, n: Date.now() });
      const next = events.slice(i + 1).find((x) => x.decision);
      const span = Math.max(120, (next ? next.tick : e.tick + 240) - e.tick + 60);
      const seq = variantSeq.current;
      Promise.all([
        requestVariant(e, e.earliest, span),
        requestVariant(e, e.latest, span),
        requestVariant(e, e.earliest - 1, 600),
        requestVariant(e, e.latest + 1, 600),
      ]).then(([a, b, c, d]) => {
        if (variantSeq.current !== seq + 4) return; // a newer selection superseded this
        const gs: Ghost[] = [];
        if (e.earliest > 0) gs.push({ ...c, color: "#ff5f7e" });
        gs.push({ ...d, color: "#ff5f7e" });
        gs.push({ ...a, color: "rgba(160,255,190,0.9)", died: false });
        gs.push({ ...b, color: "rgba(160,255,190,0.9)", died: false });
        setGhosts(gs);
      });
    },
    [events, requestVariant],
  );

  const summary = useMemo(() => summarise(events), [events]);
  /** Inputs whose window is at most one frame long at `hz`. */
  const framePerfect = (hz: number) => events.filter((e) => e.decision && e.window <= TPS / hz).length;
  const chance = useMemo(() => passChance(events, sigma), [events, sigma]);
  const decisions = useMemo(
    () =>
      events
        .map((e, i) => ({ e, i }))
        .filter(({ e }) => e.decision)
        .sort((a, b) => (sortBy === "time" ? a.e.tick - b.e.tick : a.e.window - b.e.window || a.e.tick - b.e.tick)),
    [events, sortBy],
  );
  const sel = selected !== null ? events[selected] : null;
  const decisionNo = useMemo(() => {
    const m = new Map<number, number>();
    let n = 0;
    events.forEach((e, i) => e.decision && m.set(i, ++n));
    return m;
  }, [events]);

  const busy = phase === "fetching" || phase === "analysing";
  const pct = progress ? Math.min(100, (progress.x / Math.max(1, progress.endX)) * 100) : 0;

  return (
    <main className={`${styles.root} ${className ?? ""}`}>
      <Link href="/" className={styles.back}>
        ← bentsa.eu
      </Link>
      <header className={styles.header}>
        <h1 className={styles.title}>Frame Window</h1>
        <p className={styles.lede}>
          How precise does each click in a Geometry Dash level have to be? Enter a level ID: the analyser plays
          every input sequence at the game&apos;s 240 Hz physics rate, finds a way through, and measures, for every
          click, the range of ticks it could land on and still finish.
        </p>
      </header>

      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          runId(idInput);
        }}
      >
        <input
          className={styles.input}
          inputMode="numeric"
          placeholder="Level ID, e.g. 128"
          value={idInput}
          onChange={(e) => setIdInput(e.target.value.replace(/[^\d]/g, ""))}
          aria-label="Level ID"
        />
        <button className={styles.primary} type="submit" disabled={busy || !idInput}>
          {phase === "fetching" ? "Downloading…" : phase === "analysing" ? "Analysing…" : "Analyse"}
        </button>
        <label className={styles.check} title="Keeps more candidate positions per tick: slower, but finds routes the fast search can miss.">
          <input type="checkbox" checked={thorough} onChange={(e) => setThorough(e.target.checked)} /> Thorough search
        </label>
        {busy && (
          <button
            type="button"
            className={styles.btn}
            onClick={() => {
              stopWorker();
              setPhase("idle");
            }}
          >
            Cancel
          </button>
        )}
      </form>
      <details className={styles.paste} ref={pasteRef}>
        <summary>Or use a .gmd file or level data</summary>
        <p>
          A <code>.gmd</code> export (from GDHistory, GDShare or Geode), or the level string from your save file,
          either raw (<code>kS38,…;1,1,2,15,…</code>) or compressed (<code>H4sIAAAA…</code>).
        </p>
        <input
          className={styles.file}
          type="file"
          accept=".gmd,.txt,text/plain,application/xml"
          disabled={busy}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) await analysePasted(await f.text(), f.name.replace(/\.(gmd|txt)$/i, ""));
          }}
        />
        <textarea className={styles.textarea} value={pasted} onChange={(e) => setPasted(e.target.value)} rows={3} />
        <button className={styles.btn} disabled={!pasted.trim() || busy} onClick={() => analysePasted(pasted, null)}>
          Analyse pasted data
        </button>
      </details>

      {phase === "error" && (
        <p className={styles.error}>
          {error}
          {blockedId && (
            <>
              {" "}
              RobTop&apos;s servers sometimes refuse requests from this site&apos;s host. You can download the level as a{" "}
              <code>.gmd</code> file from{" "}
              <a href={`https://history.geometrydash.eu/level/${blockedId}/`} target="_blank" rel="noreferrer">
                its GDHistory page
              </a>{" "}
              and open it under <em>Or use a .gmd file</em> above.
            </>
          )}
        </p>
      )}

      {meta && level && (
        <section className={styles.meta}>
          <div>
            <h2 className={styles.levelName}>{meta.name}</h2>
            <p className={styles.sub}>
              {meta.id !== null && <>ID {meta.id} · </>}
              {meta.difficulty && <>{meta.difficulty} · </>}
              {meta.stars ? <>{meta.stars}★ · </> : null}
              {meta.length && <>{meta.length} · </>}
              {level.objects.length.toLocaleString()} gameplay objects · {(level.endX / 30).toFixed(0)} blocks long
            </p>
          </div>
          {level.warnings.length > 0 && (
            <ul className={styles.warnings}>
              {level.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
        </section>
      )}

      {phase === "analysing" && (
        <section className={styles.progress} aria-live="polite">
          <div className={styles.bar}>
            <div style={{ width: `${pct}%` }} />
          </div>
          <p className={styles.sub}>
            {progress?.attempt
              ? progress.tolerance
                ? `No route yet — retrying with hazards ${progress.tolerance} unit${progress.tolerance === 1 ? "" : "s"} smaller. `
                : "No route yet — retrying with a wider search. "
              : ""}
            {routing
              ? `Every tick explored (${routing.toLocaleString()} states). Finding the easiest route and measuring each input…`
              : progress
              ? `Exploring tick ${progress.tick.toLocaleString()} (${pct.toFixed(0)}% of the level) · ${progress.states.toLocaleString()} states so far · ${progress.frontier.toLocaleString()} alive this tick`
              : "Starting…"}
          </p>
        </section>
      )}

      {graph && !graph.possible && (
        <section className={styles.verdict}>
          <h3>No way through was found</h3>
          {graph.truncated ? (
            <p>{graph.truncated}</p>
          ) : graph.failure ? (
            <p>
              Every route the search kept dies by block {(graph.failure.x / 30).toFixed(1)} ({fmtTime(graph.failure.tick)}),
              the last one {graph.failure.reason}. Either the level relies on something the simulator doesn&apos;t model
              (triggers that move blocks, 2.2-only objects), or the search set aside the states it needed.
            </p>
          ) : null}
          {graph.pruned > 0 && lastRun && !graph.thorough && (
            <button
              className={styles.btn}
              onClick={() => {
                setThorough(true);
                startAnalysis(lastRun.levelString, lastRun.meta, true);
              }}
            >
              Retry with a thorough search
            </button>
          )}
        </section>
      )}

      {level && (phase === "done" || phase === "analysing") && (
        <LevelView
          level={level}
          path={path}
          events={events}
          selected={selected}
          onSelect={select}
          ghosts={ghosts}
          focus={focus}
        />
      )}

      {sel && (
        <section className={styles.detail}>
          <div className={styles.detailHead}>
            <span className={styles.badge} style={{ background: rate(sel.window).color }}>
              {rate(sel.window).label}
            </span>
            <h3>
              {sel.decision ? `Input ${decisionNo.get(selected!)}` : "Release"}: {sel.kind} at {fmtTime(sel.tick)}
            </h3>
            <button className={styles.btn} onClick={() => select(null)} aria-label="Close">
              ×
            </button>
          </div>
          <dl className={styles.facts}>
            <div>
              <dt>Window</dt>
              <dd>
                {sel.window} tick{sel.window === 1 ? "" : "s"} · {fmtMs(sel.window)}
                {sel.approx && <span title="Part of this section was searched with pruning; the true window may be slightly different."> ≈</span>}
              </dd>
            </div>
            <div>
              <dt>Early margin</dt>
              <dd>{fmtMs(sel.tick - sel.earliest)}</dd>
            </div>
            <div>
              <dt>Late margin</dt>
              <dd>{fmtMs(sel.latest - sel.tick)}</dd>
            </div>
            <div>
              <dt>Mode</dt>
              <dd>
                {MODE_NAMES[sel.mode]}
                {sel.player ? ` · P${sel.player}` : ""}
              </dd>
            </div>
            <div>
              <dt>Position</dt>
              <dd>
                block {(sel.x / 30).toFixed(1)}, height {(sel.y / 30).toFixed(1)}
              </dd>
            </div>
            <div>
              <dt>Hit chance at ±{sigma} ms</dt>
              <dd>{(hitChance(sel, sigma) * 100).toFixed(1)}%</dd>
            </div>
          </dl>
          <p className={styles.sub}>
            The thick band on the path is every tick this {sel.kind} could happen on. Green dashes: the earliest and
            latest of them (later inputs kept as they were). Red dashes with a cross: one tick too early or too late.
          </p>
        </section>
      )}

      {phase === "done" && path && (
        <>
          {graph && graph.tolerance > 0 && (
            <p className={styles.warnings} style={{ listStyle: "none", padding: "10px 14px" }}>
              No route exists with the exact hitboxes in this simulator, so hazards were shrunk by {graph.tolerance}{" "}
              unit{graph.tolerance === 1 ? "" : "s"} (a block is 30). The game itself is a little different from this
              re-implementation; windows next to hazards may come out up to ~{graph.tolerance} ticks too generous.
            </p>
          )}
          <section className={styles.cards}>
            <div className={styles.card}>
              <span>Inputs that matter</span>
              <strong>{summary.decisions}</strong>
              <em>
                {summary.presses} presses · {summary.releases} releases
              </em>
            </div>
            <div className={styles.card}>
              <span>Tightest window</span>
              <strong>{fmtMs(summary.min)}</strong>
              <em>
                {summary.min} tick{summary.min === 1 ? "" : "s"} at 240 Hz
              </em>
            </div>
            <div className={styles.card}>
              <span>Median window</span>
              <strong>{fmtMs(summary.median)}</strong>
              <em>10% of inputs are tighter than {fmtMs(summary.p10)}</em>
            </div>
            <div className={styles.card} title="Inputs whose whole window fits inside one frame at that refresh rate">
              <span>Frame-perfect at 30 Hz</span>
              <strong>{framePerfect(30)}</strong>
              <em>
                {framePerfect(60)} at 60 Hz · {framePerfect(240)} at 240 Hz
              </em>
            </div>
          </section>

          <section className={styles.panels}>
            <div className={styles.panel}>
              <h3>Window sizes</h3>
              <div className={styles.hist}>
                {summary.buckets.map(({ rating, count }) => {
                  const max = Math.max(1, ...summary.buckets.map((b) => b.count));
                  return (
                    <div key={rating.key} className={styles.histRow}>
                      <span className={styles.histLabel}>{rating.label}</span>
                      <span className={styles.histBar}>
                        <i style={{ width: `${(count / max) * 100}%`, background: rating.color }} />
                      </span>
                      <span className={styles.histCount}>{count}</span>
                    </div>
                  );
                })}
              </div>
              <h3>By game mode</h3>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Mode</th>
                    <th>Inputs</th>
                    <th>Tightest</th>
                    <th>Median</th>
                  </tr>
                </thead>
                <tbody>
                  {[...summary.byMode.entries()].map(([m, s]) => (
                    <tr key={m}>
                      <td>{MODE_NAMES[m]}</td>
                      <td>{s.count}</td>
                      <td>{fmtMs(s.min)}</td>
                      <td>{fmtMs(s.median)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={styles.panel}>
              <h3>Chance of a clean run</h3>
              <p className={styles.sub}>
                If your timing is off by a normally distributed error with this spread, and you aim for the middle of
                each window:
              </p>
              <label className={styles.slider}>
                <span>Timing spread (σ)</span>
                <input type="range" min={2} max={40} value={sigma} onChange={(e) => setSigma(Number(e.target.value))} />
                <b>{sigma} ms</b>
              </label>
              <p className={styles.big}>
                {chance >= 0.001 ? `${(chance * 100).toFixed(chance > 0.1 ? 1 : 2)}%` : chance > 0 ? `1 in ${fmtOdds(1 / chance)}` : "≈ 0%"}
              </p>
              <p className={styles.sub}>
                {chance > 0 && chance < 1 ? `About ${fmtOdds(Math.max(1, 1 / chance))} attempts per completion. ` : ""}
                Ignores reading the level, memory and nerves — only timing.
              </p>
              <h3>Hardest inputs</h3>
              <ol className={styles.hardest}>
                {summary.hardest.map((e) => {
                  const i = events.indexOf(e);
                  return (
                    <li key={i}>
                      <button className={styles.linkBtn} onClick={() => select(i)}>
                        #{decisionNo.get(i)} {e.player ? `P${e.player} ` : ""}
                        {e.kind} at {fmtTime(e.tick)} ({MODE_NAMES[e.mode]})
                      </button>{" "}
                      — {fmtMs(e.window)}
                    </li>
                  );
                })}
              </ol>
            </div>
          </section>

          <section className={styles.panel}>
            <div className={styles.tableHead}>
              <h3>Every input</h3>
              <div className={styles.segmented} role="group" aria-label="Sort inputs">
                <button className={sortBy === "time" ? styles.segOn : undefined} onClick={() => setSortBy("time")}>
                  In order
                </button>
                <button className={sortBy === "window" ? styles.segOn : undefined} onClick={() => setSortBy("window")}>
                  Tightest first
                </button>
              </div>
            </div>
            <div className={styles.scroll}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Time</th>
                    <th>Input</th>
                    <th>Mode</th>
                    <th>Block</th>
                    <th>Window</th>
                    <th>Early / late</th>
                  </tr>
                </thead>
                <tbody>
                  {decisions.map(({ e, i }) => (
                    <tr
                      key={i}
                      className={i === selected ? styles.rowOn : undefined}
                      onClick={() => select(i)}
                      tabIndex={0}
                      onKeyDown={(k) => k.key === "Enter" && select(i)}
                    >
                      <td>{decisionNo.get(i)}</td>
                      <td>{fmtTime(e.tick)}</td>
                      <td>{e.kind}</td>
                      <td>
                        {MODE_NAMES[e.mode]}
                        {e.player ? ` · P${e.player}` : ""}
                      </td>
                      <td>{(e.x / 30).toFixed(1)}</td>
                      <td>
                        <span className={styles.dot} style={{ background: rate(e.window).color }} />
                        {e.window} · {fmtMs(e.window)}
                        {e.approx ? " ≈" : ""}
                      </td>
                      <td>
                        −{((e.tick - e.earliest) * TICK_MS).toFixed(0)} / +{((e.latest - e.tick) * TICK_MS).toFixed(0)} ms
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {graph && (
            <p className={styles.footnote}>
              Searched {graph.states.toLocaleString()} states over {graph.ticks.toLocaleString()} ticks in{" "}
              {(graph.exploreMs / 1000).toFixed(1)} s
              {graph.pruned > 0 &&
                ` · on ${graph.prunedFrames.toLocaleString()} busy ticks (ship and similar) ${graph.pruned.toLocaleString()} near-duplicate states were set aside, so windows marked ≈ are estimates`}
              .
            </p>
          )}
        </>
      )}

      <section className={styles.about}>
        <h3>How it works</h3>
        <p>
          Geometry Dash runs its physics at 240 ticks a second, and only whether the button is held on each tick
          matters. Starting from the first tick, the analyser tries both inputs on every tick for every position the
          icon can be in, merging positions that are identical, and records which states lead on to the end of the
          level. A click&apos;s <b>window</b> is then the run of consecutive ticks it could fall on — with everything
          before it unchanged and the best possible play after it — that still lets you finish. One tick is{" "}
          {TICK_MS.toFixed(2)} ms; four ticks are one frame on a 60 Hz screen.
        </p>
        <p>
          The reference route is the easiest one the search found: among all ways through, it maximises the chance
          that a player whose timing wanders by about {(3 * TICK_MS).toFixed(1)} ms hits every input, with a small
          penalty per click. So it takes the comfortable way round an obstacle rather than a narrow shortcut, and
          holds or releases for as long as it safely can instead of tapping nervously. Releases of a tap don&apos;t
          count as inputs unless holding changes something.
        </p>
        <p>
          It&apos;s a re-implementation, not the game: cube, ship, ball, UFO and wave follow the reverse-engineered
          constants closely; robot, spider, swing, slopes and dash orbs are approximations. Dual mode is simulated with both icons. Triggers (moving,
          toggling, spawning objects), platformer levels and objects newer than 2.1 aren&apos;t simulated —
          the page tells you when a level uses them.
        </p>
        <p className={styles.sub}>
          Legend: {RATINGS.map((r) => (
            <span key={r.key} className={styles.legendItem}>
              <span className={styles.dot} style={{ background: r.color }} /> {r.label}
            </span>
          ))}
        </p>
      </section>
    </main>
  );
}
