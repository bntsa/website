// Paged download of the MathNet dataset via the HuggingFace datasets-server
// /rows API, with an on-disk cache so re-runs (e.g. while tuning the filter)
// don't refetch ~280 pages.

import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

const API = "https://datasets-server.huggingface.co/rows";
const DATASET_PARAMS = "dataset=ShadenA%2FMathNet&config=all&split=train";
export const PAGE_SIZE = 100;

export interface RawImage {
  src: string;
  height: number;
  width: number;
}

export interface RawRow {
  id: string;
  problem_markdown: string;
  solutions_markdown: string[] | null;
  images: RawImage[] | null;
  country: string | null;
  competition: string | null;
  topics_flat: string[] | null;
  language: string | null;
  problem_type: string | null;
  final_answer: string | null;
}

export interface RowsPage {
  rows: { row_idx: number; row: RawRow; truncated_cells: string[] }[];
  num_rows_total: number;
}

interface CachedPage {
  revision: string;
  fetchedAt: string;
  page: RowsPage;
}

export interface FetchOptions {
  cacheDir: string;
  limit: number | null; // null = all rows
  refetch: boolean;
  delayMs: number;
  log: (msg: string) => void;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Transient failures (network, 5xx) get quick retries; 429s mean we exhausted
// a rate-limit window and must wait it out — this is a batch script, so being
// very patient beats failing 30 minutes in.
const TRANSIENT_BACKOFFS = [1000, 2000, 4000, 8000];
const RATE_LIMIT_BACKOFFS = [5_000, 15_000, 60_000, 90_000, 120_000, 120_000, 180_000];

let sawRateLimit = false;

async function fetchWithRetry(
  url: string,
  log: (msg: string) => void,
): Promise<{ body: RowsPage; revision: string }> {
  let transient = 0;
  let rateLimited = 0;
  let lastError: unknown = null;
  for (;;) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (res.ok) {
        const body = (await res.json()) as RowsPage;
        const revision = res.headers.get("x-revision") ?? "";
        return { body, revision };
      }
      if (res.status === 429) {
        if (rateLimited >= RATE_LIMIT_BACKOFFS.length) {
          throw new Error(`Still rate limited after ${rateLimited} waits: ${url}`);
        }
        sawRateLimit = true;
        const retryAfter = Number(res.headers.get("retry-after")) * 1000 || 0;
        const wait = Math.max(RATE_LIMIT_BACKOFFS[rateLimited], retryAfter);
        rateLimited++;
        log(`  rate limited — waiting ${Math.round(wait / 1000)}s...`);
        await sleep(wait + Math.random() * 1000);
        continue;
      }
      if (res.status >= 500) {
        lastError = new Error(`HTTP ${res.status}`);
      } else {
        throw new Error(`HTTP ${res.status} for ${url}`);
      }
    } catch (err) {
      if (err instanceof Error && /rate limited|HTTP 4/.test(err.message)) throw err;
      lastError = err;
    }
    if (transient >= TRANSIENT_BACKOFFS.length) {
      throw new Error(`Giving up on ${url}: ${String(lastError)}`);
    }
    await sleep(TRANSIENT_BACKOFFS[transient] + Math.random() * 400);
    transient++;
  }
}

// One cheap request to learn the split size and the live dataset revision.
export async function probe(
  log: (msg: string) => void = () => {},
): Promise<{ totalRows: number; revision: string }> {
  const { body, revision } = await fetchWithRetry(
    `${API}?${DATASET_PARAMS}&offset=0&length=1`,
    log,
  );
  if (!revision) throw new Error("No x-revision header on probe response");
  return { totalRows: body.num_rows_total, revision };
}

export async function fetchAllPages(
  opts: FetchOptions,
): Promise<{ pages: RowsPage[]; revision: string; totalRows: number; fromCache: number; fetched: number }> {
  const { totalRows, revision } = await probe(opts.log);
  const limit = opts.limit === null ? totalRows : Math.min(opts.limit, totalRows);
  opts.log(`dataset: ${totalRows} rows, revision ${revision.slice(0, 8)}; fetching ${limit}`);

  if (opts.refetch && existsSync(opts.cacheDir)) {
    await rm(opts.cacheDir, { recursive: true, force: true });
    opts.log("cache cleared (--refetch)");
  }
  await mkdir(opts.cacheDir, { recursive: true });

  const pages: RowsPage[] = [];
  let fromCache = 0;
  let fetched = 0;

  for (let offset = 0; offset < limit; offset += PAGE_SIZE) {
    const length = Math.min(PAGE_SIZE, limit - offset);
    const cacheFile = path.join(opts.cacheDir, `rows-${offset}-${length}.json`);

    if (existsSync(cacheFile)) {
      const cached = JSON.parse(await readFile(cacheFile, "utf8")) as CachedPage;
      if (cached.revision !== revision) {
        throw new Error(
          `Cache page at offset ${offset} was fetched from revision ${cached.revision.slice(0, 8)}, ` +
            `but the live dataset is at ${revision.slice(0, 8)}. Re-run with --refetch.`,
        );
      }
      pages.push(cached.page);
      fromCache++;
      continue;
    }

    const url = `${API}?${DATASET_PARAMS}&offset=${offset}&length=${length}`;
    const { body, revision: pageRevision } = await fetchWithRetry(url, opts.log);
    if (pageRevision !== revision) {
      throw new Error(
        `Dataset revision changed mid-crawl (${revision.slice(0, 8)} -> ${pageRevision.slice(0, 8)}). ` +
          `Re-run with --refetch.`,
      );
    }
    for (const r of body.rows) {
      if (r.truncated_cells && r.truncated_cells.length > 0) {
        opts.log(`warning: row ${r.row_idx} has truncated cells: ${r.truncated_cells.join(", ")}`);
      }
    }
    const cached: CachedPage = { revision, fetchedAt: new Date().toISOString(), page: body };
    await writeFile(cacheFile, JSON.stringify(cached));
    pages.push(body);
    fetched++;
    if (fetched % 20 === 0) {
      opts.log(`  fetched ${fetched} pages (${offset + length}/${limit} rows)...`);
    }
    // once the server has rate-limited us, stay well under the sustained rate
    await sleep(sawRateLimit ? Math.max(opts.delayMs, 1200) : opts.delayMs);
  }

  return { pages, revision, totalRows, fromCache, fetched };
}
