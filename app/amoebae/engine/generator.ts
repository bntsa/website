import { hashSeed, mulberry32, shuffle } from "./rng";
import { generateRegions } from "./partition";
import { countSolutions, randomSolve } from "./solver";
import { gradePuzzle, solveWithSingles, type Grade } from "./grader";

export type Difficulty = "easy" | "medium" | "hard" | "extreme";

export const DIFFICULTIES: Difficulty[] = ["easy", "medium", "hard", "extreme"];

// Clue floors, as a fraction of n*n. Carving stops once the floor is hit, so
// the floor decides the clue count. These are ranges rather than fixed values
// so two puzzles of the same size and tier don't always land on the identical
// number of clues. "hard" and "extreme" have no floor — they carve as deep as
// their acceptance rule allows.
const CLUE_FLOOR: Partial<Record<Difficulty, [number, number]>> = {
  easy: [0.48, 0.6],
  medium: [0.3, 0.4],
};

export interface Puzzle {
  n: number;
  seed: string;
  difficulty: Difficulty;
  /** what the grader actually measured on the final puzzle */
  grade: Grade;
  /** region id (0..n-1) per cell, row-major */
  regions: number[];
  /** the unique solution, digits 1..n */
  solution: number[];
  /** givens: 0 = empty, 1..n = fixed digit */
  givens: number[];
  clues: number;
}

// A removal is kept only when the puzzle still has exactly one solution
// (checked with the exact solver), plus per-difficulty conditions:
//   easy    — stays solvable with naked+hidden singles, stops carving at a
//             generous clue floor
//   medium  — same rule, carved down to a lower floor
//   hard    — same rule, no floor: carved as deep as singles allow (the
//             hardest a puzzle can get while never needing a guess)
//   extreme — uniqueness only; singles stall, so solving needs search
function carve(
  n: number,
  regions: number[],
  solution: number[],
  difficulty: Difficulty,
  rand: ReturnType<typeof mulberry32>,
): number[] {
  const givens = solution.slice();
  const order = shuffle(
    Array.from({ length: n * n }, (_, i) => i),
    rand,
  );
  const range = CLUE_FLOOR[difficulty];
  const clueFloor = range
    ? Math.round(n * n * (range[0] + rand() * (range[1] - range[0])))
    : 0;
  let clues = n * n;

  for (const cell of order) {
    if (clues <= clueFloor) break;
    const saved = givens[cell];
    givens[cell] = 0;

    const unique = (() => {
      const res = countSolutions(n, regions, givens, 2);
      return res.count === 1 && !res.capped;
    })();

    const acceptable =
      unique &&
      (difficulty === "extreme" || solveWithSingles(n, regions, givens, true));

    if (acceptable) {
      clues--;
    } else {
      givens[cell] = saved;
    }
  }
  return givens;
}

function attempt(n: number, difficulty: Difficulty, seed: string, salt: number): Puzzle | null {
  const rand = mulberry32(hashSeed(`${seed}#${salt}`));

  const regions = generateRegions(n, rand);
  const solution = randomSolve(n, regions, new Array(n * n).fill(0), rand);
  if (!solution) return null; // partition admits no filling (rare) — retry

  const givens = carve(n, regions, solution, difficulty, rand);
  const grade = gradePuzzle(n, regions, givens);

  let clues = 0;
  for (const g of givens) if (g !== 0) clues++;

  return { n, seed, difficulty, grade, regions, solution, givens, clues };
}

export function generatePuzzle(n: number, difficulty: Difficulty, seed: string): Puzzle {
  let best: Puzzle | null = null;

  for (let salt = 0; salt < 40; salt++) {
    const p = attempt(n, difficulty, seed, salt);
    if (!p) continue;

    if (difficulty !== "extreme") {
      // carving already guarantees these stay solvable by singles alone;
      // the grade check is a safety net, not an expected rejection
      if (p.grade !== "search") return p;
      continue;
    }

    // extreme wants a puzzle that genuinely defeats singles. Small boards
    // often have none, so instead of settling for an arbitrary carve, keep
    // the tightest one seen — that way extreme is never easier than hard.
    if (p.grade === "search") return p;
    if (!best || p.clues < best.clues) best = p;
  }

  if (best) return best;
  // practically unreachable: no partition admitted a filling in 40 tries
  for (let salt = 40; ; salt++) {
    const p = attempt(n, "hard", seed, salt);
    if (p) return { ...p, difficulty };
  }
}
