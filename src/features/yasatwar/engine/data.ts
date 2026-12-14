// YasatWar — static game data: card definitions, terrain, scenarios and
// hex-grid maths. Everything here is plain data so the same module can be
// shared by the browser and (later) an online game server.

export type Side = 0 | 1;
export const other = (s: Side): Side => (s === 0 ? 1 : 0);

export const SIDES = [
  { name: "Elites", color: "#1f9e8f", dark: "#0f5a52", light: "#7df3e1" },
  { name: "Nox", color: "#7a55d6", dark: "#3d2787", light: "#cdbcff" },
] as const;

export type UnitId = "scout" | "troopA" | "troopB" | "gunner" | "sniper";
export const UNIT_IDS: UnitId[] = ["scout", "troopA", "troopB", "gunner", "sniper"];

export type CardType = UnitId | "major" | "captain" | "adjutantA" | "adjutantB" | "static";
export const CARD_TYPES: CardType[] = [
  "major",
  "captain",
  "adjutantA",
  "adjutantB",
  "scout",
  "troopA",
  "troopB",
  "gunner",
  "sniper",
  "static",
];

export type ActionId =
  | "move"
  | "shoot"
  | "capture"
  | "suppress"
  | "sabotage"
  | "rally"
  | "reinforce"
  | "guide"
  | "push"
  | "recover"
  | "hold";

export interface ActionSpec {
  id: ActionId;
  name: string;
  /** Move distance, cards drawn, cards picked or Static removed. */
  n?: number;
  dice?: number;
  range?: number;
  text: string;
}

export interface CardDef {
  type: CardType;
  name: string;
  /** Two-letter label used on tokens and compact cards. */
  short: string;
  initiative: number;
  role: "command" | "unit" | "dead";
  blurb: string;
  actions: ActionSpec[];
}

const trooper = (type: "troopA" | "troopB", initiative: number): CardDef => ({
  type,
  name: type === "troopA" ? "Rifles A" : "Rifles B",
  short: type === "troopA" ? "A" : "B",
  initiative,
  role: "unit",
  blurb: "Line squad. The only unit that can capture objectives.",
  actions: [
    { id: "move", name: "Advance", n: 2, text: "Move up to 2 hexes." },
    { id: "shoot", name: "Fire", dice: 2, range: 4, text: "Attack with 2 d10, range 4." },
    { id: "capture", name: "Capture", text: "Plant your flag on the objective this squad stands on." },
  ],
});

const adjutant = (type: "adjutantA" | "adjutantB"): CardDef => {
  const squad = type === "adjutantA" ? "A" : "B";
  return {
    type,
    name: `Adjutant ${squad}`,
    short: `A${squad}`,
    initiative: 7,
    role: "command",
    blurb: `Command card of squad ${squad}. No token on the map.`,
    actions: [
      { id: "reinforce", name: "Reinforce", n: 1, text: "Add 1 card from your reserve to your discard pile." },
      {
        id: "push",
        name: `Push ${squad}`,
        text: `Play a Rifles ${squad} card you already played this round again: Rifles ${squad} takes one of its actions once more.`,
      },
    ],
  };
};

