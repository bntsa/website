import raw from "@/data/results.json";

export type IndividualRow = {
  pos: string;
  first: string;
  family: string;
  university: string;
  city: string;
  scores: (number | null)[];
  day1: number | null;
  day2: number | null;
  total: number | null;
  prize: string;
};

export type Team = {
  rank: string;
  /** Display key. For the IMC this is the university; for the ICPC too. */
  name: string;
  score: string;
  members: { name: string; note: string }[];
  // Present on team-scored competitions (ICPC). The IMC's unofficial team
  // ranking leaves these unset.
  university?: string;
  /** The team's self-chosen name, e.g. "Polar Bear Transform". */
  teamName?: string;
  country?: string;
  /** Cumulative penalty minutes – the tie-breaker after problems solved. */
  penalty?: string;
  /** Medals, championship titles; blank where none. */
  prize?: string;
  medal?: "gold" | "silver" | "bronze" | "";
};

export type YearResults = {
  individual: { problems: string[]; rows: IndividualRow[] } | null;
  teams: Team[];
  /** Official files for years the organisers never published as HTML. */
  links: { label: string; href: string }[];
  sources: { individual?: string; teams?: string };
};

/** Keyed "<competition>-<year>": a year alone stopped being unique. */
const RESULTS = raw as unknown as Record<string, YearResults>;

export function resultsFor(
  competition: string,
  year: number,
): YearResults | undefined {
  return RESULTS[`${competition}-${year}`];
}

export function hasResults(competition: string, year: number): boolean {
  const r = resultsFor(competition, year);
  return !!r && (!!r.individual?.rows.length || r.links.length > 0);
}

export function hasTable(competition: string, year: number): boolean {
  return !!resultsFor(competition, year)?.individual?.rows.length;
}

/** Slug used to colour a prize badge. */
export function prizeClass(prize: string): string {
  const p = prize.toLowerCase();
  if (p.includes("grand grand")) return "prize-gg";
  if (p.includes("grand first")) return "prize-gf";
  if (p.includes("first")) return "prize-1";
  if (p.includes("second")) return "prize-2";
  if (p.includes("third")) return "prize-3";
  if (p.includes("honou") || p.includes("honor")) return "prize-hm";
  // Medal contests rank the same three bands under different names.
  if (p.includes("gold")) return "prize-gf";
  if (p.includes("silver")) return "prize-2";
  if (p.includes("bronze")) return "prize-3";
  return "";
}

/**
 * The same badge in the width a phone can spare. The full wording costs 166px
 * of a 375px screen, which is most of the room the contestant's name needs.
 * Only the ranked prizes shorten — anything unrecognised keeps its own words.
 */
export function prizeShort(prize: string): string {
  const p = prize.toLowerCase();
  if (p.includes("grand grand")) return "GGF";
  if (p.includes("grand first")) return "GF";
  if (p.includes("first")) return "1st";
  if (p.includes("second")) return "2nd";
  if (p.includes("third")) return "3rd";
  if (p.includes("honou") || p.includes("honor")) return "HM";
  if (p.includes("gold")) return "Gold";
  if (p.includes("silver")) return "Silver";
  if (p.includes("bronze")) return "Bronze";
  return prize;
}

export function topThree(competition: string, year: number): IndividualRow[] {
  return resultsFor(competition, year)?.individual?.rows.slice(0, 3) ?? [];
}

export function topTeams(competition: string, year: number, n = 3): Team[] {
  return resultsFor(competition, year)?.teams.slice(0, n) ?? [];
}

/** Whether a scoreboard exists to show at all – an individual table or teams. */
export function hasScoreboard(competition: string, year: number): boolean {
  const r = resultsFor(competition, year);
  return !!(r?.individual?.rows.length || r?.teams.length);
}
