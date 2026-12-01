import Link from "next/link";
import {
  COMPETITIONS,
  competitionForProblem,
  joinNames,
  ordinal,
  paperName,
  problemName,
  venue,
} from "@/lib/competitions";
import { PROBLEMS, getProblem, preview, yearsFor } from "@/lib/problems";
import { resultsFor } from "@/lib/results";
import ProblemBody from "@/components/ProblemBody";
import SearchLauncher from "@/components/SearchLauncher";

const SAMPLES = ["imc-2025-d1-p1", "imc-1997-d1-p3", "imc-2016-d2-p2"];

/** Cards the "Recent editions" row can show. Kept to the widest breakpoint's
 *  column count — CSS hides the tail at narrower widths, so rendering more
 *  would only ever ship markup nobody sees. */
const RECENT_EDITIONS = 5;

export default function Home() {
  // Newest editions across every competition rather than one, so the row shows
  // what was actually added last. Ties break on the order in COMPETITIONS,
  // which interleaves the two while both run to the same year.
  const recent = COMPETITIONS.flatMap((c) =>
    yearsFor(c.slug).map((year) => ({
      competition: c,
      year,
      edition: c.editions.find((e) => e.year === year)!,
      problems: PROBLEMS.filter((p) => p.competition === c.slug && p.year === year)
        .length,
    })),
  )
    .sort((a, b) => b.year - a.year)
    .slice(0, RECENT_EDITIONS);
  const rankedRows = COMPETITIONS.reduce(
    (n, c) =>
      n +
      c.editions.reduce(
        (m, e) => m + (resultsFor(c.slug, e.year)?.individual?.rows.length ?? 0),
        0,
      ),
    0,
  );
  const withSolutions = PROBLEMS.filter(
    (p) => p.solution_image || p.solution_latex,
  ).length;

  return (
    <>
      <section className="hero">
        <div className="wrap">
          <p className="eyebrow">Problem archive</p>
          <h1>
            Every problem from the world&rsquo;s{" "}
            <em>university-level</em> science olympiads.
          </h1>
          <p className="hero-lead">
            Statements and official solutions, typeset exactly as the organisers
            published them, plus the scoreboards that went with them. Pick a
            competition, pick a year, start solving.
          </p>
          <SearchLauncher />
          <dl className="stats">
            <div>
              <dt>Competitions</dt>
              <dd>{COMPETITIONS.length}</dd>
            </div>
            <div>
              <dt>Editions</dt>
              <dd>
                {COMPETITIONS.reduce((n, c) => n + c.editions.length, 0)}
              </dd>
            </div>
            <div>
              <dt>Problems</dt>
              <dd>{PROBLEMS.length}</dd>
            </div>
            <div>
              <dt>With solutions</dt>
              <dd>{withSolutions}</dd>
            </div>
            <div>
              <dt>Ranked scores</dt>
              <dd>{rankedRows.toLocaleString("en-GB")}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="wrap section">
        <div className="section-head">
          <h2>Choose a competition</h2>
          <Link href="/unicomp/competitions" className="more">
            All competitions →
          </Link>
        </div>
        <div className="comp-grid">
          {COMPETITIONS.map((c) => {
            const first = c.editions[0];
            const last = c.editions[c.editions.length - 1];
            return (
              <Link
                key={c.slug}
                href={`/unicomp/competitions/${c.slug}`}
                className="card comp-card"
              >
                <div className="comp-card-top">
                  <span className="comp-tag">{c.shortName}</span>
                  <span className="muted">
                    {first.year}–{last.year}
                  </span>
                </div>
                <h3>{c.name}</h3>
                <p className="muted">{c.blurb}</p>
                <p className="comp-meta">
                  {c.editions.length} editions ·{" "}
                  {PROBLEMS.filter((p) => p.year >= first.year).length} problems
                </p>
              </Link>
            );
          })}
          <div className="card comp-card comp-card-empty">
            <span className="comp-tag comp-tag-muted">Soon</span>
            <h3>More contests</h3>
            <p className="muted">
              The dataset currently covers the{" "}
              {joinNames(COMPETITIONS.map((c) => c.shortName))}. More will be added soon.
            </p>
          </div>
        </div>
      </section>

      <section className="wrap section">
        <div className="section-head">
          <h2>Recent editions</h2>
          <Link href="/unicomp/competitions" className="more">
            All {COMPETITIONS.reduce((n, c) => n + c.editions.length, 0)} editions →
          </Link>
        </div>
        <div className="year-grid">
          {recent.map(({ competition: c, year, edition, problems }) => (
            <Link
              key={`${c.slug}-${year}`}
              href={`/unicomp/competitions/${c.slug}/${year}`}
              className="card year-card"
            >
              <span className="year-card-top">
                <span className="comp-tag comp-tag-sm">{c.shortName}</span>
                <span className="year-num">{year}</span>
              </span>
              <span className="muted year-sub">
                {ordinal(edition.edition)} · {venue(edition)}
              </span>
              <span className="muted year-sub">{problems} problems</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="wrap section">
        <div className="section-head">
          <h2>A few problems</h2>
          <Link href="/unicomp/browse" className="more">
            Browse everything →
          </Link>
        </div>
        <div className="sample-list">
          {SAMPLES.map((slug) => {
            const p = getProblem(slug);
            if (!p) return null;
            const c = competitionForProblem(p);
            const paper = paperName(c, p.day);
            return (
              <article key={slug} className="card sample">
                <header className="sample-head">
                  <Link href={`/unicomp/problems/${p.slug}`} className="sample-title">
                    {c.shortName} {p.year} · {paper ? `${paper} · ` : ""}
                    {problemName(c, p)}
                  </Link>
                  {p.points ? <span className="pill">{p.points} points</span> : null}
                </header>
                <ProblemBody
                  latex={p.statement_latex}
                  image={p.statement_image}
                  alt={
                    preview(p, 400) ||
                    `${c.shortName} ${p.year} ${problemName(c, p).toLowerCase()}`
                  }
                  maxWidth={680}
                />
              </article>
            );
          })}
        </div>
      </section>
    </>
  );
}
