import type { Attempt } from "./types";

// "1:23:45" above an hour, "23:45" below.
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
}

// "4 h 30 min" / "90 min" for duration labels.
export function formatDuration(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

export function formatDate(epochMs: number): string {
  return new Date(epochMs).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// A paper is pinned by explicit problem ids, so share links survive
// index rebuilds: /contests?p=<id1>,<id2>,...&t=<minutes>
export function buildShareLink(attempt: Pick<Attempt, "problems" | "durationMin">): string {
  const ids = attempt.problems.map((p) => p.id).join(",");
  return `/contests?p=${encodeURIComponent(ids)}&t=${attempt.durationMin}`;
}

export interface SharedPaper {
  problemIds: string[];
  durationMin: number | null;
}

export function parseShareParams(search: string): SharedPaper | null {
  const params = new URLSearchParams(search);
  const p = params.get("p");
  if (!p) return null;
  const ids = p
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^[a-z0-9]{1,8}$/i.test(s));
  if (ids.length === 0) return null;
  const t = Number(params.get("t"));
  return {
    problemIds: [...new Set(ids)],
    durationMin: Number.isFinite(t) && t >= 1 && t <= 24 * 60 ? Math.round(t) : null,
  };
}

// remark-math only parses $/$$ delimiters; MathNet markdown sometimes uses
// LaTeX-style \( \) and \[ \].
export function normalizeTexDelimiters(md: string): string {
  return md
    .replace(/\\\[/g, "\n$$\n")
    .replace(/\\\]/g, "\n$$\n")
    .replace(/\\\(/g, "$")
    .replace(/\\\)/g, "$");
}
