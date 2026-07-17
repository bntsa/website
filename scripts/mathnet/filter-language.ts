// Keep English-language problems: rows explicitly tagged with English (incl.
// bilingual tags like "Chinese; English"), plus untagged rows whose prose is
// Latin-script (the untagged majority is English, but a residue is Spanish/
// Russian/etc.).

import type { RawRow } from "./fetch-pages";

export type DropReason = "non-english-tag" | "non-latin-text";

export function keepRow(row: RawRow): { keep: boolean; reason?: DropReason } {
  if (row.language !== null && row.language.trim() !== "") {
    return row.language.toLowerCase().includes("english")
      ? { keep: true }
      : { keep: false, reason: "non-english-tag" };
  }
  return latinHeuristic(row.problem_markdown ?? "")
    ? { keep: true }
    : { keep: false, reason: "non-latin-text" };
}

// Strip math/TeX/image markup, then require >=90% of remaining letters to be
// Latin. Math-only statements (<20 letters) are language-neutral: keep.
export function latinHeuristic(md: string): boolean {
  const text = md
    .replace(/\$\$[\s\S]*?\$\$/g, " ")
    .replace(/\$[^$\n]*\$/g, " ")
    .replace(/\\[a-zA-Z]+/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ");

  let letters = 0;
  let latin = 0;
  for (const ch of text) {
    if (!/\p{L}/u.test(ch)) continue;
    letters++;
    // Basic Latin + Latin-1 supplement + Latin Extended-A/B (covers accents)
    if (/[A-Za-zÀ-ɏ]/.test(ch)) latin++;
  }
  if (letters < 20) return true;
  return latin / letters >= 0.9;
}
