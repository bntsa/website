import type { Metadata } from "next";
import Link from "next/link";
import { COMPETITIONS } from "@/lib/competitions";
import ThemeToggle from "@/components/ThemeToggle";
import "katex/dist/katex.min.css";
import "./globals.css";
import "./components.css";
import "./math.css";

export const metadata: Metadata = {
  title: {
    default: "UniComp – university mathematics competitions",
    template: "%s · UniComp",
  },
  description:
    "An archive of problems, with official solutions and results from " +
    "international mathematics competitions for university students.",
};

// This is a nested layout under the site-wide root layout in app/layout.tsx,
// which already renders <html>/<body>. Rendering them again here produced two
// hoisted <body> nodes whose attributes disagreed between server and client
// (React 19 collapses them to one, but the reconciliation mismatches) — the
// source of the hydration warning. So this returns a fragment, exactly as the
// other sub-apps (amoebae, contests) do. The theme lives on documentElement,
// written by the root layout's boot script and the toggle, both already
// targeting it; the root <html> carries suppressHydrationWarning for it.
export default function UnicompLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <header className="site-header">
          <Link href="/" className="home-link" title="Back to bentsa.eu">
            ← bentsa.eu
          </Link>
          <div className="wrap">
            <Link href="/unicomp" className="brand">
              <span className="sigma">∑</span>
              <span>UniComp</span>
            </Link>
            <nav className="nav">
              <Link href="/unicomp/browse">Browse</Link>
              <Link href="/unicomp/competitions">Competitions</Link>
              <Link href="/unicomp/results">Results</Link>
              <Link href="/unicomp/about">About</Link>
              <ThemeToggle />
            </nav>
          </div>
        </header>
        <main>{children}</main>
        <footer className="site-footer">
          <div className="wrap">
            Problems and official solutions belong to the organisers of each
            competition archived here (
            {COMPETITIONS.map((c, i) => (
              <span key={c.slug}>
                {i > 0 ? ", " : ""}
                <a href={c.homepage} target="_blank" rel="noreferrer" title={c.name}>
                  {c.shortName}
                </a>
              </span>
            ))}
            ) and to the problem proposers named on each paper. This archive
            reproduces them for study; standings are mirrored from the
            organisers&rsquo; own sites.{" "}
            <Link href="/unicomp/about">How this archive was built →</Link>
          </div>
        </footer>
    </>
  );
}
