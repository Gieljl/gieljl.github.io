// YasatWar tutorial: a short scripted match against the computer. A coach
// box walks through the rules and the screen one step at a time. A step
// either waits for "Next", for a specific action of the player, or for the
// game to reach a certain point (for example the enemy finishing its turn).

import { ActionId, CardType, Side, getScenario, totalVp } from "./engine/data";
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

const played = (act: ActionId | ActionId[], card?: CardType) => (a: Action, type: CardType | null) =>
  a.t === "play" && a.side === 0 && (Array.isArray(act) ? act : [act]).includes(a.act) && (!card || type === card);

export const TUTORIAL: TutorialStep[] = [
  {
    title: "Welcome to YasatWar",
    text: "This tutorial plays a short battle against the computer and explains the rules as you go. You command the Elites: the round tokens at the bottom of the map. The enemy Nox are the square tokens at the top.",
  },
  {
    title: "How you win",
    focus: "score",
    text: `Hexes with a ★ are objectives. Your Rifles capture one by planting your flag on it. Your victory points are the ★ values of the objectives you control right now: if the enemy captures one back, you lose those points. Control ${goal} at the end of a round and you win. The bar at the top shows the points, the round and the goal. The ⚑ flag marks who holds the initiative token.`,
  },
  {
    title: "The map",
    focus: "map",
    text: "A +1 or +2 badge on a hex is cover: units standing there are harder to hit. Water (⦸) cannot be entered. The ⊕ hex at your edge is your spawn hex, where units return to the board. Tap any hex to see what is on it; drag and pinch (or use the + and − buttons) to zoom.",
  },
  {
    title: "Your force",
    focus: "map",
    text: "You have three squads, A, B and C. Each squad has Rifles (✕), a Pathfinder (chevrons) and a Heavy (bars); the small letter on a token is its squad. The Marksman (crosshair) works alone. Every token has your side's colour; its ring and letter show the squad: A gold, B coral, C sky blue. At the start only the Rifles and Pathfinders of squads A and B are on the map, each squad on one hex. Squad C, the Heavies and the Marksman wait in your reserve.",
  },
  {
    title: "Units and their cards",
    focus: "map",
    text: "The dots under a token show how many cards of that unit are in your deck. Your deck is both your orders and your health: every hit a unit takes removes one of its cards. Each unit on the map starts with 1 card; the rest waits in your reserve, for Reinforce. Your deck also holds 2 Static: dead cards with no action.",
  },
  {
    title: "Your hand",
    focus: "hand",
    text: "Every round both players draw 4 cards. The number in the corner of a card is its initiative. Unit cards order their token; command cards (Major, Captain, Adjutants) have no token and steer your deck and your units.",
  },
  {
    title: "Bid for initiative",
    focus: "hand",
    card: "captain",
    text: "A round starts with a secret bid: each player gives up one card. The higher initiative goes first. Tap the Captain (initiative 8) and press “Bid this card”. A bid card is not used for its actions.",
    expect: (a) => a.t === "bid" && a.side === 0,
  },
  {
    title: "You go first",
    focus: "score",
    text: "Your 8 beat the enemy bid, so you give your orders first and keep the initiative token ⚑. On a tie, the holder of the token goes first. You now play your other cards one at a time, one action per card.",
  },
  {
    title: "Pathfinding",
    focus: "map",
    text: "Look at the small footprint marks: those hexes are your paths. Pathfinders may enter any hex. Rifles and Heavies can only move over hexes on your paths. At the start that is your start hexes and the ring of hexes around them.",
  },
  {
    title: "Scout the way",
    card: "pathA",
    acts: ["move"],
    text: "Tap Pathfinder A, choose Dash, tap a highlighted hex (towards the centre is good) and confirm. Every hex it enters, its route included, becomes a path.",
    expect: played("move", "pathA"),
  },
  {
    title: "New paths",
    focus: "map",
    text: "New footprint marks appeared where your Pathfinder went. Your other units can follow it there now; they can never enter a hex your Pathfinders have not entered first.",
  },
  {
    title: "Advance the Rifles",
    card: "riflesA",
    acts: ["move"],
    text: "Tap Rifles A and choose Advance. Rifles move 1 hex, and only hexes on your paths light up. Pick one and confirm. Rifles are the only units that can capture objectives.",
    expect: played("move", "riflesA"),
  },
  {
    title: "Push with the Adjutant",
    card: "adjutantA",
    acts: ["push"],
    text: "Each squad has an Adjutant. Adjutant A can Push: it takes a squad A card you played this round back into your hand. Tap Adjutant A and choose “Push Rifles A”.",
    expect: played("push", "adjutantA"),
  },
  {
    title: "Play it again",
    card: "riflesA",
    text: "Rifles A is back in your hand. Play it again: Advance once more, or Attack any enemy unit with 2 dice.",
    // Whichever squad A card was pushed back, playing it again completes the step.
    expect: (a, type) => a.t === "play" && a.side === 0 && (type === "riflesA" || type === "pathA"),
  },
  {
    title: "The enemy's orders",
    text: "Your hand is empty, so the Nox give their orders now. Watch the banner above the map: it shows every move and dice roll. When the round is over, the game checks who controls enough victory points.",
    when: (g) => g.round >= 2 || g.phase === "over",
  },
  {
    title: "A new round",
    focus: "hand",
    text: "Played cards went to your discard pile; when your deck runs out, the discard pile is shuffled into a new deck. You drew 4 new cards, one of them a Static. Static can only be bid (initiative 1) or discarded, so bidding it costs you nothing. Bid the Static.",
    card: "static",
    expect: (a) => a.t === "bid" && a.side === 0,
  },
  {
    title: "Call in reinforcements",
    card: "major",
    acts: ["reinforce"],
    text: "When it is your turn, tap the Major (initiative 9) and choose Reinforce: pick up to 3 cards from your reserve. Pick Heavy A and the Marksman: units that are off the board join at your spawn hex ⊕. Every card you pick goes to your discard pile, so it will come back to your hand after the next reshuffle.",
    expect: played("reinforce", "major"),
  },
  {
    title: "More cards, more strength",
    focus: "map",
    text: "Reinforcing is how your force grows: more cards of a unit means it acts more often and survives more hits. The Major can also Rally 2 instead: draw two cards and play them right away.",
  },
  {
    title: "How attacks work",
    text: "An attack rolls ten-sided dice numbered 0 to 9. A die hits when it reaches the target's defence: armour + cover + distance. Count the distance from the hex next to you up to and including the target's hex, so an adjacent target adds 1. A 0 always hits. There is no range limit: far targets are just harder to hit.",
  },
  {
    title: "Open fire",
    card: "riflesB",
    acts: ["shoot"],
    text: "Tap Rifles B (or, if an enemy hit already took its card, any other unit) and choose Attack, then tap an enemy. The panel shows the defence and your chance before you confirm.",
    // Any attack completes the step: Rifles B may have lost its only card to an enemy hit.
    expect: played(["shoot", "suppress"]),
  },
  {
    title: "Hits and pins",
    text: "A hit removes one of the target's cards for good: from its hand first, then its discard pile, then its deck. A unit with no cards left leaves the board until it is reinforced. A Heavy's Suppress (4 dice) pins instead: a pinned unit must spend its next card to Recover.",
  },
  {
    title: "More orders",
    text: "The Captain can Reinforce 1 or Guide one of your units 1 hex. An Adjutant can also Reinforce 2, with cards of its own squad: Adjutant C is how squad C joins the battle. Rifles on a ★ objective can Capture it. Your flag stays when your units leave, but enemy Rifles can take the hex back, even while your units stand on it; units may end a move on a hex with enemies. A Pathfinder can Fix (remove a Static in your hand from the game and draw a card) or Conceal (give the enemy a Static from their supply). Static is a dead card: it can only be bid (initiative 1) or discarded. The Heavy fires a Barrage of 2 dice or Suppresses with 4. The Marksman shoots 3 dice and may move 1 hex without a path.",
  },
  {
    title: "Forces, log and replay",
    focus: "tools",
    text: "Forces (top right) lists every unit's cards in play, reserve and losses, and your Static supply. Log shows what happened, and ⟲ Replay steps back through the battle. The ☰ menu has the full rules under “How to play”.",
  },
  {
    title: "You are ready",
    text: "That is everything. Play on and win this battle, or start a new one from the ☰ menu.",
  },
];
