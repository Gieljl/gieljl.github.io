// Mordaunted: static game data: card definitions, the two factions' themes,
// terrain, scenarios and hex-grid maths. Everything here is plain data so the
// same module can be shared by the browser and (later) an online game server.

export type Side = 0 | 1;
export const other = (s: Side): Side => (s === 0 ? 1 : 0);

/**
 * The two factions. Both play by exactly the same rules; only names and looks
 * differ. Side 0 (bottom of the map, the player against the computer) is the
 * Alliance of Elves and Men, side 1 the armies of the Shadow.
 */
export const SIDES = [
  { name: "Alliance", full: "Alliance of Elves and Men", color: "#3d6fb6", dark: "#1d3a66", light: "#a9cbff" },
  { name: "Shadow", full: "Armies of the Shadow", color: "#b0382c", dark: "#5c1711", light: "#ffb2a3" },
] as const;

export type Squad = "A" | "B" | "C";
export const SQUADS: Squad[] = ["A", "B", "C"];
/** Company accent colours: a ring and letter on each token, on top of the side's own colour. */
export const SQUAD_COLORS: Record<Squad, string> = { A: "#f2c14e", B: "#e8e8e8", C: "#8fdc6a" };
export const SQUAD_COLOR_NAMES: Record<Squad, string> = { A: "gold", B: "silver", C: "green" };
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

/**
 * Neutral role names. The cards each side actually sees come from its theme
 * (see `cardDef`); these base definitions hold the rules both sides share.
 */
export const KIND_NAME: Record<UnitKind, string> = {
  rifles: "Infantry",
  pathfinder: "Scouts",
  heavy: "Archers",
  marksman: "Hero",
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
        blurb: `Infantry of company ${squad}. The only unit that can capture objectives.`,
        actions: [
          { id: "move", name: "Advance", n: 1, text: "Move 1 hex along your paths." },
          { id: "shoot", name: "Attack", dice: 2, text: "Attack any enemy unit with 2 d10." },
          { id: "capture", name: "Capture", text: "Raise your banner on the objective this company stands on." },
        ],
      };
    case "pathfinder":
      return {
        ...base,
        type: `path${squad}`,
        short: `P${squad}`,
        initiative: 6,
        blurb: `Scouts of company ${squad}. They open paths for the other units and fill the enemy deck with Dread.`,
        actions: [
          { id: "move", name: "Dash", n: 2, text: "Move up to 2 hexes, anywhere. Every hex they enter becomes a path for your other units." },
          { id: "shoot", name: "Attack", dice: 1, text: "Attack any enemy unit with 1 d10." },
          { id: "fix", name: "Fix", n: 1, text: "Remove 1 Dread in your hand from the game and draw 1 card." },
          { id: "conceal", name: "Conceal", n: 1, text: "Put 1 Dread from the enemy's supply on the enemy's discard pile." },
        ],
      };
    case "heavy":
      return {
        ...base,
        type: `heavy${squad}`,
        short: `H${squad}`,
        initiative: 3,
        blurb: `Archers of company ${squad}. They pin enemies in place.`,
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
  name: `Lieutenant ${squad}`,
  short: `L${squad}`,
  initiative: 7,
  role: "command",
  squad,
  blurb: `Command card of company ${squad}. No token on the map.`,
  actions: [
    { id: "reinforce", name: "Reinforce", n: 2, text: `Add up to 2 company ${squad} cards from your reserve to your discard pile.` },
    { id: "push", name: "Push", n: 1, text: `Take 1 company ${squad} card you played this round back into your hand, to play it again.` },
  ],
});

export const CARDS: Record<CardType, CardDef> = {
  major: {
    type: "major",
    name: "Ruler",
    short: "RU",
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
    name: "Hero",
    short: "HE",
    initiative: 4,
    role: "unit",
    kind: "marksman",
    blurb: "A lone hero. Not part of a company. Moves without needing a path.",
    actions: [
      { id: "move", name: "Reposition+", n: 1, text: "Move 1 hex, also where you have no path yet." },
      { id: "shoot", name: "Attack", dice: 3, text: "Attack any enemy unit with 3 d10." },
    ],
  },
  static: {
    type: "static",
    name: "Dread",
    short: "~",
    initiative: 1,
    role: "dead",
    blurb: "Fear and doubt. No unit and no actions. It clogs your deck when enemy scouts sow it. It can only be bid (initiative 1) or discarded; your own scouts can remove it from the game.",
    actions: [],
  },
};

