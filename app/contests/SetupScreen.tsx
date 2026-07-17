"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import FacetMultiSelect, { type FacetOption } from "./components/FacetMultiSelect";
import TopicPicker, { type TopicCounts } from "./components/TopicPicker";
import { buildAttempt } from "./lib/contest";
import { formatDate, formatDuration, parseShareParams } from "./lib/format";
import { fetchContestProblems, StaleIndexError } from "./lib/hf";
import { loadIndex, type LoadedIndex } from "./lib/index-loader";
import { randomSeedString } from "./lib/rng";
import { EMPTY_FILTERS, filterPool, samplePaper } from "./lib/sampling";
import {
  getAttemptSnapshot,
  getMetaSnapshot,
  getServerAttemptSnapshot,
  getServerMetaSnapshot,
  reconcile,
  saveAttempt,
  setActiveAttempt,
  subscribeStore,
} from "./lib/store";
import { PROBLEM_TYPES, type FilterState, type ProblemMeta, type ProblemType } from "./lib/types";
import shared from "./contests.module.css";
import styles from "./setup.module.css";

const TYPE_LABELS: Record<ProblemType, string> = {
  "proof and answer": "Proof + answer",
  "proof only": "Proof only",
  "final answer only": "Final answer",
  MCQ: "Multiple choice",
};

const DURATION_PRESETS = [60, 90, 180, 270, 300];
const PROBLEM_COUNTS = [1, 2, 3, 4, 5, 6, 7, 8];

function countBy(pool: ProblemMeta[], key: (m: ProblemMeta) => string): FacetOption[] {
  const counts = new Map<string, number>();
  for (const m of pool) {
    const k = key(m);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts.entries()].map(([value, count]) => ({ value, count }));
}

