"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import styles from "./amoebae.module.css";
import { DIFFICULTIES, generatePuzzle, type Difficulty, type Puzzle } from "./engine/generator";
import { randomSeedString } from "./engine/rng";

const REGION_COLORS = [
  "#8fd0f0",
  "#ffd97a",
  "#9be8c2",
  "#f2a3b3",
  "#c9b8f0",
  "#ffb26e",
  "#b9e07d",
  "#7fe0e0",
  "#e8c9d8",
];

// what the grader measured the finished puzzle actually needs, in the
// vocabulary of solving techniques rather than the difficulty tier names
const GRADE_LABEL = {
  trivial: "naked singles",
  singles: "hidden singles",
  search: "trial & error",
} as const;
const SIZES = [4, 5, 6, 7, 8, 9];
const SAVE_KEY = "amoebae-save-v1";

interface SaveV1 {
  puzzle: Puzzle;
  values: number[];
  notes: number[];
  won: boolean;
}

function clampSize(n: number): number {
  return Math.min(9, Math.max(4, Math.round(n)));
}

function parseDifficulty(d: string | null | undefined): Difficulty {
  return DIFFICULTIES.includes(d as Difficulty) ? (d as Difficulty) : "medium";
}

/** Reads `false` while server-rendering and `true` once hydrated; never changes after. */
const neverChanges = () => () => {};
const onClient = () => true;
const onServer = () => false;

function dailySeed(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `daily-${d.getFullYear()}-${mm}-${dd}`;
}

