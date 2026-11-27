"use client";

import { CSSProperties, ReactNode, useEffect, useReducer, useState, useSyncExternalStore } from "react";
import { Card, SUIT_SYMBOL, createDeck, effSuit, isTrump, rankLabel, shuffle, sortHand, totalPoints } from "@/lib/shengji/cards";
import { HUMAN, SEAT_NAMES, GameState, botBuryFor, botPlay, gameReducer, initialState, trumpContext } from "@/lib/shengji/game";
import { Play, declareOptions, followError, leadError, playGuide, team, trickWinner } from "@/lib/shengji/rules";
import { CardBack, CardState, PlayingCard } from "./PlayingCard";

const THEMES = [
  { id: "jade", label: "Jade felt" },
  { id: "midnight", label: "Midnight" },
  { id: "lacquer", label: "Red lacquer" },
  { id: "paper", label: "Paper" },
];
const THEME_KEY = "shengji-theme";

function subscribeTheme(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(THEME_KEY, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(THEME_KEY, callback);
  };
}

function useTheme(): [string, (id: string) => void] {
  const theme = useSyncExternalStore(subscribeTheme, () => localStorage.getItem(THEME_KEY) ?? "jade", () => "jade");
  const setTheme = (id: string) => {
    localStorage.setItem(THEME_KEY, id);
    window.dispatchEvent(new Event(THEME_KEY));
  };
  return [theme, setTheme];
}

const newDeck = () => shuffle(createDeck());

