// Typeset every transcript with KaTeX and report anything that fails, so a
// mis-transcribed formula shows up here rather than as a red blob on the page.
// Usage: node scripts/check_transcripts.js [file.json]
const fs = require("fs");
const path = require("path");
const katex = require("katex");

// rehype-katex renders with whichever katex it resolves; the stylesheet comes
// from the top-level one. If those drift apart the class names stop matching
// and every script, root index and limit silently renders at full size, which
// looks like bad typesetting rather than a broken build. Fail loudly instead.
function versionGuard() {
  const top = require("katex/package.json").version;
  let renderer;
  try {
    renderer = require(
      require.resolve("katex/package.json", {
        paths: [require.resolve("rehype-katex")],
      }),
    ).version;
  } catch {
    return; // rehype-katex not installed (e.g. running the script standalone)
  }
  if (top !== renderer) {
    console.error(
      `\n[x] katex version mismatch: the stylesheet imported from "katex" is ` +
        `${top}, but rehype-katex renders with ${renderer}.\n` +
        `    Their CSS class names differ, so sizing rules will not apply.\n` +
        `    Fix: npm install katex@${renderer} --save-exact\n`,
    );
    process.exit(1);
  }
}
versionGuard();

const file =
  process.argv[2] || path.join(__dirname, "..", "..", "data", "transcripts.json");
const data = JSON.parse(fs.readFileSync(file, "utf8"));

// The delimiters remark-math recognises: $$…$$ (display) and $…$ (inline). The
// opening `$` must be neither part of `$$` nor an escaped `\$` – a literal
// dollar (a currency amount) is not a maths delimiter.
const DISPLAY = /(?<!\\)\$\$([\s\S]+?)\$\$/g;
const INLINE = /(?<![\\$])\$(?!\$)((?:\\\$|[^$])+?)(?<!\\)\$(?!\$)/g;

// remark-math never parses inside a fenced code block, so neither do we: the
// ICPC papers quote shell prompts and "$200.00" amounts in their sample I/O.
function stripFences(src) {
  return src.replace(/```[\s\S]*?```/g, (m) => " ".repeat(m.length));
}

let checked = 0;
let failed = 0;

function check(slug, part, source) {
  const spans = [];
  const withoutDisplay = source.replace(DISPLAY, (m, tex) => {
    spans.push([tex, true]);
    return " ".repeat(m.length);
  });
  for (const m of withoutDisplay.matchAll(INLINE)) spans.push([m[1], false]);

  for (const [tex, displayMode] of spans) {
    checked++;
    try {
      katex.renderToString(tex, {
        displayMode,
        throwOnError: true,
        strict: false,
        trust: true,
      });
    } catch (err) {
      failed++;
      console.log(`\n[x] ${slug} (${part}) ${displayMode ? "display" : "inline"}`);
      console.log(`    ${tex.trim().slice(0, 110).replace(/\n/g, " / ")}`);
      console.log(`    ${String(err.message).slice(0, 170)}`);
    }
  }
}

// Unbalanced delimiters are the other common slip.
function balanced(slug, part, source) {
  const dollars = (source.match(/(?<!\\)\$/g) || []).length;
  if (dollars % 2 !== 0) {
    failed++;
    console.log(`\n[x] ${slug} (${part}) odd number of $ delimiters (${dollars})`);
  }
}

for (const [slug, entry] of Object.entries(data)) {
  for (const part of ["statement", "solution"]) {
    if (!entry[part]) continue;
    const src = stripFences(entry[part]);
    balanced(slug, part, src);
    check(slug, part, src);
  }
}

console.log(`\n${checked} maths spans checked, ${failed} problem(s).`);
process.exit(failed ? 1 : 0);
