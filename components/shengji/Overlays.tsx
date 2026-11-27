import { ReactNode } from "react";
import { Card } from "@/lib/shengji/cards";
import { GameState, HUMAN, LADDERS, LadderId, SCORE_LADDER, Variant, levelLabel, teamName } from "@/lib/shengji/game";
import { team } from "@/lib/shengji/rules";
import { PlayingCard } from "./PlayingCard";

export const THEMES = [
  { id: "emerald", label: "Emerald", felt: "#13865b", accent: "#fbbf24" },
  { id: "sapphire", label: "Sapphire", felt: "#2457c5", accent: "#67e8f9" },
  { id: "ruby", label: "Ruby", felt: "#a0192f", accent: "#fcd34d" },
  { id: "onyx", label: "Onyx", felt: "#3a3550", accent: "#a78bfa" },
];

export const SPEEDS = [
  { id: "quick", label: "Quick", factor: 0.55 },
  { id: "normal", label: "Normal", factor: 1 },
  { id: "relaxed", label: "Relaxed", factor: 1.6 },
];

export function Modal({ children, onClose }: { children: ReactNode; onClose?: () => void }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        className="max-h-[90dvh] w-full max-w-2xl animate-pop overflow-y-auto rounded-3xl border border-line bg-[#0d1016] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

function Toggle({ on, onChange, label, detail }: { on: boolean; onChange: (v: boolean) => void; label: string; detail: string }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!on)}
      className="flex w-full items-center justify-between gap-4 rounded-xl border border-line bg-panel px-4 py-3 text-left transition hover:border-white/20"
    >
      <span>
        <span className="block text-sm font-semibold">{label}</span>
        <span className="block text-xs text-muted">{detail}</span>
      </span>
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-accent" : "bg-white/15"}`}>
        <span className={`absolute top-1 size-4 rounded-full bg-white shadow transition-all ${on ? "left-6" : "left-1"}`} />
      </span>
    </button>
  );
}

