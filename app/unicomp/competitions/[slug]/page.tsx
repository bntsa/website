import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { COMPETITIONS, getCompetition, ordinal, venue } from "@/lib/competitions";
import { problemsFor } from "@/lib/problems";
import { hasResults, hasScoreboard } from "@/lib/results";

export function generateStaticParams() {
  return COMPETITIONS.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const c = getCompetition((await params).slug);
  return c ? { title: c.shortName, description: c.blurb } : {};
}

export default async function CompetitionPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const c = getCompetition(slug);
  if (!c) notFound();

  const editions = [...c.editions].reverse();

  return (
    <div className="wrap section">
      <nav className="breadcrumb">
        <Link href="/unicomp/competitions">Competitions</Link>
        <span>/</span>
        <span>{c.shortName}</span>
      </nav>

      <p className="eyebrow">{c.shortName}</p>
      <h1 className="page-title">{c.name}</h1>
      <p className="page-lead muted">{c.blurb}</p>
      <p className="muted small">
        {c.audience} ·{" "}
        <a href={c.homepage} target="_blank" rel="noreferrer" className="underline">
          official site
        </a>
      </p>

      <h2 className="sub-head">Editions</h2>
      <div className="edition-table card">
        <table>
          <thead>
            <tr>
              <th>Year</th>
              <th>Edition</th>
              <th>Host</th>
              <th>Problems</th>
              <th>Results</th>
            </tr>
          </thead>
          <tbody>
            {editions.map((e) => {
              const count = problemsFor(c.slug, e.year).length;
              return (
                <tr key={e.year}>
                  <td>
                    <Link href={`/unicomp/competitions/${c.slug}/${e.year}`} className="strong">
                      {e.year}
                    </Link>
                  </td>
                  <td className="muted">{ordinal(e.edition)}</td>
                  <td className="muted">{venue(e)}</td>
                  <td>
                    {count ? (
                      <Link
                        href={`/unicomp/competitions/${c.slug}/${e.year}`}
                        className="underline"
                      >
                        {count} problems
                      </Link>
                    ) : e.paperUrl ? (
                      <a
                        href={e.paperUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="underline muted"
                      >
                        Scanned PDF ↗
                      </a>
                    ) : (
                      <span className="muted">–</span>
                    )}
                  </td>
                  <td>
                    {hasScoreboard(c.slug, e.year) ? (
                      <Link
                        href={`/unicomp/competitions/${c.slug}/${e.year}/results`}
                        className="underline"
                      >
                        {c.format.scoring === "team" ? "Standings" : "Scoreboard"}
                      </Link>
                    ) : hasResults(c.slug, e.year) ? (
                      <Link
                        href={`/unicomp/competitions/${c.slug}/${e.year}/results`}
                        className="underline muted"
                      >
                        Official files
                      </Link>
                    ) : (
                      <span className="muted">–</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
