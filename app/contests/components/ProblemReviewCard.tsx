"use client";

import type { ReactNode } from "react";
import MathMarkdown from "./MathMarkdown";
import type { AttemptProblem, ProblemImage } from "../lib/types";
import shared from "../contests.module.css";
import styles from "../review/[id]/review.module.css";

// The review unit for one problem. `gradingSlot` is the future home of the
// grading panel (self-grade + auto-check) — v1 never passes it, and nothing
// else here needs to change when it arrives.
export default function ProblemReviewCard({
  problem,
  images,
  index,
  gradingSlot,
  onRefreshImages,
}: {
  problem: AttemptProblem;
  images: ProblemImage[] | null;
  index: number;
  gradingSlot?: ReactNode;
  onRefreshImages?: () => void;
}) {
  const showRefresh =
    problem.imageCount > 0 && images !== null && images.length === 0 && onRefreshImages;

  return (
    <article className={styles.card}>
      <div className={styles.cardHeader}>
        <h2 className={styles.cardTitle}>Problem {index + 1}</h2>
        <span className={shared.badge}>
          {problem.competition}
          {problem.year !== null && ` ${problem.year}`}
        </span>
        <span className={shared.badge}>{problem.country}</span>
        <span className={shared.badgeAccent}>{problem.type}</span>
        {problem.flagged && <span className={styles.flagMark}>⚑ flagged</span>}
        {showRefresh && (
          <button type="button" className={styles.refreshBtn} onClick={onRefreshImages}>
            refresh figures
          </button>
        )}
      </div>

      <MathMarkdown markdown={problem.problemMarkdown} images={images} />

      <div className={styles.blockLabel}>Your working</div>
      {problem.notes.trim() !== "" ? (
        <pre className={styles.notesBlock}>{problem.notes}</pre>
      ) : (
        <div className={`${styles.notesBlock} ${styles.noNotes}`}>
          no notes from the contest
        </div>
      )}

      {problem.finalAnswer !== null && (
        <>
          <div className={styles.blockLabel}>Final answer</div>
          <div className={styles.answerBox}>
            <MathMarkdown markdown={problem.finalAnswer} images={images} />
          </div>
        </>
      )}

      <div className={styles.blockLabel}>
        {problem.solutionsMarkdown.length === 0
          ? "Solutions"
          : `Solutions (${problem.solutionsMarkdown.length})`}
      </div>
      {problem.solutionsMarkdown.length === 0 ? (
        <div className={styles.noSolutions}>
          No official solution in the dataset for this one.
        </div>
      ) : (
        problem.solutionsMarkdown.map((sol, i) => (
          <details key={i} className={styles.solution} open={i === 0}>
            <summary className={styles.solutionSummary}>
              Solution {i + 1} of {problem.solutionsMarkdown.length}
            </summary>
            <div className={styles.solutionBody}>
              <MathMarkdown markdown={sol} images={images} />
            </div>
          </details>
        ))
      )}

      {gradingSlot && <div className={styles.gradingSlot}>{gradingSlot}</div>}
    </article>
  );
}
