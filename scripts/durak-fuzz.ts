/**
 * Random-play soak test for the Durak rules engine.
 *
 * Every legal action is enumerated from the state itself, so the only thing
 * this can really catch is the thing that matters: a position from which no
 * player has a legal move, i.e. a table that has locked up. It also asserts the
 * card count is conserved — 36 cards in, 36 cards accounted for at every step.
 *
 *   npx tsx scripts/durak-fuzz.ts [games]
 */
import { hashSeed, mulberry32, type Rand } from "../app/amoebae/engine/rng";
import type { Action, StampedAction } from "../app/durak/engine/actions";
import {
  apply,
  canDefend,
  canPass,
  canTake,
  canTransfer,
  coverableSlots,
  emptyState,
  legalAttacks,
  maxPlayersFor,
} from "../app/durak/engine/reducer";
import type { GameState, RoomConfig } from "../app/durak/engine/types";
import { DEFAULT_CONFIG } from "../app/durak/engine/types";
import type { DeckSize } from "../app/durak/engine/cards";

function pick<T>(rand: Rand, arr: T[]): T {
  return arr[Math.floor(rand() * arr.length)];
}

/** Every move any player could make right now, as concrete actions. */
function legalMoves(s: GameState): Action[] {
  const out: Action[] = [];
  for (const p of s.players) {
    for (const card of legalAttacks(s, p.id)) out.push({ t: "attack", pid: p.id, card });
    if (canPass(s, p.id)) out.push({ t: "pass", pid: p.id });
    if (canTake(s, p.id)) out.push({ t: "take", pid: p.id });
    if (p.id === s.defenderId) {
      for (const card of s.hands[p.id]) {
        for (const slot of coverableSlots(s, card)) {
          if (canDefend(s, p.id, card, slot)) out.push({ t: "defend", pid: p.id, card, slot });
        }
        if (canTransfer(s, p.id, card)) out.push({ t: "transfer", pid: p.id, card });
      }
    }
  }
  return out;
}

function totalCards(s: GameState): number {
  const inHands = Object.values(s.hands).reduce((n, h) => n + h.length, 0);
  const onTable = s.table.reduce((n, p) => n + (p.defence ? 2 : 1), 0);
  return inHands + onTable + s.deck.length + s.discard.length;
}

function runGame(seedNo: number): { ok: true; moves: number } | { ok: false; why: string; state: GameState } {
  const rand = mulberry32(hashSeed(`fuzz${seedNo}`));
  const deckSize = pick(rand, [20, 24, 36, 52] as DeckSize[]);
  const config: RoomConfig = {
    ...DEFAULT_CONFIG,
    deckSize,
    throwIn: pick(rand, ["attacker", "neighbours", "all"] as const),
    attackCap: pick(rand, [4, 5, 6, 8, "hand"] as const),
    allowTransfer: rand() < 0.5,
    moveSeconds: 0,
  };
  const nPlayers = 2 + Math.floor(rand() * (maxPlayersFor(deckSize) - 1));

  let seq = 0;
  let s = emptyState();
  const stamp = (a: Action): StampedAction => ({ ...a, seq: ++seq, at: seq * 1000 });

  s = apply(s, stamp({ t: "create", pid: "p0", name: "P0", seed: `fuzz${seedNo}`, config }));
  for (let i = 1; i < nPlayers; i++) {
    s = apply(s, stamp({ t: "join", pid: `p${i}`, name: `P${i}` }));
  }
  s = apply(s, stamp({ t: "start", pid: "p0" }));
  if (s.phase !== "playing") return { ok: false, why: "did not start", state: s };

  const expected = totalCards(s);
  let moves = 0;
  while (s.phase === "playing") {
    const options = legalMoves(s);
    if (options.length === 0) return { ok: false, why: "deadlock: no legal move", state: s };
    const before = s;
    s = apply(s, stamp(pick(rand, options)));
    if (s === before) return { ok: false, why: "legal move was rejected", state: s };
    if (totalCards(s) !== expected) {
      return { ok: false, why: `card count ${totalCards(s)} != ${expected}`, state: s };
    }
    if (++moves > 5000) return { ok: false, why: "game never ended", state: s };
  }
  return { ok: true, moves };
}

const games = Number(process.argv[2] ?? 3000);
let totalMoves = 0;
for (let i = 0; i < games; i++) {
  const r = runGame(i);
  if (!r.ok) {
    console.error(`game ${i} FAILED: ${r.why}`);
    console.error(
      JSON.stringify(
        {
          config: r.state.config,
          phase: r.state.phase,
          attacker: r.state.attackerId,
          defender: r.state.defenderId,
          attackLimit: r.state.attackLimit,
          taking: r.state.taking,
          passed: r.state.passed,
          finished: r.state.finished,
          table: r.state.table,
          hands: r.state.hands,
          deck: r.state.deck.length,
        },
        null,
        2,
      ),
    );
    process.exit(1);
  }
  totalMoves += r.moves;
}
console.log(`OK — ${games} games, ${totalMoves} moves, ${(totalMoves / games).toFixed(1)} avg.`);
