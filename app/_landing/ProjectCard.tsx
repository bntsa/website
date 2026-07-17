import styles from "./cards.module.css";
import type { Project } from "./projects";

export default function ProjectCard({ project }: { project: Project }) {
  const external = project.href?.startsWith("http") ?? false;

  const inner = (
    <>
      <span className={project.href ? styles.tag : `${styles.tag} ${styles.tagSoon}`}>
        {project.tag ?? "Coming soon"}
      </span>
      <h3 className={styles.cardTitle}>{project.title}</h3>
      <p className={styles.blurb}>{project.blurb}</p>
      {project.href && (
        <span className={styles.go} aria-hidden="true">
          {external ? "visit ↗" : "dive in →"}
        </span>
      )}
    </>
  );

  if (!project.href) {
    return <div className={`${styles.card} ${styles.cardSoon}`}>{inner}</div>;
  }

  // Plain anchors on purpose: /db/ must be a full document navigation
  // (it renders its own <html>), and externals open in a new tab.
  return (
    <a
      className={styles.card}
      href={project.href}
      {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
    >
      {inner}
    </a>
  );
}
