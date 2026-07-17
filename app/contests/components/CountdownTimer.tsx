"use client";

import { formatClock } from "../lib/format";
import styles from "./timer.module.css";

const WARN_MS = 10 * 60_000;
const CRITICAL_MS = 60_000;

export default function CountdownTimer({ remainingMs }: { remainingMs: number }) {
  const state =
    remainingMs <= CRITICAL_MS ? styles.critical : remainingMs <= WARN_MS ? styles.warn : "";
  return (
    <span className={`${styles.timer} ${state}`} role="timer" aria-live="off">
      {formatClock(remainingMs)}
    </span>
  );
}
