import { hashSeed, mulberry32, shuffle } from "@/app/amoebae/engine/rng";
import type { StampedAction } from "./actions";
import {
  beats,
  buildDeck,
  cardName,
  rankOf,
  sortHand,
  suitOf,
  type Card,
} from "./cards";
import {
  DEFAULT_CONFIG,
  HAND_SIZE,
  MAX_PLAYERS,
  MIN_PLAYERS,
  type GameState,
  type Pair,
  type Player,
} from "./types";

/* -------------------------------------------------------------------------- */
/* state construction                                                          */
/* -------------------------------------------------------------------------- */

export function emptyState(): GameState {
  return {
    phase: "lobby",
    config: DEFAULT_CONFIG,
    seed: "",
    round: 0,
    hostId: null,
    players: [],
    hands: {},
    deck: [],
    discard: [],
    trumpSuit: "S",
    trumpCard: null,
    table: [],
    attackerId: null,
    defenderId: null,
    attackLimit: 0,
    passed: [],
    taking: false,
    turnStartedAt: 0,
    finished: [],
    loserId: null,
    left: [],
    feed: [],
  };
}

/** How many players a deck can seat and still leave a card to turn for trump. */
export function maxPlayersFor(deckSize: number): number {
  return Math.min(MAX_PLAYERS, Math.floor((deckSize - 1) / HAND_SIZE));
}

/* -------------------------------------------------------------------------- */
/* seat + turn helpers                                                         */
/* -------------------------------------------------------------------------- */

/** Players still in the game, in seat order. */
export function activePlayers(s: GameState): Player[] {
  return s.players.filter((p) => !s.finished.includes(p.id));
}

/** The next active player clockwise from `pid`, skipping anyone in `skip`. */
function nextActive(s: GameState, pid: string, skip: string[] = []): string | null {
  const ring = activePlayers(s).filter((p) => !skip.includes(p.id));
  if (ring.length === 0) return null;
  const from = s.players.find((p) => p.id === pid)?.seat ?? -1;
  return (ring.find((p) => p.seat > from) ?? ring[0]).id;
}

/** Ranks showing on the table — the set a throw-in has to match. */
export function tableRanks(s: GameState): Set<number> {
  const ranks = new Set<number>();
  for (const pair of s.table) {
    ranks.add(rankOf(pair.attack));
    if (pair.defence) ranks.add(rankOf(pair.defence));
  }
  return ranks;
}

function uncovered(s: GameState): number {
  return s.table.filter((p) => !p.defence).length;
}

/**
 * Who may add cards to the bout in progress. `neighbours` is the common table
 * rule: the attacker, plus whoever sits immediately after the defender.
 */
export function eligibleThrowers(s: GameState): string[] {
  if (!s.attackerId || !s.defenderId) return [];
  const active = activePlayers(s).map((p) => p.id);
  if (s.config.throwIn === "all") return active.filter((id) => id !== s.defenderId);

  const ids = new Set<string>([s.attackerId]);
  if (s.config.throwIn === "neighbours") {
    const after = nextActive(s, s.defenderId);
    if (after) ids.add(after);
  }
  return active.filter((id) => ids.has(id) && id !== s.defenderId);
}

/* -------------------------------------------------------------------------- */
/* legality                                                                    */
/* -------------------------------------------------------------------------- */

export function canAttack(s: GameState, pid: string, card: Card): boolean {
  if (s.phase !== "playing" || !s.defenderId || pid === s.defenderId) return false;
  if (!s.hands[pid]?.includes(card)) return false;
  if (s.table.length >= s.attackLimit) return false;
  if (s.table.length === 0) return pid === s.attackerId;
  if (!eligibleThrowers(s).includes(pid)) return false;
  if (!tableRanks(s).has(rankOf(card))) return false;
  // Never put out more than the defender could possibly cover.
  if (!s.taking && uncovered(s) >= (s.hands[s.defenderId]?.length ?? 0)) return false;
  return true;
}

export function canDefend(s: GameState, pid: string, card: Card, slot: number): boolean {
  if (s.phase !== "playing" || pid !== s.defenderId || s.taking) return false;
  if (!s.hands[pid]?.includes(card)) return false;
  const pair = s.table[slot];
  if (!pair || pair.defence) return false;
  return beats(card, pair.attack, s.trumpSuit);
}

/**
 * Perevod: bounce the whole attack on to the next player with a card of the
 * matching rank. Only before anything has been covered, and only if the new
 * defender could actually face the enlarged attack.
 */
