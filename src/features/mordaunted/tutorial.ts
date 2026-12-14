// Mordaunted tutorial: a short scripted match against the computer. A coach
// box walks through the rules and the screen one step at a time. A step
// either waits for "Next", for a specific action of the player, or for the
// game to reach a certain point (for example the enemy finishing its turn).

import {
  ActionId,
  CardType,
  SIDES,
  SQUAD_COLOR_NAMES,
  SQUADS,
  Side,
  TERRAIN,
  actName,
  cardDef,
  getScenario,
  lookName,
  totalVp,
} from "./engine/data";
import { Action, Card, GameState, newGame } from "./engine/engine";

export interface TutorialStep {
  title: string;
  text: string;
  /** Part of the screen to make glow. */
  focus?: "score" | "map" | "hand" | "forces" | "tools" | "prompt";
  /** Only this card may be picked from the hand (when it is there). */
  card?: CardType;
  /** Only these actions are enabled on the card. */
  acts?: ActionId[];
  /** The step is done once the player makes a matching action. */
  expect?: (action: Action, type: CardType | null) => boolean;
  /** The step is done once the game reaches this point. */
  when?: (game: GameState) => boolean;
}

export const TUTORIAL_SCENARIO = "crossroads";
const tutorialMap = getScenario(TUTORIAL_SCENARIO);
const goal = `${tutorialMap.target} of the ${totalVp(tutorialMap)} victory points`;

/** The tutorial match: fixed seed, stacked decks so the lesson plays out as written. */
export const newTutorialGame = (): GameState =>
  newGame(TUTORIAL_SCENARIO, 20261214, {
    initiative: 0,
    stacks: [
      // You: round 1, then round 2.
      ["captain", "pathA", "riflesA", "adjutantA", "static", "major", "riflesB", "pathB"],
      // The computer: low initiative in round 1, so you go first.
      ["static", "static", "riflesA", "pathA"],
    ],
  });

/** The type of a card the player owns, wherever it is now. */
export function cardTypeOf(game: GameState, side: Side, id: number): CardType | null {
  const p = game.players[side];
  const all: Card[] = [...p.hand, ...p.played, ...p.discard, ...p.deck];
  return all.find((c) => c.id === id)?.type ?? null;
}

// The player leads side 0: names below are that faction's names.
const n = (type: CardType) => cardDef(type, 0).name;
const act = (type: CardType, id: ActionId) => actName(type, id, 0);
const kind = (look: Parameters<typeof lookName>[0]) => lookName(look, 0);
const colours = SQUADS.map((q) => `${q} ${SQUAD_COLOR_NAMES[q]}`).join(", ");

const played = (act: ActionId | ActionId[], card?: CardType) => (a: Action, type: CardType | null) =>
  a.t === "play" && a.side === 0 && (Array.isArray(act) ? act : [act]).includes(a.act) && (!card || type === card);

