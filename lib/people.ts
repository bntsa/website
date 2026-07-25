export type PeopleIndex = {
  generated: string;
  years: number[];
  /** Competition slug for each entry in `years` – a year alone is not unique. */
  comps: string[];
  /** Problem slugs aligned to each edition's score columns; null if they disagree. */
  slugs: (string[] | null)[];
  unis: string[];
  prizes: string[];
  /**
   * [name, uniIdx, city, yearIdx, pos, total, prizeIdx, scores, day1, day2, team?]
   * The trailing `team` is present only on ICPC rows, where it names the team
   * the member competed on and there are no per-problem marks.
   */
  rows: [
    string,
    number,
    string,
    number,
    string,
    number | null,
    number,
    (number | null)[],
    number | null,
    number | null,
    string?,
  ][];
};

export type Contestant = {
  name: string;
  university: string;
  city: string;
  competition: string;
  year: number;
  pos: string;
  total: number | null;
  prize: string;
  scores: (number | null)[];
  day1: number | null;
  day2: number | null;
  /** Slug of the problem each mark belongs to, index-aligned with `scores`. */
  problemSlugs: string[] | null;
  /** The team a member competed on, on team-scored competitions (ICPC). */
  team?: string;
};

export type Profile = {
  name: string;
  entries: Contestant[];
  universities: string[];
  editions: number;
  rankedPrizes: number;
  /** Present when the person has individually scored (IMC) entries. */
  individual?: {
    bestTotal: number;
    bestFinish: string;
    perfectProblems: number;
    problemsAttempted: number;
  };
  /** Present when the person has team-scored (ICPC) entries. */
  team?: {
    bestRank: string;
    medals: number;
  };
};

/** A team-scored entry carries no per-problem marks; that is what marks it. */
export function isTeamEntry(c: Contestant): boolean {
  return c.scores.length === 0;
}

/** One paper's worth of an entry's marks. */
export type ScoreDay = {
  /** Day as the problem slugs record it; null when the edition's are unknown. */
  day: number | null;
  /** Index into `scores` of this paper's first mark, so labels stay P1…Pn. */
  offset: number;
  scores: (number | null)[];
};

/**
 * Split an entry's marks into one group per paper. The day lives in the problem
 * slug ("imc-2015-d2-p6"), which is the only per-column day information the
 * index carries; the split is read off the slugs rather than assumed even,
 * because 2020–22 sat 4+4 where the other editions sat 5+5. Editions whose
 * slugs are unknown fall back to a single undifferentiated group.
 */
export function scoresByDay(c: Contestant): ScoreDay[] {
  const slugs = c.problemSlugs;
  if (!slugs || slugs.length !== c.scores.length) {
    return c.scores.length ? [{ day: null, offset: 0, scores: c.scores }] : [];
  }
  const groups: ScoreDay[] = [];
  slugs.forEach((slug, i) => {
    const m = /-d(\d+)-/.exec(slug);
    const day = m ? Number(m[1]) : null;
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.scores.push(c.scores[i]);
    else groups.push({ day, offset: i, scores: [c.scores[i]] });
  });
  return groups;
}

/** The official subtotal for a paper, where the results list one. */
export function dayTotal(c: Contestant, day: number | null): number | null {
  if (day === 1) return c.day1;
  if (day === 2) return c.day2;
  return null;
}

/** One competition on one year: what a contestant's row lists as an entry. */
export type Appearance = { competition: string; year: number };

/** One contestant as a search hit: their whole record folded into a single row. */
export type PersonSummary = {
  name: string;
  /** Every spelling of every institution they competed for, in entry order. */
  universities: string[];
  /** Editions entered, oldest first. */
  editions: Appearance[];
  bestTotal: number | null;
};

export type UniversitySummary = {
  name: string;
  entries: number;
  years: number[];
  best: Contestant | null;
  prizes: number;
};

/** Lower-case and strip accents so "Kos" finds "Kós" and "Lukasz" finds "Łukasz". */
export function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ł/g, "l")
    .replace(/Ł/g, "L")
    .replace(/ø/g, "o")
    .replace(/đ/g, "d")
    .replace(/ß/g, "ss")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Folded haystacks, computed once per loaded index rather than per keystroke. */