export function canTransfer(s: GameState, pid: string, card: Card): boolean {
  if (!s.config.allowTransfer) return false;
  if (s.phase !== "playing" || pid !== s.defenderId || s.taking) return false;
  if (!s.hands[pid]?.includes(card)) return false;
  if (s.table.length === 0 || s.table.some((p) => p.defence)) return false;
  const rank = rankOf(s.table[0].attack);
  if (rankOf(card) !== rank) return false;
  if (s.table.some((p) => rankOf(p.attack) !== rank)) return false;
  const next = nextActive(s, pid, [pid]);
  if (!next) return false;
  return (s.hands[next]?.length ?? 0) > s.table.length;
}

export function canTake(s: GameState, pid: string): boolean {
  return s.phase === "playing" && pid === s.defenderId && !s.taking && uncovered(s) > 0;
}

export function canPass(s: GameState, pid: string): boolean {
  if (s.phase !== "playing" || s.table.length === 0) return false;
  if (!eligibleThrowers(s).includes(pid) || s.passed.includes(pid)) return false;
  // Passing only means something once the defender has settled the bout:
  // either they took it, or every attack is covered.
  return s.taking || uncovered(s) === 0;
}

/** Cards in `pid`'s hand that could legally go on the table right now. */
export function legalAttacks(s: GameState, pid: string): Card[] {
  return (s.hands[pid] ?? []).filter((c) => canAttack(s, pid, c));
}

/** Attack slots that `card` could cover. */
export function coverableSlots(s: GameState, card: Card): number[] {
  const out: number[] = [];
  s.table.forEach((pair, i) => {
    if (!pair.defence && beats(card, pair.attack, s.trumpSuit)) out.push(i);
  });
  return out;
}

/** Whose move the clock is on: the defender, or everyone still to speak. */
export function onTheClock(s: GameState): string[] {
  if (s.phase !== "playing") return [];
  if (!s.taking && uncovered(s) > 0) return s.defenderId ? [s.defenderId] : [];
  return eligibleThrowers(s).filter(
    (id) => !s.passed.includes(id) && legalAttacks(s, id).length > 0,
  );
}

/** Move deadline on the server clock, or null when the game is untimed. */
export function deadlineOf(s: GameState): number | null {
  if (s.phase !== "playing" || s.config.moveSeconds <= 0) return null;
  if (onTheClock(s).length === 0) return null;
  return s.turnStartedAt + s.config.moveSeconds * 1000;
}

/* -------------------------------------------------------------------------- */
/* bout mechanics                                                              */
/* -------------------------------------------------------------------------- */

function boutLimit(s: GameState, defenderId: string): number {
  const cap =
    s.config.attackCap === "hand" ? Number.MAX_SAFE_INTEGER : s.config.attackCap;
  return Math.min(cap, s.hands[defenderId]?.length ?? 0);
}

function say(s: GameState, seq: number, text: string, pid?: string) {
  const id = (s.feed[s.feed.length - 1]?.id ?? 0) + 1;
  s.feed.push({ id, seq, text, pid });
  if (s.feed.length > 60) s.feed.splice(0, s.feed.length - 60);
}

function nameOf(s: GameState, pid: string | null | undefined): string {
  return s.players.find((p) => p.id === pid)?.name ?? "Someone";
}

/**
 * Is the bout over? It ends when nobody who is allowed to add a card still
 * wants to — or can. Ending on the latter saves a round of pointless "done"
 * clicks when no one is holding a matching rank, which with open cards
 * everyone at the table can already see for themselves.
 */
function boutSettled(s: GameState): boolean {
  if (s.table.length === 0) return false;
  if (!s.taking && uncovered(s) > 0) return false;
  return eligibleThrowers(s).every(
    (id) => s.passed.includes(id) || legalAttacks(s, id).length === 0,
  );
}

/** Deal back up to six — attacker first, defender last — while the stock lasts. */
function refill(s: GameState, attackerId: string, defenderId: string) {
  const ring = activePlayers(s).map((p) => p.id);
  if (ring.length === 0) return;
  const start = Math.max(0, ring.indexOf(attackerId));
  const order: string[] = [];
  for (let i = 0; i < ring.length; i++) {
    const id = ring[(start + i) % ring.length];
    if (id !== defenderId) order.push(id);
  }
  if (ring.includes(defenderId)) order.push(defenderId);

  for (const id of order) {
    while (s.deck.length > 0 && s.hands[id].length < HAND_SIZE) {
      s.hands[id].push(s.deck.shift() as Card);
    }
  }
}