export const TUTORIAL: TutorialStep[] = [
  {
    title: "Welcome to Mordaunted",
    text: `This tutorial plays a short battle against the computer and explains the rules as you go. You lead the ${SIDES[0].full}: the round tokens at the bottom of the map. The ${SIDES[1].full} are the square tokens at the top.`,
  },
  {
    title: "How you win",
    focus: "score",
    text: `Hexes with a ★ are objectives. Your ${kind("rifles")} capture one by raising your banner on it. Your victory points are the ★ values of the objectives you control right now: if the enemy captures one back, you lose those points. Control ${goal} at the end of a round and you win. The bar at the top shows the points, the round and the goal. The ⚑ mark shows who holds the initiative token.`,
  },
  {
    title: "The map",
    focus: "map",
    text: `A +1 or +2 badge on a hex is cover: units standing there are harder to hit. ${TERRAIN.water.name} (⦸) cannot be entered. The tent at your edge of the map is your camp, where units return to the board. Tap any hex to see what is on it; drag and pinch (or use the + and − buttons) to zoom.`,
  },
  {
    title: "Your host",
    focus: "map",
    text: `You have three companies, A, B and C. Each company has ${kind("rifles")} (shield and spear), ${kind("pathfinder")} (footprints) and ${kind("heavy")} (bow); the small letter on a token is its company. The ${kind("marksman")} (pointed hat) works alone. Every token has your side's colour; its ring and letter show the company: ${colours}. At the start only the ${kind("rifles")} and ${kind("pathfinder")} of companies A and B are on the map, each company on one hex. Company C, the ${kind("heavy")} and the ${kind("marksman")} wait in your reserve.`,
  },
  {
    title: "Units and their cards",
    focus: "map",
    text: "The dots under a token show how many cards of that unit are in your deck. Your deck is both your orders and your health: every hit a unit takes removes one of its cards. Each unit on the map starts with 1 card; the rest waits in your reserve, to be called in. Your deck also holds 2 Dread: dead cards with no action.",
  },
  {
    title: "Your hand",
    focus: "hand",
    text: `Every round both players draw 4 cards. The number in the corner of a card is its initiative. Unit cards order their token; command cards (${kind("major")}, ${kind("captain")}, ${kind("adjutant")}s) have no token and steer your deck and your units.`,
  },
  {
    title: "Bid for initiative",
    focus: "hand",
    card: "captain",
    text: `A round starts with a secret bid: each player gives up one card. The higher initiative goes first. Tap the ${n("captain")} (initiative 8) and press “Bid this card”. A bid card is not used for its actions.`,
    expect: (a) => a.t === "bid" && a.side === 0,
  },
  {
    title: "You go first",
    focus: "score",
    text: "Your 8 beat the enemy bid, so you give your orders first and keep the initiative token ⚑. On a tie, the holder of the token goes first. You now play your other cards one at a time, one action per card.",
  },
  {
    title: "Paths",
    focus: "map",
    text: `Look at the small footprint marks: those hexes are your paths. ${kind("pathfinder")} may enter any hex. ${kind("rifles")} and ${kind("heavy")} can only move over hexes on your paths. At the start that is your start hexes and the ring of hexes around them.`,
  },
  {
    title: "Scout the way",
    card: "pathA",
    acts: ["move"],
    text: `Tap ${n("pathA")}, choose ${act("pathA", "move")}, tap a highlighted hex (towards the centre is good) and confirm. Every hex they enter, their route included, becomes a path.`,
    expect: played("move", "pathA"),
  },
  {
    title: "New paths",
    focus: "map",
    text: `New footprint marks appeared where your ${kind("pathfinder")} went. Your other units can follow them there now; they can never enter a hex your ${kind("pathfinder")} have not entered first. The enemy's paths show a paw.`,
  },
  {
    title: `${act("riflesA", "move")} the ${kind("rifles")}`,
    card: "riflesA",
    acts: ["move"],
    text: `Tap ${n("riflesA")} and choose ${act("riflesA", "move")}. ${kind("rifles")} move 1 hex, and only hexes on your paths light up. Pick one and confirm. ${kind("rifles")} are the only units that can capture objectives.`,
    expect: played("move", "riflesA"),
  },
  {
    title: `${act("adjutantA", "push")} with the ${kind("adjutant")}`,
    card: "adjutantA",
    acts: ["push"],
    text: `Each company has a ${kind("adjutant")}. ${n("adjutantA")} can ${act("adjutantA", "push")}: it takes a company A card you played this round back into your hand. Tap ${n("adjutantA")} and choose “${act("adjutantA", "push")} ${n("riflesA")}”.`,
    expect: played("push", "adjutantA"),
  },
  {
    title: "Play it again",
    card: "riflesA",
    text: `${n("riflesA")} is back in your hand. Play it again: ${act("riflesA", "move")} once more, or ${act("riflesA", "shoot")} at any enemy unit with 2 dice.`,
    // Whichever company A card was sent back, playing it again completes the step.
    expect: (a, type) => a.t === "play" && a.side === 0 && (type === "riflesA" || type === "pathA"),
  },
  {
    title: "The enemy's orders",
    text: `Your hand is empty, so the ${SIDES[1].name} gives its orders now. Watch the message bar above the map: it shows every move and dice roll. When the round is over, the game checks who controls enough victory points.`,
    when: (g) => g.round >= 2 || g.phase === "over",
  },
  {
    title: "A new round",
    focus: "hand",
    text: "Played cards went to your discard pile; when your deck runs out, the discard pile is shuffled into a new deck. You drew 4 new cards, one of them a Dread. Dread can only be bid (initiative 1) or discarded, so bidding it costs you nothing. Bid the Dread.",
    card: "static",
    expect: (a) => a.t === "bid" && a.side === 0,
  },
  {
    title: "Call in reinforcements",
    card: "major",
    acts: ["reinforce"],
    text: `When it is your turn, tap the ${n("major")} (initiative 9) and choose ${act("major", "reinforce")}: pick up to 3 cards from your reserve. Pick ${n("heavyA")} and the ${n("marksman")}: units that are off the board join at your camp. Every card you pick goes to your discard pile, so it will come back to your hand after the next reshuffle.`,
    expect: played("reinforce", "major"),
  },
  {
    title: "More cards, more strength",
    focus: "map",
    text: `Calling in cards is how your host grows: more cards of a unit means it acts more often and survives more hits. The ${n("major")} can also ${act("major", "rally")} instead: draw two cards and play them right away.`,
  },
  {
    title: "How attacks work",
    text: "An attack rolls ten-sided dice numbered 0 to 9. A die hits when it reaches the target's defence: armour + cover + distance. Count the distance from the hex next to you up to and including the target's hex, so an adjacent target adds 1. A 0 always hits. There is no range limit: far targets are just harder to hit.",
  },
  {
    title: "Attack",
    card: "riflesB",
    acts: ["shoot"],
    text: `Tap ${n("riflesB")} (or, if an enemy hit already took its card, any other unit) and choose ${act("riflesB", "shoot")}, then tap an enemy. The panel shows the defence and your chance before you confirm.`,
    // Any attack completes the step: the infantry of company B may have lost its only card to an enemy hit.
    expect: played(["shoot", "suppress"]),
  },
  {
    title: "Hits and pins",
    text: `A hit removes one of the target's cards for good: from its hand first, then its discard pile, then its deck. A unit with no cards left leaves the board until it is called in again. The ${kind("heavy")}' ${act("heavyA", "suppress")} (4 dice) pins instead: a pinned unit must spend its next card to Regroup.`,
  },
  {
    title: "More orders",
    text: `The ${n("captain")} can ${act("captain", "reinforce")} 1 card or ${act("captain", "guide")} one of your units 1 hex. A ${kind("adjutant")} can also ${act("adjutantA", "reinforce")} 2 cards of its own company: ${n("adjutantC")} is how company C joins the battle. ${kind("rifles")} on a ★ objective can ${act("riflesA", "capture")} to capture it. Your banner stays when your units leave, but enemy infantry can take the hex back, even while your units stand on it; units may end a move on a hex with enemies. ${kind("pathfinder")} can ${act("pathA", "fix")} (remove a Dread in your hand from the game and draw a card) or ${act("pathA", "conceal")} (give the enemy a Dread from their supply). The ${kind("heavy")} loose a ${act("heavyA", "shoot")} of 2 dice or an ${act("heavyA", "suppress")} of 4. The ${kind("marksman")} casts ${act("marksman", "shoot")} with 3 dice and may ${act("marksman", "move")} 1 hex without a path. The ${SIDES[1].name} has the same cards under other names: ${lookName("rifles", 1)}, ${lookName("pathfinder", 1)}, ${lookName("heavy", 1)} and a ${lookName("marksman", 1)}, led by the ${lookName("major", 1)}, a ${lookName("captain", 1)} and ${lookName("adjutant", 1)}s.`,
  },
  {
    title: "Forces, log and replay",
    focus: "tools",
    text: "Forces (top right) lists every unit's cards in play, reserve and losses, and your Dread supply. Log shows what happened, and ⟲ Replay steps back through the battle. The ☰ menu has the full rules under “How to play”.",
  },
  {
    title: "You are ready",
    text: "That is everything. Play on and win this battle, or start a new one from the ☰ menu.",
  },
];
