// YasatWar: static game data: card definitions, terrain, scenarios and
// hex-grid maths. Everything here is plain data so the same module can be
// shared by the browser and (later) an online game server.

export type Side = 0 | 1;
export const other = (s: Side): Side => (s === 0 ? 1 : 0);

export const SIDES = [
  { name: "Elites", color: "#1f9e8f", dark: "#0f5a52", light: "#7df3e1" },
  { name: "Nox", color: "#7a55d6", dark: "#3d2787", light: "#cdbcff" },
] as const;

export type Squad = "A" | "B" | "C";
export const SQUADS: Squad[] = ["A", "B", "C"];
/** Squad accent colours: a ring and letter on each token, on top of the side's own colour. */
export const SQUAD_COLORS: Record<Squad, string> = { A: "#f2c14e", B: "#ff7a66", C: "#7cc8ff" };
export type UnitKind = "rifles" | "pathfinder" | "heavy" | "marksman";

export type UnitId =
  | "riflesA"
  | "riflesB"
  | "riflesC"
  | "pathA"
  | "pathB"
  | "pathC"
  | "heavyA"
  | "heavyB"
  | "heavyC"
  | "marksman";
export const UNIT_IDS: UnitId[] = [
  "riflesA",
  "riflesB",
  "riflesC",
  "pathA",
  "pathB",
  "pathC",
  "heavyA",
  "heavyB",
  "heavyC",
  "marksman",
];

export type CardType = UnitId | "major" | "captain" | "adjutantA" | "adjutantB" | "adjutantC" | "static";
export const CARD_TYPES: CardType[] = [
  "major",
  "captain",
  "adjutantA",
  "adjutantB",
  "adjutantC",
  ...UNIT_IDS,
  "static",
];

export type ActionId =
  | "move"
  | "shoot"
  | "capture"
  | "suppress"
  | "fix"
  | "conceal"
  | "rally"
  | "reinforce"
  | "guide"
  | "push"
  | "recover"
  | "hold";

export interface ActionSpec {
  id: ActionId;
  name: string;
  /** Move distance, cards drawn or cards picked. */
  n?: number;
  dice?: number;
  text: string;
}

export interface CardDef {
  type: CardType;
  name: string;
  /** Short label used on compact cards. */
  short: string;
  initiative: number;
  role: "command" | "unit" | "dead";
  /** Unit cards: the kind of unit. */
  kind?: UnitKind;
  /** Unit and Adjutant cards: the squad they belong to. */
  squad?: Squad;
  blurb: string;
  actions: ActionSpec[];
}

const KIND_NAME: Record<UnitKind, string> = {
  rifles: "Rifles",
  pathfinder: "Pathfinder",
  heavy: "Heavy",
  marksman: "Marksman",
};

const squadUnit = (kind: Exclude<UnitKind, "marksman">, squad: Squad): CardDef => {
  const base = { name: `${KIND_NAME[kind]} ${squad}`, squad, kind, role: "unit" as const };
  switch (kind) {
    case "rifles":
      return {
        ...base,
        type: `rifles${squad}`,
        short: `R${squad}`,
        initiative: 5,
        blurb: `Line squad ${squad}. The only unit that can capture objectives.`,
        actions: [
          { id: "move", name: "Advance", n: 1, text: "Move 1 hex along your paths." },
          { id: "shoot", name: "Attack", dice: 2, text: "Attack any enemy unit with 2 d10." },
          { id: "capture", name: "Capture", text: "Plant your flag on the objective this squad stands on." },
        ],
      };
    case "pathfinder":
      return {
        ...base,
        type: `path${squad}`,
        short: `P${squad}`,
        initiative: 6,
        blurb: `Scout of squad ${squad}. Opens paths for the other units and clogs the enemy deck with Static.`,
        actions: [
          { id: "move", name: "Dash", n: 2, text: "Move up to 2 hexes, anywhere. Every hex it enters becomes a path for your other units." },
          { id: "shoot", name: "Attack", dice: 1, text: "Attack any enemy unit with 1 d10." },
          { id: "fix", name: "Fix", n: 1, text: "Remove 1 Static in your hand from the game and draw 1 card." },
          { id: "conceal", name: "Conceal", n: 1, text: "Put 1 Static from the enemy's supply on the enemy's discard pile." },
        ],
      };
    case "heavy":
      return {
        ...base,
        type: `heavy${squad}`,
        short: `H${squad}`,
        initiative: 3,
        blurb: `Fire support of squad ${squad}. Pins enemies in place.`,
        actions: [
          { id: "move", name: "Reposition", n: 1, text: "Move 1 hex along your paths." },
          { id: "shoot", name: "Barrage", dice: 2, text: "Attack any enemy unit with 2 d10." },
          { id: "suppress", name: "Suppress", dice: 4, text: "Roll 4 d10 at an enemy unit. A hit pins it instead of removing a card." },
        ],
      };
  }
};

