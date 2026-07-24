import type { ProblemImage } from "@/lib/problems";

/**
 * Renders a problem statement or solution as the crop lifted straight out of
 * the official paper, so every fraction, matrix and integral looks exactly as
 * the organisers typeset it. `alt` carries the extracted text for screen
 * readers and for copy-paste.
 */
export default function ProblemFigure({
  image,
  alt,
  maxWidth = 760,
}: {
  image?: ProblemImage;
  alt: string;
  maxWidth?: number;
}) {
  if (!image) {
    return <p className="figure-fallback muted">{alt || "Not available."}</p>;
  }
  // Crops are rendered at 2.5x, so half the pixel width is the natural size.
  const natural = Math.round(image.width / 2.5);
  const width = Math.min(natural, maxWidth);
  // Shrink to fit a narrow screen, but stop before the mathematics becomes
  // unreadable – past that point the figure scrolls sideways instead.
  const floor = Math.min(width, 300);
  return (
    <div className="figure">
      {/* next/image has nothing to add: these crops are already WebP at a
          fixed, known size and the optimizer is disabled for them. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={image.src}
        width={image.width}
        height={image.height}
        alt={alt}
        style={{ width: `${width}px`, minWidth: `${floor}px` }}
        loading="lazy"
        decoding="async"
      />
    </div>
  );
}
