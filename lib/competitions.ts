export type Edition = {
  year: number;
  /** Edition number. The IMC has run every year since 1994. */
  edition: number;
  city: string;
  country: string;
  /** Span of the whole competition week, where the source states it. */
  dates?: string;
  /** Date each paper was sat, where the source states it. Index 0 = day 1. */
  papers?: [string | null, string | null];
  /**
   * Official problem set for editions the archive links rather than holds – the
   * ICPC finals before 1991 are scans of the printed papers, too rough to
   * transcribe faithfully.
   */
  paperUrl?: string;
};

/**
 * The minimum a client component needs to name a competition, link to it, and
 * decide whether it ranks individuals or teams. Passed as a prop rather than
 * imported, so the editions list below never reaches the browser bundle.
 */
export type CompetitionLabel = {
  slug: string;
  shortName: string;
  scoring: Format["scoring"];
};

/**
 * How a competition is run, where that changes what a page may print. Kept to
 * the three things the archive actually branches on rather than modelling the
 * rules: an ICPC paper has lettered problems and one sitting, and its standings
 * rank teams, so "Day 2, Problem 5, 10 points" is nonsense there.
 */
export type Format = {
  /** Who the standings rank. */
  scoring: "individual" | "team";
  /** How a problem is named on the paper: "Problem 3" or "Problem C". */
  numbering: "number" | "letter";
  /** Papers per edition. With one, the day is never worth printing. */
  papers: number;
};

export type Competition = {
  slug: string;
  name: string;
  shortName: string;
  blurb: string;
  audience: string;
  homepage: string;
  format: Format;
  editions: Edition[];
};

// Host cities and dates come from the title block of each year's official
// problems-and-solutions paper, filled in from imc-math.org.uk where the paper
// omits them. Fields are left out rather than guessed.
const IMC_EDITIONS: Omit<Edition, "edition">[] = [
  { year: 1994, city: "Plovdiv", country: "Bulgaria", papers: ["29 July", "30 July"] },
  { year: 1995, city: "Plovdiv", country: "Bulgaria" },
  { year: 1996, city: "Plovdiv", country: "Bulgaria", papers: ["2 August", "3 August"] },
  {
    year: 1997, city: "Plovdiv", country: "Bulgaria",
    dates: "30 July – 4 August", papers: ["1 August", "2 August"],
  },
  { year: 1998, city: "Blagoevgrad", country: "Bulgaria", dates: "29 July – 3 August" },
  { year: 1999, city: "Keszthely", country: "Hungary" },
  { year: 2000, city: "London", country: "United Kingdom", dates: "26 – 31 July" },
  { year: 2001, city: "Prague", country: "Czech Republic", dates: "19 – 25 July" },
  { year: 2002, city: "Warsaw", country: "Poland", dates: "19 – 25 July" },
  { year: 2003, city: "Cluj-Napoca", country: "Romania", dates: "July" },
  { year: 2004, city: "Skopje", country: "Macedonia", dates: "23 – 29 July" },
  { year: 2005, city: "Blagoevgrad", country: "Bulgaria", dates: "22 – 28 July" },
  { year: 2006, city: "Odessa", country: "Ukraine", dates: "20 – 26 July" },
  { year: 2007, city: "Blagoevgrad", country: "Bulgaria", papers: ["5 August", "6 August"] },
  { year: 2008, city: "Blagoevgrad", country: "Bulgaria", papers: ["27 July", "28 July"] },
  { year: 2009, city: "Budapest", country: "Hungary", dates: "25 – 30 July" },
  { year: 2010, city: "Blagoevgrad", country: "Bulgaria", papers: ["26 July", "27 July"] },
  { year: 2011, city: "Blagoevgrad", country: "Bulgaria", papers: ["30 July", "31 July"] },
  { year: 2012, city: "Blagoevgrad", country: "Bulgaria", papers: ["28 July", "29 July"] },
  { year: 2013, city: "Blagoevgrad", country: "Bulgaria", papers: [null, "9 August"] },
  { year: 2014, city: "Blagoevgrad", country: "Bulgaria", papers: ["31 July", "1 August"] },
  { year: 2015, city: "Blagoevgrad", country: "Bulgaria", papers: ["29 July", "30 July"] },
  { year: 2016, city: "Blagoevgrad", country: "Bulgaria", papers: ["27 July", "28 July"] },
  { year: 2017, city: "Blagoevgrad", country: "Bulgaria", papers: ["2 August", "3 August"] },
  { year: 2018, city: "Blagoevgrad", country: "Bulgaria", papers: ["24 July", "25 July"] },
  { year: 2019, city: "Blagoevgrad", country: "Bulgaria", papers: ["30 July", "31 July"] },
  { year: 2020, city: "Online", country: "", papers: ["26 July", "27 July"] },
  { year: 2021, city: "Online", country: "", papers: ["3 August", "4 August"] },
  { year: 2022, city: "Blagoevgrad", country: "Bulgaria", papers: ["3 August", "4 August"] },
  { year: 2023, city: "Blagoevgrad", country: "Bulgaria", papers: ["2 August", "3 August"] },
  { year: 2024, city: "Blagoevgrad", country: "Bulgaria", papers: ["7 August", "8 August"] },
  { year: 2025, city: "Blagoevgrad", country: "Bulgaria", papers: ["30 July", "31 July"] },
  { year: 2026, city: "Blagoevgrad", country: "Bulgaria", papers: ["29 July", "30 July"] },
];