export const kindOf = (id: UnitId): UnitKind => CARDS[id].kind!;
/** Card types belonging to a squad (its three units). */
export const squadTypes = (squad: Squad): UnitId[] => UNIT_IDS.filter((id) => CARDS[id].squad === squad);
/** Units that may move where their side has no path yet. */
export const movesFreely = (id: UnitId) => kindOf(id) === "pathfinder" || kindOf(id) === "marksman";

// ---------------------------------------------------------------- themes
// Each faction names its own cards and actions. Only names and blurbs change:
// every number, rule and action id is the shared base definition above.

type Look = "major" | "captain" | "adjutant" | "static" | UnitKind;
interface Flavour {
  name: string;
  blurb: (squad?: Squad) => string;
  acts: Partial<Record<ActionId, string>>;
}

const THEMES: Record<Side, Record<Look, Flavour>> = {
  0: {
    rifles: {
      name: "Spearmen",
      blurb: (q) => `Men of company ${q}: a wall of spears and shields. The only unit that can capture objectives.`,
      acts: { move: "March", shoot: "Strike", capture: "Raise Banner" },
    },
    pathfinder: {
      name: "Rangers",
      blurb: (q) => `Rangers of company ${q}, at home in the wild. They open paths for the other units and spread Dread among the enemy.`,
      acts: { move: "Range Ahead", shoot: "Ambush", fix: "Kindle Hope", conceal: "Harry" },
    },
    heavy: {
      name: "Elf Archers",
      blurb: (q) => `Elven bowmen of company ${q}. Their arrow storms pin enemies in place.`,
      acts: { move: "Shift", shoot: "Volley", suppress: "Arrow Storm" },
    },
    marksman: {
      name: "Wizard",
      blurb: () => "A grey-cloaked wizard. Not part of a company. Walks where he will, without needing a path.",
      acts: { move: "Wander", shoot: "Lightning" },
    },
    major: {
      name: "King",
      blurb: () => "The King of Men. Only one in the deck. No token on the map.",
      acts: { reinforce: "Call the Banners", rally: "Sound the Horns" },
    },
    captain: {
      name: "Marshal",
      blurb: () => "Marshal of the host. Only one in the deck. No token on the map.",
      acts: { reinforce: "Muster", guide: "Lead" },
    },
    adjutant: {
      name: "Herald",
      blurb: (q) => `Herald of company ${q}. No token on the map.`,
      acts: { reinforce: "Summon", push: "Inspire" },
    },
    static: {
      name: "Dread",
      blurb: () =>
        "Fear and doubt. No unit and no actions. It clogs your deck when enemy Warg Riders Spread Fear. You can only bid it (initiative 1) or discard it; your Rangers' Kindle Hope removes it from the game.",
      acts: {},
    },
  },
  1: {
    rifles: {
      name: "Orc Warband",
      blurb: (q) => `Orcs of company ${q}: many, cruel and hungry. The only unit that can capture objectives.`,
      acts: { move: "March", shoot: "Hack", capture: "Raise Banner" },
    },
    pathfinder: {
      name: "Warg Riders",
      blurb: (q) => `Wolf riders of company ${q}. They open paths for the other units and spread Dread among the enemy.`,
      acts: { move: "Prowl", shoot: "Bite", fix: "Shake Off", conceal: "Spread Fear" },
    },
    heavy: {
      name: "Great Orcs",
      blurb: (q) => `Great orcs of company ${q}, bred for war and armed with crossbows. Their hail of bolts pins enemies in place.`,
      acts: { move: "Shift", shoot: "Crossbows", suppress: "Hail of Bolts" },
    },
    marksman: {
      name: "Wraith",
      blurb: () => "A shadow in a black cloak. Not part of a company. Glides where it will, without needing a path.",
      acts: { move: "Glide", shoot: "Shriek" },
    },
    major: {
      name: "Dark Lord",
      blurb: () => "The Dark Lord himself. Only one in the deck. No token on the map.",
      acts: { reinforce: "Summon the Hordes", rally: "War Drums" },
    },
    captain: {
      name: "Warlord",
      blurb: () => "The Warlord of the armies. Only one in the deck. No token on the map.",
      acts: { reinforce: "Muster", guide: "Drive" },
    },
    adjutant: {
      name: "Taskmaster",
      blurb: (q) => `Taskmaster of company ${q}. No token on the map.`,
      acts: { reinforce: "Summon", push: "Whip" },
    },
    static: {
      name: "Dread",
      blurb: () =>
        "Fear and doubt. No unit and no actions. It clogs your deck when enemy Rangers Harry you. You can only bid it (initiative 1) or discard it; your Warg Riders' Shake Off removes it from the game.",
      acts: {},
    },
  },
};

