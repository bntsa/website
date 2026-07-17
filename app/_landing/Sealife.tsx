import type { CSSProperties } from "react";
import styles from "./sealife.module.css";
import { Jellyfish, SmallFish, TropicalFish, Turtle } from "./Decor";
import { mulberry32 } from "./random";

// Creatures that cross the ocean on their own CSS timers. Everything is
// authored as a fixed list (not randomized) so the composition stays under
// control and the markup is identical on server and client.
//
// Every creature faces LEFT natively, so `ltr` swimmers get mirrored.
// The `far` layer draws flat silhouettes; `near` draws bold outlined art.

interface Swimmer {
  kind: "tropical" | "turtle";
  top: number; // % down the section
  size: number; // px wide
  dur: number; // s to cross the viewport
  delay: number; // s, negative so they start mid-crossing
  ltr: boolean;
  color: string;
  bob: number; // s per bob cycle
  amp: number; // px of vertical sway
}

const FAR_SWIMMERS: Swimmer[] = [
  { kind: "tropical", top: 11, size: 54, dur: 46, delay: -8, ltr: true, color: "#0d3a5e", bob: 3.5, amp: 8 },
  { kind: "tropical", top: 29, size: 40, dur: 58, delay: -30, ltr: false, color: "#0b3252", bob: 4.2, amp: 6 },
  // lighter than the others on purpose: at 61% depth the background is
  // #062c4e, and a darker body would vanish into it
  { kind: "turtle", top: 61, size: 88, dur: 92, delay: -20, ltr: true, color: "#0e4a74", bob: 6, amp: 10 },
  { kind: "tropical", top: 75, size: 46, dur: 52, delay: -44, ltr: false, color: "#0c3350", bob: 3.8, amp: 7 },
  { kind: "tropical", top: 89, size: 38, dur: 64, delay: -12, ltr: true, color: "#0a2b46", bob: 4.5, amp: 6 },
];

const NEAR_SWIMMERS: Swimmer[] = [
  { kind: "tropical", top: 19, size: 72, dur: 34, delay: -4, ltr: false, color: "var(--coral)", bob: 2.8, amp: 12 },
  { kind: "tropical", top: 43, size: 56, dur: 43, delay: -22, ltr: true, color: "var(--gold)", bob: 3.2, amp: 10 },
  { kind: "turtle", top: 55, size: 112, dur: 78, delay: -50, ltr: false, color: "var(--palm)", bob: 5, amp: 8 },
  { kind: "tropical", top: 69, size: 64, dur: 38, delay: -14, ltr: false, color: "var(--band-3)", bob: 3, amp: 11 },
  { kind: "tropical", top: 85, size: 50, dur: 47, delay: -33, ltr: true, color: "var(--accent)", bob: 3.6, amp: 9 },
];

interface Drifter {
  x: number; // % across
  top: number; // % down
  size: number;
  dur: number;
  delay: number;
  pulse: number;
  color: string;
}

const JELLIES: Drifter[] = [
  { x: 11, top: 38, size: 46, dur: 54, delay: -10, pulse: 3.4, color: "var(--accent)" },
  { x: 83, top: 66, size: 34, dur: 68, delay: -38, pulse: 4.2, color: "#7fe0c0" },
  { x: 45, top: 88, size: 40, dur: 61, delay: -25, pulse: 3.8, color: "#f2a3b3" },
];

interface SchoolCfg {
  top: number;
  dur: number;
  delay: number;
  ltr: boolean;
  color: string;
  size: number;
  seed: number;
}

const SCHOOLS: SchoolCfg[] = [
  { top: 33, dur: 40, delay: -6, ltr: true, color: "#7fe0e0", size: 26, seed: 11 },
  { top: 73, dur: 49, delay: -28, ltr: false, color: "#ffb26e", size: 22, seed: 23 },
];

function SwimmerEl({ s, silhouette }: { s: Swimmer; silhouette: boolean }) {
  const Art = s.kind === "turtle" ? Turtle : TropicalFish;
  return (
    <div
      className={`${styles.lane} ${s.ltr ? styles.laneLtr : styles.laneRtl}`}
      style={{ "--top": s.top, "--dur": s.dur, "--delay": s.delay } as CSSProperties}
    >
      <div className={styles.bob} style={{ "--bob": s.bob, "--amp": s.amp } as CSSProperties}>
        <div className={s.ltr ? styles.flip : undefined}>
          <Art
            className={`${styles.art} ${silhouette ? styles.silhouette : styles.solid}`}
            style={{ "--size": s.size, color: s.color } as CSSProperties}
          />
        </div>
      </div>
    </div>
  );
}

function SchoolEl({ c }: { c: SchoolCfg }) {
  const rand = mulberry32(c.seed);
  const members = Array.from({ length: 7 }, () => ({
    x: rand() * 130,
    y: rand() * 60,
    bob: 1.6 + rand() * 1.4,
    amp: 3 + rand() * 4,
    scale: 0.7 + rand() * 0.5,
  }));

  return (
    <div
      className={`${styles.lane} ${c.ltr ? styles.laneLtr : styles.laneRtl}`}
      style={{ "--top": c.top, "--dur": c.dur, "--delay": c.delay } as CSSProperties}
    >
      {members.map((m, i) => (
        <div
          key={i}
          className={styles.schoolMember}
          style={{ left: `${m.x}px`, top: `${m.y}px` } as CSSProperties}
        >
          <div className={styles.bob} style={{ "--bob": m.bob, "--amp": m.amp } as CSSProperties}>
            <div className={c.ltr ? styles.flip : undefined}>
              <SmallFish
                className={`${styles.art} ${styles.silhouette}`}
                style={{ "--size": c.size * m.scale, color: c.color } as CSSProperties}
              />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function Sealife({ layer }: { layer: "far" | "near" }) {
  if (layer === "far") {
    return (
      <>
        {FAR_SWIMMERS.map((s, i) => (
          <SwimmerEl key={i} s={s} silhouette />
        ))}
        {SCHOOLS.map((c, i) => (
          <SchoolEl key={i} c={c} />
        ))}
      </>
    );
  }

  return (
    <>
      {NEAR_SWIMMERS.map((s, i) => (
        <SwimmerEl key={i} s={s} silhouette={false} />
      ))}
      {JELLIES.map((j, i) => (
        <div
          key={i}
          className={styles.drift}
          style={
            { "--x": j.x, "--top": j.top, "--dur": j.dur, "--delay": j.delay } as CSSProperties
          }
        >
          <div className={styles.pulse} style={{ "--pulse": j.pulse } as CSSProperties}>
            <Jellyfish
              className={`${styles.art} ${styles.solid}`}
              style={{ "--size": j.size, color: j.color } as CSSProperties}
            />
          </div>
        </div>
      ))}
    </>
  );
}