export default function SetupScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // finalize any attempt that expired while no contests page was open
  useEffect(() => {
    reconcile();
  }, []);

  const meta = useSyncExternalStore(subscribeStore, getMetaSnapshot, getServerMetaSnapshot);
  const activeAttempt = useSyncExternalStore(
    subscribeStore,
    () => (meta.activeAttemptId ? getAttemptSnapshot(meta.activeAttemptId) : null),
    getServerAttemptSnapshot,
  );
  const resume =
    activeAttempt && activeAttempt.status === "active"
      ? { id: activeAttempt.id, endsAt: activeAttempt.endsAt }
      : null;

  const sharedPaper = useMemo(
    () => parseShareParams(searchParams.toString()),
    [searchParams],
  );

  const [loaded, setLoaded] = useState<LoadedIndex | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [nProblems, setNProblems] = useState(3);
  const [durationMin, setDurationMin] = useState(90);
  const [customDuration, setCustomDuration] = useState(false);
  const [seed, setSeed] = useState("");
  const [starting, setStarting] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [startError, setStartError] = useState<string | null>(null);

  useEffect(() => {
    loadIndex().then(setLoaded, (err) => setLoadError(String(err?.message ?? err)));
  }, []);

  const pool = useMemo(
    () => (loaded ? filterPool(loaded.problems, filters) : []),
    [loaded, filters],
  );

  // Facet counts reflect the pool filtered by every OTHER facet group.
  const countryOptions = useMemo(
    () =>
      loaded
        ? countBy(filterPool(loaded.problems, { ...filters, countries: [] }), (m) => m.country)
        : [],
    [loaded, filters],
  );
  const competitionOptions = useMemo(
    () =>
      loaded
        ? countBy(
            filterPool(loaded.problems, { ...filters, competitions: [] }),
            (m) => m.competition,
          )
        : [],
    [loaded, filters],
  );
  const typeCounts = useMemo(() => {
    if (!loaded) return new Map<ProblemType, number>();
    const sub = filterPool(loaded.problems, { ...filters, types: [] });
    const counts = new Map<ProblemType, number>();
    for (const m of sub) counts.set(m.type, (counts.get(m.type) ?? 0) + 1);
    return counts;
  }, [loaded, filters]);
  const topicData = useMemo(() => {
    const counts: TopicCounts = { byTopic: new Map(), byLevel1: new Map() };
    const all = new Set<string>();
    if (loaded) {
      const sub = filterPool(loaded.problems, { ...filters, topics: [] });
      for (const m of sub) {
        const level1s = new Set<string>();
        for (const t of m.topics) {
          counts.byTopic.set(t, (counts.byTopic.get(t) ?? 0) + 1);
          level1s.add(t.split(" > ")[0]);
        }
        for (const l1 of level1s) {
          counts.byLevel1.set(l1, (counts.byLevel1.get(l1) ?? 0) + 1);
        }
      }
      for (const p of loaded.problems) for (const t of p.topics) all.add(t);
    }
    return { counts, topics: [...all] };
  }, [loaded, filters]);

  async function start() {
    if (!loaded || starting) return;
    setStartError(null);
    setStarting(true);
    setProgress(null);
    try {
      let ids: string[];
      let duration: number;
      let usedSeed: string | null;
      if (sharedPaper) {
        ids = sharedPaper.problemIds;
        duration = sharedPaper.durationMin ?? durationMin;
        usedSeed = null;
      } else {
        const s = seed.trim() || randomSeedString();
        ids = samplePaper(pool, nProblems, s).ids;
        duration = durationMin;
        usedSeed = s;
      }

      const metas: ProblemMeta[] = [];
      const missing: string[] = [];
      for (const id of ids) {
        const m = loaded.byId.get(id);
        if (m) metas.push(m);
        else missing.push(id);
      }
      if (metas.length === 0 || missing.length > 0) {
        throw new Error(
          `Problem${missing.length === 1 ? "" : "s"} ${missing.join(", ")} ` +
            "not found in the current pool — the link may predate a pool rebuild.",
        );
      }

      setProgress({ done: 0, total: metas.length });
      const contents = await fetchContestProblems(metas, (done, total) =>
        setProgress({ done, total }),
      );

      const attempt = buildAttempt({
        metas,
        contents,
        durationMin: duration,
        seed: usedSeed,
        indexRevision: loaded.revision,
      });
      if (!saveAttempt(attempt)) {
        throw new Error(
          "Couldn't save the contest to browser storage (storage may be full). " +
            "Delete some old attempts from History and try again.",
        );
      }
      setActiveAttempt(attempt.id);
      router.push("/contests/run");
    } catch (err) {
      setStartError(
        err instanceof StaleIndexError
          ? err.message
          : `Couldn't start the contest: ${err instanceof Error ? err.message : String(err)}`,
      );
      setStarting(false);
      setProgress(null);
    }
  }

  if (loadError) {
    return (
      <div>
        <h1 className={shared.sectionTitle}>New contest</h1>
        <div className={shared.noticeError}>{loadError}</div>
      </div>
    );
  }
  if (!loaded) {
    return (
      <div>
        <h1 className={shared.sectionTitle}>New contest</h1>
        <div className={styles.loading}>Loading the problem pool…</div>
      </div>
    );
  }

  const clamped = !sharedPaper && pool.length > 0 && pool.length < nProblems;
  const canStart = !starting && !resume && (sharedPaper !== null || pool.length > 0);

  return (
    <div>
      <h1 className={shared.sectionTitle}>New contest</h1>
      <p className={shared.sectionSub}>
        Pick a problem pool, a paper size and a time limit — then race the clock.
        Solutions are revealed when the contest ends.
      </p>

      {resume && (
        <div className={`${shared.notice} ${styles.banner}`}>
          <span className={styles.bannerText}>
            A contest is already in progress — it ends {formatDate(resume.endsAt)}.
            Finish it before starting a new one.
          </span>
          <Link href="/contests/run" className={shared.btnPrimary}>
            Resume contest
          </Link>
        </div>
      )}

      {sharedPaper && (
        <div className={`${shared.notice} ${styles.banner}`}>
          <span className={styles.bannerText}>
            Shared paper: <strong>{sharedPaper.problemIds.length} problems</strong>
            {sharedPaper.durationMin !== null && (
              <> · {formatDuration(sharedPaper.durationMin)}</>
            )}
            . Starting it gives you the exact same paper as the person who shared it.
          </span>
          <button
            type="button"
            className={shared.btn}
            onClick={() => router.replace("/contests")}
          >
            Build my own instead
          </button>
        </div>
      )}

      <div className={styles.grid}>
        {!sharedPaper && (
          <section className={styles.filters}>
            <FacetMultiSelect
              label="Country / source"
              options={countryOptions}
              selected={filters.countries}
              onChange={(countries) => setFilters((f) => ({ ...f, countries }))}
            />
            <FacetMultiSelect
              label="Competition"
              options={competitionOptions}
              selected={filters.competitions}
              onChange={(competitions) => setFilters((f) => ({ ...f, competitions }))}
            />
            <TopicPicker
              topics={topicData.topics}
              counts={topicData.counts}
              selected={filters.topics}
              onChange={(topics) => setFilters((f) => ({ ...f, topics }))}
            />
            <div className={styles.typeRow}>
              {PROBLEM_TYPES.map((t) => (
                <label key={t} className={styles.typeOption}>
                  <input
                    type="checkbox"
                    checked={filters.types.includes(t)}
                    onChange={() =>
                      setFilters((f) => ({
                        ...f,
                        types: f.types.includes(t)
                          ? f.types.filter((x) => x !== t)
                          : [...f.types, t],
                      }))
                    }
                  />
                  {TYPE_LABELS[t]}{" "}
                  <span className={styles.typeCount}>{typeCounts.get(t) ?? 0}</span>
                </label>
              ))}
            </div>
            <label className={styles.typeOption}>
              <input
                type="checkbox"
                checked={filters.requireAnswer}
                onChange={() =>
                  setFilters((f) => ({ ...f, requireAnswer: !f.requireAnswer }))
                }
              />
              Only problems with a checkable final answer
            </label>
          </section>
        )}

        <section className={`${shared.panel} ${styles.paper}`}>
          <h2 className={styles.panelTitle}>Paper</h2>

          {!sharedPaper && (
            <div>
              <div className={styles.fieldLabel}>Problems</div>
              <div className={styles.segmented}>
                {PROBLEM_COUNTS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`${styles.segBtn} ${n === nProblems ? styles.segActive : ""}`}
                    onClick={() => setNProblems(n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className={styles.fieldLabel}>Time limit</div>
            <div className={styles.segmented}>
              {DURATION_PRESETS.map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`${styles.segBtn} ${
                    !customDuration && d === durationMin ? styles.segActive : ""
                  }`}
                  onClick={() => {
                    setDurationMin(d);
                    setCustomDuration(false);
                  }}
                >
                  {formatDuration(d)}
                </button>
              ))}
              <button
                type="button"
                className={`${styles.segBtn} ${customDuration ? styles.segActive : ""}`}
                onClick={() => setCustomDuration(true)}
              >
                custom
              </button>
            </div>
            {customDuration && (
              <div className={styles.customDuration} style={{ marginTop: "0.5rem" }}>
                <input
                  type="number"
                  className={styles.numberInput}
                  min={5}
                  max={1440}
                  value={durationMin}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v)) {
                      setDurationMin(Math.max(5, Math.min(1440, Math.round(v))));
                    }
                  }}
                />
                minutes
              </div>
            )}
          </div>

          {!sharedPaper && (
            <div>
              <div className={styles.fieldLabel}>
                Seed — the same seed and filters reproduce the same paper
              </div>
              <div className={styles.seedRow}>
                <input
                  className={styles.seedInput}
                  value={seed}
                  onChange={(e) => setSeed(e.target.value)}
                  placeholder="random"
                  spellCheck={false}
                />
                <button
                  type="button"
                  className={styles.reroll}
                  title="New random seed"
                  onClick={() => setSeed(randomSeedString())}
                >
                  🎲
                </button>
              </div>
            </div>
          )}

          <div className={styles.startBlock}>
            {!sharedPaper && (
              <div className={styles.poolCount}>
                <strong>{pool.length.toLocaleString()}</strong> problems match
              </div>
            )}
            {clamped && (
              <div className={shared.notice}>
                Only {pool.length} problem{pool.length === 1 ? "" : "s"} match the
                filters — the paper will have {pool.length}.
              </div>
            )}
            {startError && <div className={shared.noticeError}>{startError}</div>}
            <button
              type="button"
              className={`${shared.btnPrimary} ${styles.startBtn}`}
              disabled={!canStart}
              onClick={start}
            >
              {starting
                ? progress
                  ? `Fetching problems ${progress.done}/${progress.total}…`
                  : "Preparing…"
                : "Start contest"}
            </button>
            {resume && (
              <div className={styles.progress}>
                Starting is disabled while a contest is in progress.
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
