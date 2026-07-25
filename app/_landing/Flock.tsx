"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import styles from "./surface.module.css";
import { Poof, Seagull, type GullVariant } from "./Decor";

/**
 * The gulls, and what happens when you swat one. Each keeps flying its own
 * CSS track; clicking swaps the bird for a puff of cloud, and the bird only
 * comes back when its track wraps round off-screen — so the sky refills
 * without anyone ever watching a gull blink back into open air.
 */
const GULLS: { track: string; variant: GullVariant }[] = [
  { track: "gullA", variant: "white" },
  { track: "gullB", variant: "grey" },
  { track: "gullC", variant: "brown" },
  { track: "gullD", variant: "grey" },
  { track: "gullE", variant: "brown" },
];

/**
 * Only used when the crossing animation is not running (reduced motion), where
 * no lap ever completes and a swatted gull would otherwise be gone for good.
 */
const STATIC_RESPAWN_MS = 6000;

export default function Flock() {
  const [poofed, setPoofed] = useState<Record<number, boolean>>({});
  const tracks = useRef<(HTMLSpanElement | null)[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const revive = useCallback((i: number) => {
    setPoofed((p) => {
      if (!p[i]) return p;
      const next = { ...p };
      delete next[i];
      return next;
    });
  }, []);

  const poof = useCallback(
    (i: number) => {
      setPoofed((p) => (p[i] ? p : { ...p, [i]: true }));
      // Normally the lap wrap brings it back (see onAnimationIteration below).
      // With the track frozen there is no wrap to wait for, so fall back to a
      // timer — nothing is moving anyway, so nothing can fly in from the edge.
      const running = tracks.current[i]
        ?.getAnimations()
        .some((a) => a.playState === "running");
      if (!running) {
        timers.current.push(setTimeout(() => revive(i), STATIC_RESPAWN_MS));
      }
    },
    [revive],
  );

  return (
    <>
      {GULLS.map((g, i) => (
        <span
          key={g.track}
          ref={(el) => {
            tracks.current[i] = el;
          }}
          className={`${styles.gullTrack} ${styles[g.track]}`}
          // A lap ends with the track back off-screen at the far edge, so a
          // swatted gull put back here rejoins the flock out of sight and
          // flies in normally rather than popping up mid-sky.
          onAnimationIteration={(e) => {
            // gullBob and the wingbeats loop far more often and their events
            // bubble through here; only the crossing marks a lap.
            if (e.target === e.currentTarget) revive(i);
          }}
        >
          <span className={styles.gullBob}>
            <button
              type="button"
              className={styles.gullHit}
              // Already-poofed birds are out of the tab order and untouchable
              // until they come back, so a stray second click cannot restart
              // the animation mid-puff.
              disabled={!!poofed[i]}
              aria-label="Swat the seagull"
              onClick={() => poof(i)}
            >
              {poofed[i] ? (
                <Poof className={styles.poof} />
              ) : (
                <Seagull className={styles.gullSvg} variant={g.variant} />
              )}
            </button>
          </span>
        </span>
      ))}
    </>
  );
}