export type FoldedIndex = {
  index: PeopleIndex;
  names: string[];
  unis: string[];
};

export function foldIndex(index: PeopleIndex): FoldedIndex {
  return {
    index,
    names: index.rows.map((r) => fold(r[0])),
    unis: index.unis.map(fold),
  };
}

function toContestant(index: PeopleIndex, i: number): Contestant {
  const [name, uniIdx, city, yearIdx, pos, total, prizeIdx, scores, day1, day2, team] =
    index.rows[i];
  return {
    name,
    university: index.unis[uniIdx],
    city,
    competition: index.comps[yearIdx],
    year: index.years[yearIdx],
    pos,
    total,
    prize: index.prizes[prizeIdx],
    scores: scores ?? [],
    day1,
    day2,
    problemSlugs: index.slugs?.[yearIdx] ?? null,
    team: team || undefined,
  };
}

/** A contestant sorts above another if they scored more. */
function byScore(a: Contestant, b: Contestant) {
  return (b.total ?? -1) - (a.total ?? -1);
}

/**
 * Nearly every entrant receives something, so counting non-empty prize strings
 * would just restate the entry count. Only ranked prizes are interesting.
 */
export function isRankedPrize(prize: string): boolean {
  return /grand|first|second|third|honou?rable|gold|silver|bronze|champion/i.test(
    prize,
  );
}

/**
 * Search collapsed to one row per contestant: somebody who entered five times
 * is a single hit carrying five editions rather than five near-identical rows.
 * Identity is the folded name, the same rule `profileFor` matches on, so a hit
 * here opens exactly the profile it describes.
 */
export function searchPeople(
  fi: FoldedIndex,
  query: string,
  limit = 60,
): { hits: PersonSummary[]; total: number } {
  const q = fold(query);
  if (!q) return { hits: [], total: 0 };

  const acc = new Map<string, PersonSummary>();
  for (let i = 0; i < fi.names.length; i++) {
    if (!fi.names[i].includes(q)) continue;
    const c = toContestant(fi.index, i);
    let p = acc.get(fi.names[i]);
    if (!p) {
      p = { name: c.name, universities: [], editions: [], bestTotal: null };
      acc.set(fi.names[i], p);
    }
    if (c.university && !p.universities.includes(c.university)) {
      p.universities.push(c.university);
    }
    if (
      !p.editions.some((e) => e.competition === c.competition && e.year === c.year)
    ) {
      p.editions.push({ competition: c.competition, year: c.year });
    }
    if (c.total !== null && (p.bestTotal === null || c.total > p.bestTotal)) {
      p.bestTotal = c.total;
    }
  }

  const out = [...acc.values()];
  for (const p of out) {
    p.editions.sort(
      (a, b) => a.year - b.year || a.competition.localeCompare(b.competition),
    );
  }
  // Exact-ish matches first, then the strongest results.
  out.sort((a, b) => {
    const ea = fold(a.name) === q ? 0 : 1;
    const eb = fold(b.name) === q ? 0 : 1;
    return ea - eb || (b.bestTotal ?? -1) - (a.bestTotal ?? -1);
  });
  return { hits: out.slice(0, limit), total: out.length };
}

