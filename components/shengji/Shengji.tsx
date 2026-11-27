"use client";

import { CSSProperties, ReactNode, useEffect, useMemo, useReducer, useState } from "react";
import { Card, SUIT_SYMBOL, createDeck, effSuit, isTrump, rankLabel, shuffle, sortHand, totalPoints } from "@/lib/shengji/cards";
import {
  BOT_NAMES,
  DEFAULT_VARIANT,
  GameState,
  HUMAN,
  Variant,
  botBuryFor,
  botPlay,
  gameReducer,
  initialState,
  thinkMs,
  trumpContext,
} from "@/lib/shengji/game";
import { declareOptions, followError, isThrow, leadError, playGuide, trickWinner } from "@/lib/shengji/rules";
import { Dashboard } from "./Dashboard";
import { Modal, RoundEnd, RulesSheet, SPEEDS, Settings, SettingsForm, StartScreen } from "./Overlays";
import { CardState, PlayingCard } from "./PlayingCard";
import { Table } from "./Table";
import { useStored } from "./useStored";

function parseVariant(raw: string): Variant {
  try {
    return { ...DEFAULT_VARIANT, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_VARIANT;
  }
}

export default function Shengji() {
  const [state, dispatch] = useReducer(gameReducer, initialState);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [showLast, setShowLast] = useState(false);
  const [shakeId, setShakeId] = useState<number | null>(null);
  const [panel, setPanel] = useState<"rules" | "settings" | null>(null);
  const [theme, setTheme] = useStored("shengji-theme", "emerald");
  const [speedId, setSpeed] = useStored("shengji-speed", "normal");
  const [variantRaw, setVariantRaw] = useStored("shengji-variant", JSON.stringify(DEFAULT_VARIANT));
  const variant = useMemo(() => parseVariant(variantRaw), [variantRaw]);
  const settings: Settings = {
    theme,
    setTheme,
    speed: speedId,
    setSpeed,
    variant,
    setVariant: (v) => setVariantRaw(JSON.stringify(v)),
  };
  const speed = SPEEDS.find((s) => s.id === speedId)?.factor ?? 1;

  const ctx = trumpContext(state);
  const hand = sortHand(state.hands[HUMAN], ctx);
  const selected = hand.filter((c) => selectedIds.includes(c.id));
  const lead = state.trick[0]?.cards ?? null;
  const myTurn = state.phase === "playing" && state.turn === HUMAN && state.trick.length < 4;
  const myBury = state.phase === "burying" && state.dealer === HUMAN;
  const myDeclares =
    state.phase === "dealing" || state.phase === "declaring" ? declareOptions(state.hands[HUMAN], state.trumpRank, state.declaration) : [];
  const guide = myTurn ? playGuide(hand, selected, lead, ctx, state.variant.throws) : null;
  const baseGuide = myTurn ? playGuide(hand, [], lead, ctx, state.variant.throws) : null;
  const playError = myTurn ? (lead ? followError(selected, hand, lead, ctx) : leadError(selected, ctx, state.variant.throws)) : null;
  const throwing = myTurn && !lead && isThrow(selected, ctx);
  const actor =
    state.phase === "playing" && state.trick.length < 4 ? state.turn : state.phase === "burying" ? state.dealer : null;
  const botThink = thinkMs(state, speed);

  useEffect(() => {
    const later = (fn: () => void, ms: number) => {
      const t = setTimeout(fn, ms);
      return () => clearTimeout(t);
    };
    if (state.phase === "dealing") return later(() => dispatch({ type: "deal", count: 1 }), 55 * speed);
    if (state.phase === "declaring" && myDeclares.length === 0) return later(() => dispatch({ type: "finishDeclaring" }), 1600);
    if (state.phase === "burying" && state.dealer !== HUMAN) {
      return later(() => dispatch({ type: "bury", cardIds: botBuryFor(state) }), botThink);
    }
    if (state.phase === "playing") {
      if (state.trick.length === 4) return later(() => dispatch({ type: "collectTrick" }), 1350);
      if (state.turn !== HUMAN) {
        return later(() => dispatch({ type: "play", seat: state.turn, cardIds: botPlay(state, state.turn).map((c) => c.id) }), botThink);
      }
    }
  }, [state, myDeclares.length, speed, botThink]);

  const newGame = () => {
    setSelectedIds([]);
    setPanel(null);
    dispatch({ type: "newGame", deck: shuffle(createDeck()), names: ["You", ...shuffle(BOT_NAMES).slice(0, 3)], variant });
  };

  const shake = (id: number) => {
    setShakeId(id);
    setTimeout(() => setShakeId(null), 320);
  };

  const toggle = (card: Card) => {
    if (selectedIds.includes(card.id)) return setSelectedIds(selectedIds.filter((id) => id !== card.id));
    if (myBury) return selectedIds.length >= 8 ? shake(card.id) : setSelectedIds([...selectedIds, card.id]);
    if (!guide || !baseGuide) return;
    if (guide.playable.has(card.id) && (!lead || selected.length < lead.length)) return setSelectedIds([...selectedIds, card.id]);
    if (!lead && baseGuide.playable.has(card.id)) return setSelectedIds([card.id]);
    shake(card.id);
  };

  const cardState = (card: Card): CardState => {
    if (selectedIds.includes(card.id)) return "selected";
    if (myBury) return "playable";
    if (!guide) return "idle";
    return guide.playable.has(card.id) || (!lead && baseGuide!.playable.has(card.id)) ? "playable" : "blocked";
  };

  const submit = () => {
    if (myBury) dispatch({ type: "bury", cardIds: selectedIds });
    else dispatch({ type: "play", seat: HUMAN, cardIds: selected.map((c) => c.id) });
    setSelectedIds([]);
    setShowLast(false);
  };

  const suggest = () => setSelectedIds(myBury ? botBuryFor(state) : botPlay(state, HUMAN).map((c) => c.id));

  const plays = showLast && state.lastTrick && state.trick.length === 0 ? state.lastTrick : state.trick;

  return (
    <div
      data-theme={theme}
      className="flex h-dvh flex-col overflow-hidden bg-bg bg-[radial-gradient(ellipse_at_50%_-10%,color-mix(in_oklab,var(--felt)_35%,transparent),transparent_60%)] text-ink"
    >
      <TopBar state={state} onRules={() => setPanel("rules")} onSettings={() => setPanel("settings")} onNewGame={newGame} />
      {state.phase === "idle" ? (
        <StartScreen settings={settings} onStart={newGame} />
      ) : (
        <div className="flex min-h-0 flex-1">
          <main className="flex min-w-0 flex-1 flex-col">
            <Table
              state={state}
              actor={actor}
              thinkMs={botThink}
              plays={plays}
              showingLast={plays !== state.trick}
              buryCards={myBury ? selected : []}
              onUnbury={toggle}
            />
            <div className="relative z-20 border-t border-line bg-[linear-gradient(to_top,rgb(0_0_0/0.7),rgb(0_0_0/0.25))] px-4 pb-3 pt-3">
              <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
                <Status
                  state={state}
                  myTurn={myTurn}
                  myBury={myBury}
                  hint={guide?.hint}
                  error={selected.length ? playError : null}
                  throwing={throwing}
                  canDeclare={myDeclares.length > 0}
                  buryPoints={myBury ? totalPoints(selected) : 0}
                />
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {myDeclares.map((option) => (
                    <Button key={`${option.suit}${option.strength}`} tone="accent" onClick={() => dispatch({ type: "declare", seat: HUMAN, option })}>
                      Declare {option.suit ? SUIT_SYMBOL[option.suit] : "no trump"}
                      {option.strength >= 2 ? (option.suit ? " with a pair" : " (jokers)") : ""}
                    </Button>
                  ))}
                  {state.phase === "declaring" && myDeclares.length > 0 && (
                    <Button onClick={() => dispatch({ type: "finishDeclaring" })}>{state.declaration ? "Done" : "Pass"}</Button>
                  )}
                  {state.lastTrick && state.phase === "playing" && (
                    <Button onClick={() => setShowLast((v) => !v)}>{showLast ? "Back to table" : "Last trick"}</Button>
                  )}
                  {(myTurn || myBury) && (
                    <>
                      <Button onClick={suggest}>Suggest</Button>
                      {selected.length > 0 && <Button onClick={() => setSelectedIds([])}>Clear</Button>}
                      <Button tone="primary" disabled={myBury ? selected.length !== 8 : !!playError} onClick={submit}>
                        {myBury ? `Bury ${selected.length}/8` : throwing ? `Throw ${selected.length}` : `Play${selected.length ? ` ${selected.length}` : ""}`}
                      </Button>
                    </>
                  )}
                </div>
              </div>
              <Hand
                hand={hand}
                trumpOf={(c) => isTrump(c, ctx)}
                suitOf={(c) => effSuit(c, ctx)}
                cardState={cardState}
                required={(c) => !!guide?.required.has(c.id) && !selectedIds.includes(c.id)}
                fresh={(c) => myBury && state.kittyIds.includes(c.id)}
                shakeId={shakeId}
                onClick={myTurn || myBury ? toggle : undefined}
              />
            </div>
          </main>
          <Dashboard state={state} />
        </div>
      )}
      {(state.phase === "roundEnd" || state.phase === "gameOver") && (
        <RoundEnd
          state={state}
          onNext={() => (state.phase === "gameOver" ? newGame() : dispatch({ type: "nextRound", deck: shuffle(createDeck()) }))}
        />
      )}
      {panel === "rules" && <RulesSheet onClose={() => setPanel(null)} />}
      {panel === "settings" && (
        <Modal onClose={() => setPanel(null)}>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-2xl font-black">Settings</h2>
            <Button onClick={() => setPanel(null)}>Close</Button>
          </div>
          <SettingsForm settings={settings} variantNote={state.phase === "idle" ? undefined : "Ladder and house rules apply from your next new game."} />
        </Modal>
      )}
    </div>
  );
}

function Button({
  tone,
  disabled,
  onClick,
  children,
}: {
  tone?: "primary" | "accent";
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  const tones = {
    primary: "bg-accent text-accent-ink shadow-[0_8px_24px_-8px_var(--accent)] hover:brightness-110 px-6",
    accent: "border border-accent/60 bg-accent/10 text-accent hover:bg-accent/20",
    plain: "border border-white/10 bg-white/5 hover:bg-white/10",
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`rounded-full px-4 py-2 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-35 disabled:shadow-none ${tones[tone ?? "plain"]}`}
    >
      {children}
    </button>
  );
}

function TopBar({ state, onRules, onSettings, onNewGame }: { state: GameState; onRules: () => void; onSettings: () => void; onNewGame: () => void }) {
  const phaseLabel = {
    idle: "",
    dealing: "Dealing",
    declaring: "Declare trump",
    burying: "Kitty",
    playing: "Playing",
    roundEnd: "Round over",
    gameOver: "Game over",
  }[state.phase];
  const red = state.trumpSuit === "H" || state.trumpSuit === "D";
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-black/30 px-4 backdrop-blur">
      <div className="flex items-center gap-4">
        <span className="text-lg font-black tracking-tight">
          升级 <span className="text-accent">Shengji</span>
        </span>
        {state.phase !== "idle" && (
          <>
            <span className="hidden rounded-full border border-line bg-panel px-3 py-1 text-xs font-semibold text-muted sm:inline">
              Round {state.round} · {phaseLabel}
            </span>
            <span className="flex items-center gap-2 rounded-full border border-line bg-panel py-1 pl-1 pr-3 text-xs font-semibold">
              <span className={`grid h-6 min-w-6 place-items-center rounded-full bg-card px-1 text-sm font-black ${red ? "text-card-red" : "text-card-black"}`}>
                {state.trumpSuit ? SUIT_SYMBOL[state.trumpSuit] : state.declaration ? "NT" : "?"}
              </span>
              Trump {rankLabel(state.trumpRank)}
            </span>
            {state.dealer !== null && (
              <span className="rounded-full border border-line bg-panel px-3 py-1 text-xs font-semibold lg:hidden">
                Attackers {state.attackerPoints}/80
              </span>
            )}
          </>
        )}
      </div>
      <div className="flex items-center gap-2">
        <Button onClick={onRules}>Rules</Button>
        <Button onClick={onSettings}>Settings</Button>
        {state.phase !== "idle" && <Button onClick={onNewGame}>New game</Button>}
      </div>
    </header>
  );
}

