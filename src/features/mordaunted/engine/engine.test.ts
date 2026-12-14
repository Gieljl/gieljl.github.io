import { CARDS, CARD_TYPES, SCENARIOS, Side, cardDef, distance, getScenario, mirrorHex, neighbors } from "./data";
import { aiAction } from "./ai";
import { newTutorialGame } from "../tutorial";
import { GameState, applyAction, attackOdds, cardOptions, isHit, newGame, reachable, spawnHex, strength, unitOf, viewFor } from "./engine";

const play = (state: GameState, maxSteps = 5000) => {
  let steps = 0;
  while (state.phase !== "over" && steps++ < maxSteps) {
    const side: Side =
      state.phase === "bid" ? (state.bidReady[0] ? 1 : 0) : state.active;
    const action = aiAction(state, side);
    if (!action) throw new Error("AI has no action in phase " + state.phase);
    state = applyAction(state, action);
  }
  return state;
};

describe("mordaunted hex grid", () => {
  const sc = getScenario("crossroads");
  it("has symmetric neighbours and distances", () => {
    for (let h = 0; h < sc.cols * sc.rows; h++) {
      if (!sc.terrain[h]) continue;
      for (const n of neighbors(sc, h)) {
        expect(neighbors(sc, n)).toContain(h);
        expect(distance(sc, h, n)).toBe(1);
      }
    }
  });
  it("maps mirror exactly for both sides", () => {
    for (const s of SCENARIOS) expect(s.rows % 2).toBe(1);
    for (const s of SCENARIOS) {
      for (let h = 0; h < s.cols * s.rows; h++) {
        expect(s.terrain[mirrorHex(s, h)]).toBe(s.terrain[h]);
        expect(s.objectives[mirrorHex(s, h)]).toBe(s.objectives[h]);
        if (!s.terrain[h]) continue;
        expect(neighbors(s, mirrorHex(s, h)).sort()).toEqual(neighbors(s, h).map((n) => mirrorHex(s, n)).sort());
      }
    }
  });
});

