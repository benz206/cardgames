import { ReactNode } from "react";
import { Card, SUIT_SYMBOL, SUITS, cardPoints, isRed, rankLabel } from "@/lib/shengji/cards";
import { GameState, HUMAN, LogEntry, MUST_PLAY_RANKS, ladderRanks, levelLabel, teamName, trumpContext } from "@/lib/shengji/game";
import { team, trickWinner } from "@/lib/shengji/rules";
import { PlayingCard } from "./PlayingCard";

export function CardChip({ card }: { card: Card }) {
  const label = card.suit === "J" ? (card.rank === 16 ? "★" : "☆") : `${rankLabel(card.rank)}${SUIT_SYMBOL[card.suit]}`;
  return (
    <span className={`inline-block rounded bg-card px-1 text-[11px] font-bold leading-4 ${isRed(card) ? "text-card-red" : "text-card-black"}`}>
      {label}
    </span>
  );
}

function Section({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-panel p-3">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-muted">{title}</h3>
        {right}
      </div>
      {children}
    </section>
  );
}

export function Dashboard({ state }: { state: GameState }) {
  return (
    <aside className="hidden w-[340px] shrink-0 flex-col gap-3 overflow-y-auto border-l border-line bg-black/30 p-3 lg:flex">
      <Levels state={state} />
      <Points state={state} />
      <Trump state={state} />
      <LastTrick state={state} />
      <Log state={state} />
    </aside>
  );
}

