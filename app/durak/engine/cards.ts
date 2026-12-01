/**
 * Card primitives for Durak.
 *
 * A card is a compact string, `<rank><suit>` — "6S", "10H", "14D". Rank is the
 * numeric value (11 = J, 12 = Q, 13 = K, 14 = A) so comparisons are plain `>`,
 * and the whole card fits in a JSON action without an object wrapper. Every
 * action in a room's log is stored as JSON, so terseness here is not vanity:
 * it is what keeps a full game's log small enough to replay on every poll.
 */

export type Suit = "S" | "H" | "D" | "C";
export type Card = string;

export const SUITS: Suit[] = ["S", "H", "D", "C"];

/** Deck sizes on offer. The number is how many cards, not the lowest rank. */
export type DeckSize = 20 | 24 | 36 | 52;

/** Lowest rank present in each deck size (all decks run up to the ace). */
const LOWEST_RANK: Record<DeckSize, number> = { 20: 10, 24: 9, 36: 6, 52: 2 };

export function rankOf(card: Card): number {
  return parseInt(card.slice(0, -1), 10);
}

export function suitOf(card: Card): Suit {
  return card.slice(-1) as Suit;
}

export function makeCard(rank: number, suit: Suit): Card {
  return `${rank}${suit}`;
}

const RANK_LABEL: Record<number, string> = {
  11: "J",
  12: "Q",
  13: "K",
  14: "A",
};

/** What gets printed on the card corner: "6", "10", "J", "A". */
export function rankLabel(card: Card): string {
  const r = rankOf(card);
  return RANK_LABEL[r] ?? String(r);
}

export const SUIT_GLYPH: Record<Suit, string> = {
  S: "♠",
  H: "♥",
  D: "♦",
  C: "♣",
};

export const SUIT_NAME: Record<Suit, string> = {
  S: "Spades",
  H: "Hearts",
  D: "Diamonds",
  C: "Clubs",
};

export function isRed(suit: Suit): boolean {
  return suit === "H" || suit === "D";
}

/** Human-readable card, used in the event feed: "10 of Hearts". */
export function cardName(card: Card): string {
  return `${rankLabel(card)}${SUIT_GLYPH[suitOf(card)]}`;
}

/** An ordered, unshuffled deck of the requested size. */
export function buildDeck(size: DeckSize): Card[] {
  const lowest = LOWEST_RANK[size];
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (let rank = lowest; rank <= 14; rank++) deck.push(makeCard(rank, suit));
  }
  return deck;
}

/**
 * Can `defence` beat `attack`? Same suit and higher, or any trump over a
 * non-trump. Trump-on-trump falls out of the first clause.
 */
export function beats(defence: Card, attack: Card, trump: Suit): boolean {
  const ds = suitOf(defence);
  const as = suitOf(attack);
  if (ds === as) return rankOf(defence) > rankOf(attack);
  return ds === trump;
}

/**
 * Sort order for a hand: trumps last (they are the cards you hoard), then by
 * suit, then by rank. Hands are open in this variant, so a stable, readable
 * order matters more than usual — everyone is reading everyone else's cards.
 */
export function sortHand(hand: Card[], trump: Suit): Card[] {
  const suitKey = (s: Suit) => (s === trump ? 9 : SUITS.indexOf(s));
  return [...hand].sort((a, b) => {
    const sa = suitKey(suitOf(a));
    const sb = suitKey(suitOf(b));
    if (sa !== sb) return sa - sb;
    return rankOf(a) - rankOf(b);
  });
}
