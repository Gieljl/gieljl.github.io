// YasatWar rules engine.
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
  | { kind: "score"; gains: [number, number] };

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
      /** Destination of a move. */
      hex?: number;
      /** Enemy unit an attack is aimed at. */
      target?: UnitId;
      picks?: CardType[];
    };

export interface Option {
  act: ActionId;
  spec: ActionSpec;
  enabled: boolean;
  reason?: string;
  needs: "none" | "hex" | "picks";
  /** Hexes to highlight: move destinations, or hexes holding attackable enemies. */
  targets?: number[];
  /** Attackable enemy units (attacks only). */
  units?: UnitId[];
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

const unitName = (side: Side, id: UnitId) => `${SIDES[side].name} ${CARDS[id].name}`;

// ---------------------------------------------------------------- setup

export function newGame(scenarioId: string, seed: number): GameState {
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
    events: [],
    eventCount: 0,
    log: [],
  };
  for (const side of [0, 1] as Side[]) {
    const deck: Card[] = [];
    for (const type of CARD_TYPES) {
      for (let i = 0; i < (START_DECK[type] ?? 0); i++) deck.push({ id: state.nextCardId++, type });
    }
    state.players[side] = {
      deck: shuffle(state, deck),
      hand: [],
      discard: [],
      played: [],
      reserve: { ...zeroCounts(), ...START_RESERVE },
      lost: zeroCounts(),
      vp: 0,
    };
    for (const id of UNIT_IDS) {
      const hex = side === 0 ? sc.starts[id] : mirrorHex(sc, sc.starts[id]);
      state.units.push({ id, side, hex, pinned: false });
    }
  }
  state.initiative = rand(state) < 0.5 ? 0 : 1;
  log(state, null, `${sc.name}: first to ${sc.target} victory points wins.`);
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

/** Hexes a unit can end a move on, moving at most `steps` hexes. */
export function reachable(state: GameState, unit: Unit, steps: number): number[] {
  const sc = scenarioOf(state);
  const seen = new Map<number, number>([[unit.hex, 0]]);
  let frontier = [unit.hex];
  for (let d = 1; d <= steps; d++) {
    const next: number[] = [];
    for (const hex of frontier) {
      for (const n of neighbors(sc, hex)) {
        if (seen.has(n) || !TERRAIN[sc.terrain[n]!].passable) continue;
        if (unitsAt(state, n).some((u) => u.side !== unit.side)) continue;
        seen.set(n, d);
        next.push(n);
      }
    }
    frontier = next;
  }
  return [...seen.keys()].filter((h) => h !== unit.hex && unitsAt(state, h).length < STACK_LIMIT);
}

export interface Odds {
  dice: number;
  need: number;
  chance: number;
  armor: number;
  cover: number;
  rangePenalty: number;
}

/**
 * To hit, a d10 must roll at least the target's defence: its armour, plus the
 * cover of its hex, plus 1 for every hex beyond the adjacent one.
 */
export function attackOdds(state: GameState, attacker: Unit, target: Unit, act: "shoot" | "suppress"): Odds {
  const sc = scenarioOf(state);
  const spec = CARDS[attacker.id].actions.find((a) => a.id === act)!;
  const dice = spec.dice ?? 1;
  const armor = ARMOR[target.id];
  let cover = TERRAIN[sc.terrain[target.hex]!].cover;
  let rangePenalty = distance(sc, attacker.hex, target.hex) - 1;
  if (attacker.id === "sniper") {
    cover = 0;
    rangePenalty = 2;
  }
  const need = Math.min(DIE, Math.max(2, armor + cover + rangePenalty - (act === "suppress" ? 1 : 0)));
  const chance = 1 - Math.pow((need - 1) / DIE, dice);
  return { dice, need, chance, armor, cover, rangePenalty };
}

function enemiesInRange(state: GameState, unit: Unit, range: number): Unit[] {
  const sc = scenarioOf(state);
  return liveUnits(state, other(unit.side)).filter((e) => distance(sc, unit.hex, e.hex) <= range);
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

/** Reserve card types the side may currently bring in. */
export function reinforceable(state: GameState, side: Side): CardType[] {
  const p = state.players[side];
  return CARD_TYPES.filter((type) => {
    if (p.reserve[type] <= 0) return false;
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

/** Every action the given card offers right now, including disabled ones. */
export function cardOptions(state: GameState, side: Side, card: Card): Option[] {
  const def = CARDS[card.type];
  const p = state.players[side];
  const hold: Option = { act: "hold", spec: HOLD, enabled: true, needs: "none" };
  if (def.role === "dead") return [hold];

  const unit = def.role === "unit" ? unitOf(state, side, card.type as UnitId) : null;
  if (unit && unit.hex < 0) {
    const off: Option = {
      act: def.actions[0].id,
      spec: def.actions[0],
      enabled: false,
      reason: "This unit is off the board. Reinforce it to bring it back at your spawn hex.",
      needs: "none",
    };
    return [off, hold];
  }
  if (unit?.pinned) return [{ act: "recover", spec: RECOVER, enabled: true, needs: "none" }, hold];

  const sc = scenarioOf(state);
  const options: Option[] = def.actions.map((spec): Option => {
    const off = (reason: string, needs: Option["needs"] = "none"): Option => ({
      act: spec.id,
      spec,
      enabled: false,
      reason,
      needs,
    });
    switch (spec.id) {
      case "move": {
        const targets = reachable(state, unit!, spec.n ?? 1);
        return targets.length
          ? { act: "move", spec, enabled: true, needs: "hex", targets }
          : off("No free hex in reach.", "hex");
      }
      case "shoot":
      case "suppress": {
        let enemies = enemiesInRange(state, unit!, spec.range ?? 1);
        if (!enemies.length) return off("No enemy in range.", "hex");
        if (spec.id === "suppress") {
          enemies = enemies.filter((e) => !e.pinned);
          if (!enemies.length) return off("Every enemy in range is already pinned.", "hex");
        }
        return {
          act: spec.id,
          spec,
          enabled: true,
          needs: "hex",
          targets: [...new Set(enemies.map((e) => e.hex))],
          units: enemies.map((e) => e.id),
        };
      }
      case "capture": {
        if (!(unit!.hex in sc.objectives)) return off("Not standing on an objective.");
        if (state.flags[unit!.hex] === side) return off("You already hold this objective.");
        return { act: "capture", spec, enabled: true, needs: "none" };
      }
      case "sabotage":
        return enemiesInRange(state, unit!, spec.range ?? 2).length
          ? { act: "sabotage", spec, enabled: true, needs: "none" }
          : off("No enemy within 2 hexes.");
      case "rally":
        return p.deck.length + p.discard.length > 0
          ? { act: "rally", spec, enabled: true, needs: "none" }
          : off("No cards left to draw.");
      case "reinforce":
        return reinforceable(state, side).length
          ? { act: "reinforce", spec, enabled: true, needs: "picks" }
          : off("Your reserve is empty.", "picks");
      case "clear": {
        const has = [...p.hand, ...p.discard].some((c) => c.type === "static");
        return has ? { act: "clear", spec, enabled: true, needs: "none" } : off("You have no Static to remove.");
      }
      default:
        return off("Not available.");
    }
  });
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
  const option = cardOptions(state, action.side, card).find((o) => o.act === action.act);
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
  for (const side of [0, 1] as Side[]) {
    if (state.bids[side]) state.players[side].played.push(state.bids[side]!);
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
  const def = CARDS[card.type];
  const unit = def.role === "unit" ? unitOf(state, side, card.type as UnitId) : null;
  const spec = option.spec;
  const who = unit ? unitName(side, unit.id) : `${SIDES[side].name} ${def.name}`;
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
      note(`${who} recovers and is no longer pinned.`);
      return;
    case "move": {
      const from = unit!.hex;
      unit!.hex = action.hex!;
      log(state, side, `${who} moves.`);
      emit(state, { kind: "move", side, unit: unit!.id, from, to: unit!.hex });
      return;
    }
    case "capture":
      state.flags[unit!.hex] = side;
      log(state, side, `${who} captures an objective worth ${sc.objectives[unit!.hex]}.`);
      emit(state, { kind: "capture", side, unit: unit!.id, to: unit!.hex });
      return;
    case "shoot":
    case "suppress": {
      const target = unitOf(state, other(side), action.target!);
      const odds = attackOdds(state, unit!, target, action.act);
      const rolls = Array.from({ length: odds.dice }, () => 1 + Math.floor(rand(state) * DIE));
      const hit = rolls.some((r) => r >= odds.need);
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
        `${who} ${action.act === "suppress" ? "suppresses" : "fires at"} ${unitName(target.side, target.id)} [${rolls.join(", ")}] needing ${odds.need}+ and ${outcome}.`,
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
    case "sabotage":
      state.players[other(side)].discard.push({ id: state.nextCardId++, type: "static" });
      note(`${who} sabotages enemy comms: ${SIDES[other(side)].name} gains a Static card.`);
      return;
    case "rally": {
      const n = draw(state, side, spec.n ?? 1);
      note(`${who} rallies: ${SIDES[side].name} draws ${n} card${n === 1 ? "" : "s"}.`);
      return;
    }
    case "reinforce": {
      const picks = action.picks ?? [];
      if (picks.length < 1 || picks.length > (spec.n ?? 1)) throw new Error("Pick the right number of cards.");
      const returned: string[] = [];
      for (const type of picks) {
        if (!reinforceable(state, side).includes(type)) throw new Error("That card is not in your reserve.");
        p.reserve[type] -= 1;
        p.discard.push({ id: state.nextCardId++, type });
        if (CARDS[type].role === "unit") {
          const back = unitOf(state, side, type as UnitId);
          if (back.hex < 0) {
            back.hex = spawnHex(state, side);
            back.pinned = false;
            returned.push(CARDS[type].name);
          }
        }
      }
      note(
        `${who} reinforces: ${picks.map((t) => CARDS[t].name).join(", ")} added to the discard pile.` +
          (returned.length ? ` ${returned.join(" and ")} returns at the spawn hex.` : ""),
      );
      return;
    }
    case "clear": {
      let removed = 0;
      for (const pile of [p.hand, p.discard]) {
        for (let i = pile.length - 1; i >= 0 && removed < (spec.n ?? 1); i--) {
          if (pile[i].type === "static") {
            pile.splice(i, 1);
            removed++;
          }
        }
      }
      note(`${who} clears ${removed} Static card${removed === 1 ? "" : "s"}.`);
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

function endRound(state: GameState) {
  const sc = scenarioOf(state);
  // Cards played this round (bids included) reach the discard pile only now.
  for (const p of state.players) {
    p.discard.push(...p.played);
    p.played = [];
  }
  const gains: [number, number] = [0, 0];
  for (const [hex, side] of Object.entries(state.flags)) gains[side] += sc.objectives[Number(hex)];
  state.players[0].vp += gains[0];
  state.players[1].vp += gains[1];
  log(state, null, `End of round ${state.round}: ${SIDES[0].name} +${gains[0]}, ${SIDES[1].name} +${gains[1]}.`);
  emit(state, { kind: "score", gains });

  const [a, b] = [state.players[0].vp, state.players[1].vp];
  const leader: Side = a === b ? state.initiative : a > b ? 0 : 1;
  if (a >= sc.target || b >= sc.target) {
    finish(state, leader, `${SIDES[leader].name} reaches ${Math.max(a, b)} victory points.`);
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
