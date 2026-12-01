import type { Card, DeckSize, Suit } from "./cards";

/** Who is allowed to throw extra cards into an attack in progress. */
export type ThrowInRule = "attacker" | "neighbours" | "all";

/**
 * Cap on how many cards one bout may carry. `"hand"` means the only limit is
 * how many the defender can actually cover — the classic uncapped game.
 */
export type AttackCap = 4 | 5 | 6 | 8 | "hand";

export interface RoomConfig {
  deckSize: DeckSize;
  /** Show the remaining draw pile face up, in order. Off by default. */
  openDeck: boolean;
  throwIn: ThrowInRule;
  attackCap: AttackCap;
  /** Perevodnoy durak: bounce an unbeaten attack on to the next player. */
  allowTransfer: boolean;
  /** Seconds allowed per move; 0 disables the clock entirely. */
  moveSeconds: number;
}

export const DEFAULT_CONFIG: RoomConfig = {
  deckSize: 36,
  openDeck: false,
  throwIn: "neighbours",
  attackCap: 6,
  allowTransfer: false,
  moveSeconds: 0,
};

export const HAND_SIZE = 6;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;

export interface Player {
  id: string;
  name: string;
  /** Seat index, fixed at join time so replay order is stable. */
  seat: number;
}

/** A single attack card and the card that covered it, if any. */
export interface Pair {
  attack: Card;
  defence: Card | null;
  /** Who threw the attack card — shown as a tiny credit on the table. */
  by: string;
}

export interface FeedEntry {
  /** Monotonic within a game — one action can log several lines, so the
      action's sequence number is not unique enough to key a list by. */
  id: number;
  seq: number;
  text: string;
  /** Player the line is about, for colouring. */
  pid?: string;
}

export type Phase = "lobby" | "playing" | "over";

export interface GameState {
  phase: Phase;
  config: RoomConfig;
  seed: string;
  /** Bumped each time the table returns to the lobby so the reshuffle differs but stays deterministic. */
  round: number;
  hostId: string | null;
  players: Player[];
  /** Left the party for good; kept out of seating but not re-seated on return. */
  hands: Record<string, Card[]>;
  deck: Card[];
  discard: Card[];
  trumpSuit: Suit;
  /** Bottom card of the deck — visible to all, drawn last. */
  trumpCard: Card | null;
  table: Pair[];
  attackerId: string | null;
  defenderId: string | null;
  /** Cap for the bout in progress, resolved from `attackCap` + hand sizes. */
  attackLimit: number;
  /** Attackers who have declared themselves done for this bout. */
  passed: string[];
  /** Defender has given up; attackers may still pile on until they pass. */
  taking: boolean;
  /** Server clock at the start of the current move, for the timer. */
  turnStartedAt: number;
  /** Players who ran out of cards, in the order they got out. */
  finished: string[];
  /** The durak — set when the game ends. Null on a drawn game. */
  loserId: string | null;
  /** Players who walked away mid-game; dropped when the table returns to the lobby. */
  left: string[];
  feed: FeedEntry[];
}
