"use client";

import { useRef, type CSSProperties } from "react";
import { motion, useScroll, useTransform } from "motion/react";
import styles from "./ocean.module.css";
import Bubbles from "./Bubbles";
import ProjectCard from "./ProjectCard";
import { PROJECTS } from "./projects";
import { Seaweed } from "./Decor";
import Sealife from "./Sealife";

export default function OceanSection() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress: p } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const farY = useTransform(p, [0, 1], [50, -50]);
  const nearY = useTransform(p, [0, 1], [140, -140]);
  // Depth darkening and god rays are invisible at the surface and fade in
  // with scroll, so the descent feels gradual (and reverses on the way up).
  const depth = useTransform(p, [0.05, 0.45], [0, 1]);
  const raysOpacity = useTransform(p, [0.08, 0.3], [0, 1]);

  return (
    <section ref={ref} id="creations" className={styles.ocean}>
      <motion.div className={styles.depth} style={{ opacity: depth }} aria-hidden="true" />
      <motion.div className={styles.rays} style={{ opacity: raysOpacity }} aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </motion.div>

      <motion.div className={styles.far} style={{ y: farY }} aria-hidden="true">
        <Sealife layer="far" />
      </motion.div>

      <Bubbles count={18} seed={5} />

      <motion.div className={styles.near} style={{ y: nearY }} aria-hidden="true">
        <Sealife layer="near" />
        <Seaweed className={`${styles.weed} ${styles.weedA}`} />
        <Seaweed className={`${styles.weed} ${styles.weedB}`} />
        <Seaweed className={`${styles.weed} ${styles.weedC}`} />
      </motion.div>

      <h2 className={styles.oceanTitle}>Some of my creations</h2>

      <ul className={styles.cards}>
        {PROJECTS.map((project, i) => (
          <li
            key={project.title}
            className={styles.cardSlot}
            style={
              {
                "--bob-dur": `${5.5 + (i % 3)}s`,
                "--bob-delay": `${-1.7 * i}s`,
              } as CSSProperties
            }
          >
            <ProjectCard project={project} />
          </li>
        ))}
      </ul>
    </section>
  );
}
