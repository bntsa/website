// Builds the committed problem index for the contest simulator from the
// ShadenA/MathNet dataset on HuggingFace.
//
//   npx tsx scripts/build-mathnet-index.ts [--limit N] [--refetch] [--delay ms]
//
// Pages are cached under scripts/.cache/mathnet/ (gitignored); a full run is
// ~280 requests. Output: public/contests/index.json + index-meta.json.

import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fetchAllPages } from "./mathnet/fetch-pages";
import { keepRow } from "./mathnet/filter-language";
import { normalize, type NormalizedRow } from "./mathnet/normalize";
import { encodeIndex, printStats } from "./mathnet/encode-index";

const ROOT = path.join(__dirname, "..");
const CACHE_DIR = path.join(__dirname, ".cache", "mathnet");
const OUT_DIR = path.join(ROOT, "public", "contests");

function parseArgs(argv: string[]) {
  let limit: number | null = null;
  let refetch = false;
  let delayMs = 250;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--limit") limit = Number(argv[++i]) || null;
    else if (argv[i] === "--refetch") refetch = true;
    else if (argv[i] === "--delay") delayMs = Number(argv[++i]) || 250;
    else throw new Error(`Unknown argument: ${argv[i]}`);
  }
  return { limit, refetch, delayMs };
}

async function main() {
  const { limit, refetch, delayMs } = parseArgs(process.argv.slice(2));
  const log = (msg: string) => console.log(msg);
  const t0 = Date.now();

  const { pages, revision, totalRows } = await fetchAllPages({
    cacheDir: CACHE_DIR,
    limit,
    refetch,
    delayMs,
    log,
  });

  const dropCounts: Record<string, number> = {};
  const anomalies: string[] = [];
  const kept: NormalizedRow[] = [];
  const seenIds = new Set<string>();

  for (const page of pages) {
    for (const { row_idx, row } of page.rows) {
      const verdict = keepRow(row);
      if (!verdict.keep) {
        dropCounts[verdict.reason!] = (dropCounts[verdict.reason!] ?? 0) + 1;
        continue;
      }
      if (seenIds.has(row.id)) {
        anomalies.push(`duplicate id ${row.id} at row ${row_idx} — keeping first occurrence`);
        continue;
      }
      seenIds.add(row.id);
      kept.push(normalize(row_idx, row, (msg) => anomalies.push(msg)));
    }
  }

  const { index, meta } = encodeIndex(kept, revision, totalRows);

  await mkdir(OUT_DIR, { recursive: true });
  const indexJson = JSON.stringify(index);
  await writeFile(path.join(OUT_DIR, "index.json"), indexJson);
  await writeFile(path.join(OUT_DIR, "index-meta.json"), JSON.stringify(meta, null, 2) + "\n");

  for (const a of anomalies.slice(0, 20)) log(`anomaly: ${a}`);
  if (anomalies.length > 20) log(`...and ${anomalies.length - 20} more anomalies`);
  printStats(index, dropCounts, Buffer.byteLength(indexJson), log);
  log(`wrote ${path.join(OUT_DIR, "index.json")}`);
  log(`done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

  if (limit !== null && limit < totalRows) {
    log("");
    log(`*** PARTIAL INDEX (--limit ${limit}) — do not commit; rerun without --limit ***`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
