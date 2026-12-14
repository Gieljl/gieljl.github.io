// Mordaunted rules engine.
//
// The engine is a pure reducer: applyAction(state, action) returns a new,
// JSON-serialisable state. All randomness comes from a seed stored in the
// state, and every action is one small JSON object. That keeps offline play
// simple and lets an online, turn-based server run the exact same code and
// send each player only viewFor(state, side).

import {
  ActionId,
  ActionSpec,
  ARMOR,
  CARDS,
  CARD_TYPES,
  CardType,
  DIE,
  cardDef,
  HAND_SIZE,
  HOLD,
  RECOVER,
  ROUND_CAP,
  SIDES,
  STACK_LIMIT,
  START_DECK,
  START_RESERVE,
  Scenario,
  Side,
  TERRAIN,
  UNIT_IDS,
  UnitId,
  distance,
  kindOf,
  movesFreely,
  squadTypes,
  getScenario,
  mirrorHex,
  neighbors,
  other,
} from "./data";

export interface Card {
  id: number;
  type: CardType;
}

export interface PlayerState {
  deck: Card[];
  hand: Card[];
  discard: Card[];
  /** Cards played this round, bids included. They reach the discard pile when the round ends. */
  played: Card[];
  reserve: Record<CardType, number>;
  lost: Record<CardType, number>;
  /** Victory points: the ★ value of the objectives this side controls right now. */
  vp: number;
}

export interface Unit {
  id: UnitId;
  side: Side;
  /** hex index, or -1 once the unit is eliminated */
  hex: number;
  pinned: boolean;
}

export type GameEvent =
  | {
      kind: "bid";
      types: [CardType | null, CardType | null];
      winner: Side;
      /** Both bids were equal: the holder of the initiative token kept it. */
      tie: boolean;
      /** The initiative token changed hands this round. */
      changed: boolean;
    }
  | {
      kind: "attack";
      side: Side;
      unit: UnitId;
      target: UnitId;
      from: number;
      to: number;
      rolls: number[];
      need: number;
      suppress: boolean;
      result: "miss" | "hit" | "eliminated" | "pinned";
    }
  | { kind: "move"; side: Side; unit: UnitId; from: number; to: number }
  | { kind: "capture"; side: Side; unit: UnitId; to: number }
  | { kind: "other"; side: Side; text: string }
  /** End of a round: the victory points each side controls. */
  | { kind: "score"; held: [number, number] };

export interface LogEntry {
  round: number;
  side: Side | null;
  text: string;
}

export interface GameState {
  scenarioId: string;
  round: number;
  phase: "bid" | "play" | "over";
  /** Side whose orders are being played (play phase). */
  active: Side;
  /**
   * Holder of the initiative token: goes first this round and wins the next
   * tied bid. A higher bid takes the token over.
   */
  initiative: Side;
  turnsDone: number;
  bids: [Card | null, Card | null];
  bidReady: [boolean, boolean];
  players: [PlayerState, PlayerState];
  units: Unit[];
  flags: Record<number, Side>;
  seed: number;
  nextCardId: number;
  winner: Side | null;
  /**
   * Pathfinding: per side, the hexes its units may enter. A side starts with
   * its start and spawn hexes and the hexes around them; every hex its
   * Pathfinder enters is added.
   */
  paths: [number[], number[]];
  /** Ids of this round's bid cards: those were not played as orders. */
  bidIds: number[];
  /** Everything that happened as a result of the most recent action. */
  events: Array<GameEvent & { n: number }>;
  eventCount: number;
  log: LogEntry[];
}

export type Action =
  | { t: "bid"; side: Side; cardId: number }
  | {
      t: "play";
      side: Side;
      cardId: number;
      act: ActionId;
      /** Push: the type of played card to take back into the hand. */
      back?: CardType;
      /** Guide: the friendly unit to move. */
      mover?: UnitId;
      /** Destination of a move. */
      hex?: number;
      /** Enemy unit an attack is aimed at. */
      target?: UnitId;
      picks?: CardType[];
    };

