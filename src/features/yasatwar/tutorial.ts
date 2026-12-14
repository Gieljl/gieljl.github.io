// YasatWar tutorial: a short scripted match against the computer. A coach
// box walks through the rules and the screen one step at a time. A step
// either waits for "Next", for a specific action of the player, or for the
// game to reach a certain point (for example the enemy finishing its turn).

import { ActionId, CardType, Side } from "./engine/data";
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

/** The tutorial match: fixed seed, stacked decks so the lesson plays out as written. */
export const newTutorialGame = (): GameState =>
  newGame(TUTORIAL_SCENARIO, 20261214, {
    initiative: 0,
    stacks: [
      // You: round 1, then round 2.
      ["captain", "scout", "troopA", "adjutantA", "sniper", "major", "gunner", "troopB"],
      // The computer: low initiative in round 1, so you go first.
      ["gunner", "sniper", "troopA", "troopB"],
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
    text: "Hexes with a ★ are objectives. At the end of every round you score the ★ value of each objective you hold. The first side to 8 victory points wins. The bar at the top shows the score, the round and the goal. The ⚑ flag marks who holds the initiative token.",
  },
  {
    title: "The map",
    focus: "map",
    text: "A +1 or +2 badge on a hex is cover: units standing there are harder to hit. Water (⦸) cannot be entered. The ⊕ hex at your edge is your spawn hex, where units return to the board. Tap any hex to see what is on it; drag and pinch (or use + and −) to zoom.",
  },
  {
    title: "Units and their cards",
    focus: "map",
    text: "Each token is one unit. The dots under a token show how many cards of that unit are in your deck. Your deck is both your orders and your health: every hit a unit takes removes one of its cards.",
  },
  {
    title: "Your hand",
    focus: "hand",
    text: "Every round both players draw 4 cards. The number in the corner of a card is its initiative. Unit cards order their token; command cards (Major, Captain, Adjutants) have no token and help the whole force.",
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
    text: "Look at the small footprint marks: those hexes are your paths. Only your Pathfinder may enter a new hex. Every other unit can only move over hexes on your paths. At the start that is just your deployment area.",
  },
  {
    title: "Scout the way",
    card: "scout",
    acts: ["move"],
    text: "Tap the Pathfinder card, choose Dash, tap a highlighted hex (towards the centre is good) and confirm. Every hex it enters, its route included, becomes a path.",
    expect: played("move", "scout"),
  },
  {
    title: "New paths",
    focus: "map",
    text: "New footprint marks appeared where your Pathfinder went. Your other units can follow it there now. The enemy has its own paths, in its own colour.",
  },
  {
    title: "Advance the Rifles",
    card: "troopA",
    acts: ["move"],
    text: "Tap Rifles A and choose Advance. Only hexes on your paths light up. Pick one and confirm. Rifles are the only units that can capture objectives.",
    expect: played("move", "troopA"),
  },
  {
    title: "Push with the Adjutant",
    card: "adjutantA",
    acts: ["push"],
    text: "Each Rifles squad has an Adjutant. Because you already played a Rifles A card this round, Adjutant A can Push: Rifles A acts once more. Tap Adjutant A and pick one of the Push A actions.",
    expect: played("push", "adjutantA"),
  },
  {
    title: "The enemy's orders",
    text: "Your hand is empty, so the Nox give their orders now. Watch the banner above the map: it shows every move and dice roll. When the round is over, both sides score their objectives.",
    when: (g) => g.round >= 2 || g.phase === "over",
  },
  {
    title: "A new round",
    focus: "hand",
    text: "Played cards went to your discard pile; when your deck runs out, the discard pile is shuffled into a new deck. You drew 4 new cards. Bid one of them: the card you need least is usually the best bid. Try the Marksman.",
    card: "sniper",
    expect: (a) => a.t === "bid" && a.side === 0,
  },
  {
    title: "How attacks work",
    text: "An attack rolls ten-sided dice numbered 0 to 9. A die hits when it reaches the target's defence: armour + cover + distance. Count the distance from the hex next to you up to and including the target's hex, so an adjacent target adds 1. A 0 always hits. There is no maximum range: far targets are just harder to hit.",
  },
  {
    title: "Open fire",
    card: "gunner",
    acts: ["shoot", "suppress"],
    text: "When it is your turn, tap the Heavy and choose Barrage, then tap an enemy. The panel shows the defence and your chance to hit before you confirm. Suppress is easier to land but pins the target instead of hurting it.",
    expect: played(["shoot", "suppress"], "gunner"),
  },
  {
    title: "Hits and pins",
    text: "A hit removes one of the target's cards for good: from its hand first, then its discard pile, then its deck. A unit with no cards left leaves the board until it is reinforced. A pinned unit must spend its next card to Recover.",
  },
  {
    title: "The Major",
    card: "major",
    acts: ["reinforce", "rally"],
    text: "The Major (initiative 9) is your strongest card. Reinforce 3 adds up to three cards from your reserve to your discard pile: more orders and more health. Rally 2 draws two cards you can play right away. Pick one.",
    expect: played(["reinforce", "rally"], "major"),
  },
  {
    title: "More orders",
    text: "The Captain can Reinforce 1 or Guide any of your units 1 hex. Rifles on a ★ objective can Capture it; your flag stays until an enemy squad takes it. A Pathfinder close to an enemy can Sabotage: the enemy gets a Static card, dead weight that stays in their deck for good.",
  },
  {
    title: "Forces, log and replay",
    focus: "tools",
    text: "Forces (top right) lists every unit's cards in play, reserve and losses. Log shows what happened, and ⟲ Replay steps back through the battle. The ☰ menu has the full rules under “How to play”.",
  },
  {
    title: "You are ready",
    text: "That is everything. Play on and win this battle, or start a new one from the ☰ menu.",
  },
];