const adjutant = (squad: Squad): CardDef => ({
  type: `adjutant${squad}`,
  name: `Adjutant ${squad}`,
  short: `A${squad}`,
  initiative: 7,
  role: "command",
  squad,
  blurb: `Command card of squad ${squad}. No token on the map.`,
  actions: [
    { id: "reinforce", name: "Reinforce", n: 2, text: `Add up to 2 squad ${squad} cards from your reserve to your discard pile.` },
    { id: "push", name: "Push", n: 1, text: `Take 1 squad ${squad} card you played this round back into your hand, to play it again.` },
  ],
});

export const CARDS: Record<CardType, CardDef> = {
  major: {
    type: "major",
    name: "Major",
    short: "MJ",
    initiative: 9,
    role: "command",
    blurb: "Senior command card. Only one in the deck. No token on the map.",
    actions: [
      { id: "reinforce", name: "Reinforce", n: 3, text: "Add up to 3 cards of your choice from your reserve to your discard pile." },
      { id: "rally", name: "Rally", n: 2, text: "Draw 2 cards now and play them this turn." },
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
      { id: "reinforce", name: "Reinforce", n: 1, text: "Add 1 card of your choice from your reserve to your discard pile." },
      { id: "guide", name: "Guide", n: 1, text: "Move any one of your units (not pinned) 1 hex." },
    ],
  },
  adjutantA: adjutant("A"),
  adjutantB: adjutant("B"),
  adjutantC: adjutant("C"),
  riflesA: squadUnit("rifles", "A"),
  riflesB: squadUnit("rifles", "B"),
  riflesC: squadUnit("rifles", "C"),
  pathA: squadUnit("pathfinder", "A"),
  pathB: squadUnit("pathfinder", "B"),
  pathC: squadUnit("pathfinder", "C"),
  heavyA: squadUnit("heavy", "A"),
  heavyB: squadUnit("heavy", "B"),
  heavyC: squadUnit("heavy", "C"),
  marksman: {
    type: "marksman",
    name: "Marksman",
    short: "MK",
    initiative: 4,
    role: "unit",
    kind: "marksman",
    blurb: "Sharpshooter. Not part of a squad. Moves like a Pathfinder, without needing a path.",
    actions: [
      { id: "move", name: "Reposition+", n: 1, text: "Move 1 hex, also where you have no path yet." },
      { id: "shoot", name: "Attack", dice: 3, text: "Attack any enemy unit with 3 d10." },
    ],
  },
  static: {
    type: "static",
    name: "Static",
    short: "~",
    initiative: 1,
    role: "dead",
    blurb: "No unit and no actions. It clogs your deck when an enemy Pathfinder conceals. It can only be bid (initiative 1) or discarded; a Pathfinder's Fix removes it from the game.",
    actions: [],
  },
};

export const kindOf = (id: UnitId): UnitKind => CARDS[id].kind!;
/** Card types belonging to a squad (its three units). */
export const squadTypes = (squad: Squad): UnitId[] => UNIT_IDS.filter((id) => CARDS[id].squad === squad);
/** Units that may move where their side has no path yet. */
export const movesFreely = (id: UnitId) => kindOf(id) === "pathfinder" || kindOf(id) === "marksman";

export const HOLD: ActionSpec = { id: "hold", name: "Discard", text: "Discard this card without effect." };
export const RECOVER: ActionSpec = {
  id: "recover",
  name: "Recover",
  text: "This unit is pinned. Spend the card to remove the pin.",
};

/**
 * Starting deck per side: the command cards, 1 Rifles and 1 Pathfinder card
 * for squads A and B, and 2 Static. Squad C, the Heavies and the Marksman
 * start with no cards: they begin off the board and join through Reinforce.
 */
export const START_DECK: Partial<Record<CardType, number>> = {
  major: 1,
  captain: 1,
  adjutantA: 1,
  adjutantB: 1,
  adjutantC: 1,
  riflesA: 1,
  riflesB: 1,
  pathA: 1,
  pathB: 1,
  static: 2,
};