export default function Shengji() {
  const [state, dispatch] = useReducer(gameReducer, initialState);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [showLast, setShowLast] = useState(false);
  const [shakeId, setShakeId] = useState<number | null>(null);
  const [theme, setTheme] = useTheme();

  const ctx = trumpContext(state);
  const hand = sortHand(state.hands[HUMAN], ctx);
  const selected = hand.filter((c) => selectedIds.includes(c.id));
  const lead = state.trick[0]?.cards ?? null;
  const myTurn = state.phase === "playing" && state.turn === HUMAN && state.trick.length < 4;
  const myBury = state.phase === "burying" && state.dealer === HUMAN;
  const canDeclare = state.phase === "dealing" || state.phase === "declaring";
  const myDeclares = canDeclare ? declareOptions(state.hands[HUMAN], state.trumpRank, state.declaration) : [];
  const guide = myTurn ? playGuide(hand, selected, lead, ctx) : null;
  const baseGuide = myTurn ? playGuide(hand, [], lead, ctx) : null;
  const playError = myTurn ? (lead ? followError(selected, hand, lead, ctx) : leadError(selected, ctx)) : null;

  useEffect(() => {
    const later = (fn: () => void, ms: number) => {
      const t = setTimeout(fn, ms);
      return () => clearTimeout(t);
    };
    if (state.phase === "dealing") return later(() => dispatch({ type: "deal", count: 1 }), 28);
    if (state.phase === "declaring" && myDeclares.length === 0) return later(() => dispatch({ type: "finishDeclaring" }), 1200);
    if (state.phase === "burying" && state.dealer !== HUMAN) return later(() => dispatch({ type: "bury", cardIds: botBuryFor(state) }), 900);
    if (state.phase === "playing") {
      if (state.trick.length === 4) return later(() => dispatch({ type: "collectTrick" }), 1300);
      if (state.turn !== HUMAN) {
        return later(() => dispatch({ type: "play", seat: state.turn, cardIds: botPlay(state, state.turn).map((c) => c.id) }), 700);
      }
    }
  }, [state, myDeclares.length]);

  const shake = (id: number) => {
    setShakeId(id);
    setTimeout(() => setShakeId(null), 320);
  };

  const toggle = (card: Card) => {
    const isSelected = selectedIds.includes(card.id);
    if (isSelected) return setSelectedIds(selectedIds.filter((id) => id !== card.id));
    if (myBury) {
      if (selectedIds.length >= 8) return shake(card.id);
      return setSelectedIds([...selectedIds, card.id]);
    }
    if (!guide || !baseGuide) return;
    if (guide.playable.has(card.id) && (!lead || selected.length < lead.length)) return setSelectedIds([...selectedIds, card.id]);
    if (!lead && baseGuide.playable.has(card.id)) return setSelectedIds([card.id]);
    shake(card.id);
  };

  const cardState = (card: Card): CardState => {
    if (selectedIds.includes(card.id)) return "selected";
    if (myBury) return "playable";
    if (!guide) return "idle";
    return guide.playable.has(card.id) || baseGuide!.playable.has(card.id) ? "playable" : "blocked";
  };

  const play = () => {
    dispatch({ type: "play", seat: HUMAN, cardIds: selected.map((c) => c.id) });
    setSelectedIds([]);
  };

  const bury = () => {
    dispatch({ type: "bury", cardIds: selected.map((c) => c.id) });
    setSelectedIds([]);
  };

  if (state.phase === "idle") {
    return (
      <Shell theme={theme} setTheme={setTheme}>
        <StartScreen onStart={() => dispatch({ type: "newGame", deck: newDeck() })} />
      </Shell>
    );
  }

  const displayed = showLast && state.lastTrick && state.trick.length === 0 ? state.lastTrick : state.trick;

  return (
    <Shell theme={theme} setTheme={setTheme} onNewGame={() => dispatch({ type: "newGame", deck: newDeck() })}>
      <ScoreBar state={state} />
      <div className="grid flex-1 grid-cols-[1fr_minmax(0,2.2fr)_1fr] grid-rows-[auto_1fr] gap-3 px-3 pt-3">
        <div className="col-start-2 flex justify-center">
          <Seat seat={2} state={state} />
        </div>
        <div className="row-start-2 flex items-center justify-start">
          <Seat seat={3} state={state} />
        </div>
        <div className="row-start-2">
          <TrickArea state={state} plays={displayed} isLast={displayed !== state.trick} />
        </div>
        <div className="row-start-2 flex items-center justify-end">
          <Seat seat={1} state={state} />
        </div>
      </div>

      <div className="flex flex-col items-center gap-2 px-3 pb-4">
        <div className="flex min-h-9 flex-wrap items-center justify-center gap-2 text-sm">
          {myTurn && <span className="font-semibold text-accent">{guide!.hint}</span>}
          {myBury && <span className="font-semibold text-accent">Choose 8 cards to bury in the kitty ({selected.length}/8)</span>}
          {!myBury && state.message && <span className="text-muted">{state.message}</span>}
        </div>

        <div className="flex min-h-10 flex-wrap items-center justify-center gap-2">
          {myDeclares.map((option) => (
            <ActionButton key={`${option.suit}${option.strength}`} onClick={() => dispatch({ type: "declare", seat: HUMAN, option })}>
              Declare {option.suit ? SUIT_SYMBOL[option.suit] : "no trump"}
              {option.strength >= 2 ? (option.suit ? " (pair)" : option.strength === 4 ? " (big jokers)" : " (small jokers)") : ""}
            </ActionButton>
          ))}
          {state.phase === "declaring" && myDeclares.length > 0 && (
            <ActionButton primary onClick={() => dispatch({ type: "finishDeclaring" })}>
              {state.declaration ? "Done declaring" : "Pass"}
            </ActionButton>
          )}
          {myBury && (
            <ActionButton primary disabled={selected.length !== 8} onClick={bury}>
              Bury {selected.length}/8
            </ActionButton>
          )}
          {myTurn && (
            <>
              <ActionButton primary disabled={!!playError} onClick={play}>
                Play {selected.length ? `${selected.length} card${selected.length > 1 ? "s" : ""}` : ""}
              </ActionButton>
              {playError && selected.length > 0 && <span className="text-xs text-muted">{playError}</span>}
              {selected.length > 0 && <ActionButton onClick={() => setSelectedIds([])}>Clear</ActionButton>}
            </>
          )}
          {state.lastTrick && state.phase === "playing" && (
            <ActionButton onClick={() => setShowLast((v) => !v)}>{showLast ? "Hide last trick" : "Show last trick"}</ActionButton>
          )}
        </div>

        <div className="flex max-w-full justify-center overflow-x-auto px-4 pb-1 pt-6">
          {hand.map((card, i) => {
            const groupStart = i > 0 && effSuit(card, ctx) !== effSuit(hand[i - 1], ctx);
            return (
              <span key={card.id} className={`shrink-0 animate-deal ${i === 0 ? "" : groupStart ? "ml-2" : "-ml-9"}`}>
                <PlayingCard
                  card={card}
                  trump={isTrump(card, ctx)}
                  state={cardState(card)}
                  required={!!guide?.required.has(card.id) && !selectedIds.includes(card.id)}
                  shake={shakeId === card.id}
                  onClick={myTurn || myBury ? () => toggle(card) : undefined}
                />
              </span>
            );
          })}
        </div>
      </div>

      {(state.phase === "roundEnd" || state.phase === "gameOver") && (
        <RoundEnd
          state={state}
          onNext={() =>
            dispatch(state.phase === "gameOver" ? { type: "newGame", deck: newDeck() } : { type: "nextRound", deck: newDeck() })
          }
        />
      )}
    </Shell>
  );
}