function Status({
  state,
  myTurn,
  myBury,
  hint,
  error,
  throwing,
  canDeclare,
  buryPoints,
}: {
  state: GameState;
  myTurn: boolean;
  myBury: boolean;
  hint?: string;
  error: string | null;
  throwing: boolean;
  canDeclare: boolean;
  buryPoints: number;
}) {
  const rank = rankLabel(state.trumpRank);
  let title = "";
  let sub = "";
  if (state.phase === "dealing") {
    title = "Dealing…";
    sub = canDeclare
      ? `You hold a ${rank}. Declare its suit as trump now, or wait for a pair so it can't be overridden.`
      : `Trump rank is ${rank}. Get a ${rank} and you can declare its suit as trump.`;
  } else if (state.phase === "declaring") {
    title = "Last call to declare trump";
    sub = canDeclare ? "Declare now, or pass." : "Waiting for the other players…";
  } else if (myBury) {
    title = "Bury 8 cards";
    sub = `You picked up the kitty (marked NEW). Choose any 8 cards to bury.${
      buryPoints ? ` Careful: ${buryPoints} buried points go to the attackers, multiplied, if they win the last trick.` : ""
    }`;
  } else if (state.phase === "burying") {
    title = `${state.names[state.dealer!]} picked up the kitty`;
    sub = "Waiting for them to bury 8 cards…";
  } else if (myTurn) {
    title = state.trick.length ? "Your turn" : "Your lead";
    sub = throwing ? "Throw: if anyone can beat any part of it, you'll lead only your lowest card." : (hint ?? "");
  } else if (state.phase === "playing") {
    const done = state.trick.length === 4;
    const winner = done ? trickWinner(state.trick, trumpContext(state)) : null;
    title = done ? `${winner === HUMAN ? "You win" : `${state.names[winner!]} wins`} the trick` : `${state.names[state.turn]} is thinking…`;
    sub = state.dealer === HUMAN ? "You are the dealer. Your team defends." : `${state.names[state.dealer!]} is the dealer.`;
  }
  return (
    <div className="min-w-0 flex-1">
      <div key={title} className="animate-pop text-base font-bold">
        {title}
      </div>
      <div className="text-sm text-muted">
        {sub}
        {error && <span className="ml-2 text-them">· {error}</span>}
      </div>
    </div>
  );
}

