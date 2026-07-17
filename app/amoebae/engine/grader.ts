// Rates a puzzle by which human techniques suffice to solve it, instead of
// guessing from clue counts:
//   "trivial" — naked singles alone solve it (a cell always has exactly one
//               possible digit somewhere)
//   "singles" — naked + hidden singles solve it (some digit has only one
//               home in a row/column/region)
//   "search"  — singles stall; the solver needs trial and error
export type Grade = "trivial" | "singles" | "search";

export function solveWithSingles(
  n: number,
  regions: number[],
  puzzle: number[],
  useHidden: boolean,
): boolean {
  const full = (1 << n) - 1;
  const work = puzzle.slice();
  const rows = new Int32Array(n);
  const cols = new Int32Array(n);
  const regs = new Int32Array(n);
  let empty = 0;
  for (let i = 0; i < n * n; i++) {
    const d = work[i];
    if (d === 0) {
      empty++;
      continue;
    }
    const bit = 1 << (d - 1);
    rows[Math.floor(i / n)] |= bit;
    cols[i % n] |= bit;
    regs[regions[i]] |= bit;
  }

  const candidatesOf = (i: number): number =>
    ~(rows[Math.floor(i / n)] | cols[i % n] | regs[regions[i]]) & full;

  const place = (i: number, d: number) => {
    const bit = 1 << (d - 1);
    work[i] = d;
    rows[Math.floor(i / n)] |= bit;
    cols[i % n] |= bit;
    regs[regions[i]] |= bit;
    empty--;
  };

  // cells of each unit, computed once
  const units: number[][] = [];
  for (let r = 0; r < n; r++) units.push(Array.from({ length: n }, (_, c) => r * n + c));
  for (let c = 0; c < n; c++) units.push(Array.from({ length: n }, (_, r) => r * n + c));
  const regionCells: number[][] = Array.from({ length: n }, () => []);
  for (let i = 0; i < n * n; i++) regionCells[regions[i]].push(i);
  units.push(...regionCells);

  while (empty > 0) {
    let progress = false;

    // naked singles
    for (let i = 0; i < n * n; i++) {
      if (work[i] !== 0) continue;
      const cand = candidatesOf(i);
      if (cand === 0) return false; // contradiction
      if ((cand & (cand - 1)) === 0) {
        place(i, 32 - Math.clz32(cand));
        progress = true;
      }
    }
    if (progress) continue;

    // hidden singles: a digit with exactly one possible cell in a unit
    if (useHidden) {
      for (const unit of units) {
        for (let d = 1; d <= n; d++) {
          const bit = 1 << (d - 1);
          let spot = -1;
          let spots = 0;
          for (const i of unit) {
            if (work[i] === d) {
              spots = -1; // already placed in this unit
              break;
            }
            if (work[i] === 0 && (candidatesOf(i) & bit) !== 0) {
              spots++;
              spot = i;
              if (spots > 1) break;
            }
          }
          if (spots === 1) {
            place(spot, d);
            progress = true;
          }
        }
      }
    }

    if (!progress) return false;
  }
  return true;
}

export function gradePuzzle(n: number, regions: number[], puzzle: number[]): Grade {
  if (solveWithSingles(n, regions, puzzle, false)) return "trivial";
  if (solveWithSingles(n, regions, puzzle, true)) return "singles";
  return "search";
}
