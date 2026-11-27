import { BIG_JOKER, Card, SUIT_SYMBOL, isRed, rankLabel } from "@/lib/shengji/cards";

export type CardState = "idle" | "playable" | "blocked" | "selected";

const SIZES = {
  sm: "h-16 w-11 rounded-md text-[0.7rem]",
  md: "h-24 w-16 rounded-lg text-sm",
};

interface Props {
  card: Card;
  size?: keyof typeof SIZES;
  trump?: boolean;
  state?: CardState;
  required?: boolean;
  shake?: boolean;
  className?: string;
  onClick?: () => void;
}

const STATE_CLASSES: Record<CardState, string> = {
  idle: "",
  playable: "cursor-pointer hover:-translate-y-2",
  blocked: "cursor-not-allowed brightness-[0.55] saturate-[0.3]",
  selected: "-translate-y-5 cursor-pointer ring-2 ring-accent shadow-xl",
};

export function PlayingCard({ card, size = "md", trump, state = "idle", required, shake, className = "", onClick }: Props) {
  const color = isRed(card) ? "text-card-red" : "text-card-black";
  const joker = card.suit === "J";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      aria-pressed={state === "selected"}
      className={`relative shrink-0 select-none overflow-hidden border border-black/15 bg-card font-semibold shadow-md transition duration-150 disabled:cursor-default ${SIZES[size]} ${color} ${STATE_CLASSES[state]} ${shake ? "animate-shake" : ""} ${className}`}
    >
      {joker ? (
        <>
          <span className="absolute left-1 top-1 flex flex-col text-[0.6em] leading-[1.05]">
            {"JOKER".split("").map((l, i) => (
              <span key={i}>{l}</span>
            ))}
          </span>
          <span className="absolute inset-0 grid place-items-center text-[2.2em]">{card.rank === BIG_JOKER ? "★" : "☆"}</span>
        </>
      ) : (
        <>
          <span className="absolute left-1 top-0.5 flex flex-col items-center leading-none">
            <span>{rankLabel(card.rank)}</span>
            <span>{SUIT_SYMBOL[card.suit]}</span>
          </span>
          <span className="absolute inset-0 grid place-items-center pt-2 text-[2.2em]">{SUIT_SYMBOL[card.suit]}</span>
        </>
      )}
      {trump && <span className="absolute inset-x-0 bottom-0 h-1 bg-accent" />}
      {required && (
        <span className="absolute right-0.5 top-0.5 grid h-4 w-4 place-items-center rounded-full bg-accent text-[0.65rem] text-accent-ink">!</span>
      )}
    </button>
  );
}

export function CardBack({ size = "md", className = "" }: { size?: keyof typeof SIZES; className?: string }) {
  return (
    <div
      className={`shrink-0 border-2 border-card shadow-md ${SIZES[size]} ${className}`}
      style={{ background: "repeating-linear-gradient(45deg, var(--back) 0 5px, var(--back-2) 5px 6px)" }}
    />
  );
}
