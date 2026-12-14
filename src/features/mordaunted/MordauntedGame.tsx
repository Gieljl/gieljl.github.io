import * as React from "react";
import "./mordaunted.css";
import {
  ActionId,
  CARDS,
  ARMOR,
  CARD_TYPES,
  KIND_NAME,
  SQUAD_COLOR_NAMES,
  SQUADS,
  actName,
  cardDef,
  lookName,
  ROUND_CAP,
  STACK_LIMIT,
  START_DECK,
  START_RESERVE,
  STATIC_TOTAL,
  totalVp,
  CardType,
  DIE,
  SCENARIOS,
  SIDES,
  Side,
  TERRAIN,
  UNIT_IDS,
  UnitId,
  distance,
  getScenario,
  other,
} from "./engine/data";
import {
  Action,
  Card,
  GameEvent,
  GameState,
  Option,
  actingUnit,
  applyAction,
  attackOdds,
  cardOptions,
  isHit,
  newGame,
  reinforceable,
  spawnHex,
  strength,
  unitsAt,
  unitOf,
} from "./engine/engine";
import { aiAction } from "./engine/ai";
import { Glyph, MordauntedLogo } from "./Glyph";
import { MapView } from "./MapView";
import { TUTORIAL, TutorialStep, cardTypeOf, newTutorialGame } from "./tutorial";

type Mode = "ai" | "hotseat";

interface Saved {
  mode: Mode;
  /** Position before the first action; with `actions` it rebuilds any earlier position. */
  start: GameState;
  actions: Action[];
  game: GameState;
  /** Tutorial progress: current step, and the number of actions when the last waiting step was done. */
  tutorial?: { step: number; mark: number };
}

const commit = (prev: Saved, action: Action): Saved => ({
  ...prev,
  game: applyAction(prev.game, action),
  actions: [...prev.actions, action],
});

const STORAGE_KEY = "mordaunted:v1";

function loadSaved(): Saved | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Saved;
    if (!saved.start || !Array.isArray(saved.actions) || !Array.isArray(saved.game?.events) || !Array.isArray(saved.game?.paths)) return null;
    return saved;
  } catch {
    return null;
  }
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

// ------------------------------------------------------------ small parts

function Modal({ title, onClose, children, wide }: { title: string; onClose?: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="md-backdrop" onClick={onClose}>
      <div className={wide ? "md-modal md-modal-wide" : "md-modal"} role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>{title}</h2>
          {onClose && (
            <button className="md-icon" onClick={onClose} aria-label="Close">
              ✕
            </button>
          )}
        </header>
        <div className="md-modal-body">{children}</div>
      </div>
    </div>
  );
}

function CardFace({ card, side, selected, tag, dim, hint, onClick }: { card: Card; side: Side; selected?: boolean; tag?: string; dim?: boolean; hint?: boolean; onClick?: () => void }) {
  const def = cardDef(card.type, side);
  return (
    <button
      className={`md-card md-role-${def.role}${selected ? " md-card-sel" : ""}${dim ? " md-card-dim" : ""}${hint ? " md-card-hint" : ""}`}
      style={{ "--side": SIDES[side].color } as React.CSSProperties}
      onClick={onClick}
      aria-pressed={selected}
      aria-label={`${def.name}, initiative ${def.initiative}`}
    >
      <span className="md-init">{def.initiative}</span>
      <span className="md-card-glyph">
        <Glyph type={card.type} side={side} size={30} />
      </span>
      <span className="md-card-name">{def.name}</span>
      <span className="md-card-acts">{def.actions.map((a) => a.name).join(" · ") || "No action"}</span>
      {tag && <span className="md-card-tag">{tag}</span>}
    </button>
  );
}

function CardInfo({ type, side }: { type: CardType; side: Side }) {
  const def = cardDef(type, side);
  return (
    <div className="md-info">
      <p className="md-muted">
        Initiative {def.initiative}
        {def.role === "unit" ? ` · armour ${ARMOR[type as UnitId]}` : ""} · {def.blurb}
      </p>
      <ul>
        {def.actions.map((a) => (
          <li key={a.id}>
            <b>{a.name}:</b> {a.text}
          </li>
        ))}
        {!def.actions.length && <li>No actions. Bid it for initiative or discard it.</li>}
      </ul>
    </div>
  );
}

