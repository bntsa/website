import styles from "./surface.module.css";
import { BannerPlane, Buoy, Chevron, Island, Sailboat, Seagull } from "./Decor";
import LeapingFish from "./LeapingFish";

// Irregular wave band: humps of varying width/height. Each set sums to 600,
// and the 1200-wide path repeats it twice, so shifting the 200%-wide strip
// by -50% loops seamlessly. Returns the filled band plus a crest line for
// the foam stroke.
function wavePaths(humps: [number, number][], base = 34, h = 60) {
  let fill = `M0 ${h} L0 ${base}`;
  let crest = `M0 ${base}`;
  let x = 0;
  for (let rep = 0; rep < 2; rep++) {
    for (const [w, cy] of humps) {
      const seg = ` Q${x + w / 2} ${cy} ${x + w} ${base}`;
      fill += seg;
      crest += seg;
      x += w;
    }
  }
  return { fill: fill + ` L1200 ${h} Z`, crest };
}

const waveBack = wavePaths([[80, 16], [120, 8], [90, 14], [110, 10], [100, 18], [100, 6]]);
const waveMid = wavePaths([[130, 10], [90, 20], [110, 6], [70, 16], [100, 12], [100, 18]]);
const waveFront = wavePaths([[100, 12], [80, 20], [140, 6], [90, 16], [110, 10], [80, 18]]);

// Each strip is self-contained water: the wavy crest svg on top (which bobs)
// plus a solid body that runs down to the bottom of the hero. No separate
// backdrop needed, so there is no flat "sea top" edge anywhere.
function WaveStrip({
  className,
  bobClassName,
  paths,
  fill,
  foam,
  body,
}: {
  className: string;
  bobClassName: string;
  paths: { fill: string; crest: string };
  fill: string;
  foam: number;
  body: string;
}) {
  return (
    <div className={className} aria-hidden="true">
      <div className={bobClassName}>
        <svg viewBox="0 0 1200 60" preserveAspectRatio="none">
          <path d={paths.fill} fill={fill} />
          <path
            d={paths.crest}
            fill="none"
            stroke={`rgba(234, 247, 251, ${foam})`}
            strokeWidth="2.5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>
      <div className={styles.waveBody} style={{ background: body }} />
    </div>
  );
}

export default function SurfaceHero() {
  return (
    <section className={styles.hero}>
      <div className={styles.sky} />
      <div className={styles.sun} />
      <div className={`${styles.cloud} ${styles.cloudA}`} />
      <div className={`${styles.cloud} ${styles.cloudB}`} />
      <div className={`${styles.cloud} ${styles.cloudC}`} />

      <span className={`${styles.gullTrack} ${styles.gullA}`}>
        <span className={styles.gullBob}>
          <Seagull className={styles.gullSvg} />
        </span>
      </span>
      <span className={`${styles.gullTrack} ${styles.gullB}`}>
        <span className={styles.gullBob}>
          <Seagull className={styles.gullSvg} variant="grey" />
        </span>
      </span>
      <span className={`${styles.gullTrack} ${styles.gullC}`}>
        <span className={styles.gullBob}>
          <Seagull className={styles.gullSvg} variant="brown" />
        </span>
      </span>
      <span className={`${styles.gullTrack} ${styles.gullD}`}>
        <span className={styles.gullBob}>
          <Seagull className={styles.gullSvg} variant="grey" />
        </span>
      </span>
      <span className={`${styles.gullTrack} ${styles.gullE}`}>
        <span className={styles.gullBob}>
          <Seagull className={styles.gullSvg} variant="brown" />
        </span>
      </span>

      <div className={styles.planeTrack} aria-hidden="true">
        <div className={styles.planeBob}>
          <BannerPlane className={styles.plane} />
        </div>
      </div>

      <Island className={styles.island} />

      <WaveStrip
        className={`${styles.waveStrip} ${styles.waveBack}`}
        bobClassName={styles.waveBobA}
        paths={waveBack}
        fill="var(--band-3)"
        foam={0.4}
        body="var(--band-3)"
      />

      <div className={styles.boatTrack} aria-hidden="true">
        <div className={styles.boatBob}>
          <Sailboat className={styles.boat} />
        </div>
      </div>

      <WaveStrip
        className={`${styles.waveStrip} ${styles.waveMid}`}
        bobClassName={styles.waveBobB}
        paths={waveMid}
        fill="var(--band-2)"
        foam={0.45}
        body="var(--band-2)"
      />

      <WaveStrip
        className={`${styles.waveStrip} ${styles.waveFront}`}
        bobClassName={styles.waveBobC}
        paths={waveFront}
        fill="var(--surface)"
        foam={0.55}
        body="linear-gradient(to bottom, var(--surface), var(--sea-deep))"
      />

      <div className={styles.buoyWrap} aria-hidden="true">
        <Buoy className={styles.buoy} />
      </div>

      {/* fish leap: random spot and direction each cycle */}
      <LeapingFish />

      <h1 className={styles.title}>bentsa.eu</h1>

      <a className={styles.hint} href="#creations" aria-label="Scroll to my projects">
        <Chevron className={styles.chevron} />
      </a>
    </section>
  );
}
