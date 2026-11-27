import { CSSProperties } from "react";
import { BIG_JOKER, Card, SUIT_SYMBOL, isRed, rankLabel } from "@/lib/shengji/cards";

export type CardState = "idle" | "playable" | "blocked" | "selected";

const SIZES = {
  xs: "h-10 w-7 rounded-[5px] text-[0.6rem]",
  sm: "h-[4.25rem] w-12 rounded-lg text-xs",
  md: "h-[6.5rem] w-[4.5rem] rounded-xl text-base",
};
export type CardSize = keyof typeof SIZES;

interface Props {
  card: Card;
  size?: CardSize;
  trump?: boolean;
  state?: CardState;
  required?: boolean;
  fresh?: boolean;
  shake?: boolean;
  className?: string;
  onClick?: () => void;
}

const STATE_CLASSES: Record<CardState, string> = {
  idle: "",
  playable: "cursor-pointer hover:-translate-y-3",
  blocked: "cursor-not-allowed brightness-[0.45] saturate-[0.2]",
  selected: "-translate-y-6 cursor-pointer ring-[3px] ring-accent shadow-[0_12px_30px_-6px_var(--accent)]",
};

export function PlayingCard({ card, size = "md", trump, state = "idle", required, fresh, shake, className = "", onClick }: Props) {
  const color = isRed(card) ? "text-card-red" : "text-card-black";
  const joker = card.suit === "J";
  const tiny = size === "xs";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      aria-pressed={state === "selected"}
      aria-label={joker ? (card.rank === BIG_JOKER ? "Big joker" : "Small joker") : `${rankLabel(card.rank)}${SUIT_SYMBOL[card.suit]}`}
      className={`relative shrink-0 select-none overflow-hidden bg-card font-bold shadow-[0_4px_14px_-4px_rgb(0_0_0/0.6)] ring-1 ring-black/10 transition duration-150 disabled:cursor-default ${SIZES[size]} ${color} ${STATE_CLASSES[state]} ${shake ? "animate-shake" : ""} ${className}`}
    >
      {joker ? (
        <>
          <span className="absolute left-[0.2em] top-[0.25em] flex flex-col text-[0.62em] leading-[1.02] tracking-tight">
            {(tiny ? "JK" : "JOKER").split("").map((l, i) => (
              <span key={i}>{l}</span>
            ))}
          </span>
          {!tiny && (
            <span className="absolute inset-0 grid place-items-center pl-2 text-[2.3em]">{card.rank === BIG_JOKER ? "★" : "☆"}</span>
          )}
        </>
      ) : (
        <>
          <span className="absolute left-[0.3em] top-[0.2em] flex flex-col items-center leading-none">
            <span className="tracking-tighter">{rankLabel(card.rank)}</span>
            <span className="text-[0.95em]">{SUIT_SYMBOL[card.suit]}</span>
          </span>
          {!tiny && <span className="absolute bottom-[0.1em] right-[0.25em] text-[2.1em] leading-none">{SUIT_SYMBOL[card.suit]}</span>}
        </>
      )}
      {trump && <span className="absolute inset-x-0 bottom-0 h-[3px] bg-accent" />}
      {required && (
        <span className="absolute right-1 top-1 grid size-4 place-items-center rounded-full bg-accent text-[0.65rem] font-black text-accent-ink">!</span>
      )}
      {fresh && (
        <span className="absolute right-0.5 top-0.5 rounded bg-accent px-1 text-[0.5rem] font-black tracking-wider text-accent-ink">NEW</span>
      )}
    </button>
  );
}

export function CardBack({ size = "md", className = "", style }: { size?: CardSize; className?: string; style?: CSSProperties }) {
  return (
    <div
      className={`shrink-0 shadow-[0_4px_14px_-4px_rgb(0_0_0/0.6)] ring-2 ring-white/80 ${SIZES[size]} ${className}`}
      style={{
        ...style,
        background:
          "radial-gradient(circle at 50% 50%, var(--back-2) 0 18%, transparent 19%), repeating-linear-gradient(45deg, var(--back) 0 4px, color-mix(in oklab, var(--back) 70%, black) 4px 8px)",
      }}
    />
  );
}
