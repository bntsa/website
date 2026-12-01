// Build the cross-year search index for contestants and universities.
//
// data/results.json is ~1.4 MB and would be far too heavy to ship into a client
// bundle, so this flattens it into a dictionary-encoded table written to
// public/, which the search page fetches on demand and the browser then caches.
//
// Usage: node scripts/build_people_index.js
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..", "..");
const results = JSON.parse(
  fs.readFileSync(path.join(root, "data", "results.json"), "utf8"),
);
const problems = JSON.parse(
  fs.readFileSync(path.join(root, "data", "problems.json"), "utf8"),
);

/** Lower-case and strip accents so "Kos" finds "Kós" and "Lukasz" finds "Łukasz". */
function fold(s) {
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

/**
 * The P1..Pn score columns line up with that edition's problems in (day, number)
 * order. Resolving the slugs here rather than in the UI keeps the numbering
 * conventions – day 2 restarting at 1 in 2016, four-problem papers in 2020-22 –
 * out of the component, and makes a mismatch visible at build time.
 */
function slugsFor(competition, year, columnCount) {
  const ps = problems
    .filter((p) => p.competition === competition && p.year === year)
    .sort((a, b) => a.day - b.day || a.number - b.number);
  if (ps.length !== columnCount) {
    console.warn(
      `  ! ${competition} ${year}: ${columnCount} score columns but ` +
        `${ps.length} problems; not linking marks to problems`,
    );
    return null;
  }
  return ps.map((p) => p.slug);
}

const years = [];
const comps = [];
const slugs = [];
const unis = [];
const uniIndex = new Map();
const prizes = [""];
const prizeIndex = new Map([["", 0]]);
const rows = [];

const intern = (list, index, value) => {
  if (index.has(value)) return index.get(value);
  const i = list.length;
  list.push(value);
  index.set(value, i);
  return i;
};

// One prize label for an ICPC team member: the medal, then any championship
// titles. Kept coarse so prizeClass can colour it (it matches gold/silver/bronze).
function icpcPrize(team) {
  const parts = [];
  if (team.medal) parts.push(`${team.medal[0].toUpperCase()}${team.medal.slice(1)} medal`);
  if (team.prize) parts.push(team.prize.replace(/;/g, " ·"));
  return parts.join(" · ");
}

// Keys are "<competition>-<year>"; each becomes one edition column in the index.
// Both individually scored editions (IMC contestants) and team-scored ones
// (ICPC team members) contribute rows, so a person who did both is found once
// and carries every edition they sat.
for (const key of Object.keys(results).sort()) {
  const entry = results[key];
  const hasIndividual = entry.individual?.rows?.length;
  const hasTeams = entry.teams?.length;
  if (!hasIndividual && !hasTeams) continue;

  const split = key.lastIndexOf("-");
  const competition = key.slice(0, split);
  const year = Number(key.slice(split + 1));
  const yi = years.length;
  years.push(year);
  comps.push(competition);
  slugs.push(
    hasIndividual ? slugsFor(competition, year, entry.individual.problems.length) : null,
  );

  for (const r of entry.individual?.rows ?? []) {
    const name = `${r.first} ${r.family}`.replace(/\s+/g, " ").trim();
    if (!name) continue;
    rows.push([
      name,
      intern(unis, uniIndex, r.university || ""),
      r.city || "",
      yi,
      r.pos || "",
      r.total ?? null,
      // A few prizes carry the sponsor gift on a second line; flatten it.
      intern(prizes, prizeIndex, (r.prize || "").replace(/\s+/g, " ").trim()),
      // Per-problem marks power the contestant profile.
      (r.scores ?? []).map((s) => (typeof s === "number" ? s : null)),
      r.day1 ?? null,
      r.day2 ?? null,
    ]);
  }

  // Team members are indexed only for genuinely team-scored competitions
  // (ICPC). The IMC also carries a `teams` block, but it is an unofficial
  // ranking derived from the individual scores – those people are already
  // indexed above, so indexing them again would duplicate every IMC entrant and
  // mislabel their point total as "solved".
  for (const t of hasIndividual ? [] : entry.teams ?? []) {
    for (const m of t.members) {
      const name = (m.name || "").replace(/\s+/g, " ").trim();
      if (!name) continue;
      rows.push([
        name,
        intern(unis, uniIndex, t.university || t.name || ""),
        t.country || "",
        yi,
        t.rank || "",
        Number.isFinite(Number(t.score)) ? Number(t.score) : null,
        intern(prizes, prizeIndex, icpcPrize(t)),
        [],
        null,
        null,
        t.teamName || "", // element 10: the team's name, ICPC only
      ]);
    }
  }
}

// The folded haystacks are deliberately *not* shipped -- they would roughly
// double the payload. The client folds once after fetching and reuses that.
const out = {
  generated: new Date().toISOString().slice(0, 10),
  years,
  comps,
  slugs,
  unis,
  prizes,
  rows,
};

const target = path.join(root, "public", "people-index.json");
fs.writeFileSync(target, JSON.stringify(out));
const kb = (fs.statSync(target).size / 1024).toFixed(0);
console.log(
  `people-index.json: ${rows.length} contestants, ${unis.length} universities, ` +
    `${years.length} years, ${kb} KB`,
);
