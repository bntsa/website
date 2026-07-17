"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import CountdownTimer from "../components/CountdownTimer";
import MathMarkdown from "../components/MathMarkdown";
import ProblemTabs from "../components/ProblemTabs";
import { finishAttempt } from "../lib/contest";
import { formatClock } from "../lib/format";
import { fetchImages, getSessionImages } from "../lib/hf";
import {
  getAttemptSnapshot,
  getMetaSnapshot,
  getServerAttemptSnapshot,
  getServerMetaSnapshot,
  loadAttempt,
  loadMeta,
  patchAttemptProblem,
  reconcile,
  saveAttempt,
  setActiveAttempt,
  subscribeStore,
} from "../lib/store";
import type { ProblemImage } from "../lib/types";
import shared from "../contests.module.css";
import styles from "./run.module.css";

// Absolute-time clock: immune to interval throttling, resyncs instantly when
// the tab regains visibility/focus, fires onExpired exactly once. The first
// tick runs in a microtask (before paint), so `null` never actually renders.
function useContestClock(endsAt: number | null, onExpired: () => void): number | null {
  const [remaining, setRemaining] = useState<number | null>(null);
  const expiredRef = useRef(false);
  const onExpiredRef = useRef(onExpired);

  useEffect(() => {
    onExpiredRef.current = onExpired;
  });

  useEffect(() => {
    if (endsAt === null) return;
    expiredRef.current = false;
    const tick = () => {
      const r = Math.max(0, endsAt - Date.now());
      setRemaining(r);
      if (r <= 0 && !expiredRef.current) {
        expiredRef.current = true;
        onExpiredRef.current();
      }
    };
    queueMicrotask(tick);
    const iv = setInterval(tick, 500);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(iv);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, [endsAt]);

  return remaining;
}

export default function ContestRunner() {
  const router = useRouter();
  const [currentIdx, setCurrentIdx] = useState(0);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [saveWarning, setSaveWarning] = useState(false);
  const [imgVersion, setImgVersion] = useState(0);
  const [failedRows, setFailedRows] = useState<ReadonlySet<number>>(new Set());
  const imageFetchesInFlight = useRef(new Set<number>());

  // The store is the source of truth; every write emits and re-renders us.
  const meta = useSyncExternalStore(subscribeStore, getMetaSnapshot, getServerMetaSnapshot);
  const attempt = useSyncExternalStore(
    subscribeStore,
    () => (meta.activeAttemptId ? getAttemptSnapshot(meta.activeAttemptId) : null),
    getServerAttemptSnapshot,
  );

  // Redirect away when there is nothing to run: no active attempt at all, or
  // one that expired while the page was closed (reconcile finalizes it).
  useEffect(() => {
    const active = loadMeta().activeAttemptId;
    if (!active) {
      router.replace("/contests");
      return;
    }
    reconcile();
    if (!loadMeta().activeAttemptId) {
      router.replace(`/contests/review/${active}`);
    }
  }, [router]);

  // ---- debounced notes persistence (uncontrolled textarea, keyed remount) ----
  const pendingNotes = useRef<{ attemptId: string; idx: number; notes: string } | null>(null);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flushNotes = useCallback(() => {
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
      debounceTimer.current = null;
    }
    const pending = pendingNotes.current;
    if (!pending) return;
    pendingNotes.current = null;
    const res = patchAttemptProblem(pending.attemptId, pending.idx, { notes: pending.notes });
    if (!res?.saved) setSaveWarning(true);
  }, []);

  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden") flushNotes();
    };
    window.addEventListener("pagehide", flushNotes);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.removeEventListener("pagehide", flushNotes);
      document.removeEventListener("visibilitychange", onHidden);
      flushNotes();
    };
  }, [flushNotes]);

  const onNotesChange = (attemptId: string, idx: number, notes: string) => {
    pendingNotes.current = { attemptId, idx, notes };
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(flushNotes, 400);
  };

  const selectProblem = useCallback(
    (idx: number) => {
      flushNotes();
      setCurrentIdx(idx);
    },
    [flushNotes],
  );

  // ---- finishing ----
  const doFinish = useCallback(
    (at: number) => {
      flushNotes();
      const activeId = loadMeta().activeAttemptId;
      if (!activeId) return;
      const latest = loadAttempt(activeId);
      if (latest && latest.status !== "finished") {
        saveAttempt(finishAttempt(latest, at));
      }
      setActiveAttempt(null);
      router.replace(`/contests/review/${activeId}`);
    },
    [flushNotes, router],
  );

  const remaining = useContestClock(
    attempt?.endsAt ?? null,
    () => attempt && doFinish(attempt.endsAt),
  );

  const problem = attempt?.problems[currentIdx];

  // ---- lazy figure loading for the current problem ----
  useEffect(() => {
    if (!attempt) return;
    const p = attempt.problems[currentIdx];
    if (
      !p ||
      p.imageCount === 0 ||
      getSessionImages(p.rowIdx) ||
      failedRows.has(p.rowIdx) ||
      imageFetchesInFlight.current.has(p.rowIdx)
    ) {
      return;
    }
    imageFetchesInFlight.current.add(p.rowIdx);
    fetchImages(p.rowIdx, p.id).then((imgs) => {
      imageFetchesInFlight.current.delete(p.rowIdx);
      if (imgs === null) setFailedRows((prev) => new Set(prev).add(p.rowIdx));
      setImgVersion((v) => v + 1);
    });
  }, [attempt, currentIdx, failedRows]);

  // ---- keyboard navigation (when not typing) ----
  useEffect(() => {
    const count = attempt?.problems.length ?? 0;
    if (count === 0) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "TEXTAREA" || tag === "INPUT") return;
      if (e.key === "ArrowRight") selectProblem(Math.min(currentIdx + 1, count - 1));
      else if (e.key === "ArrowLeft") selectProblem(Math.max(currentIdx - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [attempt, currentIdx, selectProblem]);

  const images: ProblemImage[] | null = useMemo(() => {
    void imgVersion;
    if (!problem) return null;
    if (problem.imageCount === 0) return [];
    return getSessionImages(problem.rowIdx) ?? (failedRows.has(problem.rowIdx) ? [] : null);
  }, [problem, imgVersion, failedRows]);

  if (!attempt || !problem) {
    return <div className={styles.loading}>Loading contest…</div>;
  }

  return (
    <div>
      <div className={styles.header}>
        <CountdownTimer remainingMs={remaining ?? 0} />
        <ProblemTabs
          count={attempt.problems.length}
          current={currentIdx}
          flagged={attempt.problems.map((p) => p.flagged)}
          onSelect={selectProblem}
        />
        <span className={styles.spacer} />
        {saveWarning && (
          <span className={styles.savePill}>saving disabled — storage full</span>
        )}
        <button
          type="button"
          className={shared.btnDanger}
          onClick={() => setConfirmFinish(true)}
        >
          Finish
        </button>
      </div>

      <div className={styles.metaRow}>
        <h1 className={styles.problemTitle}>Problem {currentIdx + 1}</h1>
        <span className={shared.badge}>
          {problem.competition}
          {problem.year !== null && ` ${problem.year}`}
        </span>
        <span className={shared.badge}>{problem.country}</span>
        <span className={shared.badgeAccent}>{problem.type}</span>
        <button
          type="button"
          className={`${styles.flagBtn} ${problem.flagged ? styles.flagActive : ""}`}
          onClick={() => {
            const res = patchAttemptProblem(attempt.id, currentIdx, {
              flagged: !problem.flagged,
            });
            if (res && !res.saved) setSaveWarning(true);
          }}
        >
          {problem.flagged ? "⚑ flagged" : "⚐ flag"}
        </button>
      </div>

      <div className={styles.grid}>
        <div className={`${shared.panel} ${styles.statement}`}>
          <MathMarkdown markdown={problem.problemMarkdown} images={images} />
        </div>
        <div className={styles.notesCol}>
          <label className={styles.notesLabel} htmlFor="contest-notes">
            Your working — saved locally, shown next to the solutions afterwards
          </label>
          <textarea
            key={problem.id}
            id="contest-notes"
            className={styles.notes}
            defaultValue={problem.notes}
            onChange={(e) => onNotesChange(attempt.id, currentIdx, e.target.value)}
            placeholder="Sketch your solution, partial progress, final answer…"
            spellCheck={false}
          />
        </div>
      </div>

      {confirmFinish && (
        <div className={styles.overlay} role="dialog" aria-modal="true">
          <div className={styles.modal}>
            <h2 className={styles.modalTitle}>Finish the contest?</h2>
            <p className={styles.modalText}>
              You still have {formatClock(remaining ?? 0)} on the clock. Once you
              finish you can&apos;t resume — solutions are revealed on the next screen.
            </p>
            <div className={styles.modalActions}>
              <button
                type="button"
                className={shared.btn}
                onClick={() => setConfirmFinish(false)}
              >
                Keep going
              </button>
              <button
                type="button"
                className={shared.btnDanger}
                onClick={() => doFinish(Date.now())}
              >
                Finish now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