function Shell({
  theme,
  setTheme,
  onNewGame,
  children,
}: {
  theme: string;
  setTheme: (id: string) => void;
  onNewGame?: () => void;
  children: ReactNode;
}) {
  return (
    <div
      data-theme={theme}
      className="relative flex min-h-dvh flex-col bg-table-edge bg-[radial-gradient(ellipse_at_center,var(--table)_0%,var(--table-edge)_85%)] text-ink"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 px-4 py-2">
        <h1 className="text-lg font-bold tracking-tight">
          升级 <span className="text-accent">Shengji</span>
        </h1>
        <div className="flex items-center gap-2 text-sm">
          <label className="flex items-center gap-2">
            <span className="text-muted">Theme</span>
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value)}
              className="rounded-md border border-ink/20 bg-panel px-2 py-1 text-ink [&>option]:text-black"
            >
              {THEMES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          {onNewGame && <ActionButton onClick={onNewGame}>New game</ActionButton>}
        </div>
      </header>
      {children}
    </div>
  );
}

function ActionButton({
  primary,
  disabled,
  onClick,
  children,
}: {
  primary?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
        primary ? "bg-accent text-accent-ink hover:brightness-110" : "border border-ink/25 bg-panel hover:border-accent"
      }`}
    >
      {children}
    </button>
  );
}

function ScoreBar({ state }: { state: GameState }) {
  const dealerTeam = state.dealer === null ? null : team(state.dealer);
  const weDefend = dealerTeam === team(HUMAN);
  const trump = state.trumpSuit ? SUIT_SYMBOL[state.trumpSuit] : state.declaration ? "No trump" : "—";
  const trumpRed = state.trumpSuit === "H" || state.trumpSuit === "D";
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 bg-panel px-4 py-2 text-sm">
      <Stat label="Trump">
        <span className="font-bold">{rankLabel(state.trumpRank)}</span>{" "}
        <span key={trump} className={`inline-block animate-pop rounded bg-card px-1.5 font-bold ${trumpRed ? "text-card-red" : "text-card-black"}`}>{trump}</span>
      </Stat>
      <Stat label="Levels">
        <span className={weDefend ? "text-accent" : ""}>You & North {rankLabel(state.levels[0])}</span>
        <span className="text-muted"> · </span>
        <span className={dealerTeam === 1 ? "text-accent" : ""}>East & West {rankLabel(state.levels[1])}</span>
      </Stat>
      <Stat label="Dealer">{state.dealer === null ? "First to declare" : `${SEAT_NAMES[state.dealer]} (${weDefend ? "you defend" : "you attack"})`}</Stat>
      {dealerTeam !== null && (
        <Stat label="Attackers">
          <span className="inline-flex items-center gap-2">
            <span className="relative inline-block h-2 w-24 overflow-hidden rounded-full bg-ink/15">
              <span className="absolute inset-y-0 left-0 bg-accent" style={{ width: `${Math.min(100, (state.attackerPoints / 80) * 100)}%` }} />
            </span>
            <span className="font-semibold tabular-nums">{state.attackerPoints}/80</span>
          </span>
        </Stat>
      )}
    </div>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs uppercase tracking-wider text-muted">{label}</span>
      <span>{children}</span>
    </div>
  );
}

function Seat({ seat, state }: { seat: number; state: GameState }) {
  const count = state.hands[seat].length;
  const isTurn = state.phase === "playing" && state.turn === seat && state.trick.length < 4;
  const declared = state.declaration?.seat === seat && ["dealing", "declaring", "burying"].includes(state.phase) ? state.declaration : null;
  return (
    <div className={`flex flex-col items-center gap-1.5 rounded-xl bg-panel px-3 py-2 transition ${isTurn ? "ring-2 ring-accent" : ""}`}>
      <div className="flex items-center gap-2 text-sm font-semibold">
        {SEAT_NAMES[seat]}
        <span className="rounded bg-ink/10 px-1.5 text-[0.65rem] font-medium uppercase tracking-wide text-muted">
          {team(seat) === team(HUMAN) ? "Partner" : "Bot"}
        </span>
        {state.dealer === seat && <span className="rounded bg-accent px-1.5 text-[0.65rem] font-bold text-accent-ink">DEALER</span>}
      </div>
      <div className="flex h-16 items-center">
        {Array.from({ length: Math.min(count, 8) }, (_, i) => (
          <CardBack key={i} size="sm" className={i ? "-ml-8" : ""} />
        ))}
      </div>
      <div className={`text-xs text-muted ${isTurn ? "animate-pulse" : ""}`}>{isTurn ? "Thinking…" : `${count} cards`}</div>
      {declared && (
        <div className="flex gap-1">
          {declared.cards.map((c) => (
            <PlayingCard key={c.id} card={c} size="sm" />
          ))}
        </div>
      )}
    </div>
  );
}

const SPOTS = [
  "bottom-0 left-1/2 -translate-x-1/2",
  "right-0 top-1/2 -translate-y-1/2",
  "top-0 left-1/2 -translate-x-1/2",
  "left-0 top-1/2 -translate-y-1/2",
];

const SPOT_OFFSETS = [
  [0, 110],
  [240, 0],
  [0, -110],
  [-240, 0],
];

const playInStyle = (seat: number) =>
  ({ "--from-x": `${SPOT_OFFSETS[seat][0]}px`, "--from-y": `${SPOT_OFFSETS[seat][1] * 1.6}px` }) as CSSProperties;

const collectStyle = (seat: number, winner: number) =>
  ({
    "--to-x": `${SPOT_OFFSETS[winner][0] * 1.6 - SPOT_OFFSETS[seat][0]}px`,
    "--to-y": `${SPOT_OFFSETS[winner][1] * 1.6 - SPOT_OFFSETS[seat][1]}px`,
  }) as CSSProperties;

function TrickArea({ state, plays, isLast }: { state: GameState; plays: Play[]; isLast: boolean }) {
  const ctx = trumpContext(state);
  const winner = plays.length ? trickWinner(plays, ctx) : null;
  const points = totalPoints(plays.flatMap((p) => p.cards));
  const done = plays.length === 4;
  return (
    <div className="relative mx-auto h-full min-h-80 w-full max-w-xl">
      <div className="absolute inset-0 m-auto flex h-fit w-fit flex-col items-center gap-1 text-center text-xs text-muted">
        {state.phase === "dealing" && (
          <>
            <CardBack />
            <span>{state.deck.length - 8} to deal</span>
          </>
        )}
        {state.phase === "declaring" && <span>Last chance to declare trump</span>}
        {state.phase === "burying" && <span>{state.dealer === HUMAN ? "Bury 8 cards" : `${SEAT_NAMES[state.dealer!]} is burying…`}</span>}
        {plays.length > 0 && (
          <span className="font-semibold">
            {isLast ? "Last trick · " : ""}
            {points} pts
          </span>
        )}
      </div>
      {plays.map((p) => {
        const winning = p.seat === winner;
        return (
          <div key={p.seat} className={`absolute ${SPOTS[p.seat]}`}>
            <div className={done && !isLast ? "animate-collect" : ""} style={collectStyle(p.seat, winner!)}>
              <div className="flex animate-play-in flex-col items-center gap-1" style={playInStyle(p.seat)}>
                <div className={`flex rounded-lg p-1 transition ${winning ? "bg-accent/25 ring-2 ring-accent" : ""}`}>
                  {p.cards.map((c, i) => (
                    <PlayingCard key={c.id} card={c} trump={isTrump(c, ctx)} className={i ? "-ml-9" : ""} />
                  ))}
                </div>
                {winning && (
                  <span className="animate-pop rounded bg-accent px-1.5 text-[0.65rem] font-bold text-accent-ink">
                    {done ? "WINS" : "WINNING"}
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function RoundEnd({ state, onNext }: { state: GameState; onNext: () => void }) {
  const r = state.result!;
  const over = state.phase === "gameOver";
  return (
    <div className="absolute inset-0 z-10 grid place-items-center bg-black/50 p-4">
      <div className="w-full max-w-lg animate-pop rounded-2xl border border-accent/40 bg-table-edge p-6 text-center shadow-2xl">
        <h2 className="text-2xl font-bold">{over ? state.message : r.defendersHold ? "Defenders hold" : "Attackers break through"}</h2>
        <p className="mt-2 text-muted">{r.summary}</p>
        <div className="mt-4 text-sm">
          Kitty: {r.kittyPoints} pts
          {r.kittyAwarded ? ` × ${r.kittyMultiplier} = ${r.kittyAwarded} to the attackers` : " (kept by the defenders)"}
        </div>
        <div className="mt-3 flex justify-center">
          {state.kitty.map((c, i) => (
            <PlayingCard key={c.id} card={c} size="sm" className={i ? "-ml-4" : ""} />
          ))}
        </div>
        <div className="mt-4 text-sm">
          You & North: <b>{rankLabel(Math.min(state.levels[0], 14))}</b> · East & West: <b>{rankLabel(Math.min(state.levels[1], 14))}</b>
        </div>
        <button
          type="button"
          onClick={onNext}
          className="mt-6 rounded-lg bg-accent px-5 py-2 font-semibold text-accent-ink hover:brightness-110"
        >
          {over ? "New game" : "Next round"}
        </button>
      </div>
    </div>
  );
}

function StartScreen({ onStart }: { onStart: () => void }) {
  return (
    <div className="mx-auto flex max-w-xl flex-1 flex-col items-center justify-center gap-6 p-6 text-center">
      <div className="flex">
        {[
          { id: -1, suit: "S" as const, rank: 14 },
          { id: -2, suit: "H" as const, rank: 2 },
          { id: -3, suit: "J" as const, rank: 16 },
        ].map((c, i) => (
          <PlayingCard key={c.id} card={c} className={`${i ? "-ml-6" : ""} ${i === 1 ? "-translate-y-3" : ""}`} />
        ))}
      </div>
      <h2 className="text-4xl font-bold">升级 Shengji</h2>
      <ul className="space-y-1 text-sm text-muted">
        <li>You and North play against East and West. Two decks, eight cards in the kitty.</li>
        <li>Declare trump during the deal by showing a card of the trump rank. A pair overrides a single.</li>
        <li>Lead singles, pairs, or tractors. Cards you can&apos;t play are dimmed, and cards you must play are marked with !</li>
        <li>Attackers need 80 points (5s, 10s, Ks) to take over. Trump cards have a stripe along the bottom.</li>
      </ul>
      <button type="button" onClick={onStart} className="rounded-xl bg-accent px-8 py-3 text-lg font-semibold text-accent-ink hover:brightness-110">
        Deal
      </button>
    </div>
  );
}
