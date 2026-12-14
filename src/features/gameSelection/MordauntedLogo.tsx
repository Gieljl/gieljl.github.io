import * as React from "react";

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
