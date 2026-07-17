"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { formatDate, formatDuration } from "../lib/format";
import {
  deleteAttempt,
  getMetaSnapshot,
  getServerMetaSnapshot,
  reconcile,
  subscribeStore,
} from "../lib/store";
import shared from "../contests.module.css";
import styles from "./history.module.css";

export default function HistoryScreen() {
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  useEffect(() => {
    reconcile();
  }, []);

  const meta = useSyncExternalStore(subscribeStore, getMetaSnapshot, getServerMetaSnapshot);
  const usedBytes = meta.attempts.reduce((s, x) => s + x.sizeBytes, 0);

  return (
    <div>
      <h1 className={shared.sectionTitle}>History</h1>
      <p className={shared.sectionSub}>
        Attempts live in this browser&apos;s local storage — nothing leaves your device.
      </p>

      {meta.attempts.length === 0 ? (
        <div className={styles.empty}>
          No contests yet.{" "}
          <Link href="/contests" className={shared.btnPrimary}>
            Start your first one
          </Link>
        </div>
      ) : (
        <div className={styles.list}>
          {meta.attempts.map((a) => {
            const isActive = a.status === "active";
            const href = isActive ? "/contests/run" : `/contests/review/${a.id}`;
            return (
              <Link key={a.id} href={href} className={styles.row}>
                <span className={styles.date}>{formatDate(a.createdAt)}</span>
                <span className={styles.comps}>
                  {a.competitions.join(", ") || "—"}
                </span>
                <span className={styles.facts}>
                  {a.nProblems} problem{a.nProblems === 1 ? "" : "s"} ·{" "}
                  {formatDuration(a.durationMin)}
                </span>
                {isActive ? (
                  <span className={styles.statusActive}>in progress</span>
                ) : (
                  <span className={shared.badge}>finished</span>
                )}
                {confirmingId === a.id ? (
                  <span
                    className={styles.confirmGroup}
                    onClick={(e) => e.preventDefault()}
                  >
                    delete?
                    <button
                      type="button"
                      className={styles.deleteBtn}
                      onClick={(e) => {
                        e.preventDefault();
                        deleteAttempt(a.id);
                        setConfirmingId(null);
                      }}
                    >
                      yes
                    </button>
                    <button
                      type="button"
                      className={styles.deleteBtn}
                      onClick={(e) => {
                        e.preventDefault();
                        setConfirmingId(null);
                      }}
                    >
                      no
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    className={styles.deleteBtn}
                    onClick={(e) => {
                      e.preventDefault();
                      setConfirmingId(a.id);
                    }}
                  >
                    delete
                  </button>
                )}
              </Link>
            );
          })}
        </div>
      )}

      <div className={styles.usage}>
        {meta.attempts.length} attempt{meta.attempts.length === 1 ? "" : "s"} ·{" "}
        {(usedBytes / 1024).toFixed(0)} KB of ~3,400 KB local storage used
      </div>
    </div>
  );
}