export const CARDS: Record<CardType, CardDef> = {
  major: {
    type: "major",
    name: "Major",
    short: "MJ",
    initiative: 9,
    role: "command",
    blurb: "Senior command card. Only one in the deck. No token on the map.",
    actions: [
      { id: "reinforce", name: "Reinforce", n: 3, text: "Add up to 3 cards from your reserve to your discard pile." },
      { id: "rally", name: "Rally", n: 2, text: "Draw 2 cards and play them this turn." },
    ],
  },
  captain: {
    type: "captain",
    name: "Captain",
    short: "CP",
    initiative: 8,
    role: "command",
    blurb: "Command card. Only one in the deck. No token on the map.",
    actions: [
      { id: "reinforce", name: "Reinforce", n: 1, text: "Add 1 card from your reserve to your discard pile." },
      { id: "guide", name: "Guide", n: 1, text: "Move any one of your units (not pinned) up to 1 hex." },
    ],
  },
  adjutantA: adjutant("adjutantA"),
  adjutantB: adjutant("adjutantB"),
  scout: {
    type: "scout",
    name: "Pathfinder",
    short: "PF",
    initiative: 6,
    role: "unit",
    blurb: "Fast and hard to hit. Scouts the way: other units only enter hexes a Pathfinder has entered. Clogs the enemy deck with Static.",
    actions: [
      { id: "move", name: "Dash", n: 2, text: "Move up to 2 hexes. Every hex it enters becomes a path for your other units." },
      { id: "shoot", name: "Fire", dice: 1, range: 3, text: "Attack with 1 d10, range 3." },
      { id: "sabotage", name: "Sabotage", range: 2, text: "If an enemy unit is within 2 hexes, the enemy adds a Static card to their discard pile." },
    ],
  },
  troopA: trooper("troopA", 5),
  troopB: trooper("troopB", 5),
  gunner: {
    type: "gunner",
    name: "Heavy",
    short: "HV",
    initiative: 3,
    role: "unit",
    blurb: "Slow fire support. Pins enemies in place.",
    actions: [
      { id: "move", name: "Reposition", n: 1, text: "Move 1 hex." },
      { id: "shoot", name: "Barrage", dice: 3, range: 5, text: "Attack with 3 d10, range 5." },
      { id: "suppress", name: "Suppress", dice: 3, range: 5, text: "3 d10 at +1 to hit, range 5. A hit pins the target instead of removing a card." },
    ],
  },
  sniper: {
    type: "sniper",
    name: "Marksman",
    short: "MK",
    initiative: 4,
    role: "unit",
    blurb: "Long range. Ignores cover and distance.",
    actions: [
      { id: "move", name: "Reposition", n: 1, text: "Move 1 hex." },
      { id: "shoot", name: "Aimed shot", dice: 1, range: 7, text: "Attack with 1 d10, range 7. Needs the target's armour +2, whatever the cover or range." },
    ],
  },
  static: {
    type: "static",
    name: "Static",
    short: "~",
    initiative: 1,
    role: "dead",
    blurb: "Dead weight from enemy sabotage. It pollutes your deck for good: it can only be bid or discarded.",
    actions: [],
  },
};

export const HOLD: ActionSpec = { id: "hold", name: "Discard", text: "Discard this card without effect." };
export const RECOVER: ActionSpec = {
  id: "recover",
  name: "Recover",
  text: "This unit is pinned. Spend the card to remove the pin.",
};

export const START_DECK: Partial<Record<CardType, number>> = {
  major: 1,
  captain: 1,
  adjutantA: 1,
  adjutantB: 1,
  scout: 2,
  troopA: 3,
  troopB: 3,
  gunner: 2,
  sniper: 2,
};

/** Command cards have no reserve: each deck holds exactly one of each. */
export const START_RESERVE: Partial<Record<CardType, number>> = {
  scout: 2,
  troopA: 3,
  troopB: 3,
  gunner: 2,
  sniper: 2,
};

export const HAND_SIZE = 4;
/** Attacks roll ten-sided dice numbered 0 to 9. A 0 always hits. */
export const DIE = 10;
/** Base defence of each unit: the roll an adjacent attacker needs in the open. */
export const ARMOR: Record<UnitId, number> = { scout: 6, troopA: 5, troopB: 5, gunner: 5, sniper: 6 };
/** Friendly units may share a hex, up to this many. */
export const STACK_LIMIT = 3;
export const ROUND_CAP = 40;

// ---------------------------------------------------------------- terrain

export type Terrain = "plains" | "woods" | "ridge" | "ruins" | "water" | "bridge";

export const TERRAIN: Record<Terrain, { name: string; cover: number; passable: boolean; note: string }> = {
  plains: { name: "Open ground", cover: 0, passable: true, note: "No cover." },
  woods: { name: "Woods", cover: 1, passable: true, note: "Cover +1." },
  ridge: { name: "Ridge", cover: 1, passable: true, note: "Cover +1." },
  ruins: { name: "Ruins", cover: 2, passable: true, note: "Cover +2." },
  water: { name: "Water", cover: 0, passable: false, note: "Impassable. Units can shoot across." },
  bridge: { name: "Bridge", cover: 0, passable: true, note: "The way across the water. No cover." },
};

const TERRAIN_CHARS: Record<string, Terrain> = {
  ".": "plains",
  w: "woods",
  r: "ridge",
  u: "ruins",
  "~": "water",
  b: "bridge",
};

export interface Scenario {
  id: string;
  name: string;
  blurb: string;
  cols: number;
  rows: number;
  /** One entry per grid cell; null where the map has no hex. */
  terrain: (Terrain | null)[];
  /** hex index -> victory points per round while held */
  objectives: Record<number, number>;
  /** starting hex per unit, for side 0 (bottom). Side 1 is mirrored. */
  starts: Record<UnitId, number>;
  /** Spawn hex for side 0, where reinforced units return to the board. Side 1 is mirrored. */
  spawn: number;
  target: number;
}

