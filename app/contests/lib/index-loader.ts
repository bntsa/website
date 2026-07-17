import type { MathNetIndex, ProblemMeta } from "./types";
import { PROBLEM_TYPES } from "./types";

export interface LoadedIndex {
  revision: string;
  builtAt: string;
  problems: ProblemMeta[];
  byId: Map<string, ProblemMeta>;
}

let cache: Promise<LoadedIndex> | null = null;

// Loads and decodes the committed problem index once per session.
export function loadIndex(): Promise<LoadedIndex> {
  if (!cache) {
    cache = fetchIndex().catch((err) => {
      cache = null; // allow retry after a failed load
      throw err;
    });
  }
  return cache;
}

async function fetchIndex(): Promise<LoadedIndex> {
  const res = await fetch("/contests/index.json");
  if (!res.ok) {
    throw new Error(
      res.status === 404
        ? "The problem pool index is missing — run scripts/build-mathnet-index.ts."
        : `Failed to load the problem pool index (HTTP ${res.status}).`,
    );
  }
  const raw = (await res.json()) as MathNetIndex;
  if (raw.v !== 1 || !Array.isArray(raw.problems)) {
    throw new Error("The problem pool index has an unexpected format.");
  }

  const problems: ProblemMeta[] = raw.problems.map((p) => ({
    id: p[0],
    rowIdx: p[1],
    competition: raw.competitions[p[2]],
    country: raw.countries[p[3]],
    topics: p[4].map((t) => raw.topics[t]),
    type: PROBLEM_TYPES[p[5]],
    hasAnswer: p[6] === 1,
    imageCount: p[7],
    year: p[8],
  }));

  return {
    revision: raw.revision,
    builtAt: raw.builtAt,
    problems,
    byId: new Map(problems.map((p) => [p.id, p])),
  };
}
