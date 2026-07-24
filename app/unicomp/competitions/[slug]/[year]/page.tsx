import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import {
  COMPETITIONS,
  getCompetition,
  getEdition,
  ordinal,
  paperName,
  problemName,
  venue,
  whenHeld,
} from "@/lib/competitions";
import { preview, problemsFor } from "@/lib/problems";
import { hasResults, hasScoreboard, topTeams, topThree } from "@/lib/results";
import ProblemBody from "@/components/ProblemBody";

export function generateStaticParams() {
  return COMPETITIONS.flatMap((c) =>
    c.editions.map((e) => ({ slug: c.slug, year: String(e.year) })),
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
        title: `${c.shortName} ${year}`,
        description: `All problems and official solutions from ${c.shortName} ${year}.`,
      }
    : {};
}

export default async function YearPage({
  params,
}: {
  params: Promise<{ slug: string; year: string }>;
}) {
  const { slug, year: yearStr } = await params;
  const year = Number(yearStr);
  const c = getCompetition(slug);
  const e = getEdition(slug, year);
  if (!c || !e) notFound();

  const problems = problemsFor(c.slug, year);
  const days = [...new Set(problems.map((p) => p.day))].sort((a, b) => a - b);
  const held = whenHeld(e);
  const podium = topThree(c.slug, year);
  const topTeamList = podium.length ? [] : topTeams(c.slug, year);

  return (
    <div className="wrap section">
      <nav className="breadcrumb">
        <Link href="/unicomp/competitions">Competitions</Link>
        <span>/</span>
        <Link href={`/unicomp/competitions/${c.slug}`}>{c.shortName}</Link>
        <span>/</span>
        <span>{year}</span>
      </nav>

      <div className="year-head">
        <div>
          <p className="eyebrow">
            {ordinal(e.edition)} {c.shortName}
          </p>
          <h1 className="page-title">
            {c.shortName} {year}
          </h1>
          <p className="page-lead muted">
            {venue(e)}
            {held ? ` · ${held}` : ""} · {problems.length} problems
            {days.length > 1 ? ` across ${days.length} papers` : ""}
          </p>
        </div>
        {hasScoreboard(c.slug, year) || hasResults(c.slug, year) ? (
          <Link href={`/unicomp/competitions/${c.slug}/${year}/results`} className="btn">
            {hasScoreboard(c.slug, year)
              ? c.format.scoring === "team"
                ? "View standings"
                : "View scoreboard"
              : "Official result files"}{" "}
            →
          </Link>
        ) : null}
      </div>

      {podium.length ? (
        <div className="podium card">
          <span className="eyebrow">Top of the individual standings</span>
          <ol>
            {podium.map((r, i) => (
              <li key={`${r.family}-${i}`}>
                <span className="podium-pos">{r.pos}</span>
                <span className="podium-name">
                  {r.first} {r.family}
                </span>
                <span className="muted podium-univ">{r.university}</span>
                <span className="podium-score">{r.total}</span>
              </li>
            ))}
          </ol>
        </div>
      ) : topTeamList.length ? (
        <div className="podium card">
          <span className="eyebrow">Top of the standings</span>
          <ol>
            {topTeamList.map((t, i) => (
              <li key={`${t.name}-${i}`}>
                <span className={`podium-pos${t.medal ? ` medal-${t.medal}` : ""}`}>
                  {t.rank || i + 1}
                </span>
                <span className="podium-name">
                  {t.university || t.name}
                  {t.teamName ? (
                    <span className="muted podium-nick"> · {t.teamName}</span>
                  ) : null}
                </span>
                <span className="muted podium-univ">
                  {t.members.map((m) => m.name).join(", ")}
                </span>
                <span className="podium-score">{t.score}</span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {problems.length === 0 ? (
        <div className="card note">
          {e.paperUrl ? (
            <>
              <h3>Problems available as a scan</h3>
              <p className="muted">
                This edition&rsquo;s paper predates {c.shortName} 1991 and exists
                only as a scan of the printed original – too rough to transcribe
                faithfully, so it is linked rather than reproduced here.
              </p>
              <p>
                <a
                  href={e.paperUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="underline"
                >
                  Official {c.shortName} {year} problem set (PDF) ↗
                </a>
              </p>
            </>
          ) : (
            <p className="muted">
              No problems from this edition are on file yet.{" "}
              <a href={c.homepage} target="_blank" rel="noreferrer" className="underline">
                The organisers publish them themselves ↗
              </a>
            </p>
          )}
        </div>
      ) : null}

      {days.map((day) => {
        const list = problems.filter((p) => p.day === day);
        const paperDate = e.papers?.[day - 1];
        return (
          <section key={day} className="paper">
            <div className="paper-head">
              <h2>{paperName(c, day) ?? "Problems"}</h2>
              <span className="muted">
                {paperDate ? `${paperDate} ${year} · ` : ""}
                {list.length} problems
              </span>
            </div>
            <ol className="problem-list">
              {list.map((p) => (
                <li key={p.slug} className="card problem-item">
                  <header className="problem-item-head">
                    <Link href={`/unicomp/problems/${p.slug}`} className="problem-item-title">
                      {problemName(c, p)}
                      {p.title ? <span className="problem-item-name"> · {p.title}</span> : null}
                    </Link>
                    <span className="problem-item-tags">
                      {p.points ? <span className="pill">{p.points} pts</span> : null}
                    </span>
                  </header>
                  <ProblemBody
                    latex={p.statement_latex}
                    image={p.statement_image}
                    alt={
                      preview(p, 400) ||
                      `${c.shortName} ${year} ${problemName(c, p).toLowerCase()}`
                    }
                    maxWidth={720}
                  />
                </li>
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
