"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { prizeClass, prizeShort, type IndividualRow } from "@/lib/results";

const PAGE = 60;

export default function ResultsTable({
  problems,
  rows,
  year,
}: {
  problems: string[];
  rows: IndividualRow[];
  year: number;
}) {
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(PAGE);

  const hasCity = rows.some((r) => r.city);
  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter((r) =>
      `${r.first} ${r.family} ${r.university} ${r.city}`
        .toLowerCase()
        .includes(term),
    );
  }, [q, rows]);

  const shown = filtered.slice(0, limit);

  return (
    <>
      <div className="table-controls">
        <input
          type="search"
          autoComplete="off"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setLimit(PAGE);
          }}
          placeholder="Filter by name or university"
          aria-label={`Filter ${year} results`}
        />
        <span className="muted small">
          {filtered.length.toLocaleString("en-GB")} of{" "}
          {rows.length.toLocaleString("en-GB")}
        </span>
      </div>

      <div className="results-table card">
        <table>
          <thead>
            <tr>
              <th className="num">#</th>
              <th>Contestant</th>
              <th className="col-drop">University</th>
              {hasCity ? <th className="col-drop">City</th> : null}
              {problems.map((p) => (
                <th key={p} className="num tight col-drop">
                  {p.replace("P", "")}
                </th>
              ))}
              <th className="num">Total</th>
              <th>Prize</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => (
              <tr key={`${r.pos}-${r.family}-${i}`}>
                <td className="num muted">{r.pos}</td>
                <td className="nowrap">
                  <Link
                    href={`/unicomp/results?person=${encodeURIComponent(`${r.first} ${r.family}`)}`}
                    className="namelink"
                  >
                    {r.first} {r.family}
                  </Link>
                  {/* Shown only once the University column is dropped, so the
                      affiliation survives the narrow layout. */}
                  {r.university ? (
                    <span className="row-uni">{r.university}</span>
                  ) : null}
                </td>
                <td className="muted uni-cell col-drop">
                  {r.university ? (
                    <Link
                      href={`/unicomp/results?uni=${encodeURIComponent(r.university)}`}
                      className="unilink"
                      title={r.university}
                    >
                      {r.university}
                    </Link>
                  ) : (
                    "–"
                  )}
                </td>
                {hasCity ? <td className="muted col-drop">{r.city}</td> : null}
                {r.scores.map((s, j) => (
                  <td
                    key={j}
                    className={`num tight col-drop ${s === 10 ? "full" : ""}`}
                  >
                    {s ?? "–"}
                  </td>
                ))}
                <td className="num strong">{r.total ?? "–"}</td>
                <td>
                  {r.prize ? (
                    (() => {
                      // A few years append the sponsor's gift on a second line.
                      // It is not a rank, and keeping it inside the badge made
                      // this column 300px wide on its own.
                      const [rank, ...gift] = r.prize.split("\n");
                      return (
                        <>
                          {/* Both spellings ship; CSS picks one by width, which
                              keeps the server and client markup identical. */}
                          <span className={`prize ${prizeClass(rank)}`}>
                            <span className="prize-long">{rank}</span>
                            <span className="prize-short">{prizeShort(rank)}</span>
                          </span>
                          {gift.length ? (
                            <span className="prize-gift col-drop">
                              {gift.join(" ")}
                            </span>
                          ) : null}
                        </>
                      );
                    })()
                  ) : (
                    <span className="muted">–</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Only rendered visible at the width where those columns are dropped. */}
      <p className="muted small table-hint">
        {`Per-problem marks${hasCity ? ", city" : ""} and university are on each contestant’s own page.`}
      </p>

      {limit < filtered.length ? (
        <button className="btn btn-wide" onClick={() => setLimit(limit + PAGE * 4)}>
          Show more ({(filtered.length - limit).toLocaleString("en-GB")} left)
        </button>
      ) : null}
    </>
  );
}
