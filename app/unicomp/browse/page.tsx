import type { Metadata } from "next";
import { Suspense } from "react";
import {
  competitionForProblem,
  paperName,
  problemLabel,
} from "@/lib/competitions";
import { SEARCH_ROWS } from "@/lib/problems";
import BrowseClient, { type RowLabel } from "@/components/BrowseClient";

export const metadata: Metadata = {
  title: "Browse",
  description:
    "Filter every archived competition problem by year, paper and keyword.",
};

export default function BrowsePage() {
  const labels: Record<string, RowLabel> = {};
  for (const r of SEARCH_ROWS) {
    const c = competitionForProblem(r);
    labels[r.slug] = {
      shortName: c.shortName,
      paper: paperName(c, r.day),
      problem: problemLabel(c, r),
      title: r.title,
    };
  }

  return (
    <div className="wrap section">
      <p className="eyebrow">Explorer</p>
      <h1 className="page-title">Browse problems</h1>
      <p className="page-lead muted">
        Full-text search runs over the statements as printed. Filters combine.
      </p>
      <Suspense fallback={<p className="muted">Loading…</p>}>
        <BrowseClient rows={SEARCH_ROWS} labels={labels} />
      </Suspense>
    </div>
  );
}
