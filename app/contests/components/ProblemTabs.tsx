"use client";

import styles from "./tabs.module.css";

export default function ProblemTabs({
  count,
  current,
  flagged,
  onSelect,
}: {
  count: number;
  current: number;
  flagged: boolean[];
  onSelect: (index: number) => void;
}) {
  return (
    <div className={styles.tabs}>
      {Array.from({ length: count }, (_, i) => (
        <button
          key={i}
          type="button"
          className={`${styles.tab} ${i === current ? styles.active : ""}`}
          onClick={() => onSelect(i)}
          aria-current={i === current}
        >
          {i + 1}
          {flagged[i] && <span className={styles.flagDot} aria-label="flagged" />}
        </button>
      ))}
    </div>
  );
}