export interface Option {
  /** Unique within one card's options. */
  key: string;
  act: ActionId;
  /** Push: the type of played card it takes back into the hand. */
  back?: CardType;
  /** Guide: the friendly unit it moves. */
  mover?: UnitId;
  spec: ActionSpec;
  enabled: boolean;
  reason?: string;
  needs: "none" | "hex" | "picks";
  /** Hexes to highlight: move destinations, or hexes holding attackable enemies. */
  targets?: number[];
  /** Attackable enemy units (attacks only). */
  units?: UnitId[];
  /** Reinforce: the card types that may be picked. */
  pool?: CardType[];
}

// ---------------------------------------------------------------- helpers

function rand(state: GameState): number {
  let t = (state.seed = (state.seed + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function shuffle<T>(state: GameState, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand(state) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const zeroCounts = () => Object.fromEntries(CARD_TYPES.map((t) => [t, 0])) as Record<CardType, number>;

export const scenarioOf = (state: GameState): Scenario => getScenario(state.scenarioId);

export const unitOf = (state: GameState, side: Side, id: UnitId): Unit =>
  state.units.find((u) => u.side === side && u.id === id)!;

export const unitsAt = (state: GameState, hex: number): Unit[] => state.units.filter((u) => u.hex === hex);

export const liveUnits = (state: GameState, side: Side): Unit[] =>
  state.units.filter((u) => u.side === side && u.hex >= 0);

/** Cards of a type the player still owns (deck, hand, discard, pending bid). */
export function strength(state: GameState, side: Side, type: CardType): number {
  const p = state.players[side];
  const count = (cards: Card[]) => cards.filter((c) => c.type === type).length;
  return count(p.deck) + count(p.hand) + count(p.discard) + count(p.played) + (state.bids[side]?.type === type ? 1 : 0);
}

function log(state: GameState, side: Side | null, text: string) {
  state.log.push({ round: state.round, side, text });
  if (state.log.length > 200) state.log.splice(0, state.log.length - 200);
}

function emit(state: GameState, event: GameEvent) {
  state.eventCount += 1;
  state.events.push({ ...event, n: state.eventCount });
}

const unitName = (side: Side, id: UnitId) => `${SIDES[side].name} ${cardDef(id, side).name}`;

/** The unit an option acts with: the guided unit or the card's own unit. */
export function actingUnit(state: GameState, side: Side, card: Card, option: Option): Unit | null {
  if (option.mover) return unitOf(state, side, option.mover);
  return CARDS[card.type].role === "unit" ? unitOf(state, side, card.type as UnitId) : null;
}

/** May units of this side enter the hex? Pathfinders go anywhere, the rest follow their paths. */
export const onPath = (state: GameState, side: Side, hex: number): boolean => state.paths[side].includes(hex);

/** Mark the hexes a Pathfinder entered moving from `from` to `to` (its route included). */
function scout(state: GameState, side: Side, from: number, to: number) {
  const sc = scenarioOf(state);
  const route = [to];
  if (distance(sc, from, to) === 2) {
    // The hexes it can pass through on the way (one or two of them).
    for (const n of neighbors(sc, from)) {
      if (
        distance(sc, n, to) === 1 &&
        TERRAIN[sc.terrain[n]!].passable &&
        !unitsAt(state, n).some((u) => u.side !== side)
      ) {
        route.push(n);
      }
    }
  }
  for (const hex of route) if (!state.paths[side].includes(hex)) state.paths[side].push(hex);
}

/** Move 1 Dread from the side's supply to its discard pile (Conceal). Returns false if the supply is empty. */
function addStatic(state: GameState, side: Side): boolean {
  const p = state.players[side];
  if (p.reserve.static <= 0) return false;
  p.reserve.static -= 1;
  p.discard.push({ id: state.nextCardId++, type: "static" });
  return true;
}

/** Put a unit on a new hex; a Pathfinder scouts its route. */
function relocate(state: GameState, unit: Unit, to: number) {
  if (kindOf(unit.id) === "pathfinder") scout(state, unit.side, unit.hex, to);
  unit.hex = to;
}

// ---------------------------------------------------------------- setup

export interface SetupOptions {
  /** Per side, card types to put on top of the deck, in draw order (used by the tutorial). */
  stacks?: [CardType[], CardType[]];
  /** Who holds the initiative token at the start (random otherwise). */
  initiative?: Side;
}

/** Move cards of the given types to the top of the deck so they are drawn in that order. */
function stackDeck(deck: Card[], order: CardType[]) {
  const top: Card[] = [];
  for (const type of order) {
    const i = deck.findIndex((c) => c.type === type);
    if (i >= 0) top.push(deck.splice(i, 1)[0]);
  }
  // The deck is drawn from the end.
  deck.push(...top.reverse());
}

export function newGame(scenarioId: string, seed: number, options: SetupOptions = {}): GameState {
  const sc = getScenario(scenarioId);
  const state: GameState = {
    scenarioId: sc.id,
    round: 1,
    phase: "bid",
    active: 0,
    initiative: 0,
    turnsDone: 0,
    bids: [null, null],
    bidReady: [false, false],
    players: [null as unknown as PlayerState, null as unknown as PlayerState],
    units: [],
    flags: {},
    seed: seed | 0,
    nextCardId: 1,
    winner: null,
    paths: [[], []],
    bidIds: [],
    events: [],
    eventCount: 0,
    log: [],
  };
  for (const side of [0, 1] as Side[]) {
    const deck: Card[] = [];
    for (const type of CARD_TYPES) {
      for (let i = 0; i < (START_DECK[type] ?? 0); i++) deck.push({ id: state.nextCardId++, type });
    }
    shuffle(state, deck);
    if (options.stacks) stackDeck(deck, options.stacks[side]);
    state.players[side] = {
      deck,
      hand: [],
      discard: [],
      played: [],
      reserve: { ...zeroCounts(), ...START_RESERVE },
      lost: zeroCounts(),
      vp: 0,
    };
    for (const id of UNIT_IDS) {
      const start = sc.starts[id];
      // -1: the unit starts off the board and joins at the spawn hex through Reinforce.
      const hex = start < 0 ? -1 : side === 0 ? start : mirrorHex(sc, start);
      state.units.push({ id, side, hex, pinned: false });
      if (hex >= 0 && !state.paths[side].includes(hex)) state.paths[side].push(hex);
    }
    const spawn = side === 0 ? sc.spawn : mirrorHex(sc, sc.spawn);
    if (!state.paths[side].includes(spawn)) state.paths[side].push(spawn);
    // A ring of paths around the start and spawn hexes, so every unit can make
    // its first moves before a Pathfinder has scouted further.
    for (const hex of [...state.paths[side]]) {
      for (const n of neighbors(sc, hex)) {
        if (TERRAIN[sc.terrain[n]!].passable && !state.paths[side].includes(n)) state.paths[side].push(n);
      }
    }
  }
  state.initiative = rand(state) < 0.5 ? 0 : 1;
  if (options.initiative !== undefined) state.initiative = options.initiative;
  log(state, null, `${sc.name}: control ${sc.target} victory points at the end of a round to win.`);
  startRound(state);
  return state;
}

function draw(state: GameState, side: Side, n: number): number {
  const p = state.players[side];
  let drawn = 0;
  for (let i = 0; i < n; i++) {
    if (p.deck.length === 0) {
      if (p.discard.length === 0) break;
      p.deck = shuffle(state, p.discard);
      p.discard = [];
    }
    p.hand.push(p.deck.pop()!);
    drawn++;
  }
  return drawn;
}

function startRound(state: GameState) {
  state.phase = "bid";
  state.bids = [null, null];
  state.turnsDone = 0;
  for (const side of [0, 1] as Side[]) {
    draw(state, side, HAND_SIZE);
    state.bidReady[side] = state.players[side].hand.length === 0;
  }
  if (state.bidReady[0] && state.bidReady[1]) resolveBids(state);
}

// ---------------------------------------------------------------- queries

/**
 * Hexes a unit can end a move on, moving at most `steps` hexes. Except for the
 * Pathfinder, a unit only moves over hexes on its side's paths.
 */
export function reachable(state: GameState, unit: Unit, steps: number): number[] {
  const free = movesFreely(unit.id);
  const sc = scenarioOf(state);
  const seen = new Map<number, number>([[unit.hex, 0]]);
  let frontier = [unit.hex];
  for (let d = 1; d <= steps; d++) {
    const next: number[] = [];
    for (const hex of frontier) {
      for (const n of neighbors(sc, hex)) {
        if (seen.has(n) || !TERRAIN[sc.terrain[n]!].passable) continue;
        if (!free && !onPath(state, unit.side, n)) continue;
        seen.set(n, d);
        // A unit may end its move on a hex with enemies (to contest it), but not move through it.
        if (!unitsAt(state, n).some((u) => u.side !== unit.side)) next.push(n);
      }
    }
    frontier = next;
  }
  // The stack limit counts friendly units only.
  return [...seen.keys()].filter(
    (h) => h !== unit.hex && unitsAt(state, h).filter((u) => u.side === unit.side).length < STACK_LIMIT,
  );
}

export interface Odds {
  dice: number;
  need: number;
  chance: number;
  armor: number;
  cover: number;
  /** Hexes to the target, the target's hex included. */
  dist: number;
}

/** A d10 (0-9) hits on a 0, whatever the defence, or when it reaches the defence. */
export const isHit = (roll: number, need: number) => roll === 0 || roll >= need;

/**
 * To hit, a d10 (0-9) must roll at least the target's defence: its armour,
 * plus the cover of its hex, plus the distance in hexes (the attacker's own
 * hex not counted, the defender's hex counted). A 0 always hits.
 */
export function attackOdds(state: GameState, attacker: Unit, target: Unit, act: "shoot" | "suppress"): Odds {
  const sc = scenarioOf(state);
  const spec = CARDS[attacker.id].actions.find((a) => a.id === act)!;
  const dice = spec.dice ?? 1;
  const armor = ARMOR[target.id];
  const cover = TERRAIN[sc.terrain[target.hex]!].cover;
  const dist = distance(sc, attacker.hex, target.hex);
  const need = armor + cover + dist;
  // Faces 1-9 that reach the defence, plus the 0 that always hits.
  const faces = Math.min(DIE, 1 + Math.max(0, DIE - Math.max(1, need)));
  const chance = 1 - Math.pow(1 - faces / DIE, dice);
  return { dice, need, chance, armor, cover, dist };
}

/** The side's spawn hex: where a reinforced unit returns to the board. */
export function spawnHex(state: GameState, side: Side): number {
  const sc = scenarioOf(state);
  return side === 0 ? sc.spawn : mirrorHex(sc, sc.spawn);
}

/** A unit can return at the spawn hex if no enemy holds it and there is room. */
export function spawnOpen(state: GameState, side: Side): boolean {
  const here = unitsAt(state, spawnHex(state, side));
  return here.every((u) => u.side === side) && here.length < STACK_LIMIT;
}

/** Reserve card types the side may currently bring in (optionally only from `pool`). */
export function reinforceable(state: GameState, side: Side, pool?: CardType[]): CardType[] {
  const p = state.players[side];
  return CARD_TYPES.filter((type) => {
    if (type === "static" || p.reserve[type] <= 0) return false;
    if (pool && !pool.includes(type)) return false;
    // A unit that is off the board comes back at the spawn hex, so that must be free.
    if (CARDS[type].role === "unit" && unitOf(state, side, type as UnitId).hex < 0) return spawnOpen(state, side);
    return true;
  });
}

/** A side is beaten when it has no units on the board and none can come back. */
function defeated(state: GameState, side: Side): boolean {
  if (liveUnits(state, side).length > 0) return false;
  const p = state.players[side];
  return !UNIT_IDS.some((id) => p.reserve[id] > 0) || !spawnOpen(state, side);
}

/** Options of one unit's own actions (used by unit cards and by Push). */
function unitOptions(state: GameState, side: Side, unit: Unit, specs: ActionSpec[]): Option[] {
  const sc = scenarioOf(state);
  if (unit.hex < 0) {
    return [
      {
        key: specs[0].id,
        act: specs[0].id,
        spec: specs[0],
        enabled: false,
        reason: "This unit is off the board. Reinforce it to bring it back at your camp.",
        needs: "none",
      },
    ];
  }
  if (unit.pinned) return [{ key: "recover", act: "recover", spec: RECOVER, enabled: true, needs: "none" }];
  return specs.map((spec): Option => {
    const off = (reason: string, needs: Option["needs"] = "none"): Option => ({
      key: spec.id,
      act: spec.id,
      spec,
      enabled: false,
      reason,
      needs,
    });
    switch (spec.id) {
      case "move": {
        const targets = reachable(state, unit, spec.n ?? 1);
        return targets.length
          ? { key: "move", act: "move", spec, enabled: true, needs: "hex", targets }
          : off(movesFreely(unit.id) ? "No free hex in reach." : "No free hex on your paths in reach.", "hex");
      }
      case "shoot":
      case "suppress": {
        // No range limit: distance only makes the shot harder (see attackOdds).
        let enemies = liveUnits(state, other(side));
        if (!enemies.length) return off("No enemy on the board.", "hex");
        if (spec.id === "suppress") {
          enemies = enemies.filter((e) => !e.pinned);
          if (!enemies.length) return off("Every enemy is already pinned.", "hex");
        }
        return {
          key: spec.id,
          act: spec.id,
          spec,
          enabled: true,
          needs: "hex",
          targets: [...new Set(enemies.map((e) => e.hex))],
          units: enemies.map((e) => e.id),
        };
      }
      case "capture": {
        if (!(unit.hex in sc.objectives)) return off("Not standing on an objective.");
        if (state.flags[unit.hex] === side) return off("You already hold this objective.");
        return { key: "capture", act: "capture", spec, enabled: true, needs: "none" };
      }
      case "fix":
        return state.players[side].hand.some((c) => c.type === "static")
          ? { key: "fix", act: "fix", spec, enabled: true, needs: "none" }
          : off("No Dread in your hand.");
      case "conceal":
        return state.players[other(side)].reserve.static > 0
          ? { key: "conceal", act: "conceal", spec, enabled: true, needs: "none" }
          : off("The enemy's Dread supply is empty.");
      default:
        return off("Not available.");
    }
  });
}

/** Every action the given card offers right now, including disabled ones. */
export function cardOptions(state: GameState, side: Side, card: Card): Option[] {
  const def = cardDef(card.type, side);
  const p = state.players[side];
  const hold: Option = { key: "hold", act: "hold", spec: HOLD, enabled: true, needs: "none" };
  if (def.role === "dead") return [hold];
  if (def.role === "unit") return [...unitOptions(state, side, unitOf(state, side, card.type as UnitId), def.actions), hold];

  const options: Option[] = [];
  for (const spec of def.actions) {
    const off = (reason: string, needs: Option["needs"] = "none"): Option => ({
      key: spec.id,
      act: spec.id,
      spec,
      enabled: false,
      reason,
      needs,
    });
    switch (spec.id) {
      case "rally":
        options.push(
          p.deck.length + p.discard.length > 0
            ? { key: "rally", act: "rally", spec, enabled: true, needs: "none" }
            : off("No cards left to draw."),
        );
        break;
      case "reinforce": {
        // An Adjutant only brings in cards of its own squad.
        const pool = def.squad ? squadTypes(def.squad) : undefined;
        options.push(
          reinforceable(state, side, pool).length
            ? { key: "reinforce", act: "reinforce", spec, enabled: true, needs: "picks", pool }
            : off(pool ? `No company ${def.squad} cards in your reserve.` : "Your reserve is empty.", "picks"),
        );
        break;
      }
      case "guide": {
        // One option per friendly unit on the board.
        const movable = liveUnits(state, side).filter((u) => !u.pinned);
        if (!movable.length) {
          options.push(off("No unit can be moved.", "hex"));
          break;
        }
        for (const u of movable) {
          const targets = reachable(state, u, spec.n ?? 1);
          const who = cardDef(u.id, side).name;
          const guided: ActionSpec = { ...spec, name: `${spec.name} ${who}`, text: `Move ${who} up to 1 hex.` };
          options.push(
            targets.length
              ? { key: `guide-${u.id}`, act: "guide", mover: u.id, spec: guided, enabled: true, needs: "hex", targets }
              : { key: `guide-${u.id}`, act: "guide", mover: u.id, spec: guided, enabled: false, needs: "hex", reason: "No free hex on your paths next to it." },
          );
        }
        break;
      }
      case "push": {
        // One option per squad card type played this round (bids do not count).
        const types = [
          ...new Set(
            p.played.filter((c) => CARDS[c.type].squad === def.squad && !state.bidIds.includes(c.id)).map((c) => c.type),
          ),
        ];
        if (!types.length) {
          options.push(off(`Play a company ${def.squad} card this round first.`));
          break;
        }
        for (const type of types) {
          options.push({
            key: `push-${type}`,
            act: "push",
            back: type,
            spec: {
              ...spec,
              name: `${spec.name} ${cardDef(type, side).name}`,
              text: `Take a ${cardDef(type, side).name} card you played back into your hand, to play it again.`,
            },
            enabled: true,
            needs: "none",
          });
        }
        break;
      }
      default:
        options.push(off("Not available."));
    }
  }
  options.push(hold);
  return options;
}

// ---------------------------------------------------------------- reducer

export function applyAction(prev: GameState, action: Action): GameState {
  const state: GameState = JSON.parse(JSON.stringify(prev));
  if (state.phase === "over") throw new Error("The game is over.");
  state.events = [];
  const p = state.players[action.side];
  const index = p.hand.findIndex((c) => c.id === action.cardId);
  if (index < 0) throw new Error("That card is not in your hand.");

  if (action.t === "bid") {
    if (state.phase !== "bid") throw new Error("Not the bid phase.");
    if (state.bidReady[action.side]) throw new Error("You have already bid.");
    state.bids[action.side] = p.hand.splice(index, 1)[0];
    state.bidReady[action.side] = true;
    if (state.bidReady[0] && state.bidReady[1]) resolveBids(state);
    return state;
  }

  if (state.phase !== "play" || state.active !== action.side) throw new Error("It is not your turn.");
  const card = p.hand[index];
  const option = cardOptions(state, action.side, card).find(
    (o) => o.act === action.act && o.back === action.back && o.mover === action.mover,
  );
  if (!option || !option.enabled) throw new Error(option?.reason ?? "That action is not available.");
  if (option.units) {
    if (!action.target || !option.units.includes(action.target)) throw new Error("Invalid target.");
  } else if (option.needs === "hex" && !option.targets!.includes(action.hex ?? -1)) {
    throw new Error("Invalid destination.");
  }

  p.hand.splice(index, 1);
  resolve(state, action, card, option);
  p.played.push(card);

  for (const side of [0, 1] as Side[]) {
    if (defeated(state, side)) return finish(state, other(side), `${SIDES[side].name} has no units left.`);
  }
  advance(state);
  return state;
}

function resolveBids(state: GameState) {
  const init = (side: Side) => (state.bids[side] ? CARDS[state.bids[side]!.type].initiative : 0);
  const a = init(0);
  const b = init(1);
  const before = state.initiative;
  if (a !== b) state.initiative = a > b ? 0 : 1;
  state.bidIds = [];
  for (const side of [0, 1] as Side[]) {
    if (state.bids[side]) {
      state.players[side].played.push(state.bids[side]!);
      state.bidIds.push(state.bids[side]!.id);
    }
  }
  const types: [CardType | null, CardType | null] = [state.bids[0]?.type ?? null, state.bids[1]?.type ?? null];
  state.bids = [null, null];
  log(
    state,
    null,
    `Initiative: ${SIDES[0].name} ${a} vs ${SIDES[1].name} ${b}. ${SIDES[state.initiative].name} goes first${
      a === b ? " (tie: keeps the initiative token)" : state.initiative !== before ? " and takes the initiative token" : ""
    }.`,
  );
  emit(state, { kind: "bid", types, winner: state.initiative, tie: a === b, changed: state.initiative !== before });
  state.phase = "play";
  state.active = state.initiative;
  state.turnsDone = 0;
  advance(state);
}

function resolve(state: GameState, action: Extract<Action, { t: "play" }>, card: Card, option: Option) {
  const side = action.side;
  const p = state.players[side];
  const sc = scenarioOf(state);
  const def = cardDef(card.type, side);
  const unit = actingUnit(state, side, card, option);
  const spec = option.spec;
  const who = unit && def.role === "unit" ? unitName(side, unit.id) : `${SIDES[side].name} ${def.name}`;
  const note = (text: string) => {
    log(state, side, text);
    emit(state, { kind: "other", side, text });
  };

  switch (action.act) {
    case "hold":
      note(`${SIDES[side].name} discards ${def.name}.`);
      return;
    case "recover":
      unit!.pinned = false;
      note(`${who} regroups and is no longer pinned.`);
      return;
    case "move": {
      const from = unit!.hex;
      relocate(state, unit!, action.hex!);
      log(state, side, `${who} moves.`);
      emit(state, { kind: "move", side, unit: unit!.id, from, to: unit!.hex });
      return;
    }
    case "guide": {
      const from = unit!.hex;
      relocate(state, unit!, action.hex!);
      log(state, side, `${who}: ${spec.name}, 1 hex.`);
      emit(state, { kind: "move", side, unit: unit!.id, from, to: unit!.hex });
      return;
    }
    case "push": {
      const i = p.played.findIndex((c) => c.type === option.back && !state.bidIds.includes(c.id));
      p.hand.push(...p.played.splice(i, 1));
      note(`${who}: ${spec.name}. The card goes back into the hand, to play again.`);
      return;
    }
    case "capture": {
      const value = sc.objectives[unit!.hex];
      const before = state.flags[unit!.hex];
      state.flags[unit!.hex] = side;
      updateVp(state);
      log(
        state,
        side,
        `${who}: ${spec.name} on an objective worth ${value}` +
          (before === undefined ? "" : `, taken from ${SIDES[before].name}, who loses ${value} VP`) +
          `. ${SIDES[0].name} ${state.players[0].vp} VP, ${SIDES[1].name} ${state.players[1].vp} VP.`,
      );
      emit(state, { kind: "capture", side, unit: unit!.id, to: unit!.hex });
      return;
    }
    case "shoot":
    case "suppress": {
      const target = unitOf(state, other(side), action.target!);
      const odds = attackOdds(state, unit!, target, action.act);
      const rolls = Array.from({ length: odds.dice }, () => Math.floor(rand(state) * DIE));
      const hit = rolls.some((r) => isHit(r, odds.need));
      const to = target.hex;
      let result: "miss" | "hit" | "eliminated" | "pinned" = "miss";
      if (hit && action.act === "suppress") {
        target.pinned = true;
        result = "pinned";
      } else if (hit) {
        result = casualty(state, target) ? "eliminated" : "hit";
      }
      const outcome = {
        miss: "misses",
        hit: "hits: one card removed",
        eliminated: "hits: no card left, unit leaves the board",
        pinned: "pins the target",
      }[result];
      log(
        state,
        side,
        `${who}: ${spec.name} at ${unitName(target.side, target.id)} [${rolls.join(", ")}] needing ${odds.need}+ (0 always hits), ${outcome}.`,
      );
      emit(state, {
        kind: "attack",
        side,
        unit: unit!.id,
        target: target.id,
        from: unit!.hex,
        to,
        rolls,
        need: odds.need,
        suppress: action.act === "suppress",
        result,
      });
      return;
    }
    case "fix": {
      const i = p.hand.findIndex((c) => c.type === "static");
      // The Dread leaves the game for good: it does not return to the supply.
      p.hand.splice(i, 1);
      p.lost.static += 1;
      const n = draw(state, side, spec.n ?? 1);
      note(`${who}: ${spec.name}. A Dread card leaves the game${n ? " and 1 card is drawn" : ""}.`);
      return;
    }
    case "conceal":
      addStatic(state, other(side));
      note(`${who}: ${spec.name}. ${SIDES[other(side)].name} gets a Dread card on the discard pile.`);
      return;
    case "rally": {
      const n = draw(state, side, spec.n ?? 1);
      note(`${who}: ${spec.name}. ${SIDES[side].name} draws ${n} card${n === 1 ? "" : "s"}.`);
      return;
    }
    case "reinforce": {
      const picks = action.picks ?? [];
      if (picks.length < 1 || picks.length > (spec.n ?? 1)) throw new Error("Pick the right number of cards.");
      const returned: string[] = [];
      for (const type of picks) {
        if (!reinforceable(state, side, option.pool).includes(type)) throw new Error("That card is not in your reserve.");
        p.reserve[type] -= 1;
        p.discard.push({ id: state.nextCardId++, type });
        if (CARDS[type].role === "unit") {
          const back = unitOf(state, side, type as UnitId);
          if (back.hex < 0) {
            back.hex = spawnHex(state, side);
            back.pinned = false;
            returned.push(cardDef(type, side).name);
          }
        }
      }
      note(
        `${who}: ${spec.name}. ${picks.map((t) => cardDef(t, side).name).join(", ")} added to the discard pile.` +
          (returned.length ? ` ${returned.join(" and ")} ${returned.length > 1 ? "return" : "returns"} to the camp.` : ""),
      );
      return;
    }
  }
}

/**
 * Remove one card of the unit from its owner, looking first in the hand, then
 * the discard pile, then the deck (cards played this round are safe). If none
 * is found the unit leaves the board; returns true in that case.
 */
function casualty(state: GameState, target: Unit): boolean {
  const p = state.players[target.side];
  for (const pile of [p.hand, p.discard, p.deck]) {
    const i = pile.findIndex((c) => c.type === target.id);
    if (i >= 0) {
      pile.splice(i, 1);
      p.lost[target.id] += 1;
      return false;
    }
  }
  // No card to remove: the unit leaves the board until it is reinforced.
  target.hex = -1;
  target.pinned = false;
  return true;
}

function advance(state: GameState) {
  while (state.phase === "play") {
    const p = state.players[state.active];
    if (p.hand.length > 0) return;
    state.turnsDone += 1;
    if (state.turnsDone >= 2) {
      endRound(state);
      return;
    }
    state.active = other(state.active);
  }
}

/** Victory points follow control: each side has the ★ value of the objectives it holds. */
function updateVp(state: GameState) {
  const sc = scenarioOf(state);
  const held: [number, number] = [0, 0];
  for (const [hex, side] of Object.entries(state.flags)) held[side] += sc.objectives[Number(hex)];
  state.players[0].vp = held[0];
  state.players[1].vp = held[1];
}

function endRound(state: GameState) {
  const sc = scenarioOf(state);
  // Cards played this round (bids included) reach the discard pile only now.
  for (const p of state.players) {
    p.discard.push(...p.played);
    p.played = [];
  }
  // No points are scored here: victory points are the objectives a side
  // controls. A side that still controls the goal at the end of a round wins.
  const [a, b] = [state.players[0].vp, state.players[1].vp];
  log(state, null, `End of round ${state.round}: ${SIDES[0].name} controls ${a} VP, ${SIDES[1].name} ${b} VP.`);
  emit(state, { kind: "score", held: [a, b] });
  const leader: Side = a === b ? state.initiative : a > b ? 0 : 1;
  if (a >= sc.target || b >= sc.target) {
    finish(state, leader, `${SIDES[leader].name} holds ${Math.max(a, b)} victory points at the end of the round.`);
    return;
  }
  if (state.round >= ROUND_CAP) {
    finish(state, leader, `Round limit reached. ${SIDES[leader].name} leads.`);
    return;
  }
  state.round += 1;
  startRound(state);
}

function finish(state: GameState, winner: Side, text: string): GameState {
  state.phase = "over";
  state.winner = winner;
  log(state, null, `${text} ${SIDES[winner].name} wins.`);
  return state;
}

// ---------------------------------------------------------------- views

/**
 * What one side is allowed to know. An online server sends this instead of
 * the full state: the opponent's hand, deck order and pending bid are hidden.
 */
export function viewFor(state: GameState, side: Side): GameState {
  const view: GameState = JSON.parse(JSON.stringify(state));
  const foe = other(side);
  const hidden = (cards: Card[]): Card[] => cards.map((c) => ({ id: c.id, type: "static" as CardType }));
  view.players[foe].hand = hidden(view.players[foe].hand);
  view.players[foe].deck = hidden(view.players[foe].deck);
  view.players[side].deck = [...view.players[side].deck].sort((x, y) => x.id - y.id);
  if (view.bids[foe]) view.bids[foe] = { id: view.bids[foe]!.id, type: "static" };
  view.seed = 0;
  return view;
}
