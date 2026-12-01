"use client";

import { sortHand, suitOf, type Card, type Suit } from "../engine/cards";
import type { Player } from "../engine/types";
import { PlayingCard } from "./Card";
import styles from "../durak.module.css";

export type SeatRole = "attack" | "defend" | "passed" | "out" | null;

interface Props {
  player: Player;
  hand: Card[];
  trump: Suit;
  role: SeatRole;
  online: boolean;
  /** 0–1 of the move clock left, or null when this seat is not on it. */
  clock: number | null;
}

const ROLE_LABEL: Record<Exclude<SeatRole, null>, string> = {
  attack: "Attacking",
  defend: "Defending",
  passed: "Done",
  out: "Out",
};

const ROLE_CLASS: Record<Exclude<SeatRole, null>, string> = {
  attack: styles.roleAttack,
  defend: styles.roleDefend,
  passed: styles.rolePassed,
  out: styles.rolePassed,
};

/**
 * One opponent: their name, what they are doing, and their whole hand face up —
 * which is the entire point of this variant, so the fan gets the space rather
 * than a card-count badge standing in for it.
 */
export function Seat({ player, hand, trump, role, online, clock }: Props) {
  const cards = sortHand(hand, trump);
  const seatClass = [
    styles.seat,
    role === "attack" ? styles.seatAttacker : "",
    role === "defend" ? styles.seatDefender : "",
    role === "out" ? styles.seatOut : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={seatClass}>
      <div className={styles.seatHead}>
        <span
          className={`${styles.seatDot} ${online ? "" : styles.seatDotAway}`}
          title={online ? "Connected" : "Not connected"}
          aria-label={online ? "Connected" : "Not connected"}
        />
        <span className={styles.seatName}>{player.name}</span>
        {role && (
          <span className={`${styles.seatRole} ${ROLE_CLASS[role]}`}>{ROLE_LABEL[role]}</span>
        )}
        <span className={styles.seatCount}>
          {cards.length} card{cards.length === 1 ? "" : "s"}
        </span>
      </div>

      {cards.length > 0 ? (
        <div className={`${styles.fan} ${styles.seatFan}`}>
          {cards.map((card) => (
            <PlayingCard key={card} card={card} trump={suitOf(card) === trump} />
          ))}
        </div>
      ) : (
        <div className={styles.seatEmpty}>
          {role === "out" ? "Out of the game." : "No cards."}
        </div>
      )}

      <div className={styles.clockBar} aria-hidden="true">
        {clock !== null && (
          <div
            className={`${styles.clockFill} ${clock < 0.25 ? styles.clockLow : ""}`}
            style={{ width: `${Math.max(0, Math.min(1, clock)) * 100}%` }}
          />
        )}
      </div>
    </div>
  );
}
