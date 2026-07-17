import { type Rand, shuffle } from "./rng";

// Bitmask backtracking solver for jigsaw sudoku. Digit d (1..n) is bit d-1.
// Always branches on the cell with the fewest candidates (MRV), which keeps
// the search tree tiny for n ≤ 9. A node cap makes worst cases fail fast
// instead of hanging — callers treat a capped run as "no result" and retry
// with a different partition/ordering.

export interface CountResult {
  count: number; // number of solutions found (clamped to `limit`)
  capped: boolean; // true if the node cap was hit before finishing
}

function popcount(x: number): number {
  x -= (x >> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >> 2) & 0x33333333);
  return (((x + (x >> 4)) & 0x0f0f0f0f) * 0x01010101) >> 24;
}

interface Masks {
  rows: Int32Array;
  cols: Int32Array;
  regs: Int32Array;
  ok: boolean;
}

function initMasks(n: number, regions: number[], grid: number[]): Masks {
  const rows = new Int32Array(n);
  const cols = new Int32Array(n);
  const regs = new Int32Array(n);
  for (let i = 0; i < n * n; i++) {
    const d = grid[i];
    if (d === 0) continue;
    const bit = 1 << (d - 1);
    const r = Math.floor(i / n);
    const c = i % n;
    const g = regions[i];
    if (rows[r] & bit || cols[c] & bit || regs[g] & bit) {
      return { rows, cols, regs, ok: false };
    }
    rows[r] |= bit;
    cols[c] |= bit;
    regs[g] |= bit;
  }
  return { rows, cols, regs, ok: true };
}

// Counts solutions up to `limit`. Grid entries: 0 = empty, 1..n = digit.
export function countSolutions(
  n: number,
  regions: number[],
  grid: number[],
  limit: number,
  nodeCap = 250_000,
): CountResult {
  const masks = initMasks(n, regions, grid);
  if (!masks.ok) return { count: 0, capped: false };
  const { rows, cols, regs } = masks;
  const full = (1 << n) - 1;
  const work = grid.slice();
  let count = 0;
  let nodes = 0;
  let capped = false;

  const dfs = (): boolean => {
    if (++nodes > nodeCap) {
      capped = true;
      return true; // abort
    }

    // MRV: find the empty cell with the fewest candidates
    let best = -1;
    let bestMask = 0;
    let bestCnt = n + 1;
    for (let i = 0; i < n * n; i++) {
      if (work[i] !== 0) continue;
      const r = Math.floor(i / n);
      const c = i % n;
      const cand = ~(rows[r] | cols[c] | regs[regions[i]]) & full;
      const cnt = popcount(cand);
      if (cnt === 0) return false; // dead branch
      if (cnt < bestCnt) {
        bestCnt = cnt;
        bestMask = cand;
        best = i;
        if (cnt === 1) break;
      }
    }

    if (best === -1) {
      count++;
      return count >= limit;
    }

    const r = Math.floor(best / n);
    const c = best % n;
    const g = regions[best];
    let m = bestMask;
    while (m !== 0) {
      const bit = m & -m;
      m ^= bit;
      work[best] = 32 - Math.clz32(bit); // bit index + 1 = digit
      rows[r] |= bit;
      cols[c] |= bit;
      regs[g] |= bit;
      const stop = dfs();
      rows[r] ^= bit;
      cols[c] ^= bit;
      regs[g] ^= bit;
      work[best] = 0;
      if (stop) return true;
    }
    return false;
  };

  dfs();
  return { count, capped };
}

// Finds one random complete filling of the (possibly empty) grid, or null if
// none exists / the node cap is hit. Value order is shuffled at every branch,
// so starting from an empty grid yields a uniformly-random-looking solution.
export function randomSolve(
  n: number,
  regions: number[],
  grid: number[],
  rand: Rand,
  nodeCap = 120_000,
): number[] | null {
  const masks = initMasks(n, regions, grid);
  if (!masks.ok) return null;
  const { rows, cols, regs } = masks;
  const full = (1 << n) - 1;
  const work = grid.slice();
  let nodes = 0;
  let out: number[] | null = null;

  const dfs = (): boolean => {
    if (++nodes > nodeCap) return true;

    let best = -1;
    let bestMask = 0;
    let bestCnt = n + 1;
    for (let i = 0; i < n * n; i++) {
      if (work[i] !== 0) continue;
      const r = Math.floor(i / n);
      const c = i % n;
      const cand = ~(rows[r] | cols[c] | regs[regions[i]]) & full;
      const cnt = popcount(cand);
      if (cnt === 0) return false;
      if (cnt < bestCnt) {
        bestCnt = cnt;
        bestMask = cand;
        best = i;
        if (cnt === 1) break;
      }
    }

    if (best === -1) {
      out = work.slice();
      return true;
    }

    const digits: number[] = [];
    for (let d = 1; d <= n; d++) {
      if (bestMask & (1 << (d - 1))) digits.push(d);
    }
    shuffle(digits, rand);

    const r = Math.floor(best / n);
    const c = best % n;
    const g = regions[best];
    for (const d of digits) {
      const bit = 1 << (d - 1);
      work[best] = d;
      rows[r] |= bit;
      cols[c] |= bit;
      regs[g] |= bit;
      const stop = dfs();
      rows[r] ^= bit;
      cols[c] ^= bit;
      regs[g] ^= bit;
      work[best] = 0;
      if (stop) return true;
    }
    return false;
  };

  dfs();
  return out;
}
