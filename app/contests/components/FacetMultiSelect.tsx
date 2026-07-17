"use client";

import { useMemo, useState } from "react";
import styles from "./facets.module.css";

export interface FacetOption {
  value: string;
  count: number;
}

const MAX_SHOWN = 120;

export default function FacetMultiSelect({
  label,
  options,
  selected,
  onChange,
}: {
  label: string;
  options: FacetOption[];
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const [query, setQuery] = useState("");

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const selectedSet = new Set(selected);
    const matching = q
      ? options.filter((o) => o.value.toLowerCase().includes(q))
      : options;
    // selected pinned on top, the rest by frequency
    return [...matching].sort((a, b) => {
      const sa = selectedSet.has(a.value) ? 1 : 0;
      const sb = selectedSet.has(b.value) ? 1 : 0;
      if (sa !== sb) return sb - sa;
      return b.count - a.count || a.value.localeCompare(b.value);
    });
  }, [options, query, selected]);

  const toggle = (value: string) => {
    onChange(
      selected.includes(value)
        ? selected.filter((v) => v !== value)
        : [...selected, value],
    );
  };

  return (
    <details className={styles.facet}>
      <summary className={styles.summary}>
        <span className={styles.summaryLabel}>{label}</span>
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
        <input
          type="search"
          className={styles.search}
          placeholder={`Search ${options.length} options…`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className={styles.options}>
          {shown.slice(0, MAX_SHOWN).map((o) => (
            <label key={o.value} className={styles.option}>
              <input
                type="checkbox"
                checked={selected.includes(o.value)}
                onChange={() => toggle(o.value)}
              />
              <span className={styles.optionName}>{o.value}</span>
              <span className={styles.optionCount}>{o.count}</span>
            </label>
          ))}
          {shown.length > MAX_SHOWN && (
            <div className={styles.more}>
              …{shown.length - MAX_SHOWN} more — refine the search
            </div>
          )}
          {shown.length === 0 && <div className={styles.more}>No matches.</div>}
        </div>
      </div>
    </details>
  );
}
