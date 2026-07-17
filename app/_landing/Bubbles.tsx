import type { CSSProperties } from "react";
import styles from "./bubbles.module.css";
import { mulberry32 } from "./random";

interface BubbleConfig {
  x: number; // horizontal position, % of container
  y: number; // vertical start offset, % from the bottom
  size: number; // px
  dur: number; // s
  delay: number; // s (negative = starts mid-flight)
  drift: number; // horizontal wander, px
}

// Pure and deterministic — safe to call during render on server and client.
function makeBubbles(count: number, seed: number): BubbleConfig[] {
  const rand = mulberry32(seed);
  return Array.from({ length: count }, () => ({
    x: 2 + rand() * 96,
    y: rand() * 70,
    size: 10 + rand() * 24,
    dur: 9 + rand() * 9,
    delay: -rand() * 18,
    drift: (rand() - 0.5) * 120,
  }));
}

export default function Bubbles({ count, seed = 1 }: { count: number; seed?: number }) {
  const bubbles = makeBubbles(count, seed);
  return (
    <div className={styles.field} aria-hidden="true">
      {bubbles.map((b, i) => (
        <span
          key={i}
          className={styles.bubble}
          style={
            {
              "--x": b.x,
              "--y": b.y,
              "--size": b.size,
              "--dur": b.dur,
              "--delay": b.delay,
              "--drift": b.drift,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
