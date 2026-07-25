"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import styles from "./surface.module.css";
import { BannerPlane } from "./Decor";

/**
 * Clicking the plane makes it barrel-roll and change what the banner says.
 * The messages cycle rather than shuffle, so the joke lands in order and the
 * server and the client always start on the same one.
 */
const BANNER = [
  "this is a plane",
  "do a barrel roll",
  "wheeeee!",
  "again? go on then",
  "still a plane",
  "banner space for hire",
  "ok, one more",
];

/** Matches the planeRoll animation in surface.module.css. */
const ROLL_MS = 900;

export default function Plane() {
  const [msg, setMsg] = useState(0);
  const [rolling, setRolling] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const roll = useCallback(() => {
    // Ignore clicks mid-roll: restarting the animation looks like a stutter,
    // and the banner would change twice for one visible manoeuvre.
    if (rolling) return;
    setRolling(true);
    timer.current = setTimeout(() => {
      setRolling(false);
      setMsg((m) => (m + 1) % BANNER.length);
    }, ROLL_MS);
  }, [rolling]);

  return (
    <div className={styles.planeTrack}>
      <div
        className={styles.planeCross}
        // Each planeCross iteration ends with the plane parked off-screen left
        // and restarts it off-screen right, so the banner can be put back to
        // its opening line here without anyone seeing it change.
        onAnimationIteration={(e) => {
          // planeBob and the propeller loop far more often and their events
          // bubble through here; only the crossing marks a lap.
          if (e.target === e.currentTarget) setMsg(0);
        }}
      >
        <div className={styles.planeBob}>
          <button
            type="button"
            className={`${styles.planeHit} ${rolling ? styles.planeRolling : ""}`}
            aria-label="Make the plane do a barrel roll"
            onClick={roll}
          >
            <BannerPlane className={styles.plane} text={BANNER[msg]} />
          </button>
        </div>
      </div>
    </div>
  );
}