describe("mordaunted engine", () => {
  it("deals four cards and waits for both bids", () => {
    let s = newGame("crossroads", 1);
    expect(s.phase).toBe("bid");
    expect(s.players[0].hand).toHaveLength(4);
    s = applyAction(s, { t: "bid", side: 0, cardId: s.players[0].hand[0].id });
    expect(s.phase).toBe("bid");
    s = applyAction(s, { t: "bid", side: 1, cardId: s.players[1].hand[0].id });
    expect(s.phase).toBe("play");
    expect(s.players[s.active].hand).toHaveLength(3);
  });

  it("the initiative token wins ties and passes to a higher bid", () => {
    const bidOf = (s: GameState, side: Side, type: string) => {
      const p = s.players[side];
      p.hand[0] = { id: 9000 + side, type: type as never };
      return applyAction(s, { t: "bid", side, cardId: 9000 + side });
    };
    let s = newGame("crossroads", 5);
    const holder = s.initiative;
    const other = (1 - holder) as Side;
    s = bidOf(bidOf(s, holder, "riflesA"), other, "riflesB");
    expect(s.initiative).toBe(holder);
    expect(s.events[0]).toMatchObject({ kind: "bid", tie: true, changed: false });
    s = newGame("crossroads", 5);
    s = bidOf(bidOf(s, holder, "heavyA"), other, "captain");
    expect(s.initiative).toBe(other);
    expect(s.events[0]).toMatchObject({ kind: "bid", tie: false, changed: true });
  });

  it("a hit removes the card from hand first, then discard, then deck", () => {
    const s = newGame("crossroads", 6);
    const p = s.players[1];
    const all = () => [...p.hand, ...p.discard, ...p.deck];
    // keep exactly one Rifles A card in each pile
    p.hand = p.hand.filter((c) => c.type !== "riflesA");
    p.discard = p.discard.filter((c) => c.type !== "riflesA");
    p.deck = p.deck.filter((c) => c.type !== "riflesA");
    p.hand.push({ id: 801, type: "riflesA" });
    p.discard.push({ id: 802, type: "riflesA" });
    p.deck.push({ id: 803, type: "riflesA" });
    s.phase = "play";
    s.active = 0;
    // put an enemy gunner next to the target and keep firing until three hits
    const target = unitOf(s, 1, "riflesA");
    const gunner = unitOf(s, 0, "heavyA");
    gunner.hex = neighbors(getScenario("crossroads"), target.hex).find((h) => !s.units.some((u) => u.hex === h))!;
    let state = s;
    const removed: number[] = [];
    for (let i = 0; i < 400 && unitOf(state, 1, "riflesA").hex >= 0; i++) {
      state.players[0].hand = [{ id: 5000 + i, type: "heavyA" }, { id: 6000 + i, type: "static" }];
      const before = new Set([...state.players[1].hand, ...state.players[1].discard, ...state.players[1].deck].map((c) => c.id));
      state = applyAction(state, { t: "play", side: 0, cardId: 5000 + i, act: "shoot", target: "riflesA" });
      const after = new Set([...state.players[1].hand, ...state.players[1].discard, ...state.players[1].deck].map((c) => c.id));
      for (const id of [801, 802, 803]) if (before.has(id) && !after.has(id)) removed.push(id);
      if (removed.length < 3) expect(unitOf(state, 1, "riflesA").hex).toBeGreaterThanOrEqual(0);
      if (state.phase === "over") break;
      state.phase = "play";
      state.active = 0;
    }
    expect(all().length).toBeGreaterThan(0);
    expect(removed).toEqual([801, 802, 803]);
    // the hit after the last card is gone takes the unit off the board
    expect(unitOf(state, 1, "riflesA").hex).toBe(-1);
  });

  it("cards played this round are safe from hits and reach the discard pile at round end", () => {
    let s = newGame("crossroads", 8);
    s = applyAction(s, { t: "bid", side: 0, cardId: s.players[0].hand[0].id });
    s = applyAction(s, { t: "bid", side: 1, cardId: s.players[1].hand[0].id });
    expect(s.players[0].played).toHaveLength(1);
    expect(s.players[1].played).toHaveLength(1);
    while (s.round === 1 && s.phase === "play") s = applyAction(s, aiAction(s, s.active)!);
    expect(s.players[0].played).toHaveLength(0);
    expect(s.players[1].played).toHaveLength(0);
  });

  it("a unit off the board returns at the spawn hex when reinforced", () => {
    const s = newGame("crossroads", 9);
    const sc = getScenario("crossroads");
    unitOf(s, 0, "pathA").hex = -1;
    s.phase = "play";
    s.active = 0;
    s.players[0].hand = [{ id: 7001, type: "captain" }];
    const off = cardOptions(s, 0, { id: 1, type: "pathA" });
    expect(off.find((o) => o.act !== "hold")!.enabled).toBe(false);
    const next = applyAction(s, { t: "play", side: 0, cardId: 7001, act: "reinforce", picks: ["pathA"] });
    expect(unitOf(next, 0, "pathA").hex).toBe(sc.spawn);
    expect(unitOf(next, 0, "pathA").hex).toBe(spawnHex(next, 0));
    expect(spawnHex(next, 1)).toBe(mirrorHex(sc, sc.spawn));
  });

  it("rejects actions out of turn and does not mutate the input", () => {
    const s = newGame("crossroads", 2);
    const snapshot = JSON.stringify(s);
    expect(() =>
      applyAction(s, { t: "play", side: 0, cardId: s.players[0].hand[0].id, act: "hold" }),
    ).toThrow();
    expect(JSON.stringify(s)).toBe(snapshot);
  });

  it("is deterministic for a given seed", () => {
    expect(JSON.stringify(play(newGame("crossroads", 7)))).toBe(JSON.stringify(play(newGame("crossroads", 7))));
  });

  it("hides the opponent's hand in a player view", () => {
    const s = newGame("crossroads", 3);
    const v = viewFor(s, 0);
    expect(v.players[0].hand).toEqual(s.players[0].hand);
    expect(v.players[1].hand.every((c) => c.type === "static")).toBe(true);
  });

  it("a pinned unit can only recover", () => {
    const s = newGame("crossroads", 4);
    unitOf(s, 0, "riflesA").pinned = true;
    const acts = cardOptions(s, 0, { id: 999, type: "riflesA" }).map((o) => o.act);
    expect(acts).toEqual(["recover", "hold"]);
  });

  it("AI games finish with a winner on every scenario", () => {
    const wins = [0, 0];
    let rounds = 0;
    for (const sc of SCENARIOS) {
      for (let seed = 1; seed <= 15; seed++) {
        const end = play(newGame(sc.id, seed * 101));
        expect(end.phase).toBe("over");
        wins[end.winner!]++;
        rounds += end.round;
        for (const u of end.units) expect(strength(end, u.side, u.id)).toBeGreaterThanOrEqual(0);
      }
    }
    console.log("wins", wins, "avg rounds", rounds / (15 * SCENARIOS.length));
    expect(Object.keys(CARDS)).toHaveLength(16);
  });

  it("has the new command cards and initiatives", () => {
    expect(CARDS.major.initiative).toBe(9);
    expect(CARDS.captain.initiative).toBe(8);
    expect(CARDS.adjutantA.initiative).toBe(7);
    expect(CARDS.adjutantB.initiative).toBe(7);
    expect(CARDS.pathA.initiative).toBe(6);
    expect(CARDS.riflesA.initiative).toBe(5);
    expect(CARDS.marksman.initiative).toBe(4);
    expect(CARDS.heavyA.initiative).toBe(3);
    expect(CARDS.static.initiative).toBe(1);
    const s = newGame("crossroads", 11);
    expect(CARDS.adjutantC.initiative).toBe(7);
    for (const type of ["major", "captain", "adjutantA", "adjutantB", "adjutantC"] as const) {
      expect(strength(s, 0, type)).toBe(1);
      expect(s.players[0].reserve[type]).toBe(0);
    }
  });

  it("only the Pathfinder enters unscouted hexes, and it opens them for the others", () => {
    const s = newGame("crossroads", 12);
    const sc = getScenario("crossroads");
    const rifles = unitOf(s, 0, "riflesA");
    for (const h of reachable(s, rifles, 2)) expect(s.paths[0]).toContain(h);
    const pf = unitOf(s, 0, "pathA");
    const dest = reachable(s, pf, 2).find((h) => !s.paths[0].includes(h) && distance(sc, pf.hex, h) === 2)!;
    expect(dest).toBeDefined();
    s.phase = "play";
    s.active = 0;
    s.players[0].hand = [{ id: 7100, type: "pathA" }, { id: 7101, type: "static" }];
    const next = applyAction(s, { t: "play", side: 0, cardId: 7100, act: "move", hex: dest });
    expect(next.paths[0]).toContain(dest);
    // the route counts too: some hex between start and destination is now a path
    expect(next.paths[0].some((h) => distance(sc, h, dest) === 1 && distance(sc, h, pf.hex) === 1)).toBe(true);
    expect(next.paths[1]).not.toContain(dest);
    // exploring costs no Static
    expect(next.players[0].reserve.static).toBe(8);
    expect(next.players[0].discard.some((c) => c.type === "static")).toBe(false);
  });

  it("the Captain guides any friendly unit 1 hex along its paths", () => {
    const s = newGame("crossroads", 13);
    s.phase = "play";
    s.active = 0;
    s.players[0].hand = [{ id: 7200, type: "captain" }, { id: 7201, type: "static" }];
    const opts = cardOptions(s, 0, s.players[0].hand[0]).filter((o) => o.act === "guide");
    // only units on the board: Rifles and Pathfinders at the start
    expect(opts.map((o) => o.mover).sort()).toEqual(["pathA", "pathB", "riflesA", "riflesB"]);
    const sc = getScenario("crossroads");
    const g = opts.find((o) => o.mover === "pathA" && o.enabled)!;
    const from = unitOf(s, 0, "pathA").hex;
    const to = g.targets![0];
    expect(distance(sc, from, to)).toBe(1);
    const next = applyAction(s, { t: "play", side: 0, cardId: 7200, act: "guide", mover: "pathA", hex: to });
    expect(unitOf(next, 0, "pathA").hex).toBe(to);
  });

  it("an Adjutant pushes a played card of its own squad back into the hand", () => {
    let s = newGame("crossroads", 14);
    s.phase = "play";
    s.active = 0;
    s.players[0].hand = [{ id: 7300, type: "adjutantA" }, { id: 7301, type: "riflesA" }, { id: 7302, type: "static" }];
    expect(cardOptions(s, 0, s.players[0].hand[0]).find((o) => o.act === "push")!.enabled).toBe(false);
    s = applyAction(s, { t: "play", side: 0, cardId: 7301, act: "shoot", target: "riflesA" });
    const push = cardOptions(s, 0, s.players[0].hand[0]).find((o) => o.act === "push")!;
    expect(push).toMatchObject({ enabled: true, back: "riflesA" });
    s = applyAction(s, { t: "play", side: 0, cardId: 7300, act: "push", back: "riflesA" });
    expect(s.players[0].hand.map((c) => c.id)).toContain(7301);
    expect(s.players[0].played.map((c) => c.id)).not.toContain(7301);
    // Adjutant B has nothing of squad B to push back
    expect(cardOptions(s, 0, { id: 1, type: "adjutantB" }).find((o) => o.act === "push")!.enabled).toBe(false);
  });

  it("an Adjutant only reinforces its own squad", () => {
    const s = newGame("crossroads", 17);
    const r = cardOptions(s, 0, { id: 1, type: "adjutantB" }).find((o) => o.act === "reinforce")!;
    expect([...r.pool!].sort()).toEqual(["heavyB", "pathB", "riflesB"]);
    s.phase = "play";
    s.active = 0;
    s.players[0].hand = [{ id: 7400, type: "adjutantB" }, { id: 7401, type: "static" }];
    expect(() => applyAction(s, { t: "play", side: 0, cardId: 7400, act: "reinforce", picks: ["riflesA"] })).toThrow();
    const next = applyAction(s, { t: "play", side: 0, cardId: 7400, act: "reinforce", picks: ["riflesB", "riflesB"] });
    expect(next.players[0].reserve.riflesB).toBe(2);
  });

  it("Fix removes a Static from the hand and draws; Conceal gives the enemy a Static", () => {
    let s = newGame("crossroads", 18);
    s.phase = "play";
    s.active = 0;
    s.players[0].hand = [{ id: 7500, type: "pathA" }, { id: 7501, type: "static" }, { id: 7502, type: "pathB" }];
    s = applyAction(s, { t: "play", side: 0, cardId: 7500, act: "fix" });
    expect(s.players[0].hand.map((c) => c.id)).not.toContain(7501);
    expect(s.players[0].hand).toHaveLength(2);
    // removed from the game: not back in the supply
    expect(s.players[0].reserve.static).toBe(8);
    expect(s.players[0].lost.static).toBe(1);
    const before = s.players[1].discard.length;
    s = applyAction(s, { t: "play", side: 0, cardId: 7502, act: "conceal" });
    expect(s.players[1].discard.length).toBe(before + 1);
    expect(s.players[1].reserve.static).toBe(7);
  });

  it("d10 is 0-9: defence is armour + cover + distance, and a 0 always hits", () => {
    const s = newGame("crossroads", 15);
    const sc = getScenario("crossroads");
    const target = unitOf(s, 1, "riflesA");
    const shooter = unitOf(s, 0, "riflesA");
    const open = (h: number) => sc.terrain[h] === "plains" && !s.units.some((u) => u.hex === h);
    target.hex = sc.terrain.findIndex((t, h) => t === "plains" && neighbors(sc, h).some(open) && !s.units.some((u) => u.hex === h));
    shooter.hex = neighbors(sc, target.hex).find(open)!;
    const odds = attackOdds(s, shooter, target, "shoot");
    expect(odds.need).toBe(5 + 0 + 1); // armour 5, no cover, adjacent = 1
    expect(odds.chance).toBeCloseTo(1 - 0.5 * 0.5); // 0,6,7,8,9 hit: 50% per die, 2 dice
    expect(isHit(0, 99)).toBe(true);
    expect(isHit(5, 6)).toBe(false);
    expect(isHit(6, 6)).toBe(true);
  });

  it("the tutorial deals its scripted hands and lets you win the first bid", () => {
    const s = newTutorialGame();
    expect(s.players[0].hand.map((c) => c.type).sort()).toEqual(["adjutantA", "captain", "pathA", "riflesA"]);
    expect(Math.max(...s.players[1].hand.map((c) => CARDS[c.type].initiative))).toBeLessThan(CARDS.captain.initiative);
    expect(s.players[0].deck.slice(-4).map((c) => c.type).sort()).toEqual(["major", "pathB", "riflesB", "static"]);
  });

  it("starts with the new deck and only Rifles and Pathfinders on the map", () => {
    const s = newGame("riverline", 19);
    const p = s.players[0];
    const deck = [...p.deck, ...p.hand];
    const count = (t: string) => deck.filter((c) => c.type === t).length;
    expect(deck).toHaveLength(11);
    expect(count("static")).toBe(2);
    for (const t of ["major", "captain", "adjutantA", "adjutantC", "riflesA", "pathB"]) expect(count(t)).toBe(1);
    expect(count("riflesC") + count("pathC") + count("heavyA") + count("marksman")).toBe(0);
    expect(p.reserve).toMatchObject({ riflesA: 4, riflesC: 5, pathA: 3, pathC: 4, heavyA: 3, marksman: 3, major: 0, static: 8 });
    for (const side of [0, 1] as Side[]) {
      for (const u of s.units.filter((u) => u.side === side)) {
        // only squads A and B start on the map
        const onBoard = (u.id.startsWith("rifles") || u.id.startsWith("path")) && !u.id.endsWith("C");
        expect(u.hex >= 0).toBe(onBoard);
      }
      // a ring of paths around the start: every Rifles squad can move at once
      for (const q of ["A", "B"]) expect(reachable(s, unitOf(s, side, `rifles${q}` as never), 1).length).toBeGreaterThan(0);
      // each squad's Rifles and Pathfinder share a hex
      for (const q of ["A", "B"]) expect(unitOf(s, side, `rifles${q}` as never).hex).toBe(unitOf(s, side, `path${q}` as never).hex);
    }
  });

  it("any enemy can be shot: there is no range limit", () => {
    const s = newGame("crossroads", 16);
    const opt = cardOptions(s, 0, { id: 1, type: "riflesA" }).find((o) => o.act === "shoot")!;
    expect(opt.enabled).toBe(true);
    expect(opt.units!.sort()).toEqual(["pathA", "pathB", "riflesA", "riflesB"]);
  });

  it("victory points follow control: a capture takes the hex and its points from the enemy", () => {
    let s = newGame("crossroads", 21);
    const sc = getScenario("crossroads");
    const obj = Number(Object.keys(sc.objectives).find((h) => sc.objectives[Number(h)] === 2));
    // both Rifles A squads on the same objective hex
    unitOf(s, 0, "riflesA").hex = obj;
    unitOf(s, 1, "riflesA").hex = obj;
    s.phase = "play";
    s.active = 0;
    s.players[0].hand = [{ id: 7600, type: "riflesA" }];
    s.players[1].hand = [{ id: 7601, type: "riflesA" }];
    s = applyAction(s, { t: "play", side: 0, cardId: 7600, act: "capture" });
    expect(s.flags[obj]).toBe(0);
    expect(s.players[0].vp).toBe(2);
    expect(s.active).toBe(1);
    // the enemy takes it over while side 0 still stands there
    s = applyAction(s, { t: "play", side: 1, cardId: 7601, act: "capture" });
    expect(s.flags[obj]).toBe(1);
    expect(s.players[0].vp).toBe(0);
    expect(s.players[1].vp).toBe(2);
  });

  it("units may end a move on a hex with enemies but not move through it", () => {
    const s = newGame("crossroads", 22);
    const sc = getScenario("crossroads");
    const pf = unitOf(s, 0, "pathA");
    const foe = unitOf(s, 1, "pathA");
    const step = neighbors(sc, pf.hex).find((h) => sc.terrain[h] !== "water" && !s.units.some((u) => u.hex === h))!;
    foe.hex = step;
    const reach = reachable(s, pf, 2);
    expect(reach).toContain(step);
    // hexes only reachable through the enemy hex are not offered
    const beyond = neighbors(sc, step).filter((h) => distance(sc, pf.hex, h) === 2);
    for (const h of beyond) {
      const other = neighbors(sc, pf.hex).some((m) => m !== step && neighbors(sc, m).includes(h) && sc.terrain[m] !== "water" && !s.units.some((u) => u.side === 1 && u.hex === m));
      if (!other) expect(reach).not.toContain(h);
    }
  });

  it("a side controlling the goal at the end of a round wins", () => {
    let s = newGame("riverline", 23);
    const sc = getScenario("riverline");
    const objs = Object.keys(sc.objectives).map(Number).slice(0, sc.target);
    for (const h of objs) s.flags[h] = 1;
    s.players[1].vp = sc.target;
    s.phase = "play";
    s.active = 0;
    s.turnsDone = 1;
    s.players[0].hand = [{ id: 7700, type: "static" }];
    s = applyAction(s, { t: "play", side: 0, cardId: 7700, act: "hold" });
    expect(s.phase).toBe("over");
    expect(s.winner).toBe(1);
  });
});