const lookOf = (def: CardDef): Look => def.kind ?? (def.type.startsWith("adjutant") ? "adjutant" : (def.type as Look));

function themed(side: Side, def: CardDef): CardDef {
  const t = THEMES[side][lookOf(def)];
  return {
    ...def,
    name: def.squad ? `${t.name} ${def.squad}` : t.name,
    blurb: t.blurb(def.squad),
    actions: def.actions.map((a) => ({ ...a, name: t.acts[a.id] ?? a.name })),
  };
}

const CARD_DEFS = ([0, 1] as Side[]).map(
  (side) => Object.fromEntries(CARD_TYPES.map((type) => [type, themed(side, CARDS[type])])) as Record<CardType, CardDef>,
);

/** A card as one side sees it: that faction's names, the shared rules. */
export const cardDef = (type: CardType, side: Side): CardDef => CARD_DEFS[side][type];
/** The faction name of a unit kind or command card, without company letter ("Spearmen", "King"). */
export const lookName = (look: Look, side: Side) => THEMES[side][look].name;
/** A faction's name for one action of a card type, e.g. the Rangers' "Kindle Hope". */
export const actName = (type: CardType, act: ActionId, side: Side) =>
  cardDef(type, side).actions.find((a) => a.id === act)?.name ?? act;

export const HOLD: ActionSpec = { id: "hold", name: "Discard", text: "Discard this card without effect." };
export const RECOVER: ActionSpec = {
  id: "recover",
  name: "Regroup",
  text: "This unit is pinned. Spend the card to remove the pin.",
};

/**
 * Starting deck per side: the command cards, 1 infantry and 1 scouts card
 * for companies A and B, and 2 Dread. Company C, the archers and the hero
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
 * Reinforcements per side, plus the Dread supply: 10 Dread in all, 2 of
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
  plains: { name: "Fields", cover: 0, passable: true, note: "No cover." },
  woods: { name: "Forest", cover: 1, passable: true, note: "Cover +1." },
  ridge: { name: "Hills", cover: 1, passable: true, note: "Cover +1." },
  ruins: { name: "Ruins", cover: 2, passable: true, note: "Old stone walls. Cover +2." },
  water: { name: "Deep water", cover: 0, passable: false, note: "Impassable. Units can attack across." },
  bridge: { name: "Bridge", cover: 0, passable: true, note: "An old stone bridge, the way across the water. No cover." },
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
 * Start cells: the infantry and scouts of companies A and B each share one
 * hex. Units with no card in the starting deck (company C, the archers and
 * the hero) start off the board and are left out.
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
    name: "The Old Crossroads",
    blurb: "A small vale with a line of hills and the ruins of old watchtowers. Quick to learn.",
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
    // Companies A and B start together on one hex each; company C joins through Reinforce.
    starts: squadStarts([2, 4], [4, 4]),
    spawn: [3, 4],
    target: 4,
  }),
  makeScenario({
    id: "riverline",
    name: "The River Fords",
    blurb: "A small vale cut by a deep river. Two old bridges are the only way across.",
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

/** Dread cards per side in all: in the starting deck plus the supply. */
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