function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-xl bg-white/5 p-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-semibold transition ${value === o.id ? "bg-white text-black" : "text-muted hover:text-ink"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export interface Settings {
  theme: string;
  setTheme: (id: string) => void;
  speed: string;
  setSpeed: (id: string) => void;
  variant: Variant;
  setVariant: (v: Variant) => void;
}

export function SettingsForm({ settings, variantNote }: { settings: Settings; variantNote?: string }) {
  const { theme, setTheme, speed, setSpeed, variant, setVariant } = settings;
  return (
    <div className="flex flex-col gap-5">
      <div>
        <Label>Level ladder</Label>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(LADDERS) as LadderId[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setVariant({ ...variant, ladder: id })}
              className={`rounded-xl border px-4 py-3 text-left transition ${
                variant.ladder === id ? "border-accent bg-accent/10" : "border-line bg-panel hover:border-white/20"
              }`}
            >
              <span className="block text-sm font-semibold">{LADDERS[id].label}</span>
              <span className="block text-xs text-muted">{LADDERS[id].detail}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label>House rules</Label>
        {variant.ladder === "standard" && (
          <Toggle
            on={variant.mustPlay}
            onChange={(mustPlay) => setVariant({ ...variant, mustPlay })}
            label="Can't skip 5, 10, K, A"
            detail="A big win that would jump past one of these stops on it instead."
          />
        )}
        <Toggle
          on={variant.throws}
          onChange={(throws) => setVariant({ ...variant, throws })}
          label="Throws (甩牌)"
          detail="Lead several cards of one suit at once. If anyone can beat any part, you lead only your lowest card."
        />
        {variantNote && <p className="text-xs text-muted">{variantNote}</p>}
      </div>
      <div>
        <Label>Bot speed</Label>
        <Segmented value={speed} options={SPEEDS} onChange={setSpeed} />
      </div>
      <div>
        <Label>Table</Label>
        <div className="grid grid-cols-4 gap-2">
          {THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTheme(t.id)}
              className={`flex flex-col items-center gap-2 rounded-xl border p-2 transition ${
                theme === t.id ? "border-accent bg-accent/10" : "border-line bg-panel hover:border-white/20"
              }`}
            >
              <span
                className="h-8 w-full rounded-[50%] border-4 border-[#14161c]"
                style={{ background: `radial-gradient(ellipse, ${t.felt}, #000 130%)`, boxShadow: `inset 0 0 0 1px ${t.accent}55` }}
              />
              <span className="text-xs font-semibold">{t.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Label({ children }: { children: ReactNode }) {
  return <div className="mb-2 text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-muted">{children}</div>;
}

export function StartScreen({ settings, onStart }: { settings: Settings; onStart: () => void }) {
  const hero: Card[] = [
    { id: -1, suit: "S", rank: 14 },
    { id: -2, suit: "H", rank: 2 },
    { id: -3, suit: "J", rank: 16 },
    { id: -4, suit: "D", rank: 13 },
  ];
  return (
    <div className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-10 p-6 md:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col gap-6">
        <div className="flex">
          {hero.map((c, i) => (
            <PlayingCard key={c.id} card={c} className={`${i ? "-ml-8" : ""} animate-deal`} />
          ))}
        </div>
        <div>
          <h1 className="text-5xl font-black tracking-tight">
            升级 <span className="text-accent">Shengji</span>
          </h1>
          <p className="mt-3 max-w-md text-muted">
            Team trick-taking with two decks. You and your partner (North) play against two bots. Climb the levels from {" "}
            {LADDERS[settings.variant.ladder].detail.split(" → ")[0]} to A.
          </p>
        </div>
        <button
          type="button"
          onClick={onStart}
          className="w-fit rounded-2xl bg-accent px-8 py-3.5 text-lg font-bold text-accent-ink shadow-[0_10px_40px_-10px_var(--accent)] transition hover:brightness-110"
        >
          Deal me in
        </button>
      </div>
      <div className="rounded-3xl border border-line bg-panel p-5">
        <SettingsForm settings={settings} />
      </div>
    </div>
  );
}

export function RoundEnd({ state, onNext }: { state: GameState; onNext: () => void }) {
  const r = state.result!;
  const over = state.phase === "gameOver";
  const weWon = r.winningTeam === team(HUMAN);
  const segment = SCORE_LADDER.findIndex((s) => r.attackerPoints >= s.from && r.attackerPoints <= s.to);
  const trickPoints = r.attackerPoints - r.kittyAwarded;
  return (
    <Modal>
      <div className="text-center">
        <div className={`text-xs font-bold uppercase tracking-[0.2em] ${weWon ? "text-us" : "text-them"}`}>
          {over ? "Game over" : `Round ${state.round}`}
        </div>
        <h2 className="mt-1 text-3xl font-black">
          {over ? (weWon ? "You win the game!" : `${teamName(state, r.winningTeam)} win the game`) : weWon ? "Your team wins the round" : `${teamName(state, r.winningTeam)} win the round`}
        </h2>
        <p className="mt-2 text-muted">{r.summary}</p>
      </div>

      <div className="mt-6 grid grid-cols-7 gap-1 text-center text-[0.65rem]">
        {SCORE_LADDER.map((s, i) => (
          <div
            key={s.label}
            className={`flex flex-col gap-1 rounded-lg px-1 py-2 ${
              i === segment ? "bg-accent text-accent-ink" : i < 3 ? "bg-white/5 text-muted" : "bg-white/[0.08] text-muted"
            }`}
          >
            <span className="font-bold">{s.to === Infinity ? `${s.from}+` : s.from === s.to ? s.from : `${s.from}–${s.to}`}</span>
            <span className="leading-tight">{s.label}</span>
          </div>
        ))}
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-line bg-panel p-4 text-sm">
          <div className="mb-2 text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-muted">Attackers&apos; points</div>
          <Row label="From tricks" value={trickPoints} />
          <Row
            label={r.kittyAwarded ? `Kitty ${r.kittyPoints} × ${r.kittyMultiplier}` : "Kitty (kept by defenders)"}
            value={r.kittyAwarded}
          />
          <div className="mt-2 border-t border-line pt-2">
            <Row label="Total" value={r.attackerPoints} bold />
          </div>
          <div className="mt-3 flex">
            {state.kitty.map((c, i) => (
              <PlayingCard key={c.id} card={c} size="xs" className={i ? "-ml-2" : ""} />
            ))}
          </div>
        </div>
        <div className="rounded-2xl border border-line bg-panel p-4 text-sm">
          <div className="mb-2 text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-muted">Levels</div>
          {[0, 1].map((t) => {
            const before = r.levelsBefore[t];
            const after = state.levels[t];
            return (
              <div key={t} className="flex items-center justify-between py-1">
                <span className={`font-semibold ${t === team(HUMAN) ? "text-us" : "text-them"}`}>{teamName(state, t)}</span>
                <span className="flex items-center gap-2 font-black tabular-nums">
                  <span className="text-muted">{levelLabel(state.variant, before)}</span>
                  <span className="text-muted">→</span>
                  <span key={after} className={`animate-pop text-lg ${after > before ? "text-accent" : ""}`}>
                    {levelLabel(state.variant, after)}
                  </span>
                </span>
              </div>
            );
          })}
          {r.stoppedAt && (
            <p className="mt-2 text-xs text-muted">
              Stopped at {levelLabel(state.variant, state.levels[r.winningTeam])}: 5, 10, K and A can&apos;t be skipped.
            </p>
          )}
          {!over && <p className="mt-2 text-xs text-muted">Next dealer: {state.nextDealer === HUMAN ? "you" : state.names[state.nextDealer]}</p>}
        </div>
      </div>

      <div className="mt-6 flex justify-center">
        <button
          type="button"
          onClick={onNext}
          className="rounded-2xl bg-accent px-8 py-3 font-bold text-accent-ink shadow-[0_10px_40px_-10px_var(--accent)] hover:brightness-110"
        >
          {over ? "New game" : "Next round"}
        </button>
      </div>
    </Modal>
  );
}

function Row({ label, value, bold }: { label: string; value: number; bold?: boolean }) {
  return (
    <div className={`flex justify-between ${bold ? "text-base font-black" : ""}`}>
      <span className={bold ? "" : "text-muted"}>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

export function RulesSheet({ onClose }: { onClose: () => void }) {
  const items: [string, string][] = [
    ["Teams", "You and North against East and West. Two decks plus four jokers: 25 cards each, 8 in the kitty."],
    ["Declaring", "During the deal, show a card of the current trump rank to make its suit trump. A pair beats a single; a pair of jokers means no trump. The first declarer becomes the first dealer."],
    ["Kitty", "The dealer picks up the 8-card kitty, then buries any 8 cards. Points buried go to the attackers, multiplied, if they win the last trick."],
    ["Trump", "Jokers, every card of the trump rank, and the trump suit are all trump. Trump beats any other suit."],
    ["Leading", "Lead a single, a pair, or a tractor (two or more consecutive pairs of one suit). With throws on, you can lead several cards of one suit at once."],
    ["Following", "Play the same number of cards. Follow suit if you can. Match pairs and tractors when you have them. If you're out of the suit, play anything, including trump to win."],
    ["Points", "5s are worth 5; 10s and Ks are worth 10. Only the attackers collect points. 80 or more and they take over as defenders."],
    ["Levels", "Defenders go up 1–3 levels for holding the attackers under 80. Attackers go up 1 level at 120, and 1 more for every 40 after that."],
  ];
  return (
    <Modal onClose={onClose}>
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-black">How to play</h2>
        <button type="button" onClick={onClose} className="rounded-full bg-white/10 px-3 py-1 text-sm hover:bg-white/20">
          Close
        </button>
      </div>
      <dl className="mt-4 grid gap-3">
        {items.map(([term, text]) => (
          <div key={term} className="rounded-xl border border-line bg-panel p-3">
            <dt className="text-sm font-bold text-accent">{term}</dt>
            <dd className="mt-1 text-sm text-ink/85">{text}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 rounded-xl border border-line bg-panel p-3 text-sm">
        <div className="font-bold text-accent">Reading your hand</div>
        <ul className="mt-1 list-inside list-disc text-ink/85">
          <li>A coloured stripe along the bottom marks a trump card.</li>
          <li>Dimmed cards can&apos;t be played right now.</li>
          <li>Cards marked ! must be part of your play.</li>
          <li>Cards marked NEW came from the kitty.</li>
        </ul>
      </div>
    </Modal>
  );
}