export default function AmoebaeGame({ className }: { className?: string }) {
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [values, setValues] = useState<number[]>([]);
  const [notes, setNotes] = useState<number[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [noteMode, setNoteMode] = useState(false);
  const [busy, setBusy] = useState(true);
  const [won, setWon] = useState(false);
  const [size, setSize] = useState(6);
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [copied, setCopied] = useState(false);
  const historyRef = useRef<{ v: number[]; no: number[] }[]>([]);
  const [historyLen, setHistoryLen] = useState(0);
  /**
   * Nothing below the header is server-rendered. The puzzle only exists once
   * the client has generated it, so the server had nothing real to say about
   * the game anyway — but it did emit the controls, and a `<select>` carries a
   * `selected` option. Firefox restores form values on back/forward *before*
   * React hydrates, so returning to a game that had been switched to, say,
   * 9×9 left the DOM disagreeing with the server's 6×6 and React reported a
   * hydration mismatch. Rendering the controls only after mount means there is
   * no form state in the served HTML for the browser to restore over.
   */
  const mounted = useSyncExternalStore(neverChanges, onClient, onServer);

  const startGame = useCallback((n: number, diff: Difficulty, seed: string) => {
    setBusy(true);
    setWon(false);
    // let the "growing amoebae…" state paint before the synchronous work
    setTimeout(() => {
      const p = generatePuzzle(n, diff, seed);
      setPuzzle(p);
      setValues(p.givens.slice());
      setNotes(new Array(n * n).fill(0));
      setSelected(null);
      historyRef.current = [];
      setHistoryLen(0);
      setBusy(false);
    }, 30);
  }, []);

  // initial load: URL params > saved game > fresh puzzle
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlSeed = params.get("seed");
    if (urlSeed) {
      const n = clampSize(parseInt(params.get("n") ?? "6", 10) || 6);
      const diff = parseDifficulty(params.get("d"));
      setSize(n);
      setDifficulty(diff);
      startGame(n, diff, urlSeed);
      return;
    }
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const save = JSON.parse(raw) as SaveV1;
        if (
          save?.puzzle?.n &&
          Array.isArray(save.values) &&
          save.values.length === save.puzzle.n * save.puzzle.n
        ) {
          setPuzzle(save.puzzle);
          setValues(save.values);
          setNotes(
            Array.isArray(save.notes) && save.notes.length === save.values.length
              ? save.notes
              : new Array(save.values.length).fill(0),
          );
          setWon(!!save.won);
          setSize(save.puzzle.n);
          setDifficulty(parseDifficulty(save.puzzle.difficulty));
          setBusy(false);
          return;
        }
      }
    } catch {
      // corrupted save — start fresh
    }
    startGame(6, "medium", randomSeedString());
  }, [startGame]);

  // persist
  useEffect(() => {
    if (!puzzle || busy) return;
    try {
      const save: SaveV1 = { puzzle, values, notes, won };
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch {
      // storage full/unavailable — playing without saves is fine
    }
  }, [puzzle, values, notes, won, busy]);

  const conflicts = useMemo(() => {
    const bad = new Set<number>();
    if (!puzzle) return bad;
    const { n, regions } = puzzle;
    const units: number[][] = [];
    for (let r = 0; r < n; r++) units.push(Array.from({ length: n }, (_, c) => r * n + c));
    for (let c = 0; c < n; c++) units.push(Array.from({ length: n }, (_, r) => r * n + c));
    const regCells: number[][] = Array.from({ length: n }, () => []);
    for (let i = 0; i < n * n; i++) regCells[regions[i]].push(i);
    units.push(...regCells);
    for (const unit of units) {
      const byDigit = new Map<number, number[]>();
      for (const i of unit) {
        const d = values[i];
        if (d === 0) continue;
        const list = byDigit.get(d);
        if (list) list.push(i);
        else byDigit.set(d, [i]);
      }
      for (const cells of byDigit.values()) {
        if (cells.length > 1) for (const i of cells) bad.add(i);
      }
    }
    return bad;
  }, [puzzle, values]);

  // win detection
  useEffect(() => {
    if (!puzzle || won || busy) return;
    if (values.every((v) => v !== 0) && conflicts.size === 0) {
      setWon(true);
      setSelected(null);
    }
  }, [values, conflicts, puzzle, won, busy]);

  const pushHistory = useCallback(() => {
    historyRef.current.push({ v: values, no: notes });
    if (historyRef.current.length > 300) historyRef.current.shift();
    setHistoryLen(historyRef.current.length);
  }, [values, notes]);

  const undo = useCallback(() => {
    const last = historyRef.current.pop();
    if (!last) return;
    setValues(last.v);
    setNotes(last.no);
    setWon(false);
    setHistoryLen(historyRef.current.length);
  }, []);

  const applyDigit = useCallback(
    (cell: number, digit: number) => {
      if (!puzzle || won || puzzle.givens[cell] !== 0) return;
      pushHistory();
      if (noteMode) {
        setValues((v) => {
          if (v[cell] === 0) return v;
          const nv = v.slice();
          nv[cell] = 0;
          return nv;
        });
        setNotes((no) => {
          const nn = no.slice();
          nn[cell] ^= 1 << (digit - 1);
          return nn;
        });
      } else {
        const { n, regions } = puzzle;
        setValues((v) => {
          const nv = v.slice();
          nv[cell] = v[cell] === digit ? 0 : digit;
          return nv;
        });
        // placing a digit wipes that cell's notes and prunes the digit from
        // notes in the same row/column/region
        setNotes((no) => {
          const nn = no.slice();
          nn[cell] = 0;
          const bit = 1 << (digit - 1);
          const r = Math.floor(cell / n);
          const c = cell % n;
          for (let i = 0; i < n * n; i++) {
            if (i === cell) continue;
            if (
              Math.floor(i / n) === r ||
              i % n === c ||
              regions[i] === regions[cell]
            ) {
              nn[i] &= ~bit;
            }
          }
          return nn;
        });
      }
    },
    [puzzle, won, noteMode, pushHistory],
  );

  const eraseCell = useCallback(
    (cell: number) => {
      if (!puzzle || won || puzzle.givens[cell] !== 0) return;
      if (values[cell] === 0 && notes[cell] === 0) return;
      pushHistory();
      setValues((v) => {
        const nv = v.slice();
        nv[cell] = 0;
        return nv;
      });
      setNotes((no) => {
        const nn = no.slice();
        nn[cell] = 0;
        return nn;
      });
    },
    [puzzle, won, values, notes, pushHistory],
  );

  const resetBoard = useCallback(() => {
    if (!puzzle) return;
    pushHistory();
    setValues(puzzle.givens.slice());
    setNotes(new Array(puzzle.n * puzzle.n).fill(0));
    setWon(false);
  }, [puzzle, pushHistory]);

  // keyboard input
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!puzzle) return;
      const n = puzzle.n;
      if (e.key >= "1" && e.key <= "9") {
        const d = parseInt(e.key, 10);
        if (d <= n && selected !== null) {
          applyDigit(selected, d);
          e.preventDefault();
        }
        return;
      }
      switch (e.key) {
        case "Backspace":
        case "Delete":
        case "0":
          if (selected !== null) {
            eraseCell(selected);
            e.preventDefault();
          }
          break;
        case "ArrowUp":
        case "ArrowDown":
        case "ArrowLeft":
        case "ArrowRight": {
          e.preventDefault();
          const cur = selected ?? 0;
          const r = Math.floor(cur / n);
          const c = cur % n;
          const nr =
            e.key === "ArrowUp" ? Math.max(0, r - 1) : e.key === "ArrowDown" ? Math.min(n - 1, r + 1) : r;
          const nc =
            e.key === "ArrowLeft" ? Math.max(0, c - 1) : e.key === "ArrowRight" ? Math.min(n - 1, c + 1) : c;
          setSelected(selected === null ? 0 : nr * n + nc);
          break;
        }
        case "n":
        case "N":
          setNoteMode((m) => !m);
          break;
        case "z":
        case "Z":
          if (e.ctrlKey || e.metaKey) {
            undo();
            e.preventDefault();
          }
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [puzzle, selected, applyDigit, eraseCell, undo]);

  const shareLink = useCallback(() => {
    if (!puzzle) return;
    const url = `${window.location.origin}/amoebae?n=${puzzle.n}&d=${puzzle.difficulty}&seed=${encodeURIComponent(puzzle.seed)}`;
    navigator.clipboard?.writeText(url).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      },
      () => {},
    );
  }, [puzzle]);

  const digitCounts = useMemo(() => {
    const counts = new Array(10).fill(0);
    for (const v of values) counts[v]++;
    return counts;
  }, [values]);

  const selectedDigit = selected !== null ? values[selected] : 0;
  const n = puzzle?.n ?? size;
  const noteCols = Math.ceil(Math.sqrt(n));

  return (
    // `--n` lives on the root, not the board, because the number pad sizes its
    // columns from it too.
    <main
      className={className ? `${styles.root} ${className}` : styles.root}
      style={{ "--n": n } as CSSProperties}
    >
      <header className={styles.header}>
        <a className={styles.home} href="/">
          ← bentsa.eu
        </a>
        <h1 className={styles.title}>Amoebae</h1>
        <p className={styles.tagline}>Each row, column and region must contain distinct digits</p>
      </header>

      {/* see `mounted` above — the controls are client-only on purpose */}
      <div className={styles.controls}>
        {mounted ? (
          <>
            <label className={styles.control}>
              size
              <select
                className={styles.select}
                autoComplete="off"
                value={size}
                onChange={(e) => setSize(parseInt(e.target.value, 10))}
              >
                {SIZES.map((s) => (
                  <option key={s} value={s}>
                    {s}×{s}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.control}>
              difficulty
              <select
                className={styles.select}
                autoComplete="off"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as Difficulty)}
              >
                {DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
            <button
              className={styles.btn}
              onClick={() => startGame(size, difficulty, randomSeedString())}
              disabled={busy}
            >
              New puzzle
            </button>
            <button
              className={styles.btnAlt}
              onClick={() => startGame(size, difficulty, dailySeed())}
              disabled={busy}
              title="Same puzzle for everyone today (per size and difficulty)"
            >
              Daily
            </button>
          </>
        ) : null}
      </div>

      {mounted && puzzle && !busy ? (
        <>
          <div className={styles.meta}>
            <span>
              seed <code className={styles.seed}>{puzzle.seed}</code>
            </span>
            <span>
              {puzzle.clues}/{puzzle.n * puzzle.n} clues · needs{" "}
              <strong>{GRADE_LABEL[puzzle.grade]}</strong>
            </span>
            <button className={styles.linkBtn} onClick={shareLink}>
              {copied ? "copied!" : "copy link"}
            </button>
          </div>

          <div className={styles.boardWrap}>
            <div className={styles.board} aria-label={`Amoebae board, ${n} by ${n}`}>
              {values.map((val, i) => {
                const r = Math.floor(i / n);
                const c = i % n;
                const region = puzzle.regions[i];
                const given = puzzle.givens[i] !== 0;
                const up = r > 0 ? puzzle.regions[i - n] : -1;
                const left = c > 0 ? puzzle.regions[i - 1] : -1;
                const cellClasses = [
                  styles.cell,
                  given ? styles.given : "",
                  selected === i ? styles.selected : "",
                  conflicts.has(i) ? styles.conflict : "",
                  val !== 0 && val === selectedDigit && selected !== i ? styles.sameDigit : "",
                ]
                  .filter(Boolean)
                  .join(" ");
                return (
                  <button
                    key={i}
                    className={cellClasses}
                    style={{
                      background: REGION_COLORS[region % REGION_COLORS.length],
                      borderTop:
                        r === 0
                          ? "none"
                          : up !== region
                            ? "3px solid var(--ink)"
                            : "1px solid rgba(7, 26, 46, 0.25)",
                      borderLeft:
                        c === 0
                          ? "none"
                          : left !== region
                            ? "3px solid var(--ink)"
                            : "1px solid rgba(7, 26, 46, 0.25)",
                    }}
                    onClick={() => setSelected(i)}
                    aria-label={`row ${r + 1} column ${c + 1}${val ? `, ${val}` : ", empty"}${given ? ", given" : ""}`}
                  >
                    {val !== 0 ? (
                      val
                    ) : notes[i] !== 0 ? (
                      <span
                        className={styles.notes}
                        style={{ "--note-cols": noteCols } as CSSProperties}
                      >
                        {Array.from({ length: n }, (_, d) =>
                          notes[i] & (1 << d) ? (
                            <i key={d}>{d + 1}</i>
                          ) : (
                            <i key={d} />
                          ),
                        )}
                      </span>
                    ) : null}
                  </button>
                );
              })}

              {won && (
                <div className={styles.winOverlay}>
                  <div className={styles.winCard}>
                    <span className={styles.winBig}>Solved!</span>
                    <span className={styles.winSmall}>
                      {puzzle.n}×{puzzle.n} · {puzzle.difficulty} · {puzzle.clues} clues
                    </span>
                    <button
                      className={styles.btn}
                      onClick={() => startGame(size, difficulty, randomSeedString())}
                    >
                      Next puzzle
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className={styles.padWrap}>
            <div className={styles.pad}>
              {Array.from({ length: n }, (_, d) => d + 1).map((d) => (
                <button
                  key={d}
                  className={`${styles.padBtn} ${digitCounts[d] >= n ? styles.padDone : ""}`}
                  onClick={() => selected !== null && applyDigit(selected, d)}
                >
                  {d}
                </button>
              ))}
            </div>
            <div className={styles.tools}>
              <button
                className={`${styles.toolBtn} ${noteMode ? styles.toolActive : ""}`}
                onClick={() => setNoteMode((m) => !m)}
                aria-pressed={noteMode}
                title="Pencil notes (N)"
              >
                ✎ notes
              </button>
              <button
                className={styles.toolBtn}
                onClick={() => selected !== null && eraseCell(selected)}
                title="Erase (Backspace)"
              >
                ⌫ erase
              </button>
              <button
                className={styles.toolBtn}
                onClick={undo}
                disabled={historyLen === 0}
                title="Undo (Ctrl+Z)"
              >
                ↩ undo
              </button>
              <button className={styles.toolBtn} onClick={resetBoard}>
                ⟲ reset
              </button>
            </div>
          </div>
        </>
      ) : (
        <div className={styles.loading}>growing amoebae…</div>
      )}

      <footer className={styles.footer}>
        every puzzle has a unique solution ·{" "}
        <a href="https://github.com/bntsa/Amoebae" target="_blank" rel="noreferrer">
          original desktop version
        </a>
      </footer>
    </main>
  );
}