function Forces({ game, viewer, onInfo }: { game: GameState; viewer: Side; onInfo: (t: CardType, side: Side) => void }) {
  const sc = getScenario(game.scenarioId);
  return (
    <div className="md-forces">
      {[viewer, other(viewer)].map((side) => {
        const p = game.players[side];
        const mine = side === viewer;
        return (
          <section key={side}>
            <h3 style={{ color: SIDES[side].light }}>
              {SIDES[side].name} {mine ? "(you)" : "(enemy)"}
            </h3>
            <p className="md-muted">
              Controls {p.vp} of {totalVp(sc)} VP (goal {sc.target})
              {mine ? ` · deck ${p.deck.length} · discard ${p.discard.length} · played ${p.played.length}` : ` · ${p.hand.length} in hand`}
            </p>
            <table>
              <thead>
                <tr>
                  <th>Card</th>
                  <th title="Cards in deck, hand and discard">In play</th>
                  <th title="Reinforcements still available; for Dread, the supply">Reserve</th>
                  <th>Lost</th>
                </tr>
              </thead>
              <tbody>
                {CARD_TYPES.map((type) => {
                  const inPlay = strength(game, side, type);
                  const off = CARDS[type].role === "unit" && unitOf(game, side, type as UnitId).hex < 0;
                  return (
                    <tr key={type} className={off ? "md-off" : undefined} onClick={() => onInfo(type, side)}>
                      <td>
                        <span className="md-chip" style={{ background: SIDES[side].color }}>
                          <Glyph type={type} side={side} size={18} />
                        </span>
                        {cardDef(type, side).name}
                      </td>
                      <td>
                        {inPlay}
                        {off && <span className="md-off-tag" title="Off the board: reinforce to return at the camp">off</span>}
                      </td>
                      <td className={p.reserve[type] > 0 ? "md-reserve" : undefined}>
                        {p.reserve[type]}
                      </td>
                      <td>{p.lost[type]}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        );
      })}
      <section>
        <h3>Battle log</h3>
        <LogList game={game} />
      </section>
    </div>
  );
}

/** The initiative token: its holder goes first and wins tied bids. */
function InitToken() {
  return (
    <span className="md-init-token" title="Initiative token: goes first and wins tied bids" aria-label="has the initiative token">
      ⚑
    </span>
  );
}

function LogList({ game }: { game: GameState }) {
  return (
    <ol className="md-log">
      {game.log
        .slice(-60)
        .reverse()
        .map((entry, i) => (
          <li key={game.log.length - i} style={entry.side === null ? undefined : { borderColor: SIDES[entry.side].color }}>
            <span className="md-muted">R{entry.round}</span> {entry.text}
          </li>
        ))}
    </ol>
  );
}

/** One attack: the d10s tumble for a moment, then show their result. */
function AttackRow({ ev }: { ev: Extract<GameEvent, { kind: "attack" }> }) {
  const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const [rolling, setRolling] = React.useState(!reduce);
  const [faces, setFaces] = React.useState(() => ev.rolls.map(() => Math.floor(Math.random() * DIE)));
  React.useEffect(() => {
    if (!rolling) return;
    const spin = window.setInterval(() => setFaces(ev.rolls.map(() => Math.floor(Math.random() * DIE))), 80);
    const stop = window.setTimeout(() => setRolling(false), 900);
    return () => {
      window.clearInterval(spin);
      window.clearTimeout(stop);
    };
  }, [rolling, ev.rolls]);
  const label = { miss: "Miss", hit: "Hit: card removed", eliminated: "Hit: unit off the board", pinned: "Pinned" }[ev.result];
  return (
    <>
      <span>
        <b style={{ color: SIDES[ev.side].light }}>{SIDES[ev.side].name} {cardDef(ev.unit, ev.side).name}</b>: {actName(ev.unit, ev.suppress ? "suppress" : "shoot", ev.side)} at {cardDef(ev.target, other(ev.side)).name}
      </span>
      <span className="md-dice" aria-label={rolling ? "Rolling" : `Rolled ${ev.rolls.join(", ")}`}>
        {(rolling ? faces : ev.rolls).map((r, i) => (
          <i key={i} className={rolling ? "md-die md-die-rolling" : isHit(r, ev.need) ? "md-die md-die-hit" : "md-die"}>{r}</i>
        ))}
        <span className="md-muted">need {ev.need}+ or 0</span>
      </span>
      <b className={rolling ? "md-muted" : ev.result === "miss" ? "md-miss" : "md-hit"}>{rolling ? "Rolling…" : label}</b>
    </>
  );
}

function ReinforceDialog({ game, side, title, max, pool, onConfirm, onClose }: { game: GameState; side: Side; title: string; max: number; pool?: CardType[]; onConfirm: (picks: CardType[]) => void; onClose: () => void }) {
  const [picks, setPicks] = React.useState<CardType[]>([]);
  const p = game.players[side];
  const types = reinforceable(game, side, pool);
  const count = (t: CardType) => picks.filter((x) => x === t).length;
  const isOff = (t: CardType) => CARDS[t].role === "unit" && unitOf(game, side, t as UnitId).hex < 0;
  // Units returning to the board all land on the camp, which has limited room.
  const room = STACK_LIMIT - unitsAt(game, spawnHex(game, side)).length;
  const returning = new Set(picks.filter(isOff)).size;
  const blocked = (t: CardType) => isOff(t) && count(t) === 0 && returning >= room;
  return (
    <Modal title={`${title}: pick up to ${max}`} onClose={onClose} wide>
      <p className="md-muted">
        Picked cards go to your discard pile and join your deck at the next reshuffle. More cards of a unit means it acts more often and survives more hits. A unit that is off the board returns at your camp (the tent mark).
      </p>
      <div className="md-pick-list">
        {types.map((type) => {
          const def = cardDef(type, side);
          const n = count(type);
          return (
            <div key={type} className={n ? "md-pick md-pick-on" : "md-pick"}>
              <span className="md-chip md-chip-lg" style={{ background: SIDES[side].color }}>
                <Glyph type={type} side={side} size={26} />
              </span>
              <div className="md-pick-text">
                <b>
                  {def.name} <span className="md-muted">· initiative {def.initiative}</span>
                </b>
                <span>{def.actions.map((a) => a.name).join(" · ")}</span>
                <span className="md-muted">
                  In play {strength(game, side, type)} · reserve {p.reserve[type] - n}
                </span>
                {CARDS[type].role === "unit" && unitOf(game, side, type as UnitId).hex < 0 && (
                  <span className="md-return">
                    {blocked(type) ? "Off the board: no room left at your camp this time" : "Off the board: returns at your camp"}
                  </span>
                )}
              </div>
              <div className="md-stepper">
                <button onClick={() => setPicks((ps) => { const i = ps.indexOf(type); return ps.filter((_, j) => j !== i); })} disabled={!n} aria-label={`Remove ${def.name}`}>
                  −
                </button>
                <b>{n}</b>
                <button onClick={() => setPicks((ps) => [...ps, type])} disabled={picks.length >= max || n >= p.reserve[type] || blocked(type)} aria-label={`Add ${def.name}`}>
                  +
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <div className="md-row">
        <button className="md-btn" onClick={onClose}>
          Back
        </button>
        <button className="md-btn md-primary" disabled={!picks.length} onClick={() => onConfirm(picks)}>
          Add {picks.length} card{picks.length === 1 ? "" : "s"}
        </button>
      </div>
    </Modal>
  );
}

/** "4 of the 6 victory points" for a map. */
const goalText = (id: string) => {
  const sc = getScenario(id);
  return `${sc.target} of the ${totalVp(sc)} victory points`;
};

/** A name for both factions at once: "Spearmen | Orc Warband", or one name when they agree. */
const both = (a: string, b: string) => (a === b ? a : `${a} | ${b}`);
/** Both factions' names for one action of a card type. */
const bothAct = (type: CardType, act: ActionId) => both(actName(type, act, 0), actName(type, act, 1));
/** Cards of a type per side at the start: in the deck plus the reserve. */
const cardsOf = (type: CardType) => (START_DECK[type] ?? 0) + (START_RESERVE[type] ?? 0);

function Rules() {
  const look = (l: Parameters<typeof lookName>[0]) => both(lookName(l, 0), lookName(l, 1));
  return (
    <div className="md-rules">
      <p>
        The {SIDES[0].full} and the {SIDES[1].full} fight over the objectives of a small vale. Both sides play by exactly the same rules; only their names and looks differ. Your deck of cards is both your orders and the strength of your host.
      </p>
      <h3>Each round</h3>
      <ol>
        <li><b>Bid.</b> Both players draw 4 cards and secretly bid one. The higher initiative number goes first and takes the initiative token ⚑. On a tie, the player holding the token keeps it and goes first. Bid cards are discarded. In round 1 the token goes to a random player.</li>
        <li><b>Orders.</b> The leader plays all remaining cards one at a time, choosing one action per card (or discarding it). Then the other player does the same.</li>
        <li><b>Check.</b> Your victory points are the ★ values of the objectives you control right now. If you control the goal (or more) at the end of a round, you win. After round {ROUND_CAP} the side controlling the most wins.</li>
      </ol>
      <h3>Cards and units</h3>
      <p>Your host has three companies, A, B and C, each with {KIND_NAME.rifles.toLowerCase()}, {KIND_NAME.pathfinder.toLowerCase()} and {KIND_NAME.heavy.toLowerCase()}, plus one {KIND_NAME.marksman.toLowerCase()}. A unit card orders the matching token on the map. Only infantry can capture objectives. Names are given as Alliance | Shadow.</p>
      <ul>
        <li><b>{KIND_NAME.rifles}: {look("rifles")}</b> (initiative {CARDS.riflesA.initiative}, {cardsOf("riflesA")} cards per company): {bothAct("riflesA", "move")} 1 hex, {bothAct("riflesA", "shoot")} with 2 dice, or {bothAct("riflesA", "capture")} to capture the objective it stands on.</li>
        <li><b>{KIND_NAME.pathfinder}: {look("pathfinder")}</b> (initiative {CARDS.pathA.initiative}, {cardsOf("pathA")} cards per company): {bothAct("pathA", "move")} up to 2 hexes and open paths, {bothAct("pathA", "shoot")} with 1 die, {bothAct("pathA", "fix")} (remove 1 Dread in your hand from the game and draw 1 card) or {bothAct("pathA", "conceal")} (put 1 Dread from the enemy's supply on the enemy's discard pile).</li>
        <li><b>{KIND_NAME.heavy}: {look("heavy")}</b> (initiative {CARDS.heavyA.initiative}, {cardsOf("heavyA")} cards per company): {bothAct("heavyA", "move")} 1 hex, {bothAct("heavyA", "shoot")} with 2 dice, or {bothAct("heavyA", "suppress")} with 4 dice (a hit pins).</li>
        <li><b>{KIND_NAME.marksman}: {look("marksman")}</b> (initiative {CARDS.marksman.initiative}, {cardsOf("marksman")} cards): {bothAct("marksman", "move")} 1 hex, also without a path, or {bothAct("marksman", "shoot")} with 3 dice.</li>
      </ul>
      <p>Command cards have no token:</p>
      <ul>
        <li><b>{look("major")}</b> (initiative {CARDS.major.initiative}, 1 card): {bothAct("major", "reinforce")}: add 3 cards of your choice from your reserve, or {bothAct("major", "rally")}: draw 2 cards now and play them this turn.</li>
        <li><b>{look("captain")}</b> (initiative {CARDS.captain.initiative}, 1 card): {bothAct("captain", "reinforce")}: add 1 card of your choice, or {bothAct("captain", "guide")}: move any one of your units (not pinned) 1 hex.</li>
        <li><b>{look("adjutant")} A, B, C</b> (initiative {CARDS.adjutantA.initiative}, 1 per company): {bothAct("adjutantA", "reinforce")}: add 2 cards of its own company, or {bothAct("adjutantA", "push")}: take 1 card of its company that you played this round (not your bid) back into your hand, to play it again.</li>
      </ul>
      <p>
        Your starting deck holds the command cards, 1 infantry and 1 scouts card for companies A and B, and {START_DECK.static} Dread. All other unit cards wait in your reserve, ready to be called in. Only the infantry and scouts of companies A and B start on the map, each company together on one hex; company C, the archers and the hero join at your camp (the tent mark) when you reinforce them ({look("adjutant")} C brings in company C). Tokens show their side's colour and shape: round for the {SIDES[0].name}, square for the {SIDES[1].name}. The coloured ring and letter show the company: {SQUADS.map((q) => `${q} ${SQUAD_COLOR_NAMES[q]}`).join(", ")}.
      </p>
      <h3>Control</h3>
      <p>Capturing an objective raises your banner on it: you control it and its ★ value counts as your victory points. The banner stays when your units leave. The enemy can take control by capturing the hex with its own infantry, even while your units stand on it: the banner changes colour and you lose those points. Units may end a move on a hex with enemy units, but not move through it.</p>
      <p>Goals: {SCENARIOS.map((sc) => `on ${sc.name} control ${goalText(sc.id)}`).join("; ")}.</p>
      <h3>Paths</h3>
      <p>Scouts ({look("pathfinder")}) move freely. Infantry and archers may only enter hexes on your paths, marked in your colour with footprints for the {SIDES[0].name} and a paw for the {SIDES[1].name}. The hero ({look("marksman")}) does not need a path either, but does not make one. You start with paths on your start hexes, your camp and every hex next to them; every hex your scouts enter (their route included) joins them for good.</p>
      <h3>Attacks</h3>
      <p>Roll the listed number of ten-sided dice (d10, numbered 0 to 9). A die hits when it rolls the target's defence or higher, and a 0 always hits, whatever the defence. Defence is the unit's armour (5, or 6 for scouts and heroes), plus the cover of its hex, plus the distance: count the hexes up to and including the defender's hex, not the attacker's own hex (adjacent is +1, two hexes away +2). Any enemy unit can be attacked: there is no range limit. A hit removes one of that unit's cards for good: from the hand if there is one, otherwise from the discard pile, otherwise from the deck. Cards played this round are safe: they only reach the discard pile at the end of the round. If no card can be taken, the unit leaves the board. The dots under a token show how many cards it has.</p>
      <h3>Camp</h3>
      <p>Each side has a camp (the tent mark) at its edge of the map. When you reinforce a unit that is off the board, it returns there (as long as no enemy stands on it). You lose when you have no units on the board and none can return.</p>
      <h3>Pinned and Dread</h3>
      <p>A pinned unit must spend its next card to regroup. Each side has {STATIC_TOTAL} Dread cards: {START_DECK.static} in the starting deck and {START_RESERVE.static} in the supply. Dread has no unit and no actions: it clogs your deck when enemy scouts sow it ({bothAct("pathA", "conceal")}). You can only bid it (initiative 1) or discard it, or remove it from your hand with your scouts' {bothAct("pathA", "fix")}: it then leaves the game for good.</p>
      <h3>Terrain</h3>
      <ul>
        {Object.values(TERRAIN).map((t) => (
          <li key={t.name}><b>{t.name}:</b> {t.note}</li>
        ))}
      </ul>
      <p className="md-muted">{TERRAIN.water.name} (marked ⦸) cannot be entered; cross it at a bridge. Up to three units of each side can share a hex, enemies included. A hex with enemy units stops your move there; it never blocks an attack.</p>
      <h3>Replay</h3>
      <p>Tap ⟲ Replay on the map to step back through every action of the battle, then return to the live game.</p>
    </div>
  );
}

/** The tutorial coach: one step of explanation at a time. */
function Coach({ step, index, compact, onNext, onSkip, onEnd }: { step: TutorialStep; index: number; compact?: boolean; onNext: () => void; onSkip: () => void; onEnd: () => void }) {
  const waits = !!(step.expect || step.when);
  const last = index === TUTORIAL.length - 1;
  return (
    <section className={compact ? "md-coach md-coach-compact" : "md-coach"} aria-live="polite" aria-label="Tutorial">
      <header>
        <span className="md-muted">
          Tutorial · step {index + 1} of {TUTORIAL.length}
        </span>
        <button className="md-link" onClick={onEnd}>
          End tutorial
        </button>
      </header>
      <h3>{step.title}</h3>
      <p>{step.text}</p>
      <div className="md-row">
        {waits ? (
          <>
            <em className="md-muted">{step.expect ? "Do this to continue." : "Wait for it…"}</em>
            <button className="md-btn" onClick={onSkip}>
              Skip step
            </button>
          </>
        ) : (
          <button className="md-btn md-primary" onClick={last ? onEnd : onNext}>
            {last ? "Finish tutorial" : "Next"}
          </button>
        )}
      </div>
    </section>
  );
}

function Setup({ onStart, onTutorial, onExit, canResume, onResume }: { onStart: (scenario: string, mode: Mode) => void; onTutorial: () => void; onExit: () => void; canResume: boolean; onResume: () => void }) {
  const [scenario, setScenario] = React.useState(SCENARIOS[0].id);
  const [mode, setMode] = React.useState<Mode>("ai");
  return (
    <div className="md-setup">
      <div className="md-setup-card">
        <h1>
          <MordauntedLogo size={44} /> Mordaunted
        </h1>
        <p className="md-tagline">Elves and Men against the armies of the Shadow</p>
        <p className="md-muted">A deck-building battle for two. Bid for initiative, give your orders, hold the objectives.</p>
        {canResume && (
          <button className="md-btn md-primary md-block" onClick={onResume}>
            Continue saved battle
          </button>
        )}
        <h3>Battlefield</h3>
        <div className="md-choices">
          {SCENARIOS.map((s) => (
            <button key={s.id} className={s.id === scenario ? "md-choice md-choice-on" : "md-choice"} onClick={() => setScenario(s.id)} aria-pressed={s.id === scenario}>
              <b>{s.name}</b>
              <span>{s.blurb}</span>
              <span className="md-muted">Control {s.target} of {totalVp(s)} VP at the end of a round</span>
            </button>
          ))}
        </div>
        <h3>Opponent</h3>
        <div className="md-choices">
          <button className={mode === "ai" ? "md-choice md-choice-on" : "md-choice"} onClick={() => setMode("ai")} aria-pressed={mode === "ai"}>
            <b>Computer</b>
            <span>You command the {SIDES[0].full} against the {SIDES[1].full}, played by the computer.</span>
          </button>
          <button className={mode === "hotseat" ? "md-choice md-choice-on" : "md-choice"} onClick={() => setMode("hotseat")} aria-pressed={mode === "hotseat"}>
            <b>Pass and play</b>
            <span>Two players share this device: one leads the {SIDES[0].name}, the other the {SIDES[1].name}.</span>
          </button>
          <button className="md-choice" disabled>
            <b>Online (coming soon)</b>
            <span>Turn-based with 1 to 3 days per turn and notifications.</span>
          </button>
        </div>
        <button className="md-btn md-primary md-block" onClick={() => onStart(scenario, mode)}>
          {canResume ? "Start new battle" : "Start battle"}
        </button>
        <button className="md-btn md-block md-tut-start" onClick={onTutorial}>
          New to Mordaunted? Play the tutorial
        </button>
        <button className="md-btn md-block" onClick={onExit}>
          ← Back to yasat.nl
        </button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------ main screen

export function MordauntedGame({ onExit }: { onExit: () => void }) {
  const [saved, setSaved] = React.useState<Saved | null>(loadSaved);
  const [inSetup, setInSetup] = React.useState(true);
  const [sel, setSel] = React.useState<number | null>(null);
  const [pending, setPending] = React.useState<Option | null>(null);
  const [chosenHex, setChosenHex] = React.useState<number | null>(null);
  const [reinforce, setReinforce] = React.useState<Option | null>(null);
  const [inspect, setInspect] = React.useState<number | null>(null);
  const [drawer, setDrawer] = React.useState(false);
  const [menu, setMenu] = React.useState(false);
  const [dialog, setDialog] = React.useState<null | "rules" | "new">(null);
  const [info, setInfo] = React.useState<{ type: CardType; side: Side } | null>(null);
  const [handover, setHandover] = React.useState<Side>(0);
  const [overSeen, setOverSeen] = React.useState(false);
  const [chosenTarget, setChosenTarget] = React.useState<UnitId | null>(null);
  const [logOpen, setLogOpen] = React.useState(false);
  /** Index into the replay steps, or null when playing live. */
  const [replay, setReplay] = React.useState<number | null>(null);

  React.useEffect(() => {
    try {
      if (saved) localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      /* storage full or unavailable: play on without saving */
    }
  }, [saved]);

  const clearChoice = () => {
    setPending(null);
    setChosenHex(null);
    setChosenTarget(null);
    setReinforce(null);
  };

  const dispatch = (action: Action) => {
    setSaved((prev) => {
      if (!prev) return prev;
      try {
        return commit(prev, action);
      } catch {
        return prev;
      }
    });
    setSel(null);
    clearChoice();
    setInspect(null);
  };

  const game = saved?.game ?? null;
  const mode = saved?.mode ?? "ai";

  // Computer opponent: bids at once (hidden), then plays one order at a time
  // with a pause so the player can follow what happens.
  React.useEffect(() => {
    if (!game || mode !== "ai" || inSetup || replay !== null || game.phase === "over") return;
    const step = () =>
      setSaved((prev) => {
        if (!prev) return prev;
        const action = aiAction(prev.game, 1);
        return action ? commit(prev, action) : prev;
      });
    if (game.phase === "bid" && !game.bidReady[1]) {
      step();
      return;
    }
    if (game.phase === "play" && game.active === 1) {
      const timer = window.setTimeout(step, 1500);
      return () => window.clearTimeout(timer);
    }
  }, [game, mode, inSetup, replay]);

  // Replay: the engine is deterministic, so every earlier position can be
  // rebuilt from the start state and the list of actions.
  const replaySteps = React.useMemo(() => {
    if (replay === null || !saved) return [];
    const steps: GameState[] = [];
    let s = saved.start;
    for (const action of saved.actions) {
      s = applyAction(s, action);
      if (s.events.length) steps.push(s);
    }
    return steps;
  }, [replay, saved]);

  // Tutorial: move on once the player did what the step asks, or the game got there.
  React.useEffect(() => {
    const tut = saved?.tutorial;
    if (!saved || !tut || inSetup) return;
    const step = TUTORIAL[tut.step];
    if (!step || !(step.expect || step.when)) return;
    const fresh = saved.actions.slice(tut.mark);
    const did = !!step.expect && fresh.some((a) => step.expect!(a, cardTypeOf(saved.game, a.side, a.cardId)));
    if (did || step.when?.(saved.game)) {
      setSaved((prev) => (prev?.tutorial ? { ...prev, tutorial: { step: prev.tutorial.step + 1, mark: prev.actions.length } } : prev));
    }
  }, [saved, inSetup]);

  if (!game || !saved || inSetup) {
    return (
      <div className="md-root">
        <Setup
          canResume={!!game && game.phase !== "over"}
          onResume={() => setInSetup(false)}
          onExit={onExit}
          onTutorial={() => {
            const start = newTutorialGame();
            setSaved({ mode: "ai", start, actions: [], game: start, tutorial: { step: 0, mark: 0 } });
            setReplay(null);
            setOverSeen(false);
            setSel(null);
            clearChoice();
            setInSetup(false);
          }}
          onStart={(scenario, m) => {
            const start = newGame(scenario, (Math.random() * 2 ** 31) | 0);
            setSaved({ mode: m, start, actions: [], game: start });
            setReplay(null);
            setHandover(0);
            setOverSeen(false);
            setSel(null);
            clearChoice();
            setInSetup(false);
          }}
        />
      </div>
    );
  }

  const live = saved.game;
  const inReplay = replay !== null && replaySteps.length > 0;
  const replayIndex = inReplay ? Math.min(replay!, replaySteps.length - 1) : 0;
  const shown = inReplay ? replaySteps[replayIndex] : live;
  const sc = getScenario(game.scenarioId);
  const viewer: Side =
    mode === "ai" ? 0 : game.phase === "bid" ? (game.bidReady[0] ? 1 : 0) : game.phase === "play" ? game.active : handover;
  const needHandover = mode === "hotseat" && game.phase !== "over" && handover !== viewer;
  const me = game.players[viewer];
  const foe = other(viewer);
  const myTurn = game.phase === "bid" ? !game.bidReady[viewer] : game.phase === "play" && game.active === viewer;
  const hand = me.hand;
  const selCard = hand.find((c) => c.id === sel) ?? null;
  const selDef = selCard ? cardDef(selCard.type, viewer) : null;
  const selUnit = selCard && selDef!.role === "unit" ? unitOf(game, viewer, selCard.type as UnitId) : null;
  // Tutorial: the step may ask for one card and certain actions only.
  const tutIndex = saved.tutorial?.step ?? TUTORIAL.length;
  const tutStep = !inReplay && game.phase !== "over" ? TUTORIAL[tutIndex] : undefined;
  const lockCard = tutStep?.card && hand.some((c) => c.type === tutStep.card) ? tutStep.card : null;
  const glow = (part: TutorialStep["focus"]) => (tutStep?.focus === part ? " md-tut-glow" : "");
  const setTutorial = (step: number, keepMark = true) =>
    setSaved((prev) => (prev?.tutorial ? { ...prev, tutorial: { step, mark: keepMark ? prev.tutorial.mark : prev.actions.length } } : prev));
  const options = (selCard ? cardOptions(game, viewer, selCard) : []).map((o) =>
    tutStep?.acts && selCard?.type === lockCard && o.enabled && !tutStep.acts.includes(o.act)
      ? { ...o, enabled: false, reason: "Tutorial: try the action the coach suggests first." }
      : o,
  );
  const pendingAct = pending ? pending.act : null;
  const isAttack = pendingAct === "shoot" || pendingAct === "suppress";
  /** The unit the pending action moves or fires with (a guided unit or the card's own unit). */
  const actor = selCard && pending ? actingUnit(game, viewer, selCard, pending) : selUnit;

  const pickOption = (o: Option) => {
    if (!selCard || !o.enabled) return;
    if (o.needs === "hex") {
      setPending(o);
      setChosenHex(null);
      setInspect(null);
    } else if (o.needs === "picks") setReinforce(o);
    else dispatch({ t: "play", side: viewer, cardId: selCard.id, act: o.act, back: o.back, mover: o.mover });
  };

  const targetsAt = (hex: number) =>
    pending?.units ? unitsAt(game, hex).filter((u) => u.side === foe && pending.units!.includes(u.id)) : [];

  const onHexTap = (hex: number) => {
    if (inReplay) {
      setInspect(hex === inspect ? null : hex);
      return;
    }
    if (pending?.targets?.includes(hex)) {
      setChosenHex(hex);
      setChosenTarget(targetsAt(hex)[0]?.id ?? null);
      return;
    }
    if (pending) return;
    setInspect(hex === inspect ? null : hex);
  };

  const confirmHex = () => {
    if (!selCard || !pending || chosenHex === null) return;
    const base = { t: "play" as const, side: viewer, cardId: selCard.id, act: pending.act, mover: pending.mover };
    if (pending.units) {
      if (chosenTarget) dispatch({ ...base, target: chosenTarget });
    } else {
      dispatch({ ...base, hex: chosenHex });
    }
  };

  // ---- prompt: one clear instruction per moment
  let prompt: string;
  if (inReplay) prompt = `Replay: step ${replayIndex + 1} of ${replaySteps.length} · round ${shown.round}`;
  else if (game.phase === "over") prompt = `${SIDES[game.winner!].name} wins the battle.`;
  else if (game.phase === "bid") prompt = myTurn ? "Pick one card to bid for initiative" : "Waiting for the enemy bid…";
  else if (!myTurn) prompt = `${SIDES[game.active].name} is giving orders…`;
  else if (pending && chosenHex === null) prompt = `${pending.spec.name}: tap a highlighted hex`;
  else if (pending) prompt = `${pending.spec.name}: confirm or pick another hex`;
  else if (selCard) prompt = `Choose an action for ${selDef!.name}`;
  else prompt = `Your orders: play a card (${hand.length} left)`;
  const step = game.phase === "bid" ? 0 : game.phase === "play" ? 1 : 2;

  // ---- event banner: one row per thing that just happened
  const rows = shown.events
    .map((ev) => {
      let row: React.ReactNode = null;
      if (ev.kind === "attack") {
        row = <AttackRow ev={ev} />;
      } else if (ev.kind === "bid") {
        row = (
          <>
            <span>
              Initiative
              {([0, 1] as Side[]).map((s) => (
                <b key={s} style={{ color: SIDES[s].light }}> {SIDES[s].name} {ev.types[s] ? CARDS[ev.types[s]!].initiative : 0}</b>
              ))}
            </span>
            <b>
              {ev.winner === viewer && !inReplay ? "You go first" : `${SIDES[ev.winner].name} goes first`}
              {ev.tie ? " (tie: the initiative token decides)" : ev.changed ? " and takes the initiative token" : ""}
            </b>
          </>
        );
      } else if (ev.kind === "score") {
        row = (
          <>
            End of round, control: <b style={{ color: SIDES[0].light }}>{SIDES[0].name} {ev.held[0]} VP</b> · <b style={{ color: SIDES[1].light }}>{SIDES[1].name} {ev.held[1]} VP</b>
          </>
        );
      } else if (ev.kind === "move") {
        if (ev.side !== viewer || inReplay) row = `${SIDES[ev.side].name} ${cardDef(ev.unit, ev.side).name} moves.`;
      } else if (ev.kind === "capture") {
        row = `${SIDES[ev.side].name} ${cardDef(ev.unit, ev.side).name} raises the banner on ★${sc.objectives[ev.to]}.`;
      } else {
        row = ev.text;
      }
      return row ? <div key={ev.n}>{row}</div> : null;
    })
    .filter(Boolean);
  const bannerKey = shown.events[0]?.n ?? 0;

  // ---- inspect box
  let inspectBox: React.ReactNode = null;
  if (inspect !== null) {
    const terrain = TERRAIN[sc.terrain[inspect]!];
    const here = unitsAt(shown, inspect);
    const value = sc.objectives[inspect];
    const owner = shown.flags[inspect];
    inspectBox = (
      <div className="md-inspect">
        <button className="md-icon" onClick={() => setInspect(null)} aria-label="Close">✕</button>
        <b>{terrain.name}</b> <span className="md-muted">{terrain.note}</span>
        {value !== undefined && (
          <div>★ Objective worth {value} VP · {owner === undefined ? "unclaimed" : `${SIDES[owner].name} banner: controlled by the ${SIDES[owner].name}`}</div>
        )}
        {here.map((unit) => (
          <div key={unit.side + unit.id}>
            <b style={{ color: SIDES[unit.side].light }}>{SIDES[unit.side].name} {cardDef(unit.id, unit.side).name}</b> · armour {ARMOR[unit.id]} · {strength(shown, unit.side, unit.id)} card(s) left{unit.pinned ? " · pinned" : ""}
            <div className="md-muted">{cardDef(unit.id, unit.side).actions.map((a) => a.name).join(" · ")}</div>
          </div>
        ))}
      </div>
    );
  }

  // ---- action panel for the selected card
  let panel: React.ReactNode = null;
  if (selCard && selDef) {
    let body: React.ReactNode;
    if (pending) {
      let detail: React.ReactNode = "Tap a highlighted hex on the map.";
      if (chosenHex !== null && isAttack && actor) {
        const choices = targetsAt(chosenHex);
        const target = choices.find((u) => u.id === chosenTarget) ?? choices[0];
        const o = attackOdds(game, actor, target, pendingAct as "shoot" | "suppress");
        detail = (
          <>
            Target <b>{cardDef(target.id, foe).name}</b>: {o.dice} d10, need <b>{o.need}+</b> or a 0 · <b>{pct(o.chance)}</b> to {pendingAct === "suppress" ? "pin" : "hit"}
            <span className="md-muted">
              {" "}
              (armour {o.armor} + cover {o.cover} + distance {o.dist}
)
            </span>
            {choices.length > 1 && (
              <span className="md-unit-pick">
                {choices.map((u) => (
                  <button key={u.id} aria-pressed={u.id === target.id} onClick={() => setChosenTarget(u.id)}>
                    {cardDef(u.id, foe).name} · {pct(attackOdds(game, actor, u, pendingAct as "shoot" | "suppress").chance)}
                  </button>
                ))}
              </span>
            )}
          </>
        );
      } else if (chosenHex !== null && actor) {
        const t = TERRAIN[sc.terrain[chosenHex]!];
        detail = (
          <>
            Move {actor.id !== selUnit?.id ? `${cardDef(actor.id, viewer).name} ` : ""}{distance(sc, actor.hex, chosenHex)} hex to <b>{t.name}</b> <span className="md-muted">({t.note})</span>
          </>
        );
      }
      body = (
        <div className="md-confirm">
          <p>
            <b>{pending.spec.name}.</b> {detail}
          </p>
          <div className="md-row">
            <button className="md-btn" onClick={clearChoice}>Back</button>
            <button className="md-btn md-primary" disabled={chosenHex === null} onClick={confirmHex}>
              Confirm {pending.spec.name.toLowerCase()}
            </button>
          </div>
        </div>
      );
    } else if (game.phase === "bid") {
      body = (
        <>
          {myTurn && (
            <button className="md-btn md-primary md-block" onClick={() => dispatch({ t: "bid", side: viewer, cardId: selCard.id })}>
              Bid this card | initiative {selDef.initiative}
            </button>
          )}
          <p className="md-muted">
            A bid card is discarded without using its actions. The cards you keep are your orders this round. On a tie,{" "}
            {game.initiative === viewer ? "you keep" : `${SIDES[game.initiative].name} keeps`} the initiative token <InitToken /> and goes first.
          </p>
          <CardInfo type={selCard.type} side={viewer} />
        </>
      );
    } else if (!myTurn) {
      body = (
        <>
          <p className="md-muted">You can play this card when it is your turn.</p>
          <CardInfo type={selCard.type} side={viewer} />
        </>
      );
    } else {
      body = (
        <div className="md-opts">
          {options.map((o) => (
            <button key={o.key} className={o.act === "hold" ? "md-opt md-opt-hold" : "md-opt"} disabled={!o.enabled} onClick={() => pickOption(o)}>
              <b>{o.spec.name}</b>
              <span>{o.spec.text}</span>
              {!o.enabled && <em>{o.reason}</em>}
            </button>
          ))}
        </div>
      );
    }
    panel = (
      <div className={pending ? "md-panel md-panel-slim" : "md-panel"}>
        <header>
          <span className="md-chip md-chip-lg" style={{ background: SIDES[viewer].color }}>
            <Glyph type={selCard.type} side={viewer} size={24} />
          </span>
          <div>
            <b>{selDef.name}</b>
            <span className="md-muted"> · initiative {selDef.initiative}{selUnit ? ` · ${strength(game, viewer, selCard.type)} cards` : ""}{selUnit?.pinned ? " · pinned" : ""}</span>
          </div>
          <button className="md-icon" onClick={() => { setSel(null); clearChoice(); }} aria-label="Deselect card">✕</button>
        </header>
        {body}
      </div>
    );
  }

  const bidCard = game.phase === "bid" ? game.bids[viewer] : null;

  return (
    <div className="md-root md-game">
      <header className="md-top">
        <button className="md-icon md-menu-btn" onClick={() => setMenu((m) => !m)} aria-label="Menu" aria-expanded={menu}>☰</button>
        <div className={`md-score${glow("score")}`} aria-label="Victory points">
          <b style={{ color: SIDES[0].light }}>
            {shown.initiative === 0 && <InitToken />}● {SIDES[0].name} {shown.players[0].vp}
          </b>
          <span className="md-muted" title={`Round ${shown.round} of at most ${ROUND_CAP}. Control ${sc.target} victory points at the end of a round to win.`}>R{shown.round} · goal {sc.target}/{totalVp(sc)}</span>
          <b style={{ color: SIDES[1].light }}>
            {shown.players[1].vp} {SIDES[1].name} ■{shown.initiative === 1 && <InitToken />}
          </b>
        </div>
        <button className={`md-btn md-forces-btn${glow("tools")}`} onClick={() => setDrawer(true)}>Forces</button>
        {menu && (
          <div className="md-menu" onClick={() => setMenu(false)}>
            <button onClick={onExit}>← Back to yasat.nl</button>
            <button onClick={() => setDialog("rules")}>How to play</button>
            <button onClick={() => setDrawer(true)}>Forces, reserve and log</button>
            <button onClick={() => setDialog("new")}>New battle</button>
          </div>
        )}
      </header>

      <div className={`md-prompt${myTurn ? " md-prompt-me" : ""}`} style={{ "--side": SIDES[viewer].color } as React.CSSProperties}>
        <ol className="md-steps" aria-hidden="true">
          {["Bid", "Orders", "Check"].map((label, i) => (
            <li key={label} className={i === step ? "md-step-on" : undefined}>{i + 1} {label}</li>
          ))}
        </ol>
        <p aria-live="polite">{prompt}</p>
      </div>

      <main className={`md-main${glow("map")}`}>
        <MapView
          state={shown}
          scenario={sc}
          targets={inReplay ? [] : pending?.targets ?? []}
          targetKind={pending && !inReplay ? (isAttack ? "attack" : "move") : null}
          chosenHex={inReplay ? null : chosenHex}
          focusHex={!inReplay && actor && actor.hex >= 0 ? actor.hex : null}
          inspectHex={inspect}
          onHexTap={onHexTap}
        />
        {rows.length > 0 && (
          <div key={bannerKey} className="md-banner" role="status">
            {rows}
          </div>
        )}
        {inspectBox}
        <div className={`md-tools${glow("tools")}`}>
          <button
            onClick={() => {
              setSel(null);
              clearChoice();
              setInspect(null);
              setReplay(inReplay ? null : Number.MAX_SAFE_INTEGER);
            }}
            disabled={!saved.actions.length}
            aria-pressed={inReplay}
            aria-label={inReplay ? "Back to the game" : "Replay earlier actions"}
          >
            {inReplay ? "Live" : "⟲ Replay"}
          </button>
          <button className="md-log-btn" onClick={() => setLogOpen(true)} aria-label="Battle log">
            ☰ Log
          </button>
        </div>
      </main>

      {inReplay ? (
        <footer className="md-bottom">
          <div className="md-replay">
            <p>
              Step {replayIndex + 1} of {replaySteps.length} · round {shown.round} ·{" "}
              <b style={{ color: SIDES[0].light }}>{SIDES[0].name} {shown.players[0].vp}</b> :{" "}
              <b style={{ color: SIDES[1].light }}>{shown.players[1].vp} {SIDES[1].name}</b>
            </p>
            <button className="md-icon" onClick={() => setReplay(0)} aria-label="First step">⏮</button>
            <button className="md-icon" onClick={() => setReplay(Math.max(0, replayIndex - 1))} aria-label="Previous step">◀</button>
            <button className="md-icon" onClick={() => setReplay(Math.min(replaySteps.length - 1, replayIndex + 1))} aria-label="Next step">▶</button>
            <button className="md-icon" onClick={() => setReplay(replaySteps.length - 1)} aria-label="Last step">⏭</button>
            <button className="md-btn md-primary" onClick={() => setReplay(null)}>Back to game</button>
          </div>
        </footer>
      ) : (
      <footer className="md-bottom">
        {tutStep && (
          <Coach
            step={tutStep}
            index={tutIndex}
            compact={!!selCard}
            onNext={() => setTutorial(tutIndex + 1)}
            onSkip={() => setTutorial(tutIndex + 1, false)}
            onEnd={() => setTutorial(TUTORIAL.length)}
          />
        )}
        {panel}
        <div className={`md-hand${glow("hand")}`} aria-label="Your hand">
          <div className="md-hand-label" style={{ color: SIDES[viewer].light }}>
            <b>{SIDES[viewer].name}</b>
            <span>deck {me.deck.length}</span>
            <span>discard {me.discard.length}</span>
            <span>played {me.played.length}</span>
          </div>
          {bidCard && <CardFace card={bidCard} side={viewer} dim tag="Your bid" />}
          {hand.map((card) => (
            <CardFace
              key={card.id}
              card={card}
              side={viewer}
              selected={card.id === sel}
              dim={!!lockCard && card.type !== lockCard}
              hint={!!lockCard && card.type === lockCard && card.id !== sel}
              onClick={() => {
                if (lockCard && card.type !== lockCard) return;
                clearChoice();
                setInspect(null);
                setSel(card.id === sel ? null : card.id);
              }}
            />
          ))}
          {!hand.length && !bidCard && <p className="md-muted md-hand-empty">No cards in hand.</p>}
        </div>
      </footer>
      )}

      {logOpen && (
        <Modal title="Battle log" onClose={() => setLogOpen(false)}>
          <LogList game={game} />
        </Modal>
      )}

      <aside className={drawer ? "md-side md-side-open" : "md-side"}>
        <header>
          <h2>Forces</h2>
          <button className="md-icon md-side-close" onClick={() => setDrawer(false)} aria-label="Close">✕</button>
        </header>
        <Forces game={game} viewer={viewer} onInfo={(type, side) => setInfo({ type, side })} />
      </aside>
      {drawer && <div className="md-scrim" onClick={() => setDrawer(false)} />}

      {reinforce && selCard && (
        <ReinforceDialog
          game={game}
          side={viewer}
          title={reinforce.spec.name}
          max={reinforce.spec.n ?? 1}
          pool={reinforce.pool}
          onClose={() => setReinforce(null)}
          onConfirm={(picks) => dispatch({ t: "play", side: viewer, cardId: selCard.id, act: "reinforce", picks })}
        />
      )}
      {info && (
        <Modal title={`${SIDES[info.side].name} ${cardDef(info.type, info.side).name}`} onClose={() => setInfo(null)}>
          <CardInfo type={info.type} side={info.side} />
        </Modal>
      )}
      {dialog === "rules" && (
        <Modal title="How to play" onClose={() => setDialog(null)} wide>
          <Rules />
        </Modal>
      )}
      {dialog === "new" && (
        <Modal title="Start a new battle?" onClose={() => setDialog(null)}>
          <p>The current battle will be lost.</p>
          <div className="md-row">
            <button className="md-btn" onClick={() => setDialog(null)}>Keep playing</button>
            <button className="md-btn md-primary" onClick={() => { setDialog(null); setSaved(null); localStorage.removeItem(STORAGE_KEY); setInSetup(true); }}>
              New battle
            </button>
          </div>
        </Modal>
      )}
      {needHandover && (
        <div className="md-backdrop md-handover">
          <div className="md-modal">
            <div className="md-modal-body">
              <h2 style={{ color: SIDES[viewer].light }}>{SIDES[viewer].name}'s turn</h2>
              <p>Pass the device to the player of the {SIDES[viewer].full}. {game.phase === "bid" ? "Time to bid for initiative." : "Time to give orders."}</p>
              <button className="md-btn md-primary md-block" onClick={() => { setHandover(viewer); setSel(null); clearChoice(); }}>
                I lead the {SIDES[viewer].name}: show my hand
              </button>
            </div>
          </div>
        </div>
      )}
      {game.phase === "over" && !overSeen && (
        <Modal title={mode === "ai" ? (game.winner === 0 ? "Victory" : "Defeat") : `${SIDES[game.winner!].name} wins`} onClose={() => setOverSeen(true)}>
          <p>
            Final control: <b style={{ color: SIDES[0].light }}>{SIDES[0].name} {game.players[0].vp}</b> : <b style={{ color: SIDES[1].light }}>{game.players[1].vp} {SIDES[1].name}</b> after {game.round} rounds.
          </p>
          <p className="md-muted">{game.log[game.log.length - 1]?.text}</p>
          <div className="md-row">
            <button className="md-btn" onClick={onExit}>Back to yasat.nl</button>
            <button className="md-btn md-primary" onClick={() => { setSaved(null); localStorage.removeItem(STORAGE_KEY); setInSetup(true); }}>
              New battle
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

export default MordauntedGame;
