import { CSSProperties } from "react";
import { Card, SUIT_SYMBOL, isTrump, totalPoints } from "@/lib/shengji/cards";
import { GameState, HUMAN, SEAT_DIRECTIONS, trumpContext } from "@/lib/shengji/game";
import { Play, team, trickWinner } from "@/lib/shengji/rules";
import { CardBack, PlayingCard } from "./PlayingCard";

const SEAT_SPOTS = [
  "bottom-1 left-1/2 -translate-x-1/2",
  "right-2 top-1/2 -translate-y-1/2",
  "top-1 left-1/2 -translate-x-1/2",
  "left-2 top-1/2 -translate-y-1/2",
];

const TRICK_SPOTS = [
  "bottom-[11%] left-1/2 -translate-x-1/2",
  "right-[9%] top-1/2 -translate-y-1/2",
  "top-[11%] left-1/2 -translate-x-1/2",
  "left-[9%] top-1/2 -translate-y-1/2",
];

const OFFSETS = [
  [0, 170],
  [300, 0],
  [0, -170],
  [-300, 0],
];

const px = (n: number) => `${Math.round(n)}px`;

interface Props {
  state: GameState;
  actor: number | null;
  thinkMs: number;
  plays: Play[];
  showingLast: boolean;
  buryCards: Card[];
  onUnbury: (card: Card) => void;
}

export function Table({ state, actor, thinkMs, plays, showingLast, buryCards, onUnbury }: Props) {
  return (
    <div className="relative min-h-[420px] flex-1">
      <div className="absolute inset-x-[11%] bottom-[13%] top-[13%] rounded-[50%] border-[12px] border-rail bg-[radial-gradient(ellipse_at_50%_40%,var(--felt)_0%,var(--felt-edge)_95%)] shadow-[0_40px_100px_-20px_rgb(0_0_0/0.9),inset_0_0_80px_rgb(0_0_0/0.55)]">
        <div className="pointer-events-none absolute inset-3 rounded-[50%] border border-white/10" />
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-[clamp(2rem,6vw,5rem)] font-black tracking-tight text-white/[0.04]">
          升级
        </div>
        <Center state={state} plays={plays} buryCards={buryCards} onUnbury={onUnbury} />
        <TrickLayer state={state} plays={plays} showingLast={showingLast} />
        {state.failedThrow && state.trick.length > 0 && <FailedThrowBanner state={state} />}
      </div>
      {[0, 1, 2, 3].map((seat) => (
        <div key={seat} className={`absolute z-10 ${SEAT_SPOTS[seat]}`}>
          <Seat state={state} seat={seat} thinking={actor === seat} thinkMs={thinkMs} />
        </div>
      ))}
    </div>
  );
}

function Seat({ state, seat, thinking, thinkMs }: { state: GameState; seat: number; thinking: boolean; thinkMs: number }) {
  const ours = team(seat) === team(HUMAN);
  const count = state.hands[seat].length;
  const declared =
    state.declaration?.seat === seat && ["dealing", "declaring", "burying"].includes(state.phase) ? state.declaration : null;
  const name = state.names[seat];
  return (
    <div className={`flex items-center gap-3 ${seat === 1 ? "flex-row-reverse" : ""} ${seat === HUMAN ? "flex-row" : ""}`}>
      <div className="relative size-[60px] shrink-0">
        <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
          <circle cx="50" cy="50" r="46" fill="none" strokeWidth="6" className="stroke-black/40" />
          {thinking && (
            <circle
              key={`${state.round}-${state.playedIds.length}-${state.phase}`}
              cx="50"
              cy="50"
              r="46"
              fill="none"
              strokeWidth="6"
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray="100"
              className="animate-countdown stroke-accent"
              style={{ "--think": `${thinkMs}ms` } as CSSProperties}
            />
          )}
        </svg>
        <div
          className={`absolute inset-[7px] grid place-items-center rounded-full text-lg font-black text-white shadow-inner ${
            ours ? "bg-[linear-gradient(135deg,var(--us),#1e40af)]" : "bg-[linear-gradient(135deg,var(--them),#9f1239)]"
          } ${thinking ? "ring-2 ring-accent/60" : ""}`}
        >
          {seat === HUMAN ? "You" : name[0]}
        </div>
        {state.dealer === seat && (
          <span className="absolute -bottom-0.5 -right-0.5 grid size-6 place-items-center rounded-full bg-white text-[0.7rem] font-black text-black shadow-md ring-2 ring-black/30">
            D
          </span>
        )}
      </div>
      <div className={`flex flex-col gap-1 ${seat === 1 ? "items-end" : "items-start"}`}>
        <div className="flex items-center gap-2 rounded-full bg-black/60 px-3 py-1 text-sm font-semibold shadow-lg backdrop-blur">
          <span className={`size-2 rounded-full ${ours ? "bg-us" : "bg-them"}`} />
          {seat === HUMAN ? "You" : name}
          <span className="text-xs font-medium text-muted">{SEAT_DIRECTIONS[seat]}</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted">
          {seat !== HUMAN && (
            <span className="flex items-center gap-1 rounded-full bg-black/40 px-2 py-0.5">
              <span className="inline-block h-3 w-2 rounded-[2px] bg-white/70" />
              {count}
            </span>
          )}
          {thinking && seat !== HUMAN && <span className="animate-pulse text-accent">{state.phase === "burying" ? "burying…" : "thinking…"}</span>}
          {seat === HUMAN && thinking && <span className="font-semibold text-accent">your turn</span>}
        </div>
        {declared && (
          <div className="flex animate-pop items-center gap-1.5 rounded-lg bg-black/60 p-1 pr-2 text-xs font-semibold">
            {declared.cards.map((c) => (
              <PlayingCard key={c.id} card={c} size="xs" />
            ))}
            {declared.suit ? SUIT_SYMBOL[declared.suit] : "No"} trump
          </div>
        )}
      </div>
    </div>
  );
}

