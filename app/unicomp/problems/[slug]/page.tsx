import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import {
  competitionForProblem,
  getEdition,
  ordinal,
  paperName,
  problemName,
  venue,
} from "@/lib/competitions";
import { PROBLEMS, getProblem, neighbours, preview } from "@/lib/problems";
import ProblemBody from "@/components/ProblemBody";
import SolutionPanel from "@/components/SolutionPanel";

export function generateStaticParams() {
  return PROBLEMS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const p = getProblem((await params).slug);
  if (!p) return {};
  const c = competitionForProblem(p);
  const paper = paperName(c, p.day);
  return {
    title: `${c.shortName} ${p.year} ${paper ? `${paper} ` : ""}${problemName(c, p)}`,
    description:
      preview(p, 160) ||
      `${problemName(c, p)} from the ${p.year} ${c.shortName}.`,
  };
}

export default async function ProblemPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const p = getProblem((await params).slug);
  if (!p) notFound();

  const c = competitionForProblem(p);
  const e = getEdition(c.slug, p.year);
  const { prev, next } = neighbours(p);
  const paper = paperName(c, p.day);
  const alt =
    preview(p, 500) ||
    `${c.shortName} ${p.year} ${problemName(c, p).toLowerCase()}`;

  return (
    <div className="wrap-narrow section">
      <nav className="breadcrumb">
        <Link href={`/unicomp/competitions/${c.slug}`}>{c.shortName}</Link>
        <span>/</span>
        <Link href={`/unicomp/competitions/${c.slug}/${p.year}`}>{p.year}</Link>
        <span>/</span>
        <span>
          {paper ? `${paper}, ` : ""}
          {problemName(c, p)}
        </span>
      </nav>

      <header className="problem-head">
        <h1 className="page-title">
          {c.shortName} {p.year} · {problemName(c, p)}
          {p.title ? <span className="problem-title-name"> · {p.title}</span> : null}
        </h1>
        <div className="meta-row">
          {paper ? <span className="pill">{paper}</span> : null}
          {p.points ? <span className="pill">{p.points} points</span> : null}
          {e ? (
            <span className="pill">
              {ordinal(e.edition)} {c.shortName} · {venue(e)}
            </span>
          ) : null}
        </div>
      </header>

      <section className="statement card">
        <h2 className="block-head">Statement</h2>
        <ProblemBody
          latex={p.statement_latex}
          image={p.statement_image}
          alt={alt}
          maxWidth={720}
        />
      </section>

      {p.solution_latex || p.solution_image ? (
        <SolutionPanel
          latex={p.solution_latex}
          image={p.solution_image}
          alt={
            p.text_ok
              ? p.solution_text.slice(0, 500)
              : `Official solution to ${c.shortName} ${p.year} ${problemName(c, p).toLowerCase()}`
          }
        />
      ) : (
        <p className="muted">No official solution in the source collection.</p>
      )}

      {p.proposer ? (
        <p className="muted small proposer">Proposed by {p.proposer}.</p>
      ) : null}

      {!p.statement_latex ? (
        <p className="muted small">
          Shown as a crop of the original paper – the statement carries a figure
          that a transcript cannot stand in for.
        </p>
      ) : null}

      {!p.text_ok && !p.statement_latex ? (
        <p className="muted small warn">
          The {p.year} paper embeds a font with no text layer, so this problem
          has no searchable transcript – the images above are the original
          typesetting.
        </p>
      ) : null}

      <nav className="prevnext">
        {prev ? (
          <Link href={`/unicomp/problems/${prev.slug}`} className="card prevnext-link">
            <span className="muted small">Previous</span>
            <span>
              {paperName(c, prev.day) ? `${paperName(c, prev.day)} · ` : ""}
              {problemName(c, prev)}
            </span>
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link
            href={`/unicomp/problems/${next.slug}`}
            className="card prevnext-link prevnext-next"
          >
            <span className="muted small">Next</span>
            <span>
              {paperName(c, next.day) ? `${paperName(c, next.day)} · ` : ""}
              {problemName(c, next)}
            </span>
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </div>
  );
}
