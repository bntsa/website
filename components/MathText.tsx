import Markdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";

/**
 * Renders a hand-transcribed problem: markdown with `$…$` and `$$…$$` maths,
 * typeset by KaTeX at build time. Used in place of the page crop wherever a
 * transcript exists.
 */
export default function MathText({ source }: { source: string }) {
  return (
    <div className="mathtext">
      <Markdown
        remarkPlugins={[remarkMath]}
        rehypePlugins={[[rehypeKatex, { strict: false, trust: true }]]}
      >
        {source}
      </Markdown>
    </div>
  );
}
