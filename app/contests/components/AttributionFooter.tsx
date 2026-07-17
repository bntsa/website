import meta from "@/public/contests/index-meta.json";
import styles from "../contests.module.css";

export default function AttributionFooter() {
  const built = meta.builtAt ? new Date(meta.builtAt) : null;
  return (
    <footer className={styles.footer}>
      Problems from the{" "}
      <a
        href="https://huggingface.co/datasets/ShadenA/MathNet"
        target="_blank"
        rel="noreferrer"
      >
        MathNet dataset
      </a>{" "}
      by ShadenA, licensed{" "}
      <a
        href="https://creativecommons.org/licenses/by/4.0/"
        target="_blank"
        rel="noreferrer"
      >
        CC BY 4.0
      </a>
      .
      {built && (
        <>
          {" "}
          Problem pool snapshot:{" "}
          {built.toLocaleDateString(undefined, {
            year: "numeric",
            month: "long",
            day: "numeric",
          })}
          .
        </>
      )}
    </footer>
  );
}
