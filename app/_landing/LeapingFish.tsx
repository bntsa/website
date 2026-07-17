"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./surface.module.css";
import { Fish } from "./Decor";

// The leap itself is the 12s CSS animation cycle; this component re-rolls a
// random horizontal spot and jump direction at every iteration boundary
// (when the fish is resting hidden below the waterline, so the move is
// never visible). Initial state is fixed for hydration safety; randomness
// only kicks in client-side after the first cycle.
export default function LeapingFish() {
  const zoneRef = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState({ left: 60, flip: false });

  useEffect(() => {
    const el = zoneRef.current;
    if (!el) return;
    const reroll = () =>
      setSpot({ left: 5 + Math.random() * 80, flip: Math.random() < 0.5 });
    el.addEventListener("animationiteration", reroll);
    return () => el.removeEventListener("animationiteration", reroll);
  }, []);

  return (
    <div
      ref={zoneRef}
      className={styles.leapZone}
      style={{
        left: `clamp(10px, ${spot.left}%, calc(100% - 250px))`,
        transform: spot.flip ? "scaleX(-1)" : undefined,
      }}
      aria-hidden="true"
    >
      <div className={styles.leapX}>
        <div className={styles.leapY}>
          <Fish className={styles.leapFish} />
        </div>
      </div>
    </div>
  );
}
