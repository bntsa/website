"use client";

import { SUIT_GLYPH, SUIT_NAME, suitOf, type Card } from "../engine/cards";
import type { GameState } from "../engine/types";
import { CardBack, PlayingCard } from "./Card";
import styles from "../durak.module.css";

/** The stock, the turned trump, and how much has already been thrown away. */
export function Stock({ state }: { state: GameState }) {
  const { deck, trumpCard, trumpSuit, discard, config } = state;

  return (
    <div className={styles.stock}>
      <div className={styles.stockPile}>
        {deck.length === 0 || !trumpCard ? (
          <span className={styles.stockGone}>Stock gone</span>
        ) : config.openDeck ? (
          // Every remaining card is spread out below, so the pile is only here
          // to name the trump.
          <PlayingCard card={trumpCard} trump label={`Trump card, ${SUIT_NAME[trumpSuit]}`} />
        ) : (
          <>
            <PlayingCard
              card={trumpCard}
              trump
              className={styles.stockTrump}
              label={`Trump card, ${SUIT_NAME[trumpSuit]}`}
            />
            <CardBack />
          </>
        )}
      </div>

      <div className={styles.stockLabel}>
        <span className={styles.stockCount}>{deck.length}</span>
        <span>in the stock</span>
      </div>

      <div className={styles.stockLabel}>
        <span className={styles.trumpBadge}>
          <span aria-hidden="true">{SUIT_GLYPH[trumpSuit]}</span>
          <span className={styles.srOnly}>{SUIT_NAME[trumpSuit]}</span>
        </span>
        <span>trump</span>
      </div>

      <div className={styles.stockLabel}>
        <span className={styles.stockCount}>{discard.length}</span>
        <span>discarded</span>
      </div>

      {config.openDeck && deck.length > 0 && (
        <div className={styles.openDeck}>
          <span className={styles.openDeckHint}>Next out of the stock →</span>
          <div className={styles.fan}>
            {deck.map((card) => (
              <PlayingCard key={card} card={card} trump={suitOf(card) === trumpSuit} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface TableProps {
  state: GameState;
  /** Slots the selected card could cover — tap one to play there. */
  targets: number[];
  onCover: (slot: number) => void;
  emptyHint: string;
}

/** The bout in progress: attack cards, each with whatever covered it. */
export function TableCloth({ state, targets, onCover, emptyHint }: TableProps) {
  const { table, trumpSuit } = state;

  if (table.length === 0) {
    return (
      <div className={styles.table}>
        <p className={styles.tableEmpty}>{emptyHint}</p>
      </div>
    );
  }

  return (
    <div className={styles.table}>
      <div className={styles.pairs}>
        {table.map((pair, i) => {
          const isTarget = targets.includes(i);
          return (
            <div
              key={`${pair.attack}-${i}`}
              className={`${styles.pair} ${isTarget ? styles.pairTarget : ""} ${
                isTarget ? styles.pairOpen : ""
              }`}
              onClick={isTarget ? () => onCover(i) : undefined}
              role={isTarget ? "button" : undefined}
              tabIndex={isTarget ? 0 : undefined}
              onKeyDown={
                isTarget
                  ? (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onCover(i);
                      }
                    }
                  : undefined
              }
              aria-label={isTarget ? `Cover ${pair.attack}` : undefined}
            >
              <PlayingCard card={pair.attack} trump={suitOf(pair.attack) === trumpSuit} />
              {pair.defence && (
                <PlayingCard
                  card={pair.defence}
                  trump={suitOf(pair.defence) === trumpSuit}
                  className={styles.pairDefence}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export type { Card };
