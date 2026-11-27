import {
  BIG_JOKER,
  Card,
  Component,
  EffSuit,
  SMALL_JOKER,
  SUITS,
  Suit,
  TrumpContext,
  cardValue,
  classify,
  decompose,
  effSuit,
  isTrump,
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

const sameSuit = (cards: Card[], ctx: TrumpContext) => cards.every((c) => effSuit(c, ctx) === effSuit(cards[0], ctx));

export function isThrow(cards: Card[], ctx: TrumpContext): boolean {
  return cards.length > 1 && !classify(cards, ctx) && sameSuit(cards, ctx);
}

export function leadError(cards: Card[], ctx: TrumpContext, throws: boolean): string | null {
  if (cards.length === 0) return "Select cards to lead";
  if (classify(cards, ctx)) return null;
  if (throws && sameSuit(cards, ctx)) return null;
  return throws ? "A throw must be all one suit" : "Lead a single, a pair, or a tractor (consecutive pairs) of one suit";
}

function leadPairs(lead: Card[], ctx: TrumpContext): number {
  return classify(lead, ctx)?.pairs ?? decompose(lead, ctx).reduce((sum, c) => sum + c.pairs, 0);
}

function tractorLead(lead: Card[], ctx: TrumpContext): number {
  const pairs = classify(lead, ctx)?.pairs ?? 0;
  return pairs >= 2 ? pairs : 0;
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
  const k = leadPairs(lead, ctx);
  if (k === 0) return null;
  const t = tractorLead(lead, ctx);
  if (t && tractorsOf(inSuit, ctx, t).length > 0) {
    const shape = classify(play, ctx);
    if (!shape || shape.pairs !== t) return "You have a matching tractor, so you must play it";
    return null;
  }
  const required = Math.min(k, pairsOf(inSuit).length);
  if (pairsOf(play).length < required) return `You must play ${required} pair${required > 1 ? "s" : ""} of ${suitName(suit)}`;
  return null;
}

function beatsComponent(hand: Card[], component: Component, suit: EffSuit, ctx: TrumpContext): boolean {
  const inSuit = hand.filter((c) => effSuit(c, ctx) === suit);
  const value = (c: Card) => cardValue(c, ctx);
  if (component.pairs === 0) return inSuit.some((c) => value(c) > component.top);
  if (component.pairs === 1) return pairsOf(inSuit).some((p) => value(p[0]) > component.top);
  return tractorsOf(inSuit, ctx, component.pairs).some((t) => Math.max(...t.map(value)) > component.top);
}

export function throwBeatenBy(cards: Card[], others: Card[], ctx: TrumpContext): boolean {
  const suit = effSuit(cards[0], ctx);
  return decompose(cards, ctx).some((c) => beatsComponent(others, c, suit, ctx));
}

export function throwBlocker(cards: Card[], seat: number, hands: Card[][], ctx: TrumpContext): number | null {
  for (let i = 1; i < 4; i++) {
    const other = (seat + i) % 4;
    if (throwBeatenBy(cards, hands[other], ctx)) return other;
  }
  return null;
}

export function lowestCard(cards: Card[], ctx: TrumpContext): Card {
  return [...cards].sort((a, b) => cardValue(a, ctx) - cardValue(b, ctx))[0];
}

function throwWinner(trick: Play[], ctx: TrumpContext): number {
  const lead = trick[0].cards;
  if (effSuit(lead[0], ctx) === "T") return trick[0].seat;
  const components = decompose(lead, ctx);
  const pairs = components.reduce((sum, c) => sum + c.pairs, 0);
  const tractors = components.filter((c) => c.pairs >= 2).map((c) => c.pairs);
  let best = trick[0].seat;
  let bestTop = -1;
  for (const play of trick.slice(1)) {
    if (!play.cards.every((c) => isTrump(c, ctx))) continue;
    if (pairsOf(play.cards).length < pairs) continue;
    if (tractors.some((k) => tractorsOf(play.cards, ctx, k).length === 0)) continue;
    const top = Math.max(...play.cards.map((c) => cardValue(c, ctx)));
    if (top > bestTop) {
      best = play.seat;
      bestTop = top;
    }
  }
  return best;
}

export function trickWinner(trick: Play[], ctx: TrumpContext): number {
  let best = trick[0];
  const leadShape = classify(best.cards, ctx);
  if (!leadShape) return throwWinner(trick, ctx);
  let bestShape = leadShape;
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

export function playGuide(
  hand: Card[],
  selected: Card[],
  lead: Card[] | null,
  ctx: TrumpContext,
  throws: boolean,
): PlayGuide {
  if (!lead) {
    if (throws) {
      const playable = selected.length ? ids(hand.filter((c) => effSuit(c, ctx) === effSuit(selected[0], ctx))) : ids(hand);
      return { playable, required: new Set(), hint: "Lead a single, a pair, a tractor, or throw several cards of one suit" };
    }
    const playable = selected.length ? compatible(leadOptions(hand, ctx), selected, []) : ids(hand);
    return { playable, required: new Set(), hint: "Lead a single, a pair, or a tractor" };
  }
  const n = lead.length;
  const suit = effSuit(lead[0], ctx);
  const name = suitName(suit);
  const inSuit = hand.filter((c) => effSuit(c, ctx) === suit);
  const k = leadPairs(lead, ctx);
  if (inSuit.length <= n) {
    const rest = n - inSuit.length;
    const hint =
      inSuit.length === 0
        ? `You're out of ${name}: play any ${n} card${n > 1 ? "s" : ""}${suit !== "T" ? " (trump to win)" : ""}`
        : `Play all ${inSuit.length} of your ${name}${rest ? `, plus ${rest} more of anything` : ""}`;
    return { playable: ids(hand), required: ids(inSuit), hint };
  }
  if (k === 0) {
    return { playable: ids(inSuit), required: new Set(), hint: n === 1 ? `Follow with one ${name.replace(/s$/, "")}` : `Play any ${n} ${name}` };
  }
  const t = tractorLead(lead, ctx);
  const tractors = t ? tractorsOf(inSuit, ctx, t) : [];
  if (tractors.length) {
    return { playable: compatible(tractors, selected, inSuit), required: new Set(), hint: `You must play a ${t}-pair tractor of ${name}` };
  }
  const pairs = pairsOf(inSuit);
  const pairWord = `pair${k > 1 ? "s" : ""}`;
  if (pairs.length >= k) {
    if (n === k * 2) return { playable: ids(pairs.flat()), required: new Set(), hint: `You must play ${k} ${pairWord} of ${name}` };
    return { playable: ids(inSuit), required: new Set(), hint: `Play ${n} ${name}, including ${k} ${pairWord}` };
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
