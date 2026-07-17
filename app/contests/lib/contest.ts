import type { Attempt, ProblemContent, ProblemMeta } from "./types";

export function buildAttempt(args: {
  metas: ProblemMeta[];
  contents: ProblemContent[];
  durationMin: number;
  seed: string | null;
  indexRevision: string;
}): Attempt {
  const { metas, contents, durationMin, seed, indexRevision } = args;
  const byId = new Map(contents.map((c) => [c.id, c]));
  const now = Date.now();
  return {
    v: 1,
    id: crypto.randomUUID(),
    createdAt: now,
    startedAt: now,
    endsAt: now + durationMin * 60_000,
    finishedAt: null,
    durationMin,
    seed,
    status: "active",
    indexRevision,
    problems: metas.map((m) => {
      const c = byId.get(m.id)!;
      return {
        id: m.id,
        rowIdx: m.rowIdx,
        competition: m.competition,
        country: m.country,
        year: m.year,
        type: m.type,
        imageCount: m.imageCount,
        problemMarkdown: c.problemMarkdown,
        solutionsMarkdown: c.solutionsMarkdown,
        finalAnswer: c.finalAnswer,
        notes: "",
        flagged: false,
        grade: null,
        studentAnswer: null,
        autoCheck: null,
      };
    }),
  };
}

// Auto-finish passes endsAt exactly; finishing early passes Date.now().
export function finishAttempt(a: Attempt, at: number): Attempt {
  return {
    ...a,
    status: "finished",
    finishedAt: Math.min(at, a.endsAt),
  };
}

export function remainingMs(a: Attempt, now = Date.now()): number {
  return Math.max(0, a.endsAt - now);
}

// Pre-wired for grading: null until at least one problem has a grade, so the
// history score cell stays empty in v1 and lights up once grading exists.
export function attemptScore(a: Attempt): { got: number; max: number } | null {
  const graded = a.problems.filter((p) => p.grade !== null);
  if (graded.length === 0) return null;
  return {
    got: graded.reduce((s, p) => s + (p.grade ?? 0), 0),
    max: a.problems.length * 7,
  };
}