function endBout(s: GameState, seq: number, at: number) {
  const defenderId = s.defenderId as string;
  const attackerId = s.attackerId as string;
  const cards = s.table.flatMap((p) => (p.defence ? [p.attack, p.defence] : [p.attack]));
  const tookCards = s.taking;

  if (tookCards) {
    s.hands[defenderId] = [...(s.hands[defenderId] ?? []), ...cards];
    say(
      s,
      seq,
      `${nameOf(s, defenderId)} picks up ${cards.length} card${cards.length === 1 ? "" : "s"}.`,
      defenderId,
    );
  } else {
    s.discard.push(...cards);
    say(s, seq, `${nameOf(s, defenderId)} beat the attack.`, defenderId);
  }

  s.table = [];
  s.passed = [];
  s.taking = false;

  refill(s, attackerId, defenderId);

  // With the stock gone, an empty hand means you are out.
  if (s.deck.length === 0) {
    const ring = activePlayers(s);
    const order = [
      ...ring.filter((p) => p.id !== defenderId),
      ...ring.filter((p) => p.id === defenderId),
    ];
    for (const p of order) {
      if (s.hands[p.id].length === 0) {
        s.finished.push(p.id);
        say(s, seq, `${p.name} is out.`, p.id);
      }
    }
  }

  const remaining = activePlayers(s);
  if (remaining.length <= 1) {
    s.phase = "over";
    s.loserId = remaining[0]?.id ?? null;
    s.attackerId = null;
    s.defenderId = null;
    s.turnStartedAt = at;
    say(
      s,
      seq,
      s.loserId
        ? `${nameOf(s, s.loserId)} is the durak!`
        : "Everyone went out together — no durak.",
      s.loserId ?? undefined,
    );
    return;
  }

  // Beat the attack and you attack next; take it and your turn is skipped.
  const nextAttacker = tookCards
    ? (nextActive(s, defenderId, [defenderId]) ?? remaining[0].id)
    : s.finished.includes(defenderId)
      ? (nextActive(s, defenderId) ?? remaining[0].id)
      : defenderId;

  s.attackerId = nextAttacker;
  s.defenderId = nextActive(s, nextAttacker, [nextAttacker]) ?? nextAttacker;
  s.attackLimit = boutLimit(s, s.defenderId);
  s.turnStartedAt = at;
}

function settle(s: GameState, seq: number, at: number) {
  if (boutSettled(s)) endBout(s, seq, at);
}

/* -------------------------------------------------------------------------- */
/* dealing                                                                     */
/* -------------------------------------------------------------------------- */

function deal(s: GameState, at: number, seq: number) {
  const rand = mulberry32(hashSeed(`${s.seed}#${s.round}`));
  const cards = shuffle(buildDeck(s.config.deckSize), rand);
  const seats = [...s.players].sort((a, b) => a.seat - b.seat);

  s.hands = {};
  for (const p of seats) s.hands[p.id] = [];
  let i = 0;
  for (let n = 0; n < HAND_SIZE; n++) {
    for (const p of seats) s.hands[p.id].push(cards[i++]);
  }

  s.deck = cards.slice(i);
  s.trumpCard = s.deck[s.deck.length - 1] ?? null;
  s.trumpSuit = suitOf(s.trumpCard ?? cards[cards.length - 1]);
  s.discard = [];
  s.table = [];
  s.passed = [];
  s.taking = false;
  s.finished = [];
  s.loserId = null;
  s.left = [];
  s.phase = "playing";

  // Lowest trump leads; if the trump suit was dealt to nobody, the first seat does.
  let opener = seats[0].id;
  let lowest = Infinity;
  for (const p of seats) {
    for (const c of s.hands[p.id]) {
      if (suitOf(c) === s.trumpSuit && rankOf(c) < lowest) {
        lowest = rankOf(c);
        opener = p.id;
      }
    }
  }

  s.attackerId = opener;
  s.defenderId = nextActive(s, opener, [opener]) ?? opener;
  s.attackLimit = boutLimit(s, s.defenderId);
  s.turnStartedAt = at;
  say(
    s,
    seq,
    lowest === Infinity
      ? `${nameOf(s, opener)} leads.`
      : `${nameOf(s, opener)} leads with the lowest trump.`,
    opener,
  );
}

