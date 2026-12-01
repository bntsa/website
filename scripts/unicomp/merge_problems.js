// Merge a partial problem file into data/problems.json, keyed by slug.
// Usage: node scripts/merge_problems.js icpc-2025-problems.json [...]
const fs = require("fs");
const path = require("path");

const target = path.join(__dirname, "..", "..", "data", "problems.json");
const current = JSON.parse(fs.readFileSync(target, "utf8"));
const bySlug = new Map(current.map((p) => [p.slug, p]));

for (const file of process.argv.slice(2)) {
  const part = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const p of part) {
    if (!p.competition || !p.slug) {
      throw new Error(`record without competition/slug in ${file}`);
    }
    bySlug.set(p.slug, { ...(bySlug.get(p.slug) || {}), ...p });
  }
  console.log("merged", part.length, "from", path.basename(file));
}

const sorted = [...bySlug.values()].sort(
  (a, b) =>
    a.competition.localeCompare(b.competition) ||
    a.year - b.year ||
    a.day - b.day ||
    a.number - b.number,
);
fs.writeFileSync(target, JSON.stringify(sorted) + "\n");

const counts = {};
for (const p of sorted) counts[p.competition] = (counts[p.competition] ?? 0) + 1;
console.log(
  `problems.json: ${sorted.length} problems (` +
    Object.entries(counts)
      .map(([c, n]) => `${c} ${n}`)
      .join(", ") +
    ")",
);
