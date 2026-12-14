import * as React from "react";
import { CARDS, CardType, Side } from "./engine/data";

/**
 * Faction symbols drawn in a 24x24 box using currentColor. Each side has its
 * own look per unit kind (the Alliance a shield and spear, the Shadow an axe,
 * and so on); the company letter in the corner tells the companies apart.
 */
/** A small company letter in the bottom-right corner of a glyph. */
function SquadTag({ letter, color }: { letter: string; color?: string }) {
  return (
    <text x="21.5" y="23.5" textAnchor="middle" fontSize="9.5" fontWeight="900" fill={color ?? "currentColor"} stroke={color ? "#10130f" : undefined} strokeWidth={color ? 2.5 : undefined} paintOrder="stroke" fontFamily="system-ui, sans-serif">
      {letter}
    </text>
  );
}

/** The company letter under a command card's emblem (Herald, Taskmaster). */
function BigLetter({ letter }: { letter: string }) {
  return (
    <text x="13" y="21.8" textAnchor="middle" fontSize="12" fontWeight="800" fill="currentColor" fontFamily="system-ui, sans-serif">
      {letter}
    </text>
  );
}

const line = { fill: "none", stroke: "currentColor", strokeWidth: 2.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const solid = { fill: "currentColor" } as const;

/** Two footprints: the Alliance's scouts and their paths. */
const Footprints = () => (
  <g {...solid}>
    <ellipse cx="6.5" cy="13" rx="2.6" ry="4.6" transform="rotate(-10 6.5 13)" />
    <circle cx="7.3" cy="19.6" r="1.9" />
    <ellipse cx="14" cy="6.5" rx="2.6" ry="4.6" transform="rotate(10 14 6.5)" />
    <circle cx="13" cy="13.1" r="1.9" />
  </g>
);

/** A wolf's paw: the Shadow's scouts and their paths. */
const Paw = () => (
  <g {...solid}>
    <path d="M5.5 14.5C5.5 11 9 9.8 11 9.8s5.5 1.2 5.5 4.7c0 3-2.5 4.3-5.5 4.3s-5.5-1.3-5.5-4.3z" />
    <ellipse cx="3.6" cy="9" rx="1.8" ry="2.4" transform="rotate(-25 3.6 9)" />
    <ellipse cx="8" cy="4.6" rx="1.9" ry="2.6" transform="rotate(-10 8 4.6)" />
    <ellipse cx="14" cy="4.6" rx="1.9" ry="2.6" transform="rotate(10 14 4.6)" />
    <ellipse cx="18.4" cy="9" rx="1.8" ry="2.4" transform="rotate(25 18.4 9)" />
  </g>
);

/** Dread: a skull, the same for both sides. */
const Skull = () => (
  <path
    {...solid}
    fillRule="evenodd"
    d="M12 2.5C6.8 2.5 3.5 6 3.5 10.3c0 2.7 1.5 4.5 3.3 5.3v3.9h10.4v-3.9c1.8-.8 3.3-2.6 3.3-5.3 0-4.3-3.3-7.8-8.5-7.8zM6.6 10.2a2.3 2.3 0 1 0 4.6 0 2.3 2.3 0 1 0-4.6 0zm6.2 0a2.3 2.3 0 1 0 4.6 0 2.3 2.3 0 1 0-4.6 0zM12 13l-1.3 2.4h2.6zm-2.4 4v2.5h1.1V17zm3.7 0v2.5h1.1V17z"
  />
);

function AllianceShape({ type, tag }: { type: CardType; tag: React.ReactNode }) {
  const def = CARDS[type];
  switch (def.kind) {
    case "rifles":
      // Spearmen: a shield with a spear behind it.
      return (
        <g>
          <path {...line} strokeWidth={2} d="M3 21L18.5 4.5" />
          <path {...solid} d="M21.5 1.5l-5.3 2.7 2.6 2.6z" />
          <path {...solid} d="M4 5h11v5.5C15 15 9.5 18 9.5 18S4 15 4 10.5z" />
          {tag}
        </g>
      );
    case "pathfinder":
      return (
        <g>
          <Footprints />
          {tag}
        </g>
      );
    case "heavy":
      // Elf Archers: a drawn bow.
      return (
        <g>
          <path {...line} d="M6 2.5c9.5 3.5 9.5 12.5 0 16" />
          <path {...line} strokeWidth={1.3} d="M6 2.5v16" />
          <path {...line} strokeWidth={2} d="M2.5 10.5H18" />
          <path {...solid} d="M20.5 10.5l-4-2.7v5.4z" />
          <path {...line} strokeWidth={1.6} d="M2.5 10.5l-1-2.2m1 2.2l-1 2.2" />
          {tag}
        </g>
      );
    case "marksman":
      // Wizard: a pointed hat with a star.
      return (
        <g>
          <path
            {...solid}
            fillRule="evenodd"
            d="M13.5 1.5c-1 3.5-3.5 8.5-7 14H18c-1.2-4.5-2.4-8.5-1.2-12-1-1-2.2-1.7-3.3-2zm-1.2 8l.8 1.6 1.7.2-1.3 1.2.4 1.7-1.6-.9-1.5.9.3-1.7-1.2-1.2 1.7-.2z"
          />
          <path {...line} d="M2 17.5q10 4 20 0" />
        </g>
      );
  }
  switch (type) {
    case "major":
      // King: a jewelled crown.
      return (
        <g {...solid}>
          <path d="M3 18L2.5 7.5l5 4 4.5-7 4.5 7 5-4-.5 10.5z" />
          <circle cx="2.5" cy="6" r="1.8" />
          <circle cx="12" cy="3" r="1.8" />
          <circle cx="21.5" cy="6" r="1.8" />
          <path {...line} d="M3 21h18" />
        </g>
      );
    case "captain":
      // Marshal: an upright sword.
      return (
        <g>
          <path {...solid} d="M12 1.5l2 3V14h-4V4.5z" />
          <path {...line} d="M6 14.5h12M12 15v4" />
          <circle cx="12" cy="21" r="1.9" {...solid} />
        </g>
      );
    case "adjutantA":
    case "adjutantB":
    case "adjutantC":
      // Herald: a swallow-tailed pennant.
      return (
        <g>
          <path {...line} strokeWidth={2} d="M5 2v10" />
          <path {...solid} d="M5 2.2h14.5L16 5l3.5 2.8H5z" />
          <BigLetter letter={def.squad!} />
        </g>
      );
    default:
      return <Skull />;
  }
}

function ShadowShape({ type, tag }: { type: CardType; tag: React.ReactNode }) {
  const def = CARDS[type];
  switch (def.kind) {
    case "rifles":
      // Orc Warband: a crude axe.
      return (
        <g>
          <path {...line} strokeWidth={2.4} d="M4 21L15.5 5.5" />
          <path {...solid} d="M11.3 8.2L8.6 4.6c2.9-3.1 8.9-3.6 12.4-1.6.5 4.5-1.5 9-6 11.5l-1.8-3.7z" />
          {tag}
        </g>
      );
    case "pathfinder":
      return (
        <g>
          <Paw />
          {tag}
        </g>
      );
    case "heavy":
      // Great Orcs: a crossbow.
      return (
        <g>
          <path {...line} d="M2.5 10c3.5-4.5 13.5-4.5 17 0" />
          <path {...line} strokeWidth={1.2} d="M2.5 10L11 13l8.5-3" />
          <path {...line} strokeWidth={3} d="M11 8v12" />
          <path {...solid} d="M11 1l2.3 4H8.7z" />
          <path {...line} strokeWidth={1.8} d="M11 4.5V9" />
          {tag}
        </g>
      );
    case "marksman":
      // Wraith: an empty hood with two glowing eyes.
      return (
        <g>
          <path
            {...solid}
            fillRule="evenodd"
            d="M12 1.5c-5 0-7 4.5-7 9L3 22l4-2.5L9.5 22l2.5-2.5 2.5 2.5 2.5-2.5 4 2.5-2-11.5c0-4.5-2-9-7-9zm0 5c-2.4 0-3.4 2.1-3.4 4.5l.6 4h5.6l.6-4c0-2.4-1-4.5-3.4-4.5z"
          />
          <circle cx="10.7" cy="10.8" r="1" fill="#ffe066" />
          <circle cx="13.3" cy="10.8" r="1" fill="#ffe066" />
        </g>
      );
  }
  switch (type) {
    case "major":
      // Dark Lord: a crown of iron spikes.
      return (
        <g>
          <path {...solid} d="M3 19V9l3.8 3.5 1.5-10L12 10l3.7-7.5 1.5 10L21 9v10z" />
          <path {...line} d="M3 21.5h18" />
        </g>
      );
    case "captain":
      // Warlord: a horned helm.
      return (
        <g {...solid}>
          <path fillRule="evenodd" d="M6 20v-7.5C6 8.5 8.5 6 12 6s6 2.5 6 6.5V20l-3-2.5H9zm2.5-8h7v1.8h-7z" />
          <path d="M7 9.5c-3.5-.5-5.2-3.5-4.7-7.7 1.3 2.8 3.3 4 6.3 4.8zm10 0c3.5-.5 5.2-3.5 4.7-7.7-1.3 2.8-3.3 4-6.3 4.8z" />
        </g>
      );
    case "adjutantA":
    case "adjutantB":
    case "adjutantC":
      // Taskmaster: a tattered war banner.
      return (
        <g>
          <path {...line} strokeWidth={2} d="M5 2v10" />
          <path {...solid} d="M5 2.2h14v5.6l-2.5-1.6-2.5 2-2.5-2-2.5 2-2.5-1.7L5 8z" />
          <BigLetter letter={def.squad!} />
        </g>
      );
    default:
      return <Skull />;
  }
}

export function GlyphShape({ type, side, tagColor }: { type: CardType; side: Side; tagColor?: string }) {
  const squad = CARDS[type].squad;
  const tag = squad && CARDS[type].kind ? <SquadTag letter={squad} color={tagColor} /> : null;
  return side === 0 ? <AllianceShape type={type} tag={tag} /> : <ShadowShape type={type} tag={tag} />;
}

export function Glyph({ type, side, size = 24 }: { type: CardType; side: Side; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <GlyphShape type={type} side={side} />
    </svg>
  );
}

/** Path mark: a hex the side's scouts have opened for its other units (footprints or a paw). */
export function PathMark({ x, y, side, color, title }: { x: number; y: number; side: Side; color: string; title: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(0.8)`} pointerEvents="none">
      <title>{title}</title>
      <circle r="7.5" fill={color} stroke="#10130f" strokeWidth="1.5" />
      {side === 0 ? (
        <g transform="translate(-4.8 -5.4) scale(0.46)" color="#fff">
          <Footprints />
        </g>
      ) : (
        <g transform="translate(-5.1 -4.9) scale(0.46)" color="#fff">
          <Paw />
        </g>
      )}
    </g>
  );
}

/**
 * The Mordaunted crest: a shield split between the Alliance (left, full
 * colour) and the Shadow (right, darker), two dark peaks that form an M, and
 * a sword driven down between them. Drawn in currentColor with dark shading,
 * so it takes the colour of wherever it is shown.
 */
export function MordauntedLogo({ size = 40 }: { size?: number }) {
  const edge = { stroke: "#000", strokeOpacity: 0.6, strokeLinejoin: "round" } as const;
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path d="M10 16h44v17c0 14-10 22-22 27-12-5-22-13-22-27z" fillOpacity={0.5} />
      <path d="M10 16h22v44c-12-5-22-13-22-27z" />
      <path d="M13 46l9.5-19 5.5 10 4-6.5 4 6.5 5.5-10 9.5 19c-2 3-4 5-6 6.5H19c-2-1.5-4-3.5-6-6.5z" fill="#000" fillOpacity={0.45} />
      <path d="M28.8 14v34.5L32 55l3.2-6.5V14z" {...edge} strokeWidth={1.6} />
      <path d="M32 16v33" stroke="#000" strokeOpacity={0.35} strokeWidth={1.2} />
      <path d="M17 9.5c5 1.5 25 1.5 30 0v5c-5-1.5-25-1.5-30 0z" {...edge} strokeWidth={1.4} />
      <rect x="29.6" y="3.5" width="4.8" height="7" rx="1" />
      <circle cx="32" cy="3.4" r="3" />
    </svg>
  );
}