function makeScenario(def: {
  id: string;
  name: string;
  blurb: string;
  map: string[];
  objectives: Array<[col: number, row: number, value: number]>;
  starts: Record<UnitId, [col: number, row: number]>;
  spawn: [col: number, row: number];
  target: number;
}): Scenario {
  const rows = def.map.length;
  const cols = def.map[0].length;
  const terrain = def.map.flatMap((line) => [...line].map((ch) => TERRAIN_CHARS[ch] ?? null));
  const objectives: Record<number, number> = {};
  for (const [c, r, v] of def.objectives) objectives[r * cols + c] = v;
  const starts = {} as Record<UnitId, number>;
  for (const id of UNIT_IDS) starts[id] = def.starts[id][1] * cols + def.starts[id][0];
  const spawn = def.spawn[1] * cols + def.spawn[0];
  return { id: def.id, name: def.name, blurb: def.blurb, cols, rows, terrain, objectives, starts, spawn, target: def.target };
}

export const SCENARIOS: Scenario[] = [
  makeScenario({
    id: "crossroads",
    name: "Crossroads",
    blurb: "A ridge and two ruined farms in the centre. Balanced and quick to learn.",
    map: [
      " ..w.. ",
      ".w...u.",
      "..r.~..",
      ".u.r.u.",
      "..r.~..",
      ".w...u.",
      " ..w.. ",
    ],
    objectives: [
      [3, 3, 2],
      [1, 3, 1],
      [5, 3, 1],
      [2, 2, 1],
      [2, 4, 1],
    ],
    starts: { scout: [3, 5], troopA: [2, 5], troopB: [4, 5], gunner: [2, 6], sniper: [4, 6] },
    spawn: [3, 6],
    target: 8,
  }),
  makeScenario({
    id: "riverline",
    name: "River Line",
    blurb: "A small field cut by a river. Two bridges are the only way across.",
    map: [
      " w.u ",
      "..r..",
      "w...u",
      "~b~b~",
      "w...u",
      "..r..",
      " w.u ",
    ],
    objectives: [
      [1, 3, 1],
      [3, 3, 1],
      [2, 2, 1],
      [2, 4, 1],
    ],
    starts: { scout: [2, 5], troopA: [1, 5], troopB: [3, 5], gunner: [1, 6], sniper: [3, 6] },
    spawn: [2, 6],
    target: 6,
  }),
];

export const getScenario = (id: string): Scenario => SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];

// ---------------------------------------------------------------- hex maths
// Pointy-top hexes in "odd-r" offset layout (odd rows shifted right).

export const colOf = (sc: Scenario, hex: number) => hex % sc.cols;
export const rowOf = (sc: Scenario, hex: number) => Math.floor(hex / sc.cols);

const EVEN_DIRS = [[1, 0], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1]];
const ODD_DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [0, 1], [1, 1]];

export function neighbors(sc: Scenario, hex: number): number[] {
  const c = colOf(sc, hex);
  const r = rowOf(sc, hex);
  const out: number[] = [];
  for (const [dc, dr] of r & 1 ? ODD_DIRS : EVEN_DIRS) {
    const nc = c + dc;
    const nr = r + dr;
    if (nc >= 0 && nc < sc.cols && nr >= 0 && nr < sc.rows && sc.terrain[nr * sc.cols + nc]) {
      out.push(nr * sc.cols + nc);
    }
  }
  return out;
}

export function distance(sc: Scenario, a: number, b: number): number {
  const ar = rowOf(sc, a);
  const br = rowOf(sc, b);
  const ax = colOf(sc, a) - (ar - (ar & 1)) / 2;
  const bx = colOf(sc, b) - (br - (br & 1)) / 2;
  const dx = ax - bx;
  const dz = ar - br;
  return Math.max(Math.abs(dx), Math.abs(dz), Math.abs(dx + dz));
}

/**
 * Reflect a hex top to bottom (maps side 0 starts to side 1). With an odd
 * number of rows this is an exact mirror of the hex grid, so both sides get
 * the same geometry; a 180° rotation would not be.
 */
export const mirrorHex = (sc: Scenario, hex: number) => (sc.rows - 1 - rowOf(sc, hex)) * sc.cols + colOf(sc, hex);
