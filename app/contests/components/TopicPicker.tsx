"use client";

import { useMemo } from "react";
import styles from "./facets.module.css";

export interface TopicCounts {
  byTopic: Map<string, number>; // exact 2-level topic -> problem count
  byLevel1: Map<string, number>; // level-1 group -> problem count (distinct problems)
}

// Selections mix level-1 names ("Geometry", matches the whole group) and exact
// 2-level strings ("Geometry > Circles").
export default function TopicPicker({
  topics,
  counts,
  selected,
  onChange,
}: {
  topics: string[]; // all 2-level topic strings from the index
  counts: TopicCounts;
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const groups = useMemo(() => {
    const byGroup = new Map<string, string[]>();
    for (const t of topics) {
      const level1 = t.split(" > ")[0];
      const list = byGroup.get(level1) ?? [];
      if (t !== level1) list.push(t);
      byGroup.set(level1, list);
    }
    return [...byGroup.entries()]
      .map(([level1, subs]) => ({ level1, subs: subs.sort() }))
      .sort(
        (a, b) =>
          (counts.byLevel1.get(b.level1) ?? 0) - (counts.byLevel1.get(a.level1) ?? 0),
      );
  }, [topics, counts]);

  const toggleLevel1 = (level1: string) => {
    if (selected.includes(level1)) {
      onChange(selected.filter((s) => s !== level1));
    } else {
      // selecting the whole group supersedes its individual sub-topics
      onChange([...selected.filter((s) => !s.startsWith(level1 + " > ")), level1]);
    }
  };

  const toggleSub = (sub: string) => {
    onChange(
      selected.includes(sub) ? selected.filter((s) => s !== sub) : [...selected, sub],
    );
  };

  return (
    <details className={styles.facet}>
      <summary className={styles.summary}>
        <span className={styles.summaryLabel}>Topics</span>
        <span className={styles.summaryState}>
          {selected.length === 0 ? "any" : selected.join(", ")}
        </span>
        {selected.length > 0 && (
          <button
            type="button"
            className={styles.clear}
            onClick={(e) => {
              e.preventDefault();
              onChange([]);
            }}
          >
            clear
          </button>
        )}
      </summary>
      <div className={styles.body}>
        <div className={styles.options}>
          {groups.map(({ level1, subs }) => {
            const groupSelected = selected.includes(level1);
            return (
              <details key={level1} className={styles.group}>
                <summary className={styles.groupHeader}>
                  <span className={styles.groupToggle}>▸</span>
                  <input
                    type="checkbox"
                    checked={groupSelected}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => toggleLevel1(level1)}
                  />
                  <span className={styles.optionName}>{level1}</span>
                  <span className={styles.optionCount}>
                    {counts.byLevel1.get(level1) ?? 0}
                  </span>
                </summary>
                <div className={styles.subOptions}>
                  {subs.map((sub) => (
                    <label key={sub} className={styles.option}>
                      <input
                        type="checkbox"
                        checked={groupSelected || selected.includes(sub)}
                        disabled={groupSelected}
                        onChange={() => toggleSub(sub)}
                      />
                      <span className={styles.optionName}>
                        {sub.split(" > ")[1] ?? sub}
                      </span>
                      <span className={styles.optionCount}>
                        {counts.byTopic.get(sub) ?? 0}
                      </span>
                    </label>
                  ))}
                </div>
              </details>
            );
          })}
        </div>
      </div>
    </details>
  );
}