function Hand({
  hand,
  trumpOf,
  suitOf,
  cardState,
  required,
  fresh,
  shakeId,
  onClick,
}: {
  hand: Card[];
  trumpOf: (c: Card) => boolean;
  suitOf: (c: Card) => string;
  cardState: (c: Card) => CardState;
  required: (c: Card) => boolean;
  fresh: (c: Card) => boolean;
  shakeId: number | null;
  onClick?: (c: Card) => void;
}) {
  const n = hand.length;
  const step = n > 30 ? 27 : n > 24 ? 31 : 38;
  const mid = (n - 1) / 2;
  const tilt = n > 1 ? Math.min(1.1, 28 / n) : 0;
  return (
    <div className="flex min-h-[9.5rem] justify-center overflow-x-auto px-6 pb-1 pt-9">
      {hand.map((card, i) => {
        const groupStart = i > 0 && suitOf(card) !== suitOf(hand[i - 1]);
        const offset = mid ? (i - mid) / mid : 0;
        const style: CSSProperties = {
          marginLeft: i === 0 ? 0 : step - 72 + (groupStart ? 12 : 0),
          rotate: `${(i - mid) * tilt}deg`,
          marginTop: offset * offset * 12,
          transformOrigin: "50% 120%",
        };
        return (
          <span key={card.id} className="shrink-0 animate-deal" style={style}>
            <PlayingCard
              card={card}
              trump={trumpOf(card)}
              state={cardState(card)}
              required={required(card)}
              fresh={fresh(card)}
              shake={shakeId === card.id}
              onClick={onClick ? () => onClick(card) : undefined}
            />
          </span>
        );
      })}
    </div>
  );
}
