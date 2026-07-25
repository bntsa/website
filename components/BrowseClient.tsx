"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import type { SearchRow } from "@/lib/problems";

const PAGE = 40;

/**
 * How one row is titled – resolved on the server, because the rules live with
 * the competition and the browser has no business loading that table.
 */
export type RowLabel = {
  shortName: string;
  paper: string | null;
  problem: string;
  title?: string;
};

export default function BrowseClient({
  rows,
  labels,
}: {
  rows: SearchRow[];
  /** Row title parts, keyed by problem slug. */
  labels: Record<string, RowLabel>;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [day, setDay] = useState<0 | 1 | 2>(0);
  const [decade, setDecade] = useState<number | 0>(0);
  const [limit, setLimit] = useState(PAGE);

  const years = useMemo(
    () => [...new Set(rows.map((r) => r.year))].sort((a, b) => b - a),
    [rows],
  );
  const decades = useMemo(
    () => [...new Set(years.map((y) => Math.floor(y / 10) * 10))].sort((a, b) => b - a),
    [years],
  );

  const results = useMemo(() => {
    const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return rows.filter((r) => {
      if (day && r.day !== day) return false;
      if (decade && Math.floor(r.year / 10) * 10 !== decade) return false;
      return terms.every((t) => r.haystack.includes(t));
    });
  }, [rows, q, day, decade]);

  function update(next: string) {
    setQ(next);
    setLimit(PAGE);
    const url = next.trim() ? `/unicomp/browse?q=${encodeURIComponent(next.trim())}` : "/unicomp/browse";
    router.replace(url, { scroll: false });
  }

  const active = day !== 0 || decade !== 0 || q.trim() !== "";

  return (
    <>
      <div className="filters card">
        <input
          className="filter-search"
          type="search"
          // Firefox restores field values on back/forward before React
          // hydrates, which desynchronises this controlled input from the
          // server-rendered value. The state is restored from the URL anyway.
          autoComplete="off"
          value={q}
          onChange={(e) => update(e.target.value)}
          placeholder="Search statements – e.g. “symmetric matrix”, “convex”, “prime”"
          aria-label="Search problem statements"
        />
        <div className="filter-row">
          <span className="filter-label">Paper</span>
          {([0, 1, 2] as const).map((d) => (
            <button
              key={d}
              className={`chip ${day === d ? "chip-on" : ""}`}
              onClick={() => {
                setDay(d);
                setLimit(PAGE);
              }}
            >
              {d === 0 ? "Both" : `Day ${d}`}
            </button>
          ))}
        </div>
        <div className="filter-row">
          <span className="filter-label">Years</span>
          <button
            className={`chip ${decade === 0 ? "chip-on" : ""}`}
            onClick={() => {
              setDecade(0);
              setLimit(PAGE);
            }}
          >
            All
          </button>
          {decades.map((d) => (
            <button
              key={d}
              className={`chip ${decade === d ? "chip-on" : ""}`}
              onClick={() => {
                setDecade(d);
                setLimit(PAGE);
              }}
            >
              {d}s
            </button>
          ))}
        </div>
        {active ? (
          <button
            className="chip chip-clear"
            onClick={() => {
              setDay(0);
              setDecade(0);
              update("");
            }}
          >
            Clear filters
          </button>
        ) : null}
      </div>

      <p className="result-count muted">
        {results.length.toLocaleString("en-GB")} problem
        {results.length === 1 ? "" : "s"}
        {q.trim() ? ` matching “${q.trim()}”` : ""}
      </p>

      <ul className="browse-list">
        {results.slice(0, limit).map((r) => (
          <li key={r.slug}>
            <Link href={`/unicomp/problems/${r.slug}`} className="card browse-item">
              <div className="browse-item-head">
                <span className="browse-id">
                  {labels[r.slug].shortName} {r.year}
                  {labels[r.slug].paper ? ` · ${labels[r.slug].paper}` : ""} ·{" "}
                  {labels[r.slug].problem}
                  {labels[r.slug].title ? (
                    <span className="browse-id-name"> · {labels[r.slug].title}</span>
                  ) : null}
                </span>
                {r.points ? <span className="pill">{r.points} pts</span> : null}
              </div>
              <p className="browse-preview">
                {r.preview || (
                  <span className="muted">Image-only source ({r.year} paper)</span>
                )}
              </p>
            </Link>
          </li>
        ))}
      </ul>

      {limit < results.length ? (
        <button className="btn btn-wide" onClick={() => setLimit(limit + PAGE * 2)}>
          Show more ({results.length - limit} left)
        </button>
      ) : null}

      {results.length === 0 ? (
        <p className="muted empty">
          Nothing matched. A handful of papers were printed with fonts that carry
          no text layer, and any problem left untranscribed from those never
          appears in keyword results.
        </p>
      ) : null}
    </>
  );
}
