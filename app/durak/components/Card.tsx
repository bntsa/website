"use client";

import { isRed, rankLabel, SUIT_GLYPH, SUIT_NAME, suitOf, type Card } from "../engine/cards";
import styles from "../durak.module.css";

export interface CardProps {
  card: Card;
  /** Highlight as a trump — every trump is worth spotting at a glance. */
  trump?: boolean;
  /** Dim cards that cannot be played from here. */
  muted?: boolean;
  selected?: boolean;
  /** Draws the attention ring: a card that is legal to play right now. */
  playable?: boolean;
  onClick?: () => void;
  /** Screen-reader label override; defaults to "Ten of Hearts". */
  label?: string;
  className?: string;
}

/** Screen readers should say "Queen of Spades", not "Q of Spades". */
const SPOKEN_RANK: Record<string, string> = {
  J: "Jack",
  Q: "Queen",
  K: "King",
  A: "Ace",
};

/**
 * One playing card.
 *
 * Everything scales off the `--cw` custom property set by whatever is holding
 * the card, so the same component is a 30px chip in an opponent's fan and a
 * 76px card in your own hand without a size prop threading through.
 */
export function PlayingCard({
  card,
  trump = false,
  muted = false,
  selected = false,
  playable = false,
  onClick,
  label,
  className,
}: CardProps) {
  const suit = suitOf(card);
  const rank = rankLabel(card);
  const classes = [
    styles.card,
    isRed(suit) ? styles.cardRed : styles.cardBlack,
    trump ? styles.cardTrump : "",
    muted ? styles.cardMuted : "",
    selected ? styles.cardSelected : "",
    playable ? styles.cardPlayable : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  const name = label ?? `${SPOKEN_RANK[rank] ?? rank} of ${SUIT_NAME[suit]}`;

  if (!onClick) {
    return (
      <div className={classes} role="img" aria-label={name}>
        <CardFace rank={rank} glyph={SUIT_GLYPH[suit]} />
      </div>
    );
  }

  return (
    <button type="button" className={classes} onClick={onClick} aria-label={name}>
      <CardFace rank={rank} glyph={SUIT_GLYPH[suit]} />
    </button>
  );
}

function CardFace({ rank, glyph }: { rank: string; glyph: string }) {
  return (
    <>
      <span className={styles.cardCorner} aria-hidden="true">
        <span className={styles.cardRank}>{rank}</span>
        <span className={styles.cardPip}>{glyph}</span>
      </span>
      <span className={styles.cardCentre} aria-hidden="true">
        {glyph}
      </span>
    </>
  );
}

/** A face-down card: the stock, when the party did not turn the deck face up. */
export function CardBack({ className }: { className?: string }) {
  return (
    <div className={[styles.card, styles.cardBack, className ?? ""].join(" ")} aria-hidden="true" />
  );
}
