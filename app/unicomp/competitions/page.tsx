import Link from "next/link";
import type { Metadata } from "next";
import { COMPETITIONS } from "@/lib/competitions";
import { PROBLEMS, yearsFor } from "@/lib/problems";

export const metadata: Metadata = {
  title: "Competitions",
  description: "University-level science competitions covered by the archive.",
};

export default function CompetitionsPage() {
  return (
    <div className="wrap section">
      <p className="eyebrow">Index</p>
      <h1 className="page-title">Competitions</h1>
      <p className="page-lead muted">
        Each competition keeps its own numbering, paper structure and scoring, so
        the archive stores them separately rather than flattening everything into
        one list.
      </p>

      <div className="comp-list">
        {COMPETITIONS.map((c) => {
          const years = c.editions.map((e) => e.year);
          const count = PROBLEMS.filter((p) => p.competition === c.slug).length;
          // Coverage can lag the competition's history; say so rather than
          // leaving a reader to work it out from two numbers.
          const onFile = yearsFor(c.slug);
          return (
            <article key={c.slug} className="card comp-row">
              <div>
                <div className="comp-card-top">
                  <span className="comp-tag">{c.shortName}</span>
                  <span className="muted">
                    {years[0]}–{years[years.length - 1]}
                  </span>
                </div>
                <h2>
                  <Link href={`/unicomp/competitions/${c.slug}`}>{c.name}</Link>
                </h2>
                <p className="muted">{c.blurb}</p>
                <p className="comp-meta">{c.audience}</p>
                {onFile.length && onFile.length < years.length ? (
                  <p className="muted small">
                    Problems on file for {onFile.length} of {years.length}{" "}
                    editions ({onFile.at(-1)}
                    {onFile.length > 1 ? `–${onFile[0]}` : ""})
                    {c.editions.some((e) => e.paperUrl)
                      ? "; earlier finals link the official scan"
                      : ""}
                    .
                  </p>
                ) : null}
              </div>
              <dl className="comp-figures">
                <div>
                  <dt>Editions</dt>
                  <dd>{c.editions.length}</dd>
                </div>
                <div>
                  <dt>Problems</dt>
                  <dd>{count}</dd>
                </div>
                <div>
                  <dt>Papers</dt>
                  <dd>
                    {c.format.papers} per edition
                  </dd>
                </div>
              </dl>
            </article>
          );
        })}
      </div>
    </div>
  );
}