// Host cities from the World Finals table on Wikipedia's ICPC article, checked
// against the ICPC's own fact sheet for the most recent edition (the 2025 finals
// are the 49th, hosted by ADA University in Baku). The finals are numbered from
// the first in 1977, so the ordinal is the year less 1976. Several were held
// later than the season they belong to – the 2020 and 2021 finals ran in 2021
// and 2022, and the 2022 and 2023 finals ran back to back in Luxor in 2024 –
// and the year here is the season, which is how the organisers label them.
const ICPC_EDITIONS: Omit<Edition, "edition">[] = [
  { year: 1977, city: "Atlanta", country: "United States" },
  { year: 1978, city: "Detroit", country: "United States", paperUrl: "https://icpc.global/worldfinals/problems/1978-ICPC-World-Finals/1978.pdf" },
  { year: 1979, city: "Dayton", country: "United States", paperUrl: "https://icpc.global/worldfinals/problems/1979-ICPC-World-Finals/1979.pdf" },
  { year: 1980, city: "Kansas City", country: "United States", paperUrl: "https://icpc.global/worldfinals/problems/1980-ICPC-World-Finals/1980.pdf" },
  { year: 1981, city: "St. Louis", country: "United States", paperUrl: "https://icpc.global/worldfinals/problems/1981-ICPC-World-Finals/1981.pdf" },
  { year: 1982, city: "Indianapolis", country: "United States", paperUrl: "https://icpc.global/worldfinals/problems/1982-ICPC-World-Finals/1982.pdf" },
  { year: 1983, city: "Melbourne", country: "United States", paperUrl: "https://icpc.global/worldfinals/problems/1983-ICPC-World-Finals/1983.pdf" },
  { year: 1984, city: "Philadelphia", country: "United States", paperUrl: "https://icpc.global/worldfinals/problems/1984-ICPC-World-Finals/1984.pdf" },
  { year: 1985, city: "New Orleans", country: "United States", paperUrl: "https://icpc.global/worldfinals/problems/1985-ICPC-World-Finals/1985.pdf" },
  { year: 1986, city: "Cincinnati", country: "United States", paperUrl: "https://icpc.global/worldfinals/problems/1986-ICPC-World-Finals/1986.pdf" },
  { year: 1987, city: "St. Louis", country: "United States", paperUrl: "https://icpc.global/worldfinals/problems/1987-ICPC-World-Finals/1987.pdf" },
  { year: 1988, city: "Atlanta", country: "United States", paperUrl: "https://icpc.global/worldfinals/problems/1988-ICPC-World-Finals/1988.pdf" },
  { year: 1989, city: "Louisville", country: "United States", paperUrl: "https://icpc.global/worldfinals/problems/1989-ICPC-World-Finals/1989.pdf" },
  { year: 1990, city: "Washington, D.C.", country: "United States", paperUrl: "https://icpc.global/worldfinals/problems/1990-ICPC-World-Finals/1990WorldFinalProblemSet.pdf" },
  { year: 1991, city: "San Antonio", country: "United States" },
  { year: 1992, city: "Kansas City", country: "United States" },
  { year: 1993, city: "Indianapolis", country: "United States" },
  { year: 1994, city: "Phoenix", country: "United States" },
  { year: 1995, city: "Nashville", country: "United States" },
  { year: 1996, city: "Philadelphia", country: "United States" },
  { year: 1997, city: "San Jose", country: "United States" },
  { year: 1998, city: "Atlanta", country: "United States" },
  { year: 1999, city: "Eindhoven", country: "Netherlands" },
  { year: 2000, city: "Orlando", country: "United States" },
  { year: 2001, city: "Vancouver", country: "Canada" },
  { year: 2002, city: "Honolulu", country: "United States" },
  { year: 2003, city: "Beverly Hills", country: "United States" },
  { year: 2004, city: "Prague", country: "Czech Republic" },
  { year: 2005, city: "Shanghai", country: "China" },
  { year: 2006, city: "San Antonio", country: "United States" },
  { year: 2007, city: "Urayasu", country: "Japan" },
  { year: 2008, city: "Banff", country: "Canada" },
  { year: 2009, city: "Stockholm", country: "Sweden" },
  { year: 2010, city: "Harbin", country: "China" },
  { year: 2011, city: "Orlando", country: "United States" },
  { year: 2012, city: "Warsaw", country: "Poland" },
  { year: 2013, city: "Saint Petersburg", country: "Russia" },
  { year: 2014, city: "Yekaterinburg", country: "Russia" },
  { year: 2015, city: "Marrakesh", country: "Morocco" },
  { year: 2016, city: "Phuket", country: "Thailand" },
  { year: 2017, city: "Rapid City", country: "United States" },
  { year: 2018, city: "Beijing", country: "China" },
  { year: 2019, city: "Porto", country: "Portugal" },
  { year: 2020, city: "Moscow", country: "Russia" },
  { year: 2021, city: "Dhaka", country: "Bangladesh" },
  { year: 2022, city: "Luxor", country: "Egypt" },
  { year: 2023, city: "Luxor", country: "Egypt" },
  { year: 2024, city: "Astana", country: "Kazakhstan" },
  { year: 2025, city: "Baku", country: "Azerbaijan" },
];

