// localStorage persistence for contest attempts.
//
// Layout:
//   "contests-v1"              -> StoreMetaV1 (small, read by every screen)
//   "contests-v1:attempt:<id>" -> Attempt
//
// The -v1 key suffix and the v:1 fields bump only on breaking shape changes;
// additive nullable fields (like the future grading fields) do not. A future
// v2 migrates inside loadMeta() by rewriting all contests-v1* keys.

import type { Attempt, AttemptProblem, AttemptSummary, StoreMetaV1 } from "./types";

const META_KEY = "contests-v1";
const attemptKey = (id: string) => `contests-v1:attempt:${id}`;

const MAX_ATTEMPTS = 100;
const MAX_TOTAL_BYTES = 3_500_000;

const hasStorage = () => typeof window !== "undefined" && !!window.localStorage;

function emptyMeta(): StoreMetaV1 {
  return { v: 1, activeAttemptId: null, attempts: [] };
}

// ---------------------------------------------------------------------------
// Subscription layer: screens read the store with useSyncExternalStore, so
// every write here re-renders them automatically. Snapshots are cached until
// the next write, giving the referential stability uSES requires.
// ---------------------------------------------------------------------------

const listeners = new Set<() => void>();
let metaSnapshot: StoreMetaV1 | null = null;
const attemptSnapshots = new Map<string, Attempt | null>();

function emit(): void {
  metaSnapshot = null;
  attemptSnapshots.clear();
  for (const l of listeners) l();
}

export function subscribeStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getMetaSnapshot(): StoreMetaV1 {
  if (metaSnapshot === null) metaSnapshot = loadMeta();
  return metaSnapshot;
}

const SERVER_META: StoreMetaV1 = { v: 1, activeAttemptId: null, attempts: [] };

export function getServerMetaSnapshot(): StoreMetaV1 {
  return SERVER_META;
}

export function getAttemptSnapshot(id: string): Attempt | null {
  if (!attemptSnapshots.has(id)) attemptSnapshots.set(id, loadAttempt(id));
  return attemptSnapshots.get(id)!;
}

export function getServerAttemptSnapshot(): null {
  return null;
}

export function loadMeta(): StoreMetaV1 {
  if (!hasStorage()) return emptyMeta();
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return emptyMeta();
    const meta = JSON.parse(raw) as StoreMetaV1;
    if (meta?.v !== 1 || !Array.isArray(meta.attempts)) return emptyMeta();
    return meta;
  } catch {
    return emptyMeta();
  }
}

function isQuotaError(err: unknown): boolean {
  return (
    err instanceof DOMException &&
    (err.name === "QuotaExceededError" || err.name === "NS_ERROR_DOM_QUOTA_REACHED")
  );
}

function saveMeta(meta: StoreMetaV1): boolean {
  if (!hasStorage()) return false;
  try {
    localStorage.setItem(META_KEY, JSON.stringify(meta));
    return true;
  } catch {
    return false;
  }
}

export function loadAttempt(id: string): Attempt | null {
  if (!hasStorage()) return null;
  try {
    const raw = localStorage.getItem(attemptKey(id));
    if (!raw) return null;
    const attempt = JSON.parse(raw) as Attempt;
    return attempt?.v === 1 ? attempt : null;
  } catch {
    return null;
  }
}

function summarize(a: Attempt, sizeBytes: number): AttemptSummary {
  return {
    id: a.id,
    createdAt: a.createdAt,
    finishedAt: a.finishedAt,
    status: a.status,
    nProblems: a.problems.length,
    durationMin: a.durationMin,
    competitions: [...new Set(a.problems.map((p) => p.competition))].slice(0, 3),
    sizeBytes,
  };
}

// Oldest finished attempts go first when over the caps; the active attempt is
// never pruned.
function prune(meta: StoreMetaV1, byteCap: number): void {
  const overCaps = () => {
    const total = meta.attempts.reduce((s, x) => s + x.sizeBytes, 0);
    return meta.attempts.length > MAX_ATTEMPTS || total > byteCap;
  };
  while (overCaps()) {
    const victim = [...meta.attempts]
      .reverse() // attempts[] is newest first, so reversed = oldest first
      .find((x) => x.status === "finished" && x.id !== meta.activeAttemptId);
    if (!victim) return;
    try {
      localStorage.removeItem(attemptKey(victim.id));
    } catch {
      // ignore
    }
    meta.attempts = meta.attempts.filter((x) => x.id !== victim.id);
  }
}

// Returns false when the write failed even after pruning (storage full or
// unavailable) — the caller keeps working from memory and shows a warning.
export function saveAttempt(a: Attempt): boolean {
  if (!hasStorage()) return false;
  const json = JSON.stringify(a);
  const meta = loadMeta();

  const upsert = () => {
    const summary = summarize(a, json.length);
    const rest = meta.attempts.filter((x) => x.id !== a.id);
    meta.attempts = [summary, ...rest].sort((x, y) => y.createdAt - x.createdAt);
  };

  try {
    try {
      localStorage.setItem(attemptKey(a.id), json);
    } catch (err) {
      if (!isQuotaError(err)) return false;
      prune(meta, Math.floor(MAX_TOTAL_BYTES / 2));
      saveMeta(meta);
      try {
        localStorage.setItem(attemptKey(a.id), json);
      } catch {
        return false;
      }
    }
    upsert();
    prune(meta, MAX_TOTAL_BYTES);
    return saveMeta(meta);
  } finally {
    emit();
  }
}

export function deleteAttempt(id: string): void {
  if (!hasStorage()) return;
  try {
    localStorage.removeItem(attemptKey(id));
  } catch {
    // ignore
  }
  const meta = loadMeta();
  meta.attempts = meta.attempts.filter((x) => x.id !== id);
  if (meta.activeAttemptId === id) meta.activeAttemptId = null;
  saveMeta(meta);
  emit();
}

export function setActiveAttempt(id: string | null): void {
  const meta = loadMeta();
  meta.activeAttemptId = id;
  saveMeta(meta);
  emit();
}

// Finalize an active attempt whose time expired while the page was closed
// (finishedAt lands exactly on endsAt). Every contests screen calls this on
// mount so no screen ever sees a ghost "active" attempt.
export function reconcile(): void {
  const meta = loadMeta();
  if (!meta.activeAttemptId) return;
  const attempt = loadAttempt(meta.activeAttemptId);
  if (!attempt) {
    meta.activeAttemptId = null;
    saveMeta(meta);
    return;
  }
  if (attempt.status === "active" && Date.now() >= attempt.endsAt) {
    attempt.status = "finished";
    attempt.finishedAt = attempt.endsAt;
    saveAttempt(attempt);
    setActiveAttempt(null);
  }
}

// The single write path for per-problem student state — notes/flags today,
// grades/answers when grading lands. `saved: false` means storage is full or
// unavailable and the change only lives in memory.
export function patchAttemptProblem(
  attemptId: string,
  problemIndex: number,
  patch: Partial<AttemptProblem>,
): { attempt: Attempt; saved: boolean } | null {
  const attempt = loadAttempt(attemptId);
  if (!attempt || !attempt.problems[problemIndex]) return null;
  attempt.problems[problemIndex] = { ...attempt.problems[problemIndex], ...patch };
  const saved = saveAttempt(attempt);
  return { attempt, saved };
}