/* -------------------------------------------------------------------------- */
/* the reducer                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Apply one logged action, returning the previous state untouched when the
 * action is illegal. Two clients racing on the same move is normal here, and
 * every replica drops the loser identically, so the replicas stay convergent.
 */
export function apply(prev: GameState, action: StampedAction): GameState {
  const s: GameState = structuredClone(prev);
  const { seq, at } = action;

  switch (action.t) {
    case "create": {
      if (prev.seed) return prev;
      s.seed = action.seed;
      s.config = action.config;
      s.hostId = action.pid;
      s.players = [{ id: action.pid, name: action.name, seat: 0 }];
      s.hands[action.pid] = [];
      say(s, seq, `${action.name} opened the table.`, action.pid);
      return s;
    }

    case "join": {
      if (s.phase !== "lobby") return prev;
      if (s.players.some((p) => p.id === action.pid)) return prev;
      if (s.players.length >= maxPlayersFor(s.config.deckSize)) return prev;
      const seat = s.players.reduce((m, p) => Math.max(m, p.seat), -1) + 1;
      s.players.push({ id: action.pid, name: action.name, seat });
      s.hands[action.pid] = [];
      if (!s.hostId) s.hostId = action.pid;
      say(s, seq, `${action.name} sat down.`, action.pid);
      return s;
    }

    case "rename": {
      const p = s.players.find((x) => x.id === action.pid);
      const name = action.name.trim().slice(0, 18);
      if (!p || !name) return prev;
      p.name = name;
      return s;
    }

    case "leave": {
      const p = s.players.find((x) => x.id === action.pid);
      if (!p) return prev;

      if (s.phase !== "playing") {
        s.players = s.players.filter((x) => x.id !== action.pid);
        delete s.hands[action.pid];
        if (s.hostId === action.pid) s.hostId = s.players[0]?.id ?? null;
        say(s, seq, `${p.name} left.`, action.pid);
        return s;
      }

      // Mid-game: their cards go to the discard and the rotation closes over
      // the gap, so the remaining players can keep playing.
      if (s.finished.includes(action.pid)) return prev;
      s.discard.push(...s.hands[action.pid]);
      s.hands[action.pid] = [];
      s.finished.push(action.pid);
      s.left.push(action.pid);
      if (s.hostId === action.pid) {
        s.hostId = s.players.find((x) => x.id !== action.pid)?.id ?? null;
      }
      say(s, seq, `${p.name} walked away from the table.`, action.pid);

      const remaining = activePlayers(s);
      if (remaining.length <= 1) {
        // Walking out on the last opponent forfeits: the leaver is the durak,
        // not whoever happened to be left sitting there.
        s.phase = "over";
        s.loserId = action.pid;
        s.attackerId = null;
        s.defenderId = null;
        s.turnStartedAt = at;
        say(s, seq, `${p.name} is the durak!`, action.pid);
        return s;
      }
      if (action.pid === s.defenderId || action.pid === s.attackerId) {
        s.discard.push(
          ...s.table.flatMap((x) => (x.defence ? [x.attack, x.defence] : [x.attack])),
        );
        s.table = [];
        s.passed = [];
        s.taking = false;
        const anchor = action.pid === s.attackerId ? s.defenderId : s.attackerId;
        s.attackerId =
          anchor && !s.finished.includes(anchor) ? anchor : remaining[0].id;
        s.defenderId = nextActive(s, s.attackerId, [s.attackerId]) ?? s.attackerId;
        s.attackLimit = boutLimit(s, s.defenderId);
        s.turnStartedAt = at;
      }
      return s;
    }

    case "config": {
      if (s.phase !== "lobby" || action.pid !== s.hostId) return prev;
      if (s.players.length > maxPlayersFor(action.config.deckSize)) return prev;
      s.config = action.config;
      return s;
    }

    case "start": {
      if (s.phase !== "lobby" || action.pid !== s.hostId) return prev;
      if (s.players.length < MIN_PLAYERS) return prev;
      if (s.players.length > maxPlayersFor(s.config.deckSize)) return prev;
      deal(s, at, seq);
      return s;
    }

    case "attack": {
      if (!canAttack(s, action.pid, action.card)) return prev;
      s.hands[action.pid] = s.hands[action.pid].filter((c) => c !== action.card);
      const pair: Pair = { attack: action.card, defence: null, by: action.pid };
      s.table.push(pair);
      s.passed = []; // a new card reopens the floor to everyone
      s.turnStartedAt = at;
      say(s, seq, `${nameOf(s, action.pid)} plays ${cardName(action.card)}.`, action.pid);
      settle(s, seq, at);
      return s;
    }

    case "defend": {
      if (!canDefend(s, action.pid, action.card, action.slot)) return prev;
      s.hands[action.pid] = s.hands[action.pid].filter((c) => c !== action.card);
      s.table[action.slot].defence = action.card;
      s.passed = [];
      s.turnStartedAt = at;
      say(
        s,
        seq,
        `${nameOf(s, action.pid)} covers with ${cardName(action.card)}.`,
        action.pid,
      );
      settle(s, seq, at);
      return s;
    }

    case "transfer": {
      if (!canTransfer(s, action.pid, action.card)) return prev;
      const next = nextActive(s, action.pid, [action.pid]) as string;
      s.hands[action.pid] = s.hands[action.pid].filter((c) => c !== action.card);
      s.table.push({ attack: action.card, defence: null, by: action.pid });
      s.attackerId = action.pid;
      s.defenderId = next;
      s.attackLimit = boutLimit(s, next);
      s.passed = [];
      s.turnStartedAt = at;
      say(s, seq, `${nameOf(s, action.pid)} passes it to ${nameOf(s, next)}.`, action.pid);
      return s;
    }

    case "take": {
      if (!canTake(s, action.pid)) return prev;
      s.taking = true;
      s.passed = [];
      s.turnStartedAt = at;
      say(s, seq, `${nameOf(s, action.pid)} is taking.`, action.pid);
      settle(s, seq, at);
      return s;
    }

    case "pass": {
      if (!canPass(s, action.pid)) return prev;
      s.passed.push(action.pid);
      s.turnStartedAt = at;
      settle(s, seq, at);
      return s;
    }

    case "timeout": {
      const deadline = deadlineOf(s);
      if (deadline === null || at < deadline) return prev;

      // Nobody has led yet, so there is no bout to close — the attacker simply
      // gets their lowest card played for them and the game moves on.
      if (s.table.length === 0) {
        const attackerId = s.attackerId as string;
        const card = sortHand(s.hands[attackerId] ?? [], s.trumpSuit)[0];
        if (!card) return prev;
        s.hands[attackerId] = s.hands[attackerId].filter((c) => c !== card);
        s.table.push({ attack: card, defence: null, by: attackerId });
        s.passed = [];
        s.turnStartedAt = at;
        say(
          s,
          seq,
          `${nameOf(s, attackerId)} ran out of time — ${cardName(card)} leads.`,
          attackerId,
        );
        settle(s, seq, at);
        return s;
      }

      if (!s.taking && uncovered(s) > 0) {
        s.taking = true;
        s.passed = [];
        say(s, seq, `${nameOf(s, s.defenderId)} ran out of time and takes.`, s.defenderId ?? undefined);
      } else {
        for (const id of eligibleThrowers(s)) {
          if (!s.passed.includes(id)) s.passed.push(id);
        }
        say(s, seq, "Time — the bout is closed.");
      }
      s.turnStartedAt = at;
      settle(s, seq, at);
      return s;
    }

    case "lobby": {
      // Back to the screen everyone first loaded into: same code, same seats,
      // rules editable again. Any seated player can ask; the first one wins and
      // the rest are no-ops, so racing clients cannot double-reset the table.
      if (s.phase !== "over") return prev;
      if (!s.players.some((p) => p.id === action.pid)) return prev;
      s.players = s.players.filter((p) => !s.left.includes(p.id));
      for (const id of s.left) delete s.hands[id];
      if (!s.players.some((p) => p.id === s.hostId)) s.hostId = s.players[0]?.id ?? null;
      s.round += 1;
      s.phase = "lobby";
      s.hands = Object.fromEntries(s.players.map((p) => [p.id, []]));
      s.deck = [];
      s.discard = [];
      s.trumpCard = null;
      s.table = [];
      s.attackerId = null;
      s.defenderId = null;
      s.attackLimit = 0;
      s.passed = [];
      s.taking = false;
      s.finished = [];
      s.left = [];
      s.loserId = null;
      say(s, seq, "Back at the table.");
      return s;
    }
  }
}

/** Replay a whole log from scratch. */
export function replay(log: StampedAction[]): GameState {
  return log.reduce(apply, emptyState());
}
