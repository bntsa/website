import type {
  IndexProblemRow,
  MathNetIndex,
  MathNetIndexMeta,
} from "../../app/contests/lib/types";
import type { NormalizedRow } from "./normalize";

// Columnar encoding with sorted string tables: compact on disk and stable
// across rebuilds (good git diffs).
// Case variants of the same competition ("Final Round"/"Final round",
// all-caps vs title-case) collapse into one facet entry; the most frequent
// original spelling wins as the display form.
function canonicalizeCompetitions(rows: NormalizedRow[]): void {
  const variants = new Map<string, Map<string, number>>();
  for (const r of rows) {
    const key = r.competition.toLowerCase();
    const byForm = variants.get(key) ?? new Map<string, number>();
    byForm.set(r.competition, (byForm.get(r.competition) ?? 0) + 1);
    variants.set(key, byForm);
  }
  const canonical = new Map<string, string>();
  for (const [key, byForm] of variants) {
    const best = [...byForm.entries()].sort((a, b) => b[1] - a[1])[0][0];
    canonical.set(key, best);
  }
  for (const r of rows) {
    r.competition = canonical.get(r.competition.toLowerCase())!;
  }
}

export function encodeIndex(
  rows: NormalizedRow[],
  revision: string,
  totalRows: number,
): { index: MathNetIndex; meta: MathNetIndexMeta } {
  canonicalizeCompetitions(rows);
  const competitions = [...new Set(rows.map((r) => r.competition))].sort();
  const countries = [...new Set(rows.map((r) => r.country))].sort();
  const topics = [...new Set(rows.flatMap((r) => r.topics))].sort();

  const compIdx = new Map(competitions.map((s, i) => [s, i]));
  const countryIdx = new Map(countries.map((s, i) => [s, i]));
  const topicIdx = new Map(topics.map((s, i) => [s, i]));

  const problems: IndexProblemRow[] = [...rows]
    .sort((a, b) => a.rowIdx - b.rowIdx)
    .map((r) => [
      r.id,
      r.rowIdx,
      compIdx.get(r.competition)!,
      countryIdx.get(r.country)!,
      r.topics.map((t) => topicIdx.get(t)!),
      r.typeCode,
      r.hasAnswer,
      r.imageCount,
      r.year,
    ]);

  const builtAt = new Date().toISOString();
  return {
    index: { v: 1, builtAt, revision, totalRows, competitions, countries, topics, problems },
    meta: { v: 1, builtAt, revision, problemCount: problems.length },
  };
}

export function printStats(
  index: MathNetIndex,
  dropCounts: Record<string, number>,
  bytes: number,
  log: (msg: string) => void,
): void {
  const { problems } = index;
  log("");
  log("=== index stats ===");
  log(`kept problems:   ${problems.length} of ${index.totalRows}`);
  for (const [reason, n] of Object.entries(dropCounts)) {
    log(`dropped (${reason}): ${n}`);
  }
  log(`competitions:    ${index.competitions.length}`);
  log(`countries:       ${index.countries.length}`);
  log(`topics (2-lvl):  ${index.topics.length}`);

  const typeCounts = [0, 0, 0, 0];
  let withAnswer = 0;
  let withYear = 0;
  const imgHist = new Map<number, number>();
  for (const p of problems) {
    typeCounts[p[5]]++;
    withAnswer += p[6];
    if (p[8] !== null) withYear++;
    const bucket = Math.min(p[7], 5);
    imgHist.set(bucket, (imgHist.get(bucket) ?? 0) + 1);
  }
  log(`problem types:   proof+answer ${typeCounts[0]}, proof only ${typeCounts[1]}, ` +
    `final answer only ${typeCounts[2]}, MCQ ${typeCounts[3]}`);
  log(`with final answer: ${withAnswer}`);
  log(`with year:       ${withYear}`);
  const hist = [...imgHist.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([k, v]) => `${k === 5 ? "5+" : k} imgs: ${v}`)
    .join(", ");
  log(`image histogram: ${hist}`);
  log(`index size:      ${(bytes / 1024 / 1024).toFixed(2)} MB minified`);
  log(`revision:        ${index.revision}`);
}