/**
 * Reinforcements per side, plus the Static supply: 10 Static in all, 2 of
 * them already in the starting deck. Command cards have no reserve.
 */
export const START_RESERVE: Partial<Record<CardType, number>> = {
  riflesA: 4,
  riflesB: 4,
  riflesC: 5,
  pathA: 3,
  pathB: 3,
  pathC: 4,
  heavyA: 3,
  heavyB: 3,
  heavyC: 3,
  marksman: 3,
  static: 8,
};

export const HAND_SIZE = 4;
/** Attacks roll ten-sided dice numbered 0 to 9. A 0 always hits. */
export const DIE = 10;
/** Base defence of each unit kind. */
export const ARMOR_BY_KIND: Record<UnitKind, number> = { rifles: 5, pathfinder: 6, heavy: 5, marksman: 6 };
export const ARMOR = Object.fromEntries(UNIT_IDS.map((id) => [id, ARMOR_BY_KIND[kindOf(id)]])) as Record<UnitId, number>;
/** Friendly units may share a hex, up to this many. */
export const STACK_LIMIT = 3;
/** After this round the side controlling the most victory points wins. */
export const ROUND_CAP = 25;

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
  /** hex index -> victory points for the side that controls it */
  objectives: Record<number, number>;
  /** Starting hex per unit, for side 0 (bottom); -1 for units that start off the board. Side 1 is mirrored. */
  starts: Record<UnitId, number>;
  /** Spawn hex for side 0, where reinforced units return to the board. Side 1 is mirrored. */
  spawn: number;
  target: number;
}

type Cell = [col: number, row: number];
/**
 * Start cells: the Rifles and Pathfinder of squads A and B each share one
 * hex. Units with no card in the starting deck (squad C, Heavies, Marksman)
 * start off the board and are left out.
 */
function squadStarts(a: Cell, b: Cell): Partial<Record<UnitId, Cell>> {
  const at: Partial<Record<Squad, Cell>> = { A: a, B: b };
  return Object.fromEntries(
    UNIT_IDS.filter((id) => (START_DECK[id] ?? 0) > 0).map((id) => [id, at[CARDS[id].squad!]!]),
  ) as Partial<Record<UnitId, Cell>>;
}

function makeScenario(def: {
  id: string;
  name: string;
  blurb: string;
  map: string[];
  objectives: Array<[col: number, row: number, value: number]>;
  starts: Partial<Record<UnitId, Cell>>;
  spawn: [col: number, row: number];
  target: number;
}): Scenario {
  const rows = def.map.length;
  const cols = def.map[0].length;
  const terrain = def.map.flatMap((line) => [...line].map((ch) => TERRAIN_CHARS[ch] ?? null));
  const objectives: Record<number, number> = {};
  for (const [c, r, v] of def.objectives) objectives[r * cols + c] = v;
  const starts = {} as Record<UnitId, number>;
  for (const id of UNIT_IDS) {
    const cell = def.starts[id];
    starts[id] = cell ? cell[1] * cols + cell[0] : -1;
  }
  const spawn = def.spawn[1] * cols + def.spawn[0];
  return { id: def.id, name: def.name, blurb: def.blurb, cols, rows, terrain, objectives, starts, spawn, target: def.target };
}

export const SCENARIOS: Scenario[] = [
  makeScenario({
    id: "crossroads",
    name: "Crossroads",
    blurb: "A small field with a ridge and two ruined farms in the centre. Quick to learn.",
    map: [
      " .w.u. ",
      "..r.~..",
      ".u.r.u.",
      "..r.~..",
      " .w.u. ",
    ],
    objectives: [
      [3, 2, 2],
      [1, 2, 1],
      [5, 2, 1],
      [2, 1, 1],
      [2, 3, 1],
    ],
    // Squads A and B start together on one hex each; squad C joins through Reinforce.
    starts: squadStarts([2, 4], [4, 4]),
    spawn: [3, 4],
    target: 4,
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
    starts: squadStarts([1, 5], [3, 5]),
    spawn: [2, 6],
    target: 3,
  }),
];

/** All victory points on the map: the ★ values of every objective added up. */
export const totalVp = (sc: Scenario) => Object.values(sc.objectives).reduce((a, b) => a + b, 0);

/** Static cards per side in all: in the starting deck plus the supply. */
export const STATIC_TOTAL = (START_DECK.static ?? 0) + (START_RESERVE.static ?? 0);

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
