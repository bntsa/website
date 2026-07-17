import { type Rand, randInt, shuffle } from "./rng";

// Partitions the n×n board into n connected regions of n cells each — the
// "amoebae". Strategy: start from a trivially valid partition (stripes),
// then run a Markov chain of two-step transfer moves:
//   1. give a random border cell `a` from region A to neighboring region B
//   2. rebalance by giving some other border cell of B back to A
// Both steps are only kept if every touched region stays connected, so the
// partition is valid after every accepted move. Unlike a plain adjacent-cell
// swap (which can never escape the stripe configuration — the swapped cells
// always end up disconnected), the rebalance cell may sit anywhere along the
// A/B border, which lets shapes hook, wrap and wander into arbitrary blobs.

function neighbors(i: number, n: number): number[] {
  const out: number[] = [];
  const r = Math.floor(i / n);
  const c = i % n;
  if (r > 0) out.push(i - n);
  if (r < n - 1) out.push(i + n);
  if (c > 0) out.push(i - 1);
  if (c < n - 1) out.push(i + 1);
  return out;
}

function regionCells(regions: number[], id: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < regions.length; i++) if (regions[i] === id) out.push(i);
  return out;
}

function isConnected(cells: number[], n: number): boolean {
  if (cells.length === 0) return false;
  const inSet = new Set(cells);
  const seen = new Set<number>([cells[0]]);
  const stack = [cells[0]];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    for (const nb of neighbors(cur, n)) {
      if (inSet.has(nb) && !seen.has(nb)) {
        seen.add(nb);
        stack.push(nb);
      }
    }
  }
  return seen.size === cells.length;
}

export function generateRegions(n: number, rand: Rand): number[] {
  const vertical = rand() < 0.5;
  const regions = new Array<number>(n * n);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      regions[r * n + c] = vertical ? c : r;
    }
  }

  const targetMoves = 4 * n * n;
  const maxAttempts = targetMoves * 20;
  let moves = 0;

  for (let attempt = 0; attempt < maxAttempts && moves < targetMoves; attempt++) {
    // step 1: transfer a random border cell a from its region A to a
    // neighboring region B
    const a = randInt(rand, n * n);
    const foreign = neighbors(a, n).filter((nb) => regions[nb] !== regions[a]);
    if (foreign.length === 0) continue;
    const regA = regions[a];
    const regB = regions[foreign[randInt(rand, foreign.length)]];

    regions[a] = regB;
    if (!isConnected(regionCells(regions, regA), n)) {
      regions[a] = regA;
      continue;
    }

    // step 2: rebalance — move some other border cell of B (adjacent to A)
    // back to A, keeping both regions connected
    const candidates = shuffle(
      regionCells(regions, regB).filter(
        (x) => x !== a && neighbors(x, n).some((nb) => regions[nb] === regA),
      ),
      rand,
    );

    let done = false;
    for (const x of candidates) {
      regions[x] = regA;
      if (
        isConnected(regionCells(regions, regA), n) &&
        isConnected(regionCells(regions, regB), n)
      ) {
        done = true;
        break;
      }
      regions[x] = regB;
    }

    if (done) {
      moves++;
    } else {
      regions[a] = regA; // revert step 1
    }
  }

  return regions;
}

// Sanity helper (used by tests): every region connected with exactly n cells.
export function validateRegions(regions: number[], n: number): boolean {
  const byRegion: number[][] = Array.from({ length: n }, () => []);
  for (let i = 0; i < n * n; i++) {
    const g = regions[i];
    if (g < 0 || g >= n) return false;
    byRegion[g].push(i);
  }
  return byRegion.every((cells) => cells.length === n && isConnected(cells, n));
}

// Shape metric (used by tests): fraction of regions that are a straight
// 1×n line. A healthy generator should produce mostly non-straight blobs.
export function straightRegionFraction(regions: number[], n: number): number {
  let straight = 0;
  for (let g = 0; g < n; g++) {
    const cells = regionCells(regions, g);
    const rows = new Set(cells.map((i) => Math.floor(i / n)));
    const cols = new Set(cells.map((i) => i % n));
    if (rows.size === 1 || cols.size === 1) straight++;
  }
  return straight / n;
}
