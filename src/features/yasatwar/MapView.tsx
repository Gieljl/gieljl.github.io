import * as React from "react";
import { CARDS, SIDES, SQUAD_COLORS, Scenario, Side, TERRAIN, cardDef, colOf, mirrorHex, rowOf } from "./engine/data";
import { GameState, Unit, strength } from "./engine/engine";
import { GlyphShape, PathMark } from "./Glyph";

const S = 40;
const HEX_W = Math.sqrt(3) * S;
const PAD = 6;

export const hexCenter = (sc: Scenario, hex: number) => {
  const r = rowOf(sc, hex);
  return { x: PAD + HEX_W * (colOf(sc, hex) + 0.5 + 0.5 * (r & 1)), y: PAD + S + 1.5 * S * r };
};

const hexPoints = (cx: number, cy: number, size: number) =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (30 + 60 * i);
    return `${(cx + size * Math.cos(a)).toFixed(1)},${(cy + size * Math.sin(a)).toFixed(1)}`;
  }).join(" ");

function TerrainArt({ terrain, x, y }: { terrain: string; x: number; y: number }) {
  switch (terrain) {
    case "woods":
      return (
        <g className="yw-art" fill="#4f6b3a">
          {[[-17, -6], [15, -10], [-2, -22]].map(([dx, dy], i) => (
            <path key={i} d={`M${x + dx} ${y + dy - 8}l7 13h-14z`} />
          ))}
        </g>
      );
    case "ridge":
      return (
        <g className="yw-art" fill="none" stroke="#7a5a2c" strokeWidth="2">
          <path d={`M${x - 24} ${y - 4}q24 -22 48 0`} />
          <path d={`M${x - 15} ${y + 6}q15 -14 30 0`} />
        </g>
      );
    case "ruins":
      return (
        <g className="yw-art" fill="none" stroke="#55524a" strokeWidth="2">
          <path d={`M${x - 22} ${y - 2}v-12h12 M${x + 8} ${y - 18}h13v11 M${x - 6} ${y - 22}h8`} />
        </g>
      );
    case "water":
      return (
        <g pointerEvents="none">
          <g className="yw-art" fill="none" stroke="#3f7396" strokeWidth="2" strokeLinecap="round">
            {[-14, 14].map((dy) => (
              <path key={dy} d={`M${x - 20} ${y + dy}q5 -5 10 0t10 0t10 0t10 0`} />
            ))}
          </g>
          {/* no-entry mark: units cannot move onto this hex */}
          <circle cx={x} cy={y} r="9" fill="#f3f0e4" stroke="#8c1c1c" strokeWidth="3" />
          <path d={`M${x - 6} ${y + 6}L${x + 6} ${y - 6}`} stroke="#8c1c1c" strokeWidth="3" strokeLinecap="round" />
        </g>
      );
    case "bridge":
      return (
        <g pointerEvents="none">
          <rect x={x - 13} y={y - 33} width="26" height="66" fill="#a37c4c" stroke="#4f3a1f" strokeWidth="2" />
          {[-22, -11, 0, 11, 22].map((dy) => (
            <path key={dy} d={`M${x - 13} ${y + dy}h26`} stroke="#4f3a1f" strokeWidth="1.5" opacity="0.6" />
          ))}
        </g>
      );
    default:
      return null;
  }
}

const SPREAD: Array<Array<[number, number]>> = [
  [[0, 0]],
  [[-15, 0], [15, 0]],
  [[0, -10], [-16, 10], [16, 10]],
];

export interface MapProps {
  state: GameState;
  scenario: Scenario;
  /** Hexes the player may tap for the pending action. */
  targets: number[];
  targetKind: "move" | "attack" | null;
  chosenHex: number | null;
  /** Hex of the unit whose card is selected. */
  focusHex: number | null;
  inspectHex: number | null;
  onHexTap: (hex: number) => void;
}

interface View {
  x: number;
  y: number;
  k: number;
}

