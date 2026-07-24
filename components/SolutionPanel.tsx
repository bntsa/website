"use client";

import { useState } from "react";
import ProblemBody from "@/components/ProblemBody";
import type { ProblemImage } from "@/lib/problems";

/** Solutions start hidden so a problem page can be used to actually practise. */
export default function SolutionPanel({
  latex,
  image,
  alt,
}: {
  latex?: string;
  image?: ProblemImage;
  alt: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <section className="statement card solution-panel">
      <div className="solution-head">
        <h2 className="block-head">Official solution</h2>
        <button className="btn btn-small" onClick={() => setOpen(!open)}>
          {open ? "Hide" : "Reveal"}
        </button>
      </div>
      {open ? (
        <ProblemBody latex={latex} image={image} alt={alt} maxWidth={720} />
      ) : (
        <p className="muted solution-teaser">
          Hidden so you can work on the problem first.
        </p>
      )}
    </section>
  );
}
