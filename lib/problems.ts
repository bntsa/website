import raw from "@/data/problems.json";
import transcripts from "@/data/transcripts.json";

export type ProblemImage = { src: string; width: number; height: number };

/**
 * Hand-written LaTeX transcriptions, keyed by slug. Kept in their own file
 * because `problems.json` is regenerated from the PDF by scripts/render.py and
 * would otherwise clobber them.
 */
type Transcript = { statement?: string; solution?: string; proposer?: string };
const TRANSCRIPTS = transcripts as Record<string, Transcript>;

export type Problem = {
  /** Slug of the competition this problem was set at. */
  competition: string;
  slug: string;
  year: number;
  day: number;
  number: number;
  /** The letter the paper prints, where it differs from the position (ICPC 2022 ran P–Z). */
  label?: string;
  /** The problem's name, where the competition titles them (every ICPC problem). */
  title?: string;
  points: number | null;
  proposer: string | null;
  statement_text: string;
  solution_text: string;
  /** False when the source PDF's font carries no usable text layer (2014). */
  text_ok: boolean;
  statement_image?: ProblemImage;
  solution_image?: ProblemImage;
  /** Present once the problem has been transcribed; rendered instead of the crop. */
  statement_latex?: string;
  solution_latex?: string;
};

export const PROBLEMS: Problem[] = (raw as Problem[]).map((p) => {
  const t = TRANSCRIPTS[p.slug];
  if (!t) return p;
  return {
    ...p,
    statement_latex: t.statement,
    solution_latex: t.solution,
    // Escape hatch for the handful of names the PDF's own encoding mangles.
    proposer: t.proposer ?? p.proposer,
  };
});

/** One edition's problems, keyed "<competition>:<year>" – years are not unique. */
const byEdition = new Map<string, Problem[]>();
const editionKey = (competition: string, year: number) => `${competition}:${year}`;

for (const p of PROBLEMS) {
  const key = editionKey(p.competition, p.year);
  const list = byEdition.get(key) ?? [];
  list.push(p);
  byEdition.set(key, list);
}
for (const list of byEdition.values()) {
  list.sort((a, b) => a.day - b.day || a.number - b.number);
}

/** Editions of one competition that have problems on file, newest first. */
export function yearsFor(competition: string): number[] {
  return [
    ...new Set(
      PROBLEMS.filter((p) => p.competition === competition).map((p) => p.year),
    ),
  ].sort((a, b) => b - a);
}

export function problemsFor(competition: string, year: number): Problem[] {
  return byEdition.get(editionKey(competition, year)) ?? [];
}

export function getProblem(slug: string): Problem | undefined {
  return PROBLEMS.find((p) => p.slug === slug);
}

export function neighbours(p: Problem) {
  const list = problemsFor(p.competition, p.year);
  const i = list.findIndex((x) => x.slug === p.slug);
  return { prev: list[i - 1], next: list[i + 1] };
}

// Enough of the common notation to keep a preview line readable once the
// mark-up is stripped; everything else just becomes a space.
const SYMBOLS: [RegExp, string][] = [
  [/\\mathbb\{([A-Z])\}/g, "$1"],
  [/\\(?:mathcal|mathbf|mathrm|mathsf|operatorname|text)\{([^}]*)\}/g, "$1"],
  [/\\times\b/g, "×"],
  [/\\cdot\b/g, "·"],
  [/\\l(?:e|eq|eqslant)\b/g, "≤"],
  [/\\g(?:e|eq|eqslant)\b/g, "≥"],
  [/\\neq?\b/g, "≠"],
  [/\\in\b/g, "∈"],
  [/\\subset(?:eq)?\b/g, "⊆"],
  [/\\infty\b/g, "∞"],
  [/\\sum\b/g, "∑"],
  [/\\prod\b/g, "∏"],
  [/\\int\b/g, "∫"],
  [/\\(?:ldots|cdots|dots)\b/g, "…"],
  [/\\(?:alpha|beta|gamma|delta|varepsilon|epsilon|zeta|eta|theta|lambda|mu|nu|xi|pi|rho|sigma|tau|phi|varphi|chi|psi|omega)\b/g, ""],
];

/** Reduce a LaTeX transcript to readable prose for previews and search. */
function flatten(latex: string): string {
  let out = latex
    .replace(/```[\s\S]*?```/g, " ") // drop fenced sample I/O (ICPC)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ") // drop figure images (ICPC)
    .replace(/^#{1,6}\s+.*$/gm, " ") // drop "### Input" headings (ICPC)
    .replace(/\$\$[\s\S]*?\$\$/g, " "); // drop display maths
  for (const [re, to] of SYMBOLS) out = out.replace(re, to);
  return out
    .replace(/\\[a-zA-Z]+\s*/g, " ") // remaining control sequences
    .replace(/[$*_{}\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Rough one-line preview used in listings; empty when there is no text layer. */
export function preview(p: Problem, max = 180): string {
  const source = p.statement_latex
    ? flatten(p.statement_latex)
    : p.text_ok
      ? p.statement_text
      : "";
  const body = source
    .replace(/^\s*(Problem\s*\d+\.?|\d+\.)\s*(\(\d+\s*points?\))?/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return body.length > max ? body.slice(0, max).replace(/\s\S*$/, "") + "…" : body;
}

/** Search corpus: lower-cased statement text, built once per process. */
export type SearchRow = {
  competition: string;
  slug: string;
  year: number;
  day: number;
  number: number;
  label?: string;
  title?: string;
  points: number | null;
  preview: string;
  haystack: string;
};

export const SEARCH_ROWS: SearchRow[] = PROBLEMS.map((p) => ({
  competition: p.competition,
  slug: p.slug,
  year: p.year,
  day: p.day,
  number: p.number,
  label: p.label,
  title: p.title,
  points: p.points,
  preview: preview(p, 220),
  haystack: (
    (p.title ? `${p.title} ` : "") +
    (p.statement_latex
      ? `${flatten(p.statement_latex)} ${p.statement_latex}`
      : p.text_ok
        ? p.statement_text
        : "")
  ).toLowerCase(),
}));
