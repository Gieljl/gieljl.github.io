import { CARDS, SCENARIOS, Side, distance, getScenario, mirrorHex, neighbors } from "./data";
import { aiAction } from "./ai";
import { GameState, applyAction, cardOptions, newGame, strength, unitOf, viewFor } from "./engine";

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
      for (const n of neighbors(sc, h)) {
        expect(neighbors(sc, n)).toContain(h);
        expect(distance(sc, h, n)).toBe(1);
      }
    }
  });
  it("maps are rotationally symmetric", () => {
    for (const s of SCENARIOS) {
      for (let h = 0; h < s.cols * s.rows; h++) {
        expect(s.terrain[mirrorHex(s, h)]).toBe(s.terrain[h]);
        expect(s.objectives[mirrorHex(s, h)]).toBe(s.objectives[h]);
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
        for (const side of [0, 1] as Side[]) {
          for (const u of end.units.filter((x) => x.side === side)) {
            expect(u.hex >= 0).toBe(strength(end, side, u.id) > 0);
          }
        }
      }
    }
    expect(Object.keys(CARDS)).toHaveLength(8);
  });
});
