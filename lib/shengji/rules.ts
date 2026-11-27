import {
  BIG_JOKER,
  Card,
  SMALL_JOKER,
  SUITS,
  Suit,
  TrumpContext,
  classify,
  effSuit,
  pairsOf,
  suitName,
  tractorsOf,
} from "./cards";

export interface Play {
  seat: number;
  cards: Card[];
}

export interface Declaration {
  seat: number;
  suit: Suit | null;
  strength: number;
  cards: Card[];
}

export type DeclareOption = Omit<Declaration, "seat">;

export const team = (seat: number) => seat % 2;

export function leadError(cards: Card[], ctx: TrumpContext): string | null {
  if (cards.length === 0) return "Select cards to lead";
  if (!classify(cards, ctx)) return "Lead a single, a pair, or a tractor (consecutive pairs) of one suit";
  return null;
}

export function followError(play: Card[], hand: Card[], lead: Card[], ctx: TrumpContext): string | null {
  const n = lead.length;
  if (play.length !== n) return `Play exactly ${n} card${n > 1 ? "s" : ""}`;
  const suit = effSuit(lead[0], ctx);
  const inSuit = hand.filter((c) => effSuit(c, ctx) === suit);
  const played = play.filter((c) => effSuit(c, ctx) === suit);
  if (inSuit.length <= n) {
    if (played.length !== inSuit.length) return `You must play all your ${suitName(suit)}`;
    return null;
  }
  if (played.length !== n) return `You must follow ${suitName(suit)}`;
  const k = classify(lead, ctx)!.pairs;
  if (k === 0) return null;
  if (k >= 2 && tractorsOf(inSuit, ctx, k).length > 0) {
    const shape = classify(play, ctx);
    if (!shape || shape.pairs !== k) return "You have a matching tractor, so you must play it";
    return null;
  }
  const required = Math.min(k, pairsOf(inSuit).length);
  if (pairsOf(play).length < required) return `You must play ${required} pair${required > 1 ? "s" : ""} of ${suitName(suit)}`;
  return null;
}

export function trickWinner(trick: Play[], ctx: TrumpContext): number {
  let best = trick[0];
  let bestShape = classify(best.cards, ctx)!;
  for (const play of trick.slice(1)) {
    const shape = classify(play.cards, ctx);
    if (!shape || shape.pairs !== bestShape.pairs) continue;
    const beats =
      shape.suit === bestShape.suit ? shape.top > bestShape.top : shape.suit === "T" && bestShape.suit !== "T";
    if (beats) {
      best = play;
      bestShape = shape;
    }
  }
  return best.seat;
}

export interface PlayGuide {
  playable: Set<number>;
  required: Set<number>;
  hint: string;
}

const ids = (cards: Card[]) => new Set(cards.map((c) => c.id));

function compatible(options: Card[][], selected: Card[], hand: Card[]): Set<number> {
  const fitting = options.filter((o) => selected.every((s) => o.some((c) => c.id === s.id)));
  const out = ids(fitting.flat());
  if (fitting.length === 0) for (const c of hand) out.add(c.id);
  for (const s of selected) out.add(s.id);
  return out;
}

export function leadOptions(hand: Card[], ctx: TrumpContext): Card[][] {
  const options: Card[][] = hand.map((c) => [c]);
  options.push(...pairsOf(hand));
  for (let k = 2; ; k++) {
    const tractors = tractorsOf(hand, ctx, k);
    if (tractors.length === 0) break;
    options.push(...tractors);
  }
  return options;
}

export function playGuide(hand: Card[], selected: Card[], lead: Card[] | null, ctx: TrumpContext): PlayGuide {
  if (!lead) {
    const playable = selected.length ? compatible(leadOptions(hand, ctx), selected, []) : ids(hand);
    return { playable, required: new Set(), hint: "Your lead: a single, a pair, or a tractor" };
  }
  const n = lead.length;
  const suit = effSuit(lead[0], ctx);
  const name = suitName(suit);
  const inSuit = hand.filter((c) => effSuit(c, ctx) === suit);
  const k = classify(lead, ctx)!.pairs;
  if (inSuit.length <= n) {
    const rest = n - inSuit.length;
    const hint =
      inSuit.length === 0
        ? `You're out of ${name}: play any ${n} card${n > 1 ? "s" : ""}${suit !== "T" ? " (trump to win)" : ""}`
        : `Play all ${inSuit.length} of your ${name}${rest ? `, plus ${rest} more of anything` : ""}`;
    return { playable: ids(hand), required: ids(inSuit), hint };
  }
  if (k === 0) return { playable: ids(inSuit), required: new Set(), hint: `Follow with one ${name.replace(/s$/, "")}` };
  const tractors = k >= 2 ? tractorsOf(inSuit, ctx, k) : [];
  if (tractors.length) {
    return { playable: compatible(tractors, selected, inSuit), required: new Set(), hint: `You must play a ${k}-pair tractor of ${name}` };
  }
  const pairs = pairsOf(inSuit);
  if (pairs.length >= k) {
    return { playable: ids(pairs.flat()), required: new Set(), hint: `You must play ${k} pair${k > 1 ? "s" : ""} of ${name}` };
  }
  return {
    playable: ids(inSuit),
    required: ids(pairs.flat()),
    hint: pairs.length
      ? `Play ${n} ${name}, including your ${pairs.length} pair${pairs.length > 1 ? "s" : ""}`
      : `Play any ${n} ${name}`,
  };
}

export function declareOptions(hand: Card[], rank: number, current: Declaration | null): DeclareOption[] {
  const strength = current?.strength ?? 0;
  const options: DeclareOption[] = [];
  for (const suit of SUITS) {
    const cards = hand.filter((c) => c.suit === suit && c.rank === rank);
    if (cards.length >= 1 && strength < 1) options.push({ suit, strength: 1, cards: cards.slice(0, 1) });
    if (cards.length >= 2 && strength < 2) options.push({ suit, strength: 2, cards: cards.slice(0, 2) });
  }
  const small = hand.filter((c) => c.rank === SMALL_JOKER);
  const big = hand.filter((c) => c.rank === BIG_JOKER);
  if (small.length === 2 && strength < 3) options.push({ suit: null, strength: 3, cards: small });
  if (big.length === 2 && strength < 4) options.push({ suit: null, strength: 4, cards: big });
  return options;
}
