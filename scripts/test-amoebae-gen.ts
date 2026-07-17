// Generator stress test: npx tsx scripts/test-amoebae-gen.ts
// Verifies region validity, solution correctness, uniqueness, grade
// consistency, and reports timing per size/difficulty.

import { DIFFICULTIES, generatePuzzle, type Difficulty } from "../app/amoebae/engine/generator";
import { straightRegionFraction, validateRegions } from "../app/amoebae/engine/partition";
import { countSolutions } from "../app/amoebae/engine/solver";

function printRegions(regions: number[], n: number): void {
  const glyphs = "123456789";
  for (let r = 0; r < n; r++) {
    console.log(
      "   " +
        Array.from({ length: n }, (_, c) => glyphs[regions[r * n + c]]).join(" "),
    );
  }
}

function checkSolution(n: number, regions: number[], sol: number[]): boolean {
  const units: number[][] = [];
  for (let r = 0; r < n; r++) units.push(Array.from({ length: n }, (_, c) => r * n + c));
  for (let c = 0; c < n; c++) units.push(Array.from({ length: n }, (_, r) => r * n + c));
  const regCells: number[][] = Array.from({ length: n }, () => []);
  for (let i = 0; i < n * n; i++) regCells[regions[i]].push(i);
  units.push(...regCells);
  return units.every((u) => new Set(u.map((i) => sol[i])).size === n);
}

let failures = 0;
const RUNS = 6;
const straightStats: number[] = [];
// avg clue count per size per tier, to assert the ladder is ordered
const clueLadder: Record<number, Record<string, number>> = {};
// distinct clue counts seen per size+tier, to assert easy/medium vary
const clueSpread: Record<string, Set<number>> = {};

for (const n of [4, 5, 6, 7, 8, 9]) {
  clueLadder[n] = {};
  for (const difficulty of DIFFICULTIES) {
    const times: number[] = [];
    const clueCounts: number[] = [];
    const grades: Record<string, number> = {};

    for (let run = 0; run < RUNS; run++) {
      const seed = `test-${n}-${difficulty}-${run}`;
      const t0 = performance.now();
      const p = generatePuzzle(n, difficulty, seed);
      times.push(performance.now() - t0);
      clueCounts.push(p.clues);
      grades[p.grade] = (grades[p.grade] ?? 0) + 1;

      if (!validateRegions(p.regions, n)) {
        console.error(`FAIL regions ${seed}`);
        failures++;
      }
      const straight = straightRegionFraction(p.regions, n);
      straightStats.push(straight);
      // stripes-only boards mean the mutation chain never moved
      if (n >= 5 && straight === 1) {
        console.error(`FAIL all-stripes partition ${seed}`);
        failures++;
      }
      if (!checkSolution(n, p.regions, p.solution)) {
        console.error(`FAIL solution ${seed}`);
        failures++;
      }
      if (p.givens.some((g, i) => g !== 0 && g !== p.solution[i])) {
        console.error(`FAIL givens mismatch ${seed}`);
        failures++;
      }
      const cnt = countSolutions(n, p.regions, p.givens, 2);
      if (cnt.count !== 1 || cnt.capped) {
        console.error(`FAIL uniqueness ${seed}: count=${cnt.count} capped=${cnt.capped}`);
        failures++;
      }
      // only extreme is allowed to need guessing
      if (difficulty !== "extreme" && p.grade === "search") {
        console.error(`FAIL ${difficulty}-grade ${seed}: got search`);
        failures++;
      }
      // determinism: same seed → same puzzle
      const p2 = generatePuzzle(n, difficulty, seed);
      if (JSON.stringify(p2.givens) !== JSON.stringify(p.givens)) {
        console.error(`FAIL determinism ${seed}`);
        failures++;
      }
    }

    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    const max = Math.max(...times);
    const avgClues = clueCounts.reduce((a, b) => a + b, 0) / clueCounts.length;
    clueLadder[n][difficulty] = avgClues;
    clueSpread[`${n}-${difficulty}`] = new Set(clueCounts);
    console.log(
      `n=${n} ${difficulty.padEnd(7)} avg=${avg.toFixed(0).padStart(5)}ms max=${max
        .toFixed(0)
        .padStart(5)}ms clues=${avgClues.toFixed(1).padStart(5)}/${n * n} range=${Math.min(
        ...clueCounts,
      )}-${Math.max(...clueCounts)} grades=${JSON.stringify(grades)}`,
    );
  }

  // the ladder must be monotone: easy has the most clues, extreme the fewest
  const ladder = DIFFICULTIES.map((d) => clueLadder[n][d]);
  for (let i = 1; i < ladder.length; i++) {
    if (ladder[i] > ladder[i - 1]) {
      console.error(
        `FAIL ladder n=${n}: ${DIFFICULTIES[i]} (${ladder[i].toFixed(1)}) has more clues than ${
          DIFFICULTIES[i - 1]
        } (${ladder[i - 1].toFixed(1)})`,
      );
      failures++;
    }
  }
}

// easy and medium set a randomized clue floor, so repeated runs must not all
// land on the same clue count
for (const n of [6, 7, 8, 9]) {
  for (const d of ["easy", "medium"]) {
    if (clueSpread[`${n}-${d}`].size < 2) {
      console.error(`FAIL no clue variance for n=${n} ${d}: always ${[...clueSpread[`${n}-${d}`]][0]}`);
      failures++;
    }
  }
}

const avgStraight = straightStats.reduce((a, b) => a + b, 0) / straightStats.length;
console.log(`\navg straight-line region fraction: ${(avgStraight * 100).toFixed(1)}%`);
if (avgStraight > 0.35) {
  console.error("FAIL regions look too stripey overall");
  failures++;
}

console.log("\nsample 6x6 partition:");
printRegions(generatePuzzle(6, "medium", "shape-demo").regions, 6);
console.log("sample 9x9 partition:");
printRegions(generatePuzzle(9, "medium", "shape-demo").regions, 9);

console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