export const COMPETITIONS: Competition[] = [
  {
    slug: "imc",
    name: "International Mathematics Competition for University Students",
    shortName: "IMC",
    blurb:
      "The largest international mathematics competition for university students. " +
      "Two papers on consecutive days, sat individually; universities enter teams " +
      "of up to eight students. Problems range across analysis, linear algebra, " +
      "combinatorics, group theory and number theory at first- and second-year " +
      "university level.",
    audience: "University students · individual contest with unofficial team scoring",
    homepage: "https://www.imc-math.org.uk/",
    format: { scoring: "individual", numbering: "number", papers: 2 },
    editions: IMC_EDITIONS.map((e) => ({ ...e, edition: e.year - 1993 })),
  },
  {
    slug: "icpc",
    name: "ICPC World Finals",
    shortName: "ICPC",
    blurb:
      "The world championship of the International Collegiate Programming " +
      "Contest. Teams of three students share one computer and face eight or " +
      "more problems in five hours; the team solving the most problems in the " +
      "fewest attempts and the least cumulative time wins. Universities reach " +
      "the finals through regional competition. Problems are lettered rather " +
      "than numbered, and each asks for a program, not a proof.",
    audience: "University teams of three · one five-hour paper",
    homepage: "https://icpc.global/",
    format: { scoring: "team", numbering: "letter", papers: 1 },
    editions: ICPC_EDITIONS.map((e) => ({ ...e, edition: e.year - 1976 })),
  },
];

export function getCompetition(slug: string): Competition | undefined {
  return COMPETITIONS.find((c) => c.slug === slug);
}

/** Which competition a problem belongs to. Falls back to the first on file. */
export function competitionForProblem(p?: { competition: string }): Competition {
  return (p && getCompetition(p.competition)) || COMPETITIONS[0];
}

/** The bare letter or number a problem is known by, honouring a printed label. */
function mark(c: Competition, p: { number: number; label?: string }): string {
  if (c.format.numbering === "letter") {
    // The paper's own letter where it has one – ICPC 2022 ran P–Z, not A–K.
    return p.label || String.fromCharCode(64 + p.number);
  }
  return String(p.number);
}

/**
 * What the paper calls this problem: "Problem 3", or "Problem C" where the
 * problems are lettered. Letters run across the whole edition, not per paper,
 * which is what a one-sitting contest means by them.
 */
export function problemName(
  c: Competition,
  p: { number: number; label?: string },
): string {
  return `Problem ${mark(c, p)}`;
}

/** The short form used where the competition and year are already on screen. */
export function problemLabel(
  c: Competition,
  p: { number: number; label?: string },
): string {
  return c.format.numbering === "letter" ? mark(c, p) : `P${p.number}`;
}

/** "Day 2" – or nothing, when the contest is a single sitting. */
export function paperName(c: Competition, day: number): string | null {
  return c.format.papers > 1 ? `Day ${day}` : null;
}

/** "the IMC", "the IMC and Putnam", "the IMC, Putnam and SEEMOUS". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

export function getEdition(slug: string, year: number): Edition | undefined {
  return getCompetition(slug)?.editions.find((e) => e.year === year);
}

export function ordinal(n: number): string {
  const rem100 = n % 100;
  if (rem100 >= 11 && rem100 <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

export function venue(e: Edition): string {
  return e.country ? `${e.city}, ${e.country}` : e.city;
}

/** Human-readable date line for an edition, or null when nothing is sourced. */
export function whenHeld(e: Edition): string | null {
  if (e.dates) return `${e.dates} ${e.year}`;
  const [d1, d2] = e.papers ?? [];
  if (d1 && d2) return `papers ${d1} & ${d2} ${e.year}`;
  if (d2) return `paper 2 on ${d2} ${e.year}`;
  if (d1) return `paper 1 on ${d1} ${e.year}`;
  return null;
}
