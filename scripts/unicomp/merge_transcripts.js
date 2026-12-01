// Merge one or more partial transcript files into data/transcripts.json.
// Usage: node scripts/merge_transcripts.js part1.json [part2.json ...]
const fs = require("fs");
const path = require("path");

const target = path.join(__dirname, "..", "..", "data", "transcripts.json");
const current = JSON.parse(fs.readFileSync(target, "utf8"));

// remark-math only treats `$$` as *display* maths when the delimiters sit on
// their own lines; written inline it silently falls back to inline mode, which
// breaks \tag and squashes tall constructs. Canonicalise on the way in.
function normalise(source) {
  return source
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => `$$\n${tex.trim()}\n$$`)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

for (const file of process.argv.slice(2)) {
  const part = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const [slug, entry] of Object.entries(part)) {
    const clean = {};
    for (const [k, v] of Object.entries(entry)) clean[k] = normalise(v);
    current[slug] = { ...(current[slug] || {}), ...clean };
  }
  console.log("merged", Object.keys(part).length, "from", path.basename(file));
}

const sorted = Object.fromEntries(
  Object.keys(current)
    .sort((a, b) => {
      const [ay, ad, ap] = a.split(/-d|-p/).map(Number);
      const [by, bd, bp] = b.split(/-d|-p/).map(Number);
      return ay - by || ad - bd || ap - bp;
    })
    .map((k) => [k, current[k]]),
);

fs.writeFileSync(target, JSON.stringify(sorted, null, 1) + "\n");
const stmt = Object.values(sorted).filter((e) => e.statement).length;
const sol = Object.values(sorted).filter((e) => e.solution).length;
console.log(`transcripts.json: ${Object.keys(sorted).length} problems, ${stmt} statements, ${sol} solutions`);
