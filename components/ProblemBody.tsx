import MathText from "@/components/MathText";
import ProblemFigure from "@/components/ProblemFigure";
import type { ProblemImage } from "@/lib/problems";

/**
 * A statement or solution: real typeset LaTeX where the problem has been
 * transcribed, otherwise the crop lifted from the original paper.
 */
export default function ProblemBody({
  latex,
  image,
  alt,
  maxWidth,
}: {
  latex?: string;
  image?: ProblemImage;
  alt: string;
  maxWidth?: number;
}) {
  if (latex) return <MathText source={latex} />;
  return <ProblemFigure image={image} alt={alt} maxWidth={maxWidth} />;
}
