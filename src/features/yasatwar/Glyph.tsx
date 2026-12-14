import * as React from "react";
import { CARDS, CardType } from "./engine/data";

/**
 * Function-first unit symbols drawn in a 24x24 box using currentColor.
 * Deliberately plain: shape and letter tell units apart at a glance.
 */
/** A small squad letter in the bottom-right corner of a glyph. */
function SquadTag({ letter, color }: { letter: string; color?: string }) {
  return (
    <text x="21.5" y="23.5" textAnchor="middle" fontSize="9.5" fontWeight="900" fill={color ?? "currentColor"} stroke={color ? "#10130f" : undefined} strokeWidth={color ? 2.5 : undefined} paintOrder="stroke" fontFamily="system-ui, sans-serif">
      {letter}
    </text>
  );
}

export function GlyphShape({ type, tagColor }: { type: CardType; tagColor?: string }) {
  const line = { fill: "none", stroke: "currentColor", strokeWidth: 2.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  const def = CARDS[type];
  const tag = def.squad ? <SquadTag letter={def.squad} color={tagColor} /> : null;
  switch (def.kind) {
    case "pathfinder":
      return (
        <g>
          <path {...line} d="M4 11 L10 5 L16 11 M4 18 L10 12 L16 18" />
          {tag}
        </g>
      );
    case "rifles":
      // Crossed lines: the classic infantry mark.
      return (
        <g>
          <rect x="2.5" y="5" width="15" height="12" rx="1.5" {...line} strokeWidth={2.2} />
          <path {...line} strokeWidth={2.2} d="M2.5 5 L17.5 17 M17.5 5 L2.5 17" />
          {tag}
        </g>
      );
    case "heavy":
      return (
        <g>
          <path {...line} strokeWidth={3.2} d="M4.5 5v12 M10 5v12 M15.5 5v12" />
          {tag}
        </g>
      );
    case "marksman":
      return (
        <g {...line} strokeWidth={2.2}>
          <circle cx="12" cy="12" r="5.5" />
          <path d="M12 2.5v5 M12 16.5v5 M2.5 12h5 M16.5 12h5" />
        </g>
      );
  }
  switch (type) {
    case "major":
      return <path fill="currentColor" d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" />;
    case "captain":
      return <path {...line} strokeWidth={3.2} d="M5 8.5h14 M5 15.5h14" />;
    case "adjutantA":
    case "adjutantB":
    case "adjutantC":
      return (
        <g>
          <path {...line} d="M6 9 L12 3.5 L18 9" />
          <text x="12" y="21.5" textAnchor="middle" fontSize="13" fontWeight="800" fill="currentColor" fontFamily="system-ui, sans-serif">
            {def.squad}
          </text>
        </g>
      );
    default:
      return <path {...line} strokeWidth={2.2} d="M2.5 12l3-5 4.5 10 4-10 4.5 10 3-5" />;
  }
}

export function Glyph({ type, size = 24 }: { type: CardType; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <GlyphShape type={type} />
    </svg>
  );
}

/** Pathfinding mark: a hex the side's Pathfinder has opened for its other units. */
export function PathMark({ x, y, color, title }: { x: number; y: number; color: string; title: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(0.8)`} pointerEvents="none">
      <title>{title}</title>
      <circle r="7.5" fill={color} stroke="#10130f" strokeWidth="1.5" />
      <ellipse cx="-2.4" cy="1.6" rx="1.7" ry="3" fill="#fff" transform="rotate(-12 -2.4 1.6)" />
      <ellipse cx="2.4" cy="-1.8" rx="1.7" ry="3" fill="#fff" transform="rotate(12 2.4 -1.8)" />
    </g>
  );
}

export function YasatWarLogo({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
      <path d="M20 3l14.7 8.5v17L20 37 5.3 28.5v-17z" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
      <path d="M13 22l7-7 7 7M13 29l7-7 7 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
