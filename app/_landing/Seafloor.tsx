import styles from "./seafloor.module.css";
import { Chest, Crab, Pebble, Shell, Starfish } from "./Decor";

export default function Seafloor() {
  return (
    <section className={styles.floor}>
      <svg
        className={styles.duneFar}
        viewBox="0 0 1200 240"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 240 L0 130 Q180 70 380 110 T760 95 T1200 120 L1200 240 Z"
          fill="var(--sand-far)"
        />
      </svg>
      <svg
        className={styles.duneBack}
        viewBox="0 0 1200 190"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 190 L0 105 Q150 55 330 95 T700 85 T1050 100 L1200 88 L1200 190 Z"
          fill="var(--sand-shadow)"
        />
      </svg>
      <svg
        className={styles.duneFront}
        viewBox="0 0 1200 150"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 150 L0 92 Q210 40 430 78 T820 66 T1200 84 L1200 150 Z"
          fill="var(--sand)"
        />
      </svg>

      <div className={styles.contact}>
        <div className={styles.glow} aria-hidden="true" />
        <Chest className={styles.chest} />
        <h2 className={styles.contactTitle}>Find me here</h2>
        <div className={styles.pills}>
          <a
            className={styles.pill}
            href="https://github.com/bntsa"
            target="_blank"
            rel="noreferrer"
          >
            GitHub
          </a>
          <a className={styles.pill} href="mailto:artur@bentsa.eu">
            Email
          </a>
        </div>
      </div>

      <Crab className={styles.crab} />
      <Starfish className={styles.starfish} />
      <Shell className={styles.shellA} />
      <Shell className={styles.shellB} />
      <Pebble className={styles.pebbleA} />
      <Pebble className={styles.pebbleB} />
      <Pebble className={styles.pebbleC} />

      <p className={styles.tiny}>© 2026 Artur Bentsa · bentsa.eu</p>
    </section>
  );
}