function Center({ state, plays, buryCards, onUnbury }: { state: GameState; plays: Play[]; buryCards: Card[]; onUnbury: (c: Card) => void }) {
  const points = totalPoints(plays.flatMap((p) => p.cards));
  const dealt = 100 - Math.max(0, state.deck.length - 8);
  const lastDealt = (state.dealSeat + 3) % 4;
  return (
    <div className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2 text-center">
      {state.phase === "dealing" && (
        <div className="relative">
          <CardBack />
          {dealt > 0 && (
            <CardBack
              key={state.deck.length}
              className="absolute inset-0 animate-fly"
              style={{ "--to-x": px(OFFSETS[lastDealt][0]), "--to-y": px(OFFSETS[lastDealt][1]) } as CSSProperties}
            />
          )}
          <div className="mt-2 text-xs font-semibold text-white/70">{state.deck.length - 8} left</div>
        </div>
      )}
      {state.phase === "declaring" && (
        <div className="rounded-full bg-black/50 px-4 py-2 text-sm font-semibold text-accent">Last call to declare trump</div>
      )}
      {state.phase === "burying" && state.dealer === HUMAN && (
        <div className="flex flex-col items-center gap-2 rounded-2xl bg-black/45 p-3 backdrop-blur">
          <div className="text-xs font-semibold uppercase tracking-widest text-white/70">
            Kitty · {buryCards.length}/8 · {totalPoints(buryCards)} pts
          </div>
          <div className="flex gap-1">
            {Array.from({ length: 8 }, (_, i) =>
              buryCards[i] ? (
                <PlayingCard key={buryCards[i].id} card={buryCards[i]} size="sm" onClick={() => onUnbury(buryCards[i])} className="animate-pop" />
              ) : (
                <div key={i} className="h-[4.25rem] w-12 rounded-lg border-2 border-dashed border-white/20" />
              ),
            )}
          </div>
        </div>
      )}
      {state.phase === "burying" && state.dealer !== HUMAN && (
        <div className="rounded-full bg-black/50 px-4 py-2 text-sm font-semibold">{state.names[state.dealer!]} is burying 8 cards…</div>
      )}
      {state.phase === "playing" && plays.length > 0 && points > 0 && (
        <div key={points} className="flex animate-pop items-center gap-2 rounded-full bg-black/55 px-3 py-1 text-sm font-bold">
          <span className="size-3 rounded-full bg-accent shadow-[0_0_10px_var(--accent)]" />
          {points} pts in this trick
        </div>
      )}
    </div>
  );
}

function TrickLayer({ state, plays, showingLast }: { state: GameState; plays: Play[]; showingLast: boolean }) {
  const ctx = trumpContext(state);
  const winner = plays.length ? trickWinner(plays, ctx) : null;
  const done = plays.length === 4;
  return (
    <>
      {showingLast && (
        <div className="absolute left-1/2 top-[38%] -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-xs font-semibold uppercase tracking-widest">
          Last trick
        </div>
      )}
      {plays.map((p) => {
        const winning = p.seat === winner;
        const collect = {
          "--to-x": px(OFFSETS[winner!][0] * 1.5 - OFFSETS[p.seat][0] * 0.6),
          "--to-y": px(OFFSETS[winner!][1] * 1.5 - OFFSETS[p.seat][1] * 0.6),
        } as CSSProperties;
        const playIn = { "--from-x": px(OFFSETS[p.seat][0] * 0.7), "--from-y": px(OFFSETS[p.seat][1] * 0.9) } as CSSProperties;
        return (
          <div key={p.seat} className={`absolute z-10 ${TRICK_SPOTS[p.seat]}`}>
            <div className={done && !showingLast ? "animate-collect" : ""} style={collect}>
              <div className="flex animate-play-in flex-col items-center gap-1.5" style={playIn}>
                <div className={`flex rounded-xl p-1 transition ${winning ? "bg-accent/20 ring-2 ring-accent" : ""}`}>
                  {p.cards.map((c, i) => (
                    <PlayingCard key={c.id} card={c} trump={isTrump(c, ctx)} className={i ? "-ml-11" : ""} />
                  ))}
                </div>
                {winning && (
                  <span className="animate-pop rounded-full bg-accent px-2 py-0.5 text-[0.65rem] font-black tracking-wider text-accent-ink">
                    {done ? "WINS" : "WINNING"}
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </>
  );
}

function FailedThrowBanner({ state }: { state: GameState }) {
  const f = state.failedThrow!;
  const who = f.seat === HUMAN ? "You" : state.names[f.seat];
  return (
    <div className="absolute left-1/2 top-[30%] z-20 flex w-max max-w-[80%] -translate-x-1/2 animate-pop flex-col items-center gap-2 rounded-2xl border border-them/40 bg-black/80 px-4 py-3 text-center text-sm shadow-2xl backdrop-blur">
      <div className="font-semibold">
        <span className="text-them">Throw failed.</span> {who} tried to throw {f.attempted.length} cards, but{" "}
        {f.blocker === HUMAN ? "you" : state.names[f.blocker]} can beat it.
      </div>
      <div className="flex items-center gap-2">
        <div className="flex">
          {f.attempted.map((c, i) => (
            <PlayingCard key={c.id} card={c} size="xs" className={`${i ? "-ml-2" : ""} ${c.id === f.forced.id ? "" : "opacity-40"}`} />
          ))}
        </div>
        <span className="text-xs text-muted">Forced to lead the lowest card</span>
      </div>
    </div>
  );
}
