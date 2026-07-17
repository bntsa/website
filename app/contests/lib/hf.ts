// Runtime access to full problem rows on the HuggingFace datasets-server.
// The committed index maps each problem id to its row offset; rows are fetched
// only when a contest starts (or when figures need fresh signed URLs).

import type { ProblemContent, ProblemImage, ProblemMeta } from "./types";

const API = "https://datasets-server.huggingface.co/rows";
const DATASET_PARAMS = "dataset=ShadenA%2FMathNet&config=all&split=train";

export class StaleIndexError extends Error {
  constructor() {
    super(
      "The problem pool is out of date with the dataset — the site owner needs to rerun scripts/build-mathnet-index.ts.",
    );
    this.name = "StaleIndexError";
  }
}

interface RawRowResponse {
  rows?: {
    row_idx: number;
    row: {
      id: string;
      problem_markdown: string;
      solutions_markdown: string[] | null;
      images: { src: string; height: number; width: number }[] | null;
      final_answer: string | null;
    };
  }[];
}

// Fresh signed image URLs per row, for this session only.
const imageCache = new Map<number, ProblemImage[]>();

export function getSessionImages(rowIdx: number): ProblemImage[] | undefined {
  return imageCache.get(rowIdx);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchRow(rowIdx: number): Promise<RawRowResponse["rows"]> {
  const url = `${API}?${DATASET_PARAMS}&offset=${rowIdx}&length=1`;
  const backoffs = [500, 1000, 2000];
  let lastError: unknown = null;
  for (let attempt = 0; attempt <= backoffs.length; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
      if (res.ok) {
        const body = (await res.json()) as RawRowResponse;
        if (body.rows && body.rows.length > 0) return body.rows;
        lastError = new Error("empty rows response");
      } else if (res.status === 429 || res.status >= 500) {
        lastError = new Error(`HTTP ${res.status}`);
      } else {
        throw new Error(`HTTP ${res.status} fetching problem data`);
      }
    } catch (err) {
      if (err instanceof StaleIndexError) throw err;
      lastError = err;
    }
    if (attempt < backoffs.length) await sleep(backoffs[attempt] + Math.random() * 300);
  }
  throw new Error(`Could not reach the problem database: ${String(lastError)}`);
}

export async function fetchProblemContent(meta: ProblemMeta): Promise<ProblemContent> {
  const rows = await fetchRow(meta.rowIdx);
  const entry = rows![0];
  if (entry.row.id !== meta.id) throw new StaleIndexError();
  const images: ProblemImage[] = (entry.row.images ?? []).map((im) => ({
    src: im.src,
    width: im.width,
    height: im.height,
  }));
  imageCache.set(meta.rowIdx, images);
  return {
    id: entry.row.id,
    rowIdx: meta.rowIdx,
    problemMarkdown: entry.row.problem_markdown ?? "",
    solutionsMarkdown: entry.row.solutions_markdown ?? [],
    finalAnswer:
      entry.row.final_answer && entry.row.final_answer.trim() !== ""
        ? entry.row.final_answer
        : null,
    images,
  };
}

// All-or-nothing: a contest never starts on partial data.
export async function fetchContestProblems(
  metas: ProblemMeta[],
  onProgress?: (done: number, total: number) => void,
): Promise<ProblemContent[]> {
  let done = 0;
  return Promise.all(
    metas.map(async (meta) => {
      const content = await fetchProblemContent(meta);
      done++;
      onProgress?.(done, metas.length);
      return content;
    }),
  );
}

// Re-fetch a row just for fresh signed image URLs (old reviews, reloads).
// Returns null when the row no longer matches the expected problem id.
export async function fetchImages(
  rowIdx: number,
  expectedId: string,
): Promise<ProblemImage[] | null> {
  try {
    const rows = await fetchRow(rowIdx);
    const entry = rows![0];
    if (entry.row.id !== expectedId) return null;
    const images: ProblemImage[] = (entry.row.images ?? []).map((im) => ({
      src: im.src,
      width: im.width,
      height: im.height,
    }));
    imageCache.set(rowIdx, images);
    return images;
  } catch {
    return null;
  }
}
