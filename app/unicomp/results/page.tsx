import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { COMPETITIONS } from "@/lib/competitions";
import PeopleSearch from "@/components/PeopleSearch";

export const metadata: Metadata = {
  title: "Results",
  description:
    "Individual and team standings for every edition, mirrored from the official competition sites.",
};

export default function ResultsIndex() {
  return (
    <div className="wrap section">
      <p className="eyebrow">Standings</p>
      <h1 className="page-title">Results</h1>
      <p className="page-lead muted">
        Search for a contestant or a university. Only the editions whose
        organisers publish machine-readable standings are searchable; where they
        published files or scans instead, those are linked from the edition
        rather than re-typed. Nothing here is reconstructed.
      </p>

      <Suspense fallback={<p className="muted">Loading…</p>}>
        <PeopleSearch
          competitions={COMPETITIONS.map(({ slug, shortName, format }) => ({
            slug,
            shortName,
            scoring: format.scoring,
          }))}
        />
      </Suspense>

      <p className="muted small">
        Looking for one edition rather than one person?{" "}
        <Link href="/unicomp/competitions" className="underline">
          Every competition, edition by edition →
        </Link>
      </p>
    </div>
  );
}
