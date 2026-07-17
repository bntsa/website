import { hashSeed, mulberry32, shuffle } from "./rng";
import type { FilterState, ProblemMeta } from "./types";

export const EMPTY_FILTERS: FilterState = {
  countries: [],
  competitions: [],
  topics: [],
  types: [],
  requireAnswer: false,
};

// A meta topic matches a selected topic if the selection is the exact 2-level
// string, or a level-1 prefix ("Geometry" matches "Geometry > Circles").
function topicMatches(metaTopic: string, selected: string): boolean {
  if (selected.includes(" > ")) return metaTopic === selected;
  return metaTopic === selected || metaTopic.startsWith(selected + " > ");
}

export function matchesFilters(m: ProblemMeta, f: FilterState): boolean {
  if (f.countries.length > 0 && !f.countries.includes(m.country)) return false;
  if (f.competitions.length > 0 && !f.competitions.includes(m.competition)) return false;
  if (f.types.length > 0 && !f.types.includes(m.type)) return false;
  if (f.requireAnswer && !m.hasAnswer) return false;
  if (
    f.topics.length > 0 &&
    !m.topics.some((t) => f.topics.some((sel) => topicMatches(t, sel)))
  ) {
    return false;
  }
  return true;
}

// Facet groups AND-combine; selections within a group OR-combine.
export function filterPool(metas: ProblemMeta[], f: FilterState): ProblemMeta[] {
  return metas.filter((m) => matchesFilters(m, f));
}

export interface SampledPaper {
  ids: string[];
  clamped: boolean; // pool was smaller than the requested size
}

// Same index + same filters + same seed + same n => same paper.
export function samplePaper(pool: ProblemMeta[], n: number, seedStr: string): SampledPaper {
  if (pool.length === 0) throw new Error("No problems match the current filters.");
  const n2 = Math.min(n, pool.length);
  const rand = mulberry32(hashSeed(seedStr));
  const picked = shuffle([...pool], rand).slice(0, n2);
  return { ids: picked.map((p) => p.id), clamped: n2 < n };
}