export function MapView(props: MapProps) {
  const { state, scenario: sc, targets, targetKind, chosenHex, focusHex, inspectHex, onHexTap } = props;
  const W = HEX_W * (sc.cols + 0.5) + PAD * 2;
  const H = 1.5 * S * (sc.rows - 1) + 2 * S + PAD * 2;
  const svgRef = React.useRef<SVGSVGElement>(null);
  const [view, setView] = React.useState<View>({ x: 0, y: 0, k: 1 });
  const pointers = React.useRef(new Map<number, { x: number; y: number }>());
  const dragged = React.useRef(false);
  const moved = React.useRef(0);

  const clamp = React.useCallback(
    (v: View): View => {
      const k = Math.min(4, Math.max(1, v.k));
      return { k, x: Math.min(0, Math.max(W - k * W, v.x)), y: Math.min(0, Math.max(H - k * H, v.y)) };
    },
    [W, H],
  );

  /** Screen pixels -> viewBox units. */
  const toLocal = (clientX: number, clientY: number) => {
    const svg = svgRef.current!;
    const m = svg.getScreenCTM()!;
    return { x: (clientX - m.e) / m.a, y: (clientY - m.f) / m.d, scale: 1 / m.a };
  };

  const zoomAt = React.useCallback(
    (px: number, py: number, factor: number) =>
      setView((v) => {
        const k = Math.min(4, Math.max(1, v.k * factor));
        return clamp({ k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k });
      }),
    [clamp],
  );

  React.useEffect(() => {
    const svg = svgRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = toLocal(e.clientX, e.clientY);
      zoomAt(p.x, p.y, e.deltaY < 0 ? 1.2 : 1 / 1.2);
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (pointers.current.size === 0) {
      dragged.current = false;
      moved.current = 0;
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const all = pointers.current;
    if (all.size === 1) {
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      moved.current += Math.abs(dx) + Math.abs(dy);
      if (moved.current > 8) dragged.current = true;
      if (dragged.current) {
        const { scale } = toLocal(0, 0);
        setView((v) => clamp({ ...v, x: v.x + dx * scale, y: v.y + dy * scale }));
      }
    } else if (all.size === 2) {
      dragged.current = true;
      const [a, b] = [...all.entries()].map(([id, p]) => ({ id, ...p }));
      const o = a.id === e.pointerId ? b : a;
      const before = Math.hypot(prev.x - o.x, prev.y - o.y);
      const after = Math.hypot(e.clientX - o.x, e.clientY - o.y);
      if (before > 0) {
        const mid = toLocal((e.clientX + o.x) / 2, (e.clientY + o.y) / 2);
        zoomAt(mid.x, mid.y, after / before);
      }
    }
    all.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onPointerEnd = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
  };

  const tap = (hex: number) => {
    if (!dragged.current) onHexTap(hex);
  };

  const targetSet = new Set(targets);
  // Spawn hexes: side 0 at the bottom, side 1 mirrored at the top.
  const spawns: Array<[number, Side]> = [
    [sc.spawn, 0],
    [mirrorHex(sc, sc.spawn), 1],
  ];
  const ev = state.events.find((e) => e.kind === "move" || e.kind === "attack");
  const trail =
    ev && (ev.kind === "move" || ev.kind === "attack")
      ? { a: hexCenter(sc, ev.from), b: hexCenter(sc, ev.to), attack: ev.kind === "attack", side: ev.side }
      : null;

  // Friendly units can share a hex: shrink them and spread them over the hex
  // (two side by side, three in a triangle) so none overlap.
  const byHex = new Map<number, Unit[]>();
  for (const u of state.units) if (u.hex >= 0) byHex.set(u.hex, [...(byHex.get(u.hex) ?? []), u]);
  // When both sides share a hex, the enemy at the top row and side 0 at the bottom.
  const ROW: Array<number[]> = [[0], [-13, 13], [-18, 0, 18]];
  const place = (u: Unit) => {
    const all = byHex.get(u.hex)!;
    if (all.some((o) => o.side !== u.side)) {
      const mine = all.filter((o) => o.side === u.side);
      const xs = ROW[Math.min(mine.length, 3) - 1];
      return { dx: xs[mine.indexOf(u) % xs.length], dy: u.side === 0 ? 11 : -11, scale: 0.42 };
    }
    const group = all;
    const n = Math.min(group.length, 3);
    const [dx, dy] = SPREAD[n - 1][group.indexOf(u) % n];
    return { dx, dy, scale: n === 1 ? 0.88 : n === 2 ? 0.58 : 0.52 };
  };

  return (
    <div className="yw-map">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onPointerLeave={onPointerEnd}
        role="img"
        aria-label="Battlefield map"
      >
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          {sc.terrain.map((terrain, hex) => {
            if (!terrain) return null;
            const { x, y } = hexCenter(sc, hex);
            const cover = TERRAIN[terrain].cover;
            const value = sc.objectives[hex];
            const owner = state.flags[hex] as Side | undefined;
            const isTarget = targetSet.has(hex);
            return (
              <g key={hex} onClick={() => tap(hex)} className={isTarget ? "yw-hex yw-hex-target" : "yw-hex"}>
                <polygon points={hexPoints(x, y, S - 1.5)} className={`yw-t-${terrain}`} />
                <TerrainArt terrain={terrain} x={x} y={y} />
                {value !== undefined && (
                  <polygon
                    points={hexPoints(x, y, S - 5)}
                    fill="none"
                    stroke={owner === undefined ? "#3a3526" : SIDES[owner].color}
                    strokeWidth={owner === undefined ? 2.5 : 5}
                    strokeDasharray={owner === undefined ? "6 4" : undefined}
                  />
                )}
                {cover > 0 && (
                  <g pointerEvents="none">
                    <rect x={x - 10} y={y + 18.5} width="20" height="11" rx="3" fill="#2b2a1e" />
                    <text x={x} y={y + 27.2} className="yw-cover" textAnchor="middle">
                      +{cover}
                    </text>
                  </g>
                )}
                {owner !== undefined && (
                  // The flag stays on the hex after the units leave: it shows who controls it.
                  <g pointerEvents="none">
                    <title>{`${SIDES[owner].name} banner: controls this objective`}</title>
                    <path d={`M${x - 27} ${y + 6}V${y - 15}`} stroke="#10130f" strokeWidth="2.2" strokeLinecap="round" />
                    <path d={`M${x - 26} ${y - 15}h11l-3 4.5l3 4.5h-11z`} fill={SIDES[owner].color} stroke="#10130f" strokeWidth="1.2" strokeLinejoin="round" />
                  </g>
                )}
                {value !== undefined && (
                  <g>
                    <rect x={x - 12} y={y - 29} width="24" height="12" rx="6" fill={owner === undefined ? "#2b2a22" : SIDES[owner].color} stroke="#111" />
                    <text x={x} y={y - 19.6} textAnchor="middle" className="yw-obj">
                      ★{value}
                    </text>
                  </g>
                )}
                {([0, 1] as Side[])
                  .filter((side) => state.paths[side].includes(hex))
                  .map((side) => (
                    <PathMark
                      key={side}
                      x={x + 21}
                      y={y + (side === 0 ? 12 : -12)}
                      side={side}
                      color={SIDES[side].color}
                      title={`${SIDES[side].name} path: opened by their scouts`}
                    />
                  ))}
                {isTarget && (
                  <polygon
                    points={hexPoints(x, y, S - 4)}
                    className={targetKind === "attack" ? "yw-hl yw-hl-attack" : "yw-hl yw-hl-move"}
                  />
                )}
                {hex === focusHex && <polygon points={hexPoints(x, y, S - 3)} className="yw-hl yw-hl-focus" />}
                {hex === inspectHex && <polygon points={hexPoints(x, y, S - 3)} className="yw-hl yw-hl-inspect" />}
                {hex === chosenHex && <polygon points={hexPoints(x, y, S - 3)} className="yw-hl yw-hl-chosen" />}
              </g>
            );
          })}

          {spawns.map(([hex, side]) => {
            const { x, y } = hexCenter(sc, hex);
            return (
              <g key={`spawn-${side}`} pointerEvents="none">
                <polygon points={hexPoints(x, y, S - 7)} fill="none" stroke={SIDES[side].color} strokeWidth="3" strokeDasharray="2 5" strokeLinecap="round" />
                <g transform={`translate(${x - 21} ${y + 12}) scale(0.8)`}>
                  <title>{`${SIDES[side].name} camp: reinforced units return here`}</title>
                  <circle r="9" fill={SIDES[side].color} stroke="#10130f" strokeWidth="1.5" />
                  {/* A tent: the camp where reinforced units return. */}
                  <path d="M-6 5L0 -5.5L6 5Z" fill="#fff" />
                  <path d="M-2 5L0 0.5L2 5Z" fill={SIDES[side].dark} />
                  <path d="M0 -5.5V-7.5" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
                </g>
              </g>
            );
          })}

          {trail && (
            <g key={ev!.n} className="yw-trail" pointerEvents="none">
              <line
                x1={trail.a.x}
                y1={trail.a.y}
                x2={trail.b.x}
                y2={trail.b.y}
                stroke={trail.attack ? "#c21f1f" : SIDES[trail.side].dark}
                strokeWidth="4"
                strokeDasharray={trail.attack ? "3 7" : undefined}
                strokeLinecap="round"
              />
              <circle cx={trail.b.x} cy={trail.b.y} r="6" fill={trail.attack ? "#c21f1f" : SIDES[trail.side].dark} />
            </g>
          )}

          {state.units
            .filter((u) => u.hex >= 0)
            .map((u) => {
              const c = hexCenter(sc, u.hex);
              const slot = place(u);
              const x = c.x + slot.dx;
              const y = c.y + slot.dy;
              const n = strength(state, u.side, u.id);
              const side = SIDES[u.side];
              const squad = CARDS[u.id].squad;
              const pillW = n * 7 + 5;
              return (
                <g
                  key={`${u.side}-${u.id}`}
                  className="yw-token"
                  style={{ transform: `translate(${x}px, ${y}px) scale(${slot.scale})` }}
                  pointerEvents="none"
                >
                  {u.pinned && <circle r="24" fill="none" stroke="#111" strokeWidth="5" strokeDasharray="5 5" />}
                  {u.pinned && <circle r="24" fill="none" stroke="#ffd84a" strokeWidth="3" strokeDasharray="5 5" />}
                  {/* Side colour fills the token; the company colour rings it (dark outline outside). */}
                  {u.side === 0 ? (
                    <>
                      <circle r="20" fill="#10130f" />
                      <circle r="17.5" fill={side.color} stroke={squad ? SQUAD_COLORS[squad] : "#10130f"} strokeWidth={squad ? 3.5 : 2.5} />
                    </>
                  ) : (
                    <>
                      <rect x="-19.5" y="-19.5" width="39" height="39" rx="4" fill="#10130f" />
                      <rect x="-17" y="-17" width="34" height="34" rx="2.5" fill={side.color} stroke={squad ? SQUAD_COLORS[squad] : "#10130f"} strokeWidth={squad ? 3.5 : 2.5} />
                    </>
                  )}
                  <g transform="translate(-13 -15) scale(1.08)" color="#fff">
                    <GlyphShape type={u.id} side={u.side} tagColor={squad ? SQUAD_COLORS[squad] : undefined} />
                  </g>
                  <rect x={-pillW / 2} y="13" width={pillW} height="10" rx="5" fill="#10130f" />
                  {Array.from({ length: n }, (_, i) => (
                    <circle key={i} cx={-((n - 1) * 7) / 2 + i * 7} cy="18" r="2.4" fill="#fff" />
                  ))}
                  {u.pinned && (
                    <g>
                      <rect x="6" y="-27" width="26" height="12" rx="3" fill="#ffd84a" stroke="#111" />
                      <text x="19" y="-17.5" textAnchor="middle" className="yw-pin">
                        PIN
                      </text>
                    </g>
                  )}
                  <title>{`${side.name} ${cardDef(u.id, u.side).name}`}</title>
                </g>
              );
            })}
        </g>
      </svg>
      <div className="yw-zoom">
        <button onClick={() => zoomAt(W / 2, H / 2, 1.4)} aria-label="Zoom in">+</button>
        <button onClick={() => zoomAt(W / 2, H / 2, 1 / 1.4)} aria-label="Zoom out">−</button>
        <button onClick={() => setView({ x: 0, y: 0, k: 1 })} aria-label="Show whole map" disabled={view.k === 1}>
          ⤢
        </button>
      </div>
    </div>
  );
}
