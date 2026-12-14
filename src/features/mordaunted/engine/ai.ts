// A simple greedy opponent for offline play. It scores every legal
// (card, action, target) and plays the best one.

import { CARDS, CardType, STACK_LIMIT, Side, TERRAIN, UnitId, colOf, distance, kindOf, other, rowOf } from "./data";
import {
  Action,
  Card,
  GameState,
  actingUnit,
  attackOdds,
  cardOptions,
  liveUnits,
  onPath,
  reinforceable,
  scenarioOf,
  spawnHex,
  strength,
  unitOf,
  unitsAt,
} from "./engine";

interface Scored {
  action: Action;
  score: number;
}

function reinforcePicks(state: GameState, side: Side, n: number, pool?: CardType[]): CardType[] {
  const reserve = { ...state.players[side].reserve };
  const have = (t: CardType) => strength(state, side, t);
  const picks: CardType[] = [];
  const extra: Partial<Record<CardType, number>> = {};
  const isOff = (t: CardType) => CARDS[t].role === "unit" && unitOf(state, side, t as UnitId).hex < 0;
  // Room left on the spawn hex for units returning to the board.
  let room = STACK_LIMIT - unitsAt(state, spawnHex(state, side)).length;
  for (let i = 0; i < n; i++) {
    const choices = reinforceable(state, side, pool).filter(
      (t) => reserve[t] > 0 && (!isOff(t) || extra[t] || room > 0),
    );
    if (!choices.length) break;
    // Bring units back to the board first, then strengthen thin units.
    const offBoard = (t: CardType) => (isOff(t) && !extra[t] ? 4 : 0);
    const weight = (t: CardType) =>
      have(t) + (extra[t] ?? 0) - offBoard(t) - (CARDS[t].kind === "rifles" ? 1.5 : CARDS[t].kind === "heavy" ? 0.5 : 0);
    choices.sort((a, b) => weight(a) - weight(b));
    const pick = choices[0];
    if (isOff(pick) && !extra[pick]) room -= 1;
    picks.push(pick);
    reserve[pick] -= 1;
    extra[pick] = (extra[pick] ?? 0) + 1;
  }
  return picks;
}

