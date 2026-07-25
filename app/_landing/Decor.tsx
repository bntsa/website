import type { CSSProperties } from "react";

// Small presentational SVGs for the landing artwork.
// Silhouette pieces (Fish, Seaweed) draw with currentColor so callers
// tint them via CSS `color`.

interface DecorProps {
  className?: string;
  style?: CSSProperties;
}

export function Chevron({ className }: DecorProps) {
  return (
    <svg className={className} viewBox="0 0 34 20" fill="none" aria-hidden="true">
      <path
        d="M3 3 L17 16 L31 3"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// Plumage variants so the flock isn't five identical birds.
const GULL_VARIANTS = {
  white: { body: "var(--foam)", nearWing: "var(--foam)", farWing: "#cfe3ec" },
  grey: { body: "var(--foam)", nearWing: "#b9cfda", farWing: "#96b2c1" },
  brown: { body: "#f6ecd9", nearWing: "#d9ba8e", farWing: "#c19f6e" },
} as const;
export type GullVariant = keyof typeof GULL_VARIANTS;

// Cartoon gull facing RIGHT. The wing groups carry plain (global) class
// names so surface.module.css can animate the flap; left-flying gulls are
// mirrored with scaleX(-1) on the svg.
// 12 units of top headroom: the raised wings swing up to y≈-10 mid-flap
// and would be clipped by a viewBox starting at 0.
export function Seagull({
  className,
  variant = "white",
}: DecorProps & { variant?: GullVariant }) {
  const c = GULL_VARIANTS[variant];
  return (
    <svg className={className} viewBox="0 -12 64 56" aria-hidden="true">
      {/* far wing (behind the body, slightly darker) */}
      <g className="gullWingFar">
        <path
          d="M30 18 Q20 3 6 7 Q15 15 30 21 Z"
          fill={c.farWing}
          stroke="var(--ink)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </g>
      {/* forked tail */}
      <path
        d="M16 18.5 L4 17 L9 22.5 L4 28 L16 25.5 Z"
        fill={c.nearWing}
        stroke="var(--ink)"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {/* body */}
      <ellipse cx="31" cy="22" rx="17" ry="8.5" fill={c.body} stroke="var(--ink)" strokeWidth="2.5" />
      {/* head */}
      <circle cx="46" cy="15" r="6.5" fill={c.body} stroke="var(--ink)" strokeWidth="2.5" />
      {/* beak */}
      <path
        d="M52 12.5 L61 15.5 L52 18 Z"
        fill="var(--gold)"
        stroke="var(--ink)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* eye */}
      <circle cx="47.5" cy="13.5" r="1.5" fill="var(--ink)" />
      {/* near wing */}
      <g className="gullWingNear">
        <path
          d="M32 18 Q25 1 10 3 Q17 13 32 22 Z"
          fill={c.nearWing}
          stroke="var(--ink)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

export function Sailboat({ className }: DecorProps) {
  return (
    <svg className={className} viewBox="0 0 90 96" aria-hidden="true">
      {/* mast + flag */}
      <path d="M46 10 L46 62" stroke="var(--ink)" strokeWidth="4" strokeLinecap="round" />
      <path d="M46 10 L60 15 L46 20 Z" fill="var(--coral)" stroke="var(--ink)" strokeWidth="3" strokeLinejoin="round" />
      {/* sails */}
      <path d="M42 16 L42 60 L12 60 Z" fill="var(--foam)" stroke="var(--ink)" strokeWidth="4" strokeLinejoin="round" />
      <path d="M50 20 L50 60 L74 60 Z" fill="var(--band-3)" stroke="var(--ink)" strokeWidth="4" strokeLinejoin="round" />
      {/* hull */}
      <path d="M8 66 L82 66 L70 88 L20 88 Z" fill="var(--coral)" stroke="var(--ink)" strokeWidth="4" strokeLinejoin="round" />
      <circle cx="30" cy="72" r="3" fill="var(--ink)" />
      <circle cx="45" cy="72" r="3" fill="var(--ink)" />
      <circle cx="60" cy="72" r="3" fill="var(--ink)" />
    </svg>
  );
}

/**
 * Little prop plane towing a banner, nose to the LEFT. Drawn as a proper
 * fuselage — tapered tail, cockpit glass, cowling, striped tail fin and a
 * spinning prop — rather than the plain ellipse it used to be. The propeller
 * and the banner carry global class names so surface.module.css can spin one
 * and swap the other.
 */
export function BannerPlane({
  className,
  text = "this is a plane",
}: DecorProps & { text?: string }) {
  return (
    <svg className={className} viewBox="0 0 300 74" aria-hidden="true">
      {/* --- banner, towed behind --- */}
      <path d="M116 20 L294 17 L294 53 L116 50 Z" fill="var(--foam)" stroke="var(--ink)" strokeWidth="4" strokeLinejoin="round" />
      {/* pennant tail so the banner reads as cloth, not a box */}
      <path d="M294 17 L282 35 L294 53 Z" fill="var(--coral)" stroke="var(--ink)" strokeWidth="4" strokeLinejoin="round" />
      <text
        className="planeBannerText"
        x="200"
        y="42"
        textAnchor="middle"
        fontSize="19"
        fontWeight="700"
        fill="var(--ink)"
        fontFamily="var(--font-display), sans-serif"
      >
        {text}
      </text>

      {/* tow rope, sagging slightly under the banner's weight */}
      <path d="M96 37 Q106 41 116 35" fill="none" stroke="var(--ink)" strokeWidth="2.5" strokeLinecap="round" />

      {/* --- tail --- */}
      {/* fin, raked back */}
      <path d="M88 34 L104 8 L112 10 L106 36 Z" fill="var(--coral)" stroke="var(--ink)" strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M97 20 L110 22" stroke="var(--ink)" strokeWidth="2.5" strokeLinecap="round" />
      {/* tailplane */}
      <path d="M92 36 L114 40 L92 44 Z" fill="var(--band-3)" stroke="var(--ink)" strokeWidth="3" strokeLinejoin="round" />

      {/* --- fuselage: blunt nose, tapering to the tail --- */}
      <path
        d="M22 37 Q22 22 44 20 L92 26 Q106 30 106 37 Q106 44 92 48 L44 54 Q22 52 22 37 Z"
        fill="var(--accent)"
        stroke="var(--ink)"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      {/* belly stripe */}
      <path d="M30 47 Q60 54 96 45" fill="none" stroke="var(--ink)" strokeWidth="2.5" strokeLinecap="round" opacity="0.35" />

      {/* --- wing, swept down and back from the far side --- */}
      <path d="M52 42 L34 66 L78 52 Z" fill="var(--band-3)" stroke="var(--ink)" strokeWidth="3.5" strokeLinejoin="round" />

      {/* --- cockpit --- */}
      <path d="M34 26 Q48 23 54 27 L52 35 L33 35 Z" fill="var(--sky)" stroke="var(--ink)" strokeWidth="3" strokeLinejoin="round" />
      <path d="M44 24.5 L44 35" stroke="var(--ink)" strokeWidth="2" />

      {/* --- nose cowling + spinning prop --- */}
      <path d="M22 27 Q14 30 14 37 Q14 44 22 47 Z" fill="var(--gold)" stroke="var(--ink)" strokeWidth="3.5" strokeLinejoin="round" />
      <g className="planeProp" style={{ transformOrigin: "11px 37px" }}>
        <ellipse cx="11" cy="37" rx="3" ry="20" fill="var(--ink)" opacity="0.28" />
        <path d="M11 17 L11 57" stroke="var(--ink)" strokeWidth="3.5" strokeLinecap="round" />
      </g>
      <circle cx="11" cy="37" r="3.2" fill="var(--ink)" />
    </svg>
  );
}

/** Puff left behind when something is swatted out of the sky. */
export function Poof({ className }: DecorProps) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true">
      <g fill="var(--foam)" stroke="var(--ink)" strokeWidth="3">
        <circle cx="32" cy="32" r="13" />
        <circle cx="17" cy="26" r="9" />
        <circle cx="47" cy="27" r="8.5" />
        <circle cx="23" cy="44" r="8" />
        <circle cx="43" cy="43" r="9.5" />
      </g>
    </svg>
  );
}

export function Buoy({ className }: DecorProps) {
  return (
    <svg className={className} viewBox="0 0 48 64" aria-hidden="true">
      {/* light */}
      <circle cx="24" cy="10" r="6" fill="var(--gold)" stroke="var(--ink)" strokeWidth="3" />
      <rect x="20" y="16" width="8" height="9" fill="var(--ink)" />
      {/* body */}
      <path d="M12 60 C10 40 14 26 24 26 C34 26 38 40 36 60 Z" fill="var(--coral)" stroke="var(--ink)" strokeWidth="4" />
      {/* white band */}
      <path d="M12.4 46 Q24 40 35.6 46 L36.2 54 Q24 48 11.8 54 Z" fill="var(--foam)" />
    </svg>
  );
}

export function Island({ className }: DecorProps) {
  return (
    // 4 units of top headroom for the leaf strokes; the sand curve's ends
    // dive to y=88 (below the waterline once placed), so the strokes'
    // clipped ends at the side edges are always hidden by the waves
    <svg className={className} viewBox="0 -4 160 94" aria-hidden="true">
      {/* palm trunk */}
      <path d="M96 62 C92 46 96 30 108 20" stroke="#8a5a33" strokeWidth="7" strokeLinecap="round" fill="none" />
      {/* palm leaves */}
      <path
        d="M108 20 C96 8 82 8 74 14 M108 20 C104 6 116 0 128 4 M108 20 C120 10 136 12 142 22 M108 20 C118 22 128 30 128 40 M108 20 C98 24 90 32 90 40"
        stroke="var(--palm)"
        strokeWidth="6"
        strokeLinecap="round"
        fill="none"
      />
      {/* sand mound; the fill runs to the bottom edge so it sits IN the
          water — outline only along the top curve, never the underside */}
      <path d="M0 90 L0 88 Q40 52 80 58 Q130 62 160 88 L160 90 Z" fill="var(--sand)" />
      <path
        d="M0 88 Q40 52 80 58 Q130 62 160 88"
        fill="none"
        stroke="var(--ink)"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Shell({ className }: DecorProps) {
  return (
    <svg className={className} viewBox="0 0 40 32" aria-hidden="true">
      <path
        d="M20 30 L6 12 A15 13 0 0 1 34 12 Z"
        fill="#e8c9d8"
        stroke="var(--ink)"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path d="M20 30 L13 8 M20 30 L20 5 M20 30 L27 8" stroke="var(--ink)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function Pebble({ className }: DecorProps) {
  return (
    <svg className={className} viewBox="0 0 36 22" aria-hidden="true">
      <ellipse cx="18" cy="12" rx="16" ry="9" fill="var(--sand-shadow)" stroke="var(--ink)" strokeWidth="3" />
    </svg>
  );
}

export function Fish({ className }: DecorProps) {
  return (
    <svg className={className} viewBox="0 0 64 40" aria-hidden="true">
      <ellipse cx="26" cy="20" rx="22" ry="13" fill="currentColor" />
      <path d="M44 20 L62 7 L62 33 Z" fill="currentColor" />
      <circle cx="14" cy="16" r="2.6" fill="rgba(234, 247, 251, 0.55)" />
    </svg>
  );
}

// --- sea life ---
// All swimmers face LEFT by default and outline with var(--outline), which
// callers set to --ink for bold cartoon shapes or to currentColor to turn
// the creature into a flat silhouette.

export function TropicalFish({ className, style }: DecorProps) {
  return (
    <svg className={className} style={style} viewBox="0 0 74 44" aria-hidden="true">
      <path
        d="M48 22 L72 7 Q66 22 72 37 Z"
        fill="currentColor"
        stroke="var(--outline)"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M28 9 Q34 -1 46 8 Z"
        fill="currentColor"
        stroke="var(--outline)"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M28 35 Q34 45 44 36 Z"
        fill="currentColor"
        stroke="var(--outline)"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <ellipse cx="28" cy="22" rx="24" ry="14" fill="currentColor" stroke="var(--outline)" strokeWidth="2.5" />
      <path d="M19 10 Q15 22 19 34" fill="none" stroke="var(--outline)" strokeWidth="2.5" opacity="0.45" />
      <path d="M30 9.5 Q26 22 30 34.5" fill="none" stroke="var(--outline)" strokeWidth="2.5" opacity="0.3" />
      <circle cx="13" cy="18" r="3.4" fill="#ffffff" stroke="var(--outline)" strokeWidth="1.8" />
      <circle cx="12.2" cy="18" r="1.5" fill="var(--ink)" />
    </svg>
  );
}

export function SmallFish({ className, style }: DecorProps) {
  return (
    <svg className={className} style={style} viewBox="0 0 32 18" aria-hidden="true">
      <path d="M20 9 L31 2 Q28 9 31 16 Z" fill="currentColor" />
      <ellipse cx="12" cy="9" rx="11" ry="6" fill="currentColor" />
      <circle cx="6" cy="7.4" r="1.4" fill="rgba(255, 255, 255, 0.75)" />
    </svg>
  );
}

export function Jellyfish({ className, style }: DecorProps) {
  return (
    <svg className={className} style={style} viewBox="0 0 56 88" aria-hidden="true">
      <path
        d="M4 32 A24 22 0 0 1 52 32 Q52 38 46 38 L10 38 Q4 38 4 32 Z"
        fill="currentColor"
        stroke="var(--outline)"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M13 38 C11 52 17 60 13 74 M23 38 C21 54 27 64 23 80 M33 38 C31 52 37 62 33 76 M43 38 C41 50 45 58 42 70"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        opacity="0.8"
      />
      <ellipse cx="18" cy="24" rx="4" ry="3" fill="rgba(255, 255, 255, 0.45)" />
      <circle cx="28" cy="19" r="2.2" fill="rgba(255, 255, 255, 0.3)" />
    </svg>
  );
}

export function Turtle({ className, style }: DecorProps) {
  return (
    <svg className={className} style={style} viewBox="0 0 100 62" aria-hidden="true">
      <path
        d="M72 40 Q88 44 82 55 Q71 51 68 42 Z"
        fill="var(--skin)"
        stroke="var(--outline)"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M38 40 Q30 57 48 55 Q48 46 46 40 Z"
        fill="var(--skin)"
        stroke="var(--outline)"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M42 20 Q28 6 22 21 Q31 27 44 26 Z"
        fill="var(--skin)"
        stroke="var(--outline)"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <ellipse cx="21" cy="34" rx="13" ry="10" fill="var(--skin)" stroke="var(--outline)" strokeWidth="2.5" />
      <circle cx="14" cy="31" r="2.2" fill="var(--outline)" />
      <path
        d="M30 36 Q34 12 56 10 Q80 10 85 33 Q85 45 66 46 Q40 47 30 36 Z"
        fill="currentColor"
        stroke="var(--outline)"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M45 13 L47 44 M60 10 L60 46 M74 13 L72 45"
        fill="none"
        stroke="var(--outline)"
        strokeWidth="2"
        opacity="0.4"
      />
      <path d="M32 27 Q58 22 84 27" fill="none" stroke="var(--outline)" strokeWidth="2" opacity="0.4" />
    </svg>
  );
}

export function Seaweed({ className }: DecorProps) {
  return (
    <svg className={className} viewBox="0 0 60 120" fill="none" aria-hidden="true">
      <path
        d="M14 118 C10 90 22 78 14 52 C8 34 16 24 12 8"
        stroke="currentColor"
        strokeWidth="10"
        strokeLinecap="round"
      />
      <path
        d="M30 118 C34 88 24 72 32 46 C38 28 30 20 34 4"
        stroke="currentColor"
        strokeWidth="11"
        strokeLinecap="round"
      />
      <path
        d="M46 118 C50 96 40 82 48 58 C54 40 46 32 50 16"
        stroke="currentColor"
        strokeWidth="9"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Crab({ className }: DecorProps) {
  return (
    <svg className={className} viewBox="0 0 90 64" aria-hidden="true">
      {/* legs */}
      <path
        d="M24 46 L10 56 M28 50 L18 61 M66 46 L80 56 M62 50 L72 61"
        stroke="var(--ink)"
        strokeWidth="4"
        strokeLinecap="round"
      />
      {/* claws */}
      <circle cx="12" cy="30" r="9" fill="var(--coral)" stroke="var(--ink)" strokeWidth="4" />
      <circle cx="78" cy="30" r="9" fill="var(--coral)" stroke="var(--ink)" strokeWidth="4" />
      {/* eye stalks */}
      <path d="M36 20 L33 8 M54 20 L57 8" stroke="var(--ink)" strokeWidth="4" strokeLinecap="round" />
      <circle cx="33" cy="7" r="5" fill="#ffffff" stroke="var(--ink)" strokeWidth="3" />
      <circle cx="57" cy="7" r="5" fill="#ffffff" stroke="var(--ink)" strokeWidth="3" />
      <circle cx="33" cy="7" r="1.8" fill="var(--ink)" />
      <circle cx="57" cy="7" r="1.8" fill="var(--ink)" />
      {/* body */}
      <ellipse cx="45" cy="40" rx="24" ry="17" fill="var(--coral)" stroke="var(--ink)" strokeWidth="4" />
      <path d="M35 44 Q45 50 55 44" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function Starfish({ className }: DecorProps) {
  return (
    <svg className={className} viewBox="-50 -50 100 100" aria-hidden="true">
      <path
        d="M0 -42 L11 -13 L42 -13 L17 6 L26 38 L0 19 L-26 38 L-17 6 L-42 -13 L-11 -13 Z"
        fill="var(--gold)"
        stroke="var(--gold)"
        strokeWidth="14"
        strokeLinejoin="round"
      />
      <circle cx="-7" cy="-16" r="3" fill="var(--sand-shadow)" />
      <circle cx="8" cy="-10" r="3" fill="var(--sand-shadow)" />
      <circle cx="0" cy="4" r="3" fill="var(--sand-shadow)" />
    </svg>
  );
}

export function Chest({ className }: DecorProps) {
  return (
    // extra headroom above y=0: the rotated-open lid swings up to y≈-18
    <svg className={className} viewBox="0 -20 120 120" aria-hidden="true">
      {/* open lid, tilted back */}
      <g transform="rotate(-24 24 46)">
        <rect x="16" y="14" width="86" height="32" rx="12" fill="#9a6a3f" stroke="var(--ink)" strokeWidth="5" />
        <rect x="52" y="14" width="14" height="32" fill="var(--gold)" stroke="var(--ink)" strokeWidth="4" />
      </g>
      {/* coins peeking out */}
      <circle cx="44" cy="50" r="8" fill="var(--gold)" stroke="var(--ink)" strokeWidth="3" />
      <circle cx="62" cy="46" r="9" fill="var(--gold)" stroke="var(--ink)" strokeWidth="3" />
      <circle cx="78" cy="51" r="7" fill="var(--gold)" stroke="var(--ink)" strokeWidth="3" />
      {/* base */}
      <rect x="20" y="52" width="80" height="42" rx="7" fill="#8a5a33" stroke="var(--ink)" strokeWidth="5" />
      <rect x="53" y="52" width="14" height="42" fill="var(--gold)" stroke="var(--ink)" strokeWidth="4" />
      <circle cx="60" cy="70" r="4" fill="var(--ink)" />
    </svg>
  );
}
