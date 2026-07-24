import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { COMPETITIONS, getCompetition, getEdition, ordinal, venue } from "@/lib/competitions";
import { problemsFor } from "@/lib/problems";
import { hasResults, prizeClass, resultsFor } from "@/lib/results";
import ResultsTable from "@/components/ResultsTable";

export function generateStaticParams() {
  return COMPETITIONS.flatMap((c) =>
    c.editions
      .filter((e) => hasResults(c.slug, e.year))
      .map((e) => ({ slug: c.slug, year: String(e.year) })),
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; year: string }>;
}): Promise<Metadata> {
  const { slug, year } = await params;
  const c = getCompetition(slug);
  return c
    ? {
        title: `${c.shortName} ${year} results`,
        description: `Individual and team standings for ${c.shortName} ${year}.`,
      }
    : {};
}

export default async function ResultsPage({
  params,
}: {
  params: Promise<{ slug: string; year: string }>;
}) {
  const { slug, year: yearStr } = await params;
  const year = Number(yearStr);
  const c = getCompetition(slug);
  const e = getEdition(slug, year);
  if (!c || !e) notFound();

  const r = resultsFor(c.slug, year);
  const individual = r?.individual ?? null;
  const teams = r?.teams ?? [];

  // Editions that weight every problem the same can say so; the ones that
  // scored problems individually (13, 15, 18 …) say nothing rather than lie.
  const marks = new Set(problemsFor(c.slug, year).map((p) => p.points));
  const maxMark = marks.size === 1 ? [...marks][0] : null;

  return (
    <div className="wrap-wide section">
      <nav className="breadcrumb">
        <Link href="/unicomp/competitions">Competitions</Link>
        <span>/</span>
        <Link href={`/unicomp/competitions/${c.slug}`}>{c.shortName}</Link>
        <span>/</span>
        <Link href={`/unicomp/competitions/${c.slug}/${year}`}>{year}</Link>
        <span>/</span>
        <span>Results</span>
      </nav>

      <p className="eyebrow">
        {ordinal(e.edition)} {c.shortName} · {venue(e)}
      </p>
      <h1 className="page-title">{year} results</h1>

      {individual?.rows.length ? (
        <>
          <p className="page-lead muted">
            {individual.rows.length.toLocaleString("en-GB")} ranked contestants.
            {maxMark ? ` Scores are out of ${maxMark} per problem.` : ""}
          </p>
          <ResultsTable
            problems={individual.problems}
            rows={individual.rows}
            year={year}
          />
        </>
      ) : teams.length ? null : (
        <p className="page-lead muted">
          The organisers published this year&rsquo;s standings as files rather
          than a web table, so they are linked below rather than mirrored.
        </p>
      )}

      {r?.links.length ? (
        <div className="card note">
          <h3>Official result files</h3>
          <ul className="link-list">
            {r.links.map((l) => (
              <li key={l.href}>
                <a href={l.href} target="_blank" rel="noreferrer" className="underline">
                  {l.label} ↗
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {teams.length && c.format.scoring === "team" ? (
        <section className="section">
          <h2 className="sub-head">Final standings</h2>
          <p className="muted small">
            {teams.length} teams. A team is ranked first by problems solved, then
            by the cumulative penalty time of its accepted submissions. Mirrored
            from the{" "}
            <a href="https://cphof.org/" target="_blank" rel="noreferrer" className="underline">
              Competitive Programming Hall of Fame
            </a>
            .
          </p>
          <ol className="team-list">
            {teams.map((t, i) => (
              <li key={`${t.name}-${i}`} className="card team-row">
                <div className={`team-rank${t.medal ? ` medal-${t.medal}` : ""}`}>
                  {t.rank || i + 1}
                </div>
                <div className="team-body">
                  <h3>
                    <Link
                      href={`/unicomp/results?who=${encodeURIComponent(t.university || t.name)}`}
                      className="unilink"
                    >
                      {t.university || t.name}
                    </Link>
                    {t.teamName ? (
                      <span className="muted team-nick"> · {t.teamName}</span>
                    ) : null}
                  </h3>
                  <p className="muted small">
                    {t.members.map((m, mi) => (
                      <span key={`${m.name}-${mi}`}>
                        {mi > 0 ? " · " : ""}
                        <Link
                          href={`/unicomp/results?person=${encodeURIComponent(m.name)}`}
                          className="unilink"
                        >
                          {m.name}
                        </Link>
                      </span>
                    ))}
                  </p>
                  {t.prize ? (
                    <p className="team-prize">
                      {t.prize.split(";").map((line, li) => (
                        <span key={li} className={`prize ${prizeClass(line)}`}>
                          {line.trim()}
                        </span>
                      ))}
                    </p>
                  ) : null}
                </div>
                <div className="team-score">
                  <span className="team-solved">{t.score}</span>
                  <span className="muted small">solved</span>
                  {t.penalty ? (
                    <span className="muted small team-penalty">{t.penalty} pen.</span>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : teams.length ? (
        <section className="section">
          <h2 className="sub-head">Team standings</h2>
          <p className="muted small">
            Team scores are unofficial: universities enter individually and the
            organisers rank them by their best students&rsquo; totals.
          </p>
          <ol className="team-list">
            {teams.map((t, i) => (
              <li key={`${t.name}-${i}`} className="card team-row">
                <div className="team-rank">{t.rank || i + 1}</div>
                <div className="team-body">
                  <h3>
                    <Link
                      href={`/unicomp/results?who=${encodeURIComponent(t.name)}`}
                      className="unilink"
                    >
                      {t.name}
                    </Link>
                  </h3>
                  <p className="muted small">
                    {t.members.map((m, mi) => (
                      <span key={`${m.name}-${mi}`}>
                        {mi > 0 ? " · " : ""}
                        {/* Leaders and deputies are listed alongside the
                            contestants but never appear in the standings. */}
                        {/^\d/.test(m.note) ? (
                          <Link
                            href={`/unicomp/results?person=${encodeURIComponent(m.name)}`}
                            className="unilink"
                          >
                            {m.name}
                          </Link>
                        ) : (
                          m.name
                        )}
                        {m.note ? ` (${m.note})` : ""}
                      </span>
                    ))}
                  </p>
                </div>
                <div className="team-score">{t.score}</div>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {r?.sources?.individual ? (
        <p className="muted small source-note">
          Mirrored from{" "}
          <a href={r.sources.individual} target="_blank" rel="noreferrer" className="underline">
            the official results page
          </a>
          .
        </p>
      ) : null}
    </div>
  );
}