function scoreCard(state: GameState, side: Side, card: Card): Scored[] {
  const sc = scenarioOf(state);
  const foes = liveUnits(state, other(side));
  const out: Scored[] = [];
  const cardBase = { t: "play" as const, side, cardId: card.id };
  const wanted = Object.keys(sc.objectives)
    .map(Number)
    .filter((h) => state.flags[h] !== side);
  const nearest = (hex: number, targets: number[]) =>
    targets.length ? Math.min(...targets.map((t) => distance(sc, hex, t))) : 0;

  for (const option of cardOptions(state, side, card)) {
    if (!option.enabled) continue;
    const unit = actingUnit(state, side, card, option);
    // Guide is a 1-hex move: score it as such.
    const base = { ...cardBase, back: option.back, mover: option.mover };
    const act = option.act === "guide" ? "move" : option.act;
    const at = out.length;
    switch (act) {
      case "hold":
        out.push({ action: { ...base, act: "hold" }, score: 0 });
        break;
      case "recover":
        out.push({ action: { ...base, act: option.act }, score: 15 });
        break;
      case "rally":
        out.push({ action: { ...base, act: "rally" }, score: 100 });
        break;
      case "fix":
        out.push({ action: { ...base, act: "fix" }, score: 30 });
        break;
      case "conceal":
        out.push({ action: { ...base, act: "conceal" }, score: 9 });
        break;
      case "push":
        // Getting a played card back is worth about one more order.
        out.push({ action: { ...base, act: "push" }, score: kindOf(option.back as UnitId) === "rifles" ? 20 : 16 });
        break;
      case "reinforce":
      {
        const picks = reinforcePicks(state, side, option.spec.n ?? 1, option.pool);
        out.push({ action: { ...base, act: "reinforce", picks }, score: (13 + state.round * 0.5) * (1 + 0.3 * (picks.length - 1)) });
      }
        break;
      case "capture":
        {
          // Control is everything: taking a hex from the enemy swings twice its value.
          const value = sc.objectives[unit!.hex];
          const steal = state.flags[unit!.hex] !== undefined;
          out.push({ action: { ...base, act: option.act }, score: 60 + 15 * value + (steal ? 15 * value : 0) });
        }
        break;
      case "shoot":
      case "suppress":
        for (const id of option.units!) {
          const target = unitOf(state, other(side), id);
          const odds = attackOdds(state, unit!, target, act);
          const left = strength(state, target.side, target.id);
          const value =
            act === "suppress"
              ? 12
              : 26 + (left === 1 ? 22 : 0) + (kindOf(target.id) === "rifles" ? 6 : 0);
          out.push({ action: { ...base, act: option.act, target: id }, score: odds.chance * value });
        }
        break;
      case "move":
        for (const hex of option.targets!) {
          const cover = TERRAIN[sc.terrain[hex]!].cover - TERRAIN[sc.terrain[unit!.hex]!].cover;
          let score: number;
          if (kindOf(unit!.id) === "rifles") {
            // Head for objectives the Pathfinder has already opened up.
            // Skip objectives another of our Rifles already stands on.
            const free = wanted.filter(
              (h) => !liveUnits(state, side).some((u) => u !== unit && u.hex === h && kindOf(u.id) === "rifles"),
            );
            const open = free.filter((h) => onPath(state, side, h));
            const goals = open.length ? open : free.length ? free : wanted;
            score = 12 * (nearest(unit!.hex, goals) - nearest(hex, goals)) + cover;
            if (hex in sc.objectives && state.flags[hex] !== side) score += 10;
          } else {
            const kind = kindOf(unit!.id);
            const ideal = kind === "marksman" ? 5 : kind === "heavy" ? 4 : 2;
            const foeHexes = foes.map((f) => f.hex);
            score =
              4 * (Math.abs(nearest(unit!.hex, foeHexes) - ideal) - Math.abs(nearest(hex, foeHexes) - ideal)) +
              2 * cover;
            if (kind === "pathfinder") {
              // Scouting: open new hexes, above all towards objectives not yet on a path.
              const unscouted = wanted.filter((h) => !onPath(state, side, h));
              score += 10 * (nearest(unit!.hex, unscouted) - nearest(hex, unscouted)) + (onPath(state, side, hex) ? 0 : 4);
            }
          }
          // Break ties the same way for both sides (maps mirror top to bottom):
          // prefer moving forward, then the same column choice.
          const forward = side === 0 ? -rowOf(sc, hex) : rowOf(sc, hex);
          out.push({ action: { ...base, act: option.act, hex }, score: score + 0.01 * forward + 0.001 * colOf(sc, hex) });
        }
        break;
    }
    // Guiding spends the Captain's card on a short move: slightly less attractive than a unit's own move.
    if (option.act === "guide") for (let i = at; i < out.length; i++) out[i].score -= 1;
  }
  return out;
}

const best = (items: Scored[]): Scored => items.reduce((a, b) => (b.score > a.score ? b : a));

/** The AI's next action for `side`, or null if it has nothing to do. */
export function aiAction(state: GameState, side: Side): Action | null {
  const hand = state.players[side].hand;
  if (state.phase === "bid") {
    if (state.bidReady[side] || !hand.length) return null;
    // Bid the card we would miss least; break ties with higher initiative.
    const ranked = hand
      .map((card) => ({
        card,
        value: card.type === "static" ? -1 : best(scoreCard(state, side, card)).score,
      }))
      .sort((a, b) => a.value - b.value || CARDS[b.card.type].initiative - CARDS[a.card.type].initiative);
    return { t: "bid", side, cardId: ranked[0].card.id };
  }
  if (state.phase !== "play" || state.active !== side || !hand.length) return null;
  return best(hand.flatMap((card) => scoreCard(state, side, card))).action;
}