describe("mordaunted faction themes", () => {
  it("gives both sides the same rules under their own names", () => {
    for (const type of CARD_TYPES) {
      const [a, b] = [cardDef(type, 0), cardDef(type, 1)];
      for (const def of [a, b]) {
        expect(def.initiative).toBe(CARDS[type].initiative);
        expect(def.role).toBe(CARDS[type].role);
        expect(def.kind).toBe(CARDS[type].kind);
        expect(def.squad).toBe(CARDS[type].squad);
        expect(def.actions.map(({ id, n, dice, text }) => ({ id, n, dice, text }))).toEqual(
          CARDS[type].actions.map(({ id, n, dice, text }) => ({ id, n, dice, text })),
        );
        // Every action has a faction name.
        for (const spec of def.actions) expect(spec.name).not.toBe(CARDS[type].actions.find((x) => x.id === spec.id)!.name);
      }
      if (type !== "static") expect(a.name).not.toBe(b.name);
    }
  });

  it("names cards after the faction in options and logs", () => {
    let s = newGame("crossroads", 5, { initiative: 0, stacks: [["riflesA", "pathA", "captain", "adjutantA"], ["riflesA", "pathA", "static", "static"]] });
    expect(cardOptions(s, 0, s.players[0].hand[0]).map((o) => o.spec.name)).toContain("March");
    expect(cardOptions(s, 1, s.players[1].hand[0]).map((o) => o.spec.name)).toContain("Hack");
    s = applyAction(s, { t: "bid", side: 0, cardId: s.players[0].hand[2].id });
    s = applyAction(s, { t: "bid", side: 1, cardId: s.players[1].hand[2].id });
    const card = s.players[0].hand.find((c) => c.type === "pathA")!;
    const move = cardOptions(s, 0, card).find((o) => o.act === "move")!;
    s = applyAction(s, { t: "play", side: 0, cardId: card.id, act: "move", hex: move.targets![0] });
    expect(s.log[s.log.length - 1].text).toContain("Alliance Rangers A moves");
    const push = cardOptions(s, 0, s.players[0].hand.find((c) => c.type === "adjutantA")!).find((o) => o.act === "push")!;
    expect(push.spec.name).toBe("Inspire Rangers A");
  });
});