function Levels({ state }: { state: GameState }) {
  const ranks = ladderRanks(state.variant);
  const defending = state.dealer === null ? null : team(state.dealer);
  return (
    <Section title="Levels" right={<span className="text-xs text-muted">Round {state.round}</span>}>
      <div className="flex flex-col gap-3">
        {[0, 1].map((t) => {
          const level = state.levels[t];
          return (
            <div key={t}>
              <div className="mb-1.5 flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 font-semibold">
                  <span className={`size-2 rounded-full ${t === team(HUMAN) ? "bg-us" : "bg-them"}`} />
                  {teamName(state, t)}
                </span>
                <span className="flex items-center gap-2">
                  {defending !== null && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-wider ${
                        defending === t ? "bg-accent text-accent-ink" : "bg-white/10 text-muted"
                      }`}
                    >
                      {defending === t ? "Defending" : "Attacking"}
                    </span>
                  )}
                  <span className="text-xl font-black tabular-nums">{levelLabel(state.variant, level)}</span>
                </span>
              </div>
              <div className="flex gap-[3px]">
                {ranks.map((rank, i) => (
                  <div
                    key={rank}
                    title={state.variant.mustPlay && MUST_PLAY_RANKS.includes(rank) ? `${rankLabel(rank)}: can't be skipped` : rankLabel(rank)}
                    className={`relative flex h-6 flex-1 items-center justify-center rounded text-[0.62rem] font-bold ${
                      i < level
                        ? t === team(HUMAN)
                          ? "bg-us/30 text-us"
                          : "bg-them/30 text-them"
                        : i === level
                          ? t === team(HUMAN)
                            ? "bg-us text-black"
                            : "bg-them text-black"
                          : "bg-white/5 text-white/35"
                    }`}
                  >
                    {rankLabel(rank)}
                    {state.variant.mustPlay && MUST_PLAY_RANKS.includes(rank) && (
                      <span className="absolute -bottom-[3px] size-1 rounded-full bg-accent" />
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
        {state.variant.mustPlay && (
          <p className="text-[0.7rem] text-muted">
            <span className="mr-1 inline-block size-1.5 rounded-full bg-accent align-middle" />
            5, 10, K and A can&apos;t be skipped. A big win stops there.
          </p>
        )}
      </div>
    </Section>
  );
}

function Points({ state }: { state: GameState }) {
  if (state.dealer === null) {
    return (
      <Section title="Points">
        <p className="text-sm text-muted">The first player to declare trump becomes the dealer. Their team defends.</p>
      </Section>
    );
  }
  const attackers = 1 - team(state.dealer);
  const groups = [5, 10, 13].map((rank) => {
    const cards = state.pointCards.filter((c) => c.rank === rank);
    return { rank, cards, subtotal: cards.reduce((s, c) => s + cardPoints(c), 0) };
  });
  const capturedFromCards = groups.reduce((s, g) => s + g.subtotal, 0);
  const pct = (n: number) => `${Math.min(100, (n / 200) * 100)}%`;
  return (
    <Section
      title="Attackers' points"
      right={
        <span className={`text-xs font-semibold ${attackers === team(HUMAN) ? "text-us" : "text-them"}`}>{teamName(state, attackers)}</span>
      }
    >
      <div className="flex items-end gap-2">
        <span key={state.attackerPoints} className="animate-pop text-4xl font-black tabular-nums">
          {state.attackerPoints}
        </span>
        <span className="pb-1 text-sm text-muted">/ 80 to take over</span>
      </div>
      <div className="relative mt-2 h-2 rounded-full bg-white/10">
        <div className="absolute inset-y-0 left-0 rounded-full bg-accent transition-all duration-500" style={{ width: pct(state.attackerPoints) }} />
        {[40, 80, 120, 160].map((m) => (
          <div key={m} className="absolute -top-1 h-4 w-px bg-white/40" style={{ left: pct(m) }} />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[0.6rem] text-muted">
        <span>0</span>
        <span>40</span>
        <span className="font-bold text-ink">80</span>
        <span>120</span>
        <span>160</span>
        <span>200</span>
      </div>
      <div className="mt-3 flex flex-col gap-2">
        {groups.map((g) => (
          <div key={g.rank} className="flex items-center gap-2">
            <span className="w-6 text-xs font-bold text-muted">{rankLabel(g.rank)}</span>
            <div className="flex min-h-10 flex-1 items-center">
              {g.cards.length === 0 && <span className="text-xs text-white/25">none yet</span>}
              {g.cards.map((c, i) => (
                <PlayingCard key={c.id} card={c} size="xs" className={`animate-pop ${i ? "-ml-3.5" : ""}`} />
              ))}
            </div>
            <span className="shrink-0 text-right text-xs tabular-nums text-muted">
              {g.cards.length} × {cardPoints({ id: 0, suit: "S", rank: g.rank })} = <b className="text-ink">{g.subtotal}</b>
            </span>
          </div>
        ))}
        {state.attackerPoints !== capturedFromCards && (
          <div className="text-right text-xs text-muted">
            Kitty bonus (multiplied): <b className="text-ink">{state.attackerPoints - capturedFromCards}</b>
          </div>
        )}
      </div>
    </Section>
  );
}

function Trump({ state }: { state: GameState }) {
  const rank = rankLabel(state.trumpRank);
  const suit = state.trumpSuit;
  const others = SUITS.filter((s) => s !== suit)
    .map((s) => SUIT_SYMBOL[s])
    .join("");
  const red = suit === "H" || suit === "D";
  return (
    <Section title="Trump">
      <div className="flex items-center gap-3">
        <div className={`grid size-12 place-items-center rounded-xl bg-card text-2xl font-black ${red ? "text-card-red" : "text-card-black"}`}>
          {suit ? SUIT_SYMBOL[suit] : state.declaration ? "NT" : "?"}
        </div>
        <div className="text-sm">
          <div className="font-semibold">
            Rank {rank} · {suit ? `${SUIT_SYMBOL[suit]} suit` : state.declaration ? "No trump suit" : "Not declared yet"}
          </div>
          <div className="text-xs text-muted">All jokers and {rank}s are trump{suit ? `, plus every ${SUIT_SYMBOL[suit]}` : ""}.</div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1 text-[11px] text-muted">
        <span className="mr-1">High → low:</span>
        <span className="rounded bg-card px-1 font-bold text-card-red">★</span>›
        <span className="rounded bg-card px-1 font-bold text-card-black">☆</span>›
        {suit && (
          <>
            <span className={`rounded bg-card px-1 font-bold ${red ? "text-card-red" : "text-card-black"}`}>
              {rank}
              {SUIT_SYMBOL[suit]}
            </span>
            ›
          </>
        )}
        <span className="rounded bg-card px-1 font-bold text-card-black">
          {rank}
          {suit ? others : "s"}
        </span>
        {suit && (
          <>
            ›
            <span className={`rounded bg-card px-1 font-bold ${red ? "text-card-red" : "text-card-black"}`}>
              {state.trumpRank === 14 ? "K" : "A"}
              {SUIT_SYMBOL[suit]} … {state.trumpRank === 2 ? 3 : 2}
              {SUIT_SYMBOL[suit]}
            </span>
          </>
        )}
      </div>
    </Section>
  );
}

function LastTrick({ state }: { state: GameState }) {
  if (!state.lastTrick) return null;
  const winner = trickWinner(state.lastTrick, trumpContext(state));
  return (
    <Section title="Last trick">
      <div className="flex flex-col gap-1">
        {state.lastTrick.map((p) => (
          <div key={p.seat} className={`flex items-center gap-2 rounded-lg px-2 py-1 ${p.seat === winner ? "bg-accent/15" : ""}`}>
            <span className={`w-14 truncate text-xs font-semibold ${team(p.seat) === team(HUMAN) ? "text-us" : "text-them"}`}>
              {p.seat === HUMAN ? "You" : state.names[p.seat]}
            </span>
            <span className="flex flex-wrap gap-0.5">
              {p.cards.map((c) => (
                <CardChip key={c.id} card={c} />
              ))}
            </span>
            {p.seat === winner && <span className="ml-auto text-[0.6rem] font-black text-accent">WON</span>}
          </div>
        ))}
      </div>
    </Section>
  );
}

function Log({ state }: { state: GameState }) {
  const entries = [...state.log].reverse().slice(0, 80);
  return (
    <Section title="Table log">
      <ol className="flex max-h-72 flex-col gap-1.5 overflow-y-auto pr-1 text-xs">
        {entries.length === 0 && <li className="text-muted">Nothing yet.</li>}
        {entries.map((e) => (
          <LogLine key={e.id} entry={e} state={state} />
        ))}
      </ol>
    </Section>
  );
}

function LogLine({ entry, state }: { entry: LogEntry; state: GameState }) {
  const tone = {
    trump: "border-accent/60",
    points: "border-them/70",
    result: "border-us/70",
    warn: "border-them",
  }[entry.tone ?? "trump"];
  return (
    <li className={`animate-pop border-l-2 pl-2 ${entry.tone ? tone : "border-transparent"}`}>
      {entry.seat !== null && (
        <b className={team(entry.seat) === team(HUMAN) ? "text-us" : "text-them"}>{entry.seat === HUMAN ? "You" : state.names[entry.seat]} </b>
      )}
      <span className="text-ink/85">{entry.text}</span>
      {entry.cards && (
        <span className="ml-1 inline-flex flex-wrap gap-0.5 align-middle">
          {entry.cards.map((c) => (
            <CardChip key={c.id} card={c} />
          ))}
        </span>
      )}
    </li>
  );
}
