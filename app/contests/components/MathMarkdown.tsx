"use client";

import { Component, useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";
import { normalizeTexDelimiters } from "../lib/format";
import type { ProblemImage } from "../lib/types";
import styles from "./markdown.module.css";

// KaTeX itself never throws with throwOnError:false (bad TeX renders as red
// source text); this boundary only catches pathological react-markdown crashes.
class MarkdownErrorBoundary extends Component<
  { raw: string; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return <pre className={styles.rawFallback}>{this.props.raw}</pre>;
    }
    return this.props.children;
  }
}

// Figures are referenced as ![](attached_image_N.png) with 1-based N indexing
// into the row's images array (shared across the problem and its solutions).
function AttachedImage({
  src,
  images,
}: {
  src: string;
  images: ProblemImage[] | null;
}) {
  const [broken, setBroken] = useState(false);
  const match = /attached_image_(\d+)/.exec(src);
  if (!match) return null;
  const idx = Number(match[1]) - 1;
  const img = images?.[idx];

  if (!img) {
    return (
      <span className={styles.figurePlaceholder}>
        {images === null ? `figure ${idx + 1} loading…` : `figure ${idx + 1} unavailable`}
      </span>
    );
  }
  if (broken) {
    return (
      <span className={styles.figurePlaceholder}>
        figure {idx + 1} unavailable — its link expired
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- external signed URLs, not optimizable
    <img
      src={img.src}
      width={img.width}
      height={img.height}
      alt={`figure ${idx + 1}`}
      className={styles.figure}
      onError={() => setBroken(true)}
    />
  );
}

// `images: null` = not loaded yet (placeholders say "loading"); an array =
// loaded (missing entries render as unavailable).
export default function MathMarkdown({
  markdown,
  images = null,
}: {
  markdown: string;
  images?: ProblemImage[] | null;
}) {
  const normalized = normalizeTexDelimiters(markdown);
  return (
    <div className={styles.markdown}>
      <MarkdownErrorBoundary raw={markdown}>
        <ReactMarkdown
          remarkPlugins={[remarkMath]}
          rehypePlugins={[
            [rehypeKatex, { throwOnError: false, strict: "ignore", errorColor: "#e0705a" }],
          ]}
          components={{
            img: (props) => (
              <AttachedImage src={typeof props.src === "string" ? props.src : ""} images={images} />
            ),
          }}
        >
          {normalized}
        </ReactMarkdown>
      </MarkdownErrorBoundary>
    </div>
  );
}
