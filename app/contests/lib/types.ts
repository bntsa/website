// Shared types for the contest simulator: the committed MathNet index format,
// runtime problem views, contest configuration, and the localStorage attempt
// records. Imported by both the app and scripts/build-mathnet-index.ts.

export const PROBLEM_TYPES = [
  "proof and answer",
  "proof only",
  "final answer only",
  "MCQ",
] as const;
export type ProblemType = (typeof PROBLEM_TYPES)[number];

// ---------------------------------------------------------------------------
// Committed index (public/contests/index.json), columnar for size.
// String tables are sorted so rebuilds produce stable git diffs.
// ---------------------------------------------------------------------------

export type IndexProblemRow = [
  id: string, // 4-char MathNet id
  rowIdx: number, // offset in the train split at build time
  competitionIdx: number, // -> MathNetIndex.competitions
  countryIdx: number, // -> MathNetIndex.countries
  topicIdxs: number[], // -> MathNetIndex.topics (deduped 2-level strings)
  typeCode: 0 | 1 | 2 | 3, // index into PROBLEM_TYPES
  hasAnswer: 0 | 1,
  imageCount: number,
  year: number | null,
];

export interface MathNetIndex {
  v: 1;
  builtAt: string; // ISO timestamp
  revision: string; // HF x-revision at build time
  totalRows: number; // split size at build time
  competitions: string[]; // year-stripped display names
  countries: string[];
  topics: string[]; // "Level1 > Level2"
  problems: IndexProblemRow[]; // sorted by rowIdx
}

// Tiny sibling file (public/contests/index-meta.json) so server components can
// show build info without pulling the ~1MB index into the bundle.
export interface MathNetIndexMeta {
  v: 1;
  builtAt: string;
  revision: string;
  problemCount: number;
}

// ---------------------------------------------------------------------------
// Decoded runtime views
// ---------------------------------------------------------------------------

export interface ProblemMeta {
  id: string;
  rowIdx: number;
  competition: string;
  country: string;
  topics: string[];
  type: ProblemType;
  hasAnswer: boolean;
  imageCount: number;
  year: number | null;
}

export interface ProblemImage {
  src: string; // signed, expiring HF CDN url — session-only, NEVER persisted
  width: number;
  height: number;
}

// Full row fetched from HF at contest start (kept in memory for the session).
export interface ProblemContent {
  id: string;
  rowIdx: number;
  problemMarkdown: string;
  solutionsMarkdown: string[];
  finalAnswer: string | null;
  images: ProblemImage[];
}

// ---------------------------------------------------------------------------
// Contest configuration
// ---------------------------------------------------------------------------

// Empty array = facet passes everything.
export interface FilterState {
  countries: string[];
  competitions: string[];
  topics: string[]; // "Geometry" = level-1 prefix match; "A > B" = exact
  types: ProblemType[];
  requireAnswer: boolean;
}

export interface ContestConfig {
  problemIds: string[]; // the ordered paper
  durationMin: number;
  seed: string | null; // null for shared explicit-id papers
}

// ---------------------------------------------------------------------------
// Attempt records (localStorage)
// ---------------------------------------------------------------------------

export interface AutoCheckResult {
  verdict: "match" | "mismatch" | "unknown";
  checkedAt: number;
}

export interface AttemptProblem {
  // durable meta
  id: string;
  rowIdx: number;
  competition: string;
  country: string;
  year: number | null;
  type: ProblemType;
  imageCount: number;
  // durable snapshot (text only — images are re-fetched by rowIdx on demand)
  problemMarkdown: string;
  solutionsMarkdown: string[];
  finalAnswer: string | null;
  // student state
  notes: string;
  flagged: boolean;
  // grading extension points — always null in v1
  grade: number | null; // future self-grade 0-7
  studentAnswer: string | null; // future explicit answer input
  autoCheck: AutoCheckResult | null; // future auto-compare vs finalAnswer
}

export interface Attempt {
  v: 1;
  id: string; // crypto.randomUUID()
  createdAt: number; // epoch ms
  startedAt: number;
  endsAt: number; // startedAt + durationMin*60_000 — single clock source
  finishedAt: number | null; // = endsAt when auto-finished
  durationMin: number;
  seed: string | null;
  status: "active" | "finished";
  indexRevision: string; // revision of the index the paper was built from
  problems: AttemptProblem[];
}

// ---------------------------------------------------------------------------
// localStorage layout:
//   "contests-v1"              -> StoreMetaV1 (small, read by every screen)
//   "contests-v1:attempt:<id>" -> Attempt
// The -v1 suffix and v:1 fields bump only on breaking shape changes; additive
// nullable fields (like grade) do not.
// ---------------------------------------------------------------------------

export interface AttemptSummary {
  id: string;
  createdAt: number;
  finishedAt: number | null;
  status: Attempt["status"];
  nProblems: number;
  durationMin: number;
  competitions: string[]; // up to 3, for the history list
  sizeBytes: number; // stringified attempt size, for size-aware pruning
}

export interface StoreMetaV1 {
  v: 1;
  activeAttemptId: string | null;
  attempts: AttemptSummary[]; // newest first
}