export function searchUniversities(
  fi: FoldedIndex,
  query: string,
  limit = 25,
): { hits: UniversitySummary[]; total: number } {
  const q = fold(query);
  if (!q) return { hits: [], total: 0 };

  const matching = new Set<number>();
  for (let u = 0; u < fi.unis.length; u++) {
    if (fi.unis[u].includes(q)) matching.add(u);
  }
  if (!matching.size) return { hits: [], total: 0 };

  const acc = new Map<number, UniversitySummary>();
  for (let i = 0; i < fi.index.rows.length; i++) {
    const uniIdx = fi.index.rows[i][1];
    if (!matching.has(uniIdx)) continue;
    const c = toContestant(fi.index, i);
    let s = acc.get(uniIdx);
    if (!s) {
      s = { name: c.university, entries: 0, years: [], best: null, prizes: 0 };
      acc.set(uniIdx, s);
    }
    s.entries++;
    if (!s.years.includes(c.year)) s.years.push(c.year);
    if (isRankedPrize(c.prize)) s.prizes++;
    if (!s.best || byScore(c, s.best) < 0) s.best = c;
  }

  const out = [...acc.values()];
  for (const s of out) s.years.sort((a, b) => a - b);
  out.sort((a, b) => {
    const ea = fold(a.name) === q ? 0 : 1;
    const eb = fold(b.name) === q ? 0 : 1;
    return ea - eb || b.entries - a.entries;
  });
  return { hits: out.slice(0, limit), total: out.length };
}

/**
 * One contestant's whole record, newest year first.
 *
 * Identity is the name as printed. No contestant name occurs twice within a
 * single edition, so entries cannot collide inside a year; across years two
 * different people sharing a name would merge, which is why the university is
 * always shown per row.
 */
export function profileFor(fi: FoldedIndex, name: string): Profile | null {
  const target = fold(name);
  const entries: Contestant[] = [];
  for (let i = 0; i < fi.names.length; i++) {
    if (fi.names[i] === target) entries.push(toContestant(fi.index, i));
  }
  if (!entries.length) return null;
  entries.sort((a, b) => b.year - a.year);

  const individualEntries = entries.filter((e) => !isTeamEntry(e));
  const teamEntries = entries.filter(isTeamEntry);

  let individual: Profile["individual"];
  if (individualEntries.length) {
    const best = [...individualEntries].sort(byScore)[0];
    let perfectProblems = 0;
    let problemsAttempted = 0;
    for (const e of individualEntries) {
      for (const s of e.scores) {
        if (s === null) continue;
        problemsAttempted++;
        if (s === 10) perfectProblems++;
      }
    }
    individual = {
      bestTotal: best.total ?? 0,
      bestFinish: best.pos || "–",
      perfectProblems,
      problemsAttempted,
    };
  }

  let team: Profile["team"];
  if (teamEntries.length) {
    // Ranks are strings ("1", "27-30"); the leading number orders them.
    const rankNum = (e: Contestant) => parseInt(e.pos, 10) || Infinity;
    const bestRank = [...teamEntries].sort((a, b) => rankNum(a) - rankNum(b))[0].pos;
    const medals = teamEntries.filter((e) => /gold|silver|bronze/i.test(e.prize)).length;
    team = { bestRank: bestRank || "–", medals };
  }

  return {
    name: entries[0].name,
    entries,
    universities: [...new Set(entries.map((e) => e.university).filter(Boolean))],
    editions: entries.length,
    rankedPrizes: entries.filter((e) => isRankedPrize(e.prize)).length,
    individual,
    team,
  };
}

/** Every contestant who competed for one university, newest year first. */
export function rosterFor(fi: FoldedIndex, university: string): Contestant[] {
  const target = fold(university);
  return collect(fi, (u) => u === target);
}

/**
 * Every contestant at any university matching the query. The organisers spell
 * institutions inconsistently between years -- "University of Cambridge",
 * "Cambridge University", "Univeristy of Cambridge" -- so this unions the
 * spellings the query hits rather than pretending a canonical name exists.
 */
export function rosterForQuery(fi: FoldedIndex, query: string): Contestant[] {
  const q = fold(query);
  if (!q) return [];
  return collect(fi, (u) => u.includes(q));
}

function collect(fi: FoldedIndex, match: (folded: string) => boolean) {
  const keep = new Set<number>();
  for (let u = 0; u < fi.unis.length; u++) if (match(fi.unis[u])) keep.add(u);
  const out: Contestant[] = [];
  for (let i = 0; i < fi.index.rows.length; i++) {
    if (keep.has(fi.index.rows[i][1])) out.push(toContestant(fi.index, i));
  }
  out.sort((a, b) => b.year - a.year || byScore(a, b));
  return out;
}
