import { CARDS, SCENARIOS, Side, distance, getScenario, mirrorHex, neighbors } from "./data";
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

describe("yasatwar hex grid", () => {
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

describe("yasatwar engine", () => {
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
    s = bidOf(bidOf(s, holder, "troopA"), other, "troopB");
    expect(s.initiative).toBe(holder);
    expect(s.events[0]).toMatchObject({ kind: "bid", tie: true, changed: false });
    s = newGame("crossroads", 5);
    s = bidOf(bidOf(s, holder, "gunner"), other, "captain");
    expect(s.initiative).toBe(other);
    expect(s.events[0]).toMatchObject({ kind: "bid", tie: false, changed: true });
  });

  it("a hit removes the card from hand first, then discard, then deck", () => {
    const s = newGame("crossroads", 6);
    const p = s.players[1];
    const all = () => [...p.hand, ...p.discard, ...p.deck];
    // keep exactly one Rifles A card in each pile
    p.hand = p.hand.filter((c) => c.type !== "troopA");
    p.discard = p.discard.filter((c) => c.type !== "troopA");
    p.deck = p.deck.filter((c) => c.type !== "troopA");
    p.hand.push({ id: 801, type: "troopA" });
    p.discard.push({ id: 802, type: "troopA" });
    p.deck.push({ id: 803, type: "troopA" });
    s.phase = "play";
    s.active = 0;
    // put an enemy gunner next to the target and keep firing until three hits
    const target = unitOf(s, 1, "troopA");
    const gunner = unitOf(s, 0, "gunner");
    gunner.hex = neighbors(getScenario("crossroads"), target.hex).find((h) => !s.units.some((u) => u.hex === h))!;
    let state = s;
    const removed: number[] = [];
    for (let i = 0; i < 400 && unitOf(state, 1, "troopA").hex >= 0; i++) {
      state.players[0].hand = [{ id: 5000 + i, type: "gunner" }, { id: 6000 + i, type: "static" }];
      const before = new Set([...state.players[1].hand, ...state.players[1].discard, ...state.players[1].deck].map((c) => c.id));
      state = applyAction(state, { t: "play", side: 0, cardId: 5000 + i, act: "shoot", target: "troopA" });
      const after = new Set([...state.players[1].hand, ...state.players[1].discard, ...state.players[1].deck].map((c) => c.id));
      for (const id of [801, 802, 803]) if (before.has(id) && !after.has(id)) removed.push(id);
      if (removed.length < 3) expect(unitOf(state, 1, "troopA").hex).toBeGreaterThanOrEqual(0);
      if (state.phase === "over") break;
      state.phase = "play";
      state.active = 0;
    }
    expect(all().length).toBeGreaterThan(0);
    expect(removed).toEqual([801, 802, 803]);
    // the hit after the last card is gone takes the unit off the board
    expect(unitOf(state, 1, "troopA").hex).toBe(-1);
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
    unitOf(s, 0, "scout").hex = -1;
    s.phase = "play";
    s.active = 0;
    s.players[0].hand = [{ id: 7001, type: "captain" }];
    const off = cardOptions(s, 0, { id: 1, type: "scout" });
    expect(off.find((o) => o.act !== "hold")!.enabled).toBe(false);
    const next = applyAction(s, { t: "play", side: 0, cardId: 7001, act: "reinforce", picks: ["scout"] });
    expect(unitOf(next, 0, "scout").hex).toBe(sc.spawn);
    expect(unitOf(next, 0, "scout").hex).toBe(spawnHex(next, 0));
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
    unitOf(s, 0, "troopA").pinned = true;
    const acts = cardOptions(s, 0, { id: 999, type: "troopA" }).map((o) => o.act);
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
    expect(Object.keys(CARDS)).toHaveLength(10);
  });

  it("has the new command cards and initiatives", () => {
    expect(CARDS.major.initiative).toBe(9);
    expect(CARDS.captain.initiative).toBe(8);
    expect(CARDS.adjutantA.initiative).toBe(7);
    expect(CARDS.adjutantB.initiative).toBe(7);
    expect(CARDS.scout.initiative).toBe(6);
    expect(CARDS.troopA.initiative).toBe(5);
    expect(CARDS.sniper.initiative).toBe(4);
    expect(CARDS.gunner.initiative).toBe(3);
    expect(CARDS.static.initiative).toBe(1);
    const s = newGame("crossroads", 11);
    for (const type of ["major", "captain", "adjutantA", "adjutantB"] as const) {
      expect(strength(s, 0, type)).toBe(1);
      expect(s.players[0].reserve[type]).toBe(0);
    }
  });

  it("only the Pathfinder enters unscouted hexes, and it opens them for the others", () => {
    const s = newGame("crossroads", 12);
    const sc = getScenario("crossroads");
    const rifles = unitOf(s, 0, "troopA");
    for (const h of reachable(s, rifles, 2)) expect(s.paths[0]).toContain(h);
    const pf = unitOf(s, 0, "scout");
    const dest = reachable(s, pf, 2).find((h) => !s.paths[0].includes(h) && distance(sc, pf.hex, h) === 2)!;
    expect(dest).toBeDefined();
    s.phase = "play";
    s.active = 0;
    s.players[0].hand = [{ id: 7100, type: "scout" }, { id: 7101, type: "static" }];
    const next = applyAction(s, { t: "play", side: 0, cardId: 7100, act: "move", hex: dest });
    expect(next.paths[0]).toContain(dest);
    // the route counts too: some hex between start and destination is now a path
    expect(next.paths[0].some((h) => distance(sc, h, dest) === 1 && distance(sc, h, pf.hex) === 1)).toBe(true);
    expect(next.paths[1]).not.toContain(dest);
  });

  it("the Captain guides any friendly unit 1 hex along its paths", () => {
    const s = newGame("crossroads", 13);
    s.phase = "play";
    s.active = 0;
    s.players[0].hand = [{ id: 7200, type: "captain" }, { id: 7201, type: "static" }];
    const opts = cardOptions(s, 0, s.players[0].hand[0]).filter((o) => o.act === "guide");
    expect(opts.map((o) => o.mover).sort()).toEqual(["gunner", "scout", "sniper", "troopA", "troopB"]);
    const sc = getScenario("crossroads");
    const g = opts.find((o) => o.mover === "gunner" && o.enabled)!;
    const from = unitOf(s, 0, "gunner").hex;
    const to = g.targets![0];
    expect(distance(sc, from, to)).toBe(1);
    const next = applyAction(s, { t: "play", side: 0, cardId: 7200, act: "guide", mover: "gunner", hex: to });
    expect(unitOf(next, 0, "gunner").hex).toBe(to);
  });

  it("an Adjutant pushes its squad only after a card of that squad was played", () => {
    let s = newGame("crossroads", 14);
    s.phase = "play";
    s.active = 0;
    s.players[0].hand = [{ id: 7300, type: "adjutantA" }, { id: 7301, type: "troopA" }, { id: 7302, type: "static" }];
    const before = cardOptions(s, 0, s.players[0].hand[0]).filter((o) => o.act === "push");
    expect(before.map((o) => o.sub)).toEqual(["move", "shoot", "capture"]);
    expect(before.every((o) => !o.enabled)).toBe(true);
    const mv = cardOptions(s, 0, s.players[0].hand[1]).find((o) => o.act === "move")!;
    s = applyAction(s, { t: "play", side: 0, cardId: 7301, act: "move", hex: mv.targets![0] });
    const push = cardOptions(s, 0, s.players[0].hand[0]).find((o) => o.act === "push" && o.sub === "move")!;
    expect(push.enabled).toBe(true);
    const at = unitOf(s, 0, "troopA").hex;
    const to = push.targets!.find((h) => h !== at)!;
    s = applyAction(s, { t: "play", side: 0, cardId: 7300, act: "push", sub: "move", hex: to });
    expect(unitOf(s, 0, "troopA").hex).toBe(to);
    // Adjutant B does not push squad A
    const b = cardOptions(s, 0, { id: 1, type: "adjutantB" }).filter((o) => o.act === "push");
    expect(b.every((o) => !o.enabled)).toBe(true);
  });

  it("d10 is 0-9: defence is armour + cover + distance, and a 0 always hits", () => {
    const s = newGame("crossroads", 15);
    const sc = getScenario("crossroads");
    const target = unitOf(s, 1, "troopA");
    const shooter = unitOf(s, 0, "troopA");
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
    expect(s.players[0].hand.map((c) => c.type).sort()).toEqual(["adjutantA", "captain", "scout", "troopA"]);
    expect(Math.max(...s.players[1].hand.map((c) => CARDS[c.type].initiative))).toBeLessThan(CARDS.captain.initiative);
    expect(s.players[0].deck.slice(-4).map((c) => c.type).sort()).toEqual(["gunner", "major", "sniper", "troopB"]);
  });

  it("any enemy can be shot: there is no range limit", () => {
    const s = newGame("crossroads", 16);
    const opt = cardOptions(s, 0, { id: 1, type: "troopA" }).find((o) => o.act === "shoot")!;
    expect(opt.enabled).toBe(true);
    expect(opt.units!.sort()).toEqual(["gunner", "scout", "sniper", "troopA", "troopB"]);
  });
});
