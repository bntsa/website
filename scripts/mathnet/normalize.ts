import { PROBLEM_TYPES } from "../../app/contests/lib/types";
import type { RawRow } from "./fetch-pages";

export interface NormalizedRow {
  id: string;
  rowIdx: number;
  competition: string; // year-stripped facet name
  country: string;
  topics: string[]; // deduped 2-level "A > B" strings
  typeCode: 0 | 1 | 2 | 3;
  hasAnswer: 0 | 1;
  imageCount: number;
  year: number | null;
}

const YEAR_RE = /(?:19|20)\d{2}/g;

// "XXX" in "NATIONAL XXX OMA" is the 30th edition. A token is treated as an
// edition marker if it is a canonical roman numeral in 2..99 built from
// I/V/X/L/C only (D/M excluded on purpose: they appear in real abbreviations).
const ROMAN_DIGITS: [string, number][] = [
  ["XC", 90], ["L", 50], ["XL", 40], ["X", 10],
  ["IX", 9], ["V", 5], ["IV", 4], ["I", 1],
];

function isRomanEdition(tok: string): boolean {
  if (tok.length < 2 || !/^[IVXLC]+$/.test(tok)) return false;
  let rest = tok;
  let value = 0;
  for (const [sym, val] of ROMAN_DIGITS) {
    while (rest.startsWith(sym)) {
      rest = rest.slice(sym.length);
      value += val;
      if (sym.length === 2 || sym === "L" || sym === "V") break; // each at most once
    }
  }
  if (rest !== "") return false;
  // reject non-canonical strings like "IIII" by rebuilding
  let rebuilt = "";
  let v = value;
  for (const [sym, val] of ROMAN_DIGITS) {
    while (v >= val) {
      rebuilt += sym;
      v -= val;
    }
  }
  return rebuilt === tok && value >= 2 && value <= 99;
}

export function normalize(
  rowIdx: number,
  row: RawRow,
  onAnomaly: (msg: string) => void,
): NormalizedRow {
  const compRaw = (row.competition ?? "").trim().replace(/\s+/g, " ");

  const years = compRaw.match(YEAR_RE) ?? [];
  let year: number | null = years.length > 0 ? Number(years[0]) : null;
  if (year !== null && (year < 1900 || year > 2027)) year = null;

  // Facet name = competition with edition markers removed, so "AustriaMO2013",
  // "66th Belarusian MO" and "NATIONAL XXX OMA" collapse across editions;
  // display recomposes the year where one was extracted.
  let competition = compRaw
    .replace(YEAR_RE, "")
    .replace(/^\s*\d{1,3}(?:st|nd|rd|th)\b/i, "") // leading ordinal edition
    .split(/\s+/)
    .filter((tok) => !isRomanEdition(tok))
    .join(" ")
    .replace(/\s+/g, " ")
    .replace(/^[\s\-–—_,/.]+/, "")
    .replace(/[\s\-–—_,/.]+$/, "")
    .trim();
  if (competition.length < 3) competition = compRaw; // stripping ate the name
  if (competition === "") competition = "Unlabelled";

  const topics = [
    ...new Set(
      (row.topics_flat ?? []).map((t) =>
        t
          .split(">")
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 2)
          .join(" > "),
      ),
    ),
  ].filter(Boolean);

  let typeCode = PROBLEM_TYPES.indexOf(
    (row.problem_type ?? "") as (typeof PROBLEM_TYPES)[number],
  ) as -1 | 0 | 1 | 2 | 3;
  if (typeCode === -1) {
    onAnomaly(`row ${rowIdx} (${row.id}): unknown problem_type ${JSON.stringify(row.problem_type)}`);
    typeCode = 0;
  }

  return {
    id: row.id,
    rowIdx,
    competition,
    country: (row.country ?? "").trim() || "Unknown",
    topics,
    typeCode,
    hasAnswer: row.final_answer !== null && row.final_answer.trim() !== "" ? 1 : 0,
    imageCount: row.images?.length ?? 0,
    year,
  };
}
