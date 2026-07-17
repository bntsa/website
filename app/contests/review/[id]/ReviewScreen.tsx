"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import ProblemReviewCard from "../../components/ProblemReviewCard";
import { buildShareLink, formatClock, formatDate, formatDuration } from "../../lib/format";
import { fetchImages, getSessionImages } from "../../lib/hf";
import {
  getAttemptSnapshot,
  getServerAttemptSnapshot,
  reconcile,
  subscribeStore,
} from "../../lib/store";
import { useHydrated } from "../../lib/useHydrated";
import type { Attempt, ProblemImage } from "../../lib/types";
import shared from "../../contests.module.css";
import styles from "./review.module.css";

export default function ReviewScreen({ attemptId }: { attemptId: string }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [copied, setCopied] = useState(false);
  const [imgVersion, setImgVersion] = useState(0);
  const [failedRows, setFailedRows] = useState<ReadonlySet<number>>(new Set());

  useEffect(() => {
    reconcile();
  }, []);

  const attempt = useSyncExternalStore(
    subscribeStore,
    () => getAttemptSnapshot(attemptId),
    getServerAttemptSnapshot,
  );

  // an attempt that is still running belongs on the runner screen
  useEffect(() => {
    if (attempt?.status === "active") router.replace("/contests/run");
  }, [attempt, router]);

  const loadFigures = useCallback((a: Attempt) => {
    for (const p of a.problems) {
      if (p.imageCount === 0 || getSessionImages(p.rowIdx)) continue;
      fetchImages(p.rowIdx, p.id).then((imgs) => {
        if (imgs === null) {
          setFailedRows((prev) => new Set(prev).add(p.rowIdx));
        }
        setImgVersion((v) => v + 1);
      });
    }
  }, []);

  useEffect(() => {
    if (attempt && attempt.status === "finished") loadFigures(attempt);
  }, [attempt, loadFigures]);

  if (!hydrated || attempt?.status === "active") {
    return <div className={styles.loading}>Loading review…</div>;
  }

  if (!attempt) {
    return (
      <div>
        <h1 className={shared.sectionTitle}>Review</h1>
        <div className={shared.noticeError}>
          Attempt not found in this browser&apos;s storage — it may have been pruned
          or belong to a different device.
        </div>
        <p>
          <Link href="/contests/history" className={shared.btn}>
            Back to history
          </Link>
        </p>
      </div>
    );
  }

  const timeUsedMs = (attempt.finishedAt ?? attempt.endsAt) - attempt.startedAt;
  const autoFinished = attempt.finishedAt === attempt.endsAt;

  const copyShareLink = async () => {
    const url = `${window.location.origin}${buildShareLink(attempt)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this link:", url);
    }
  };

  const imagesFor = (rowIdx: number, imageCount: number): ProblemImage[] | null => {
    void imgVersion;
    if (imageCount === 0) return [];
    return getSessionImages(rowIdx) ?? (failedRows.has(rowIdx) ? [] : null);
  };

  return (
    <div>
      <div className={styles.headerRow}>
        <h1 className={shared.sectionTitle}>Review</h1>
        <button type="button" className={shared.btn} onClick={copyShareLink}>
          {copied ? "Link copied ✓" : "Copy share link"}
        </button>
      </div>
      <div className={styles.meta}>
        <span>{formatDate(attempt.createdAt)}</span>
        <span className={styles.dot}>·</span>
        <span>
          {attempt.problems.length} problem{attempt.problems.length === 1 ? "" : "s"}
        </span>
        <span className={styles.dot}>·</span>
        <span>{formatDuration(attempt.durationMin)} limit</span>
        <span className={styles.dot}>·</span>
        <span>
          {formatClock(timeUsedMs)} used{autoFinished && " (time ran out)"}
        </span>
        {attempt.seed && (
          <>
            <span className={styles.dot}>·</span>
            <span className={shared.badge}>seed {attempt.seed}</span>
          </>
        )}
      </div>

      <div className={styles.cards}>
        {attempt.problems.map((p, i) => (
          <ProblemReviewCard
            key={p.id}
            problem={p}
            images={imagesFor(p.rowIdx, p.imageCount)}
            index={i}
            onRefreshImages={() => {
              setFailedRows(new Set());
              loadFigures(attempt);
            }}
          />
        ))}
      </div>
    </div>
  );
}
