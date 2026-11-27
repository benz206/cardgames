export type Suit = "S" | "H" | "C" | "D";
export type CardSuit = Suit | "J";
export type EffSuit = Suit | "T";

export interface Card {
  id: number;
  suit: CardSuit;
  rank: number;
}

export interface TrumpContext {
  rank: number;
  suit: Suit | null;
}

export const SUITS: Suit[] = ["S", "H", "C", "D"];
export const SMALL_JOKER = 15;
export const BIG_JOKER = 16;

export const SUIT_SYMBOL: Record<CardSuit, string> = { S: "♠", H: "♥", C: "♣", D: "♦", J: "★" };

const SUIT_ORDER: Record<EffSuit | "J", number> = { T: 0, J: 0, S: 1, H: 2, C: 3, D: 4 };

export function createDeck(): Card[] {
  const cards: Card[] = [];
  let id = 0;
  for (let d = 0; d < 2; d++) {
    for (const suit of SUITS) {
      for (let rank = 2; rank <= 14; rank++) cards.push({ id: id++, suit, rank });
    }
    cards.push({ id: id++, suit: "J", rank: SMALL_JOKER });
    cards.push({ id: id++, suit: "J", rank: BIG_JOKER });
  }
  return cards;
}

export function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function rankLabel(rank: number): string {
  return { 11: "J", 12: "Q", 13: "K", 14: "A" }[rank] ?? String(rank);
}

export function isRed(card: Card): boolean {
  return card.suit === "H" || card.suit === "D" || (card.suit === "J" && card.rank === BIG_JOKER);
}

export function isTrump(card: Card, ctx: TrumpContext): boolean {
  return card.suit === "J" || card.rank === ctx.rank || card.suit === ctx.suit;
}

export function effSuit(card: Card, ctx: TrumpContext): EffSuit {
  return isTrump(card, ctx) ? "T" : (card.suit as Suit);
}

export function cardValue(card: Card, ctx: TrumpContext): number {
  const hasSuit = ctx.suit !== null;
  if (card.suit === "J") return (card.rank === BIG_JOKER ? 14 : 13) + (hasSuit ? 1 : 0);
  if (card.rank === ctx.rank) return hasSuit && card.suit === ctx.suit ? 13 : 12;
  return card.rank < ctx.rank ? card.rank - 2 : card.rank - 3;
}

export function cardPoints(card: Card): number {
  if (card.rank === 5) return 5;
  if (card.rank === 10 || card.rank === 13) return 10;
  return 0;
}

export function totalPoints(cards: Card[]): number {
  return cards.reduce((sum, c) => sum + cardPoints(c), 0);
}

export function cardKey(card: Card): string {
  return `${card.suit}${card.rank}`;
}

export function pairsOf(cards: Card[]): Card[][] {
  const groups = new Map<string, Card[]>();
  for (const c of cards) groups.set(cardKey(c), [...(groups.get(cardKey(c)) ?? []), c]);
  return [...groups.values()].filter((g) => g.length >= 2).map((g) => [g[0], g[1]]);
}

export function tractorsOf(cards: Card[], ctx: TrumpContext, length: number): Card[][] {
  const bySuit = new Map<EffSuit, Map<number, Card[][]>>();
  for (const pair of pairsOf(cards)) {
    const suit = effSuit(pair[0], ctx);
    const value = cardValue(pair[0], ctx);
    const byValue = bySuit.get(suit) ?? new Map<number, Card[][]>();
    byValue.set(value, [...(byValue.get(value) ?? []), pair]);
    bySuit.set(suit, byValue);
  }
  const out: Card[][] = [];
  for (const byValue of bySuit.values()) {
    for (const start of byValue.keys()) {
      let chains: Card[][] = [[]];
      for (let i = 0; i < length && chains.length; i++) {
        const options = byValue.get(start + i) ?? [];
        chains = chains.flatMap((chain) => options.map((pair) => [...chain, ...pair]));
      }
      out.push(...chains);
    }
  }
  return out;
}

export interface Shape {
  suit: EffSuit;
  pairs: number;
  top: number;
}

export function classify(cards: Card[], ctx: TrumpContext): Shape | null {
  if (cards.length === 0) return null;
  const suit = effSuit(cards[0], ctx);
  if (cards.some((c) => effSuit(c, ctx) !== suit)) return null;
  if (cards.length === 1) return { suit, pairs: 0, top: cardValue(cards[0], ctx) };
  const pairs = pairsOf(cards);
  if (pairs.length * 2 !== cards.length) return null;
  const values = pairs.map((p) => cardValue(p[0], ctx)).sort((a, b) => a - b);
  for (let i = 1; i < values.length; i++) if (values[i] !== values[i - 1] + 1) return null;
  return { suit, pairs: pairs.length, top: values[values.length - 1] };
}

export function sortHand(cards: Card[], ctx: TrumpContext): Card[] {
  return [...cards].sort(
    (a, b) =>
      SUIT_ORDER[effSuit(a, ctx)] - SUIT_ORDER[effSuit(b, ctx)] ||
      cardValue(b, ctx) - cardValue(a, ctx) ||
      SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit] ||
      a.id - b.id,
  );
}

export function suitName(suit: EffSuit): string {
  return { T: "trump", S: "spades", H: "hearts", C: "clubs", D: "diamonds" }[suit];
}

export function cardName(card: Card): string {
  if (card.suit === "J") return card.rank === BIG_JOKER ? "Big Joker" : "Small Joker";
  return `${rankLabel(card.rank)}${SUIT_SYMBOL[card.suit]}`;
}

export interface Component {
  cards: Card[];
  pairs: number;
  top: number;
}

export function decompose(cards: Card[], ctx: TrumpContext): Component[] {
  const value = (c: Card) => cardValue(c, ctx);
  const pairs = pairsOf(cards).sort((a, b) => value(a[0]) - value(b[0]));
  const inPairs = new Set(pairs.flat().map((c) => c.id));
  const components: Component[] = [];
  const extra: Card[][] = [];
  let run: Card[][] = [];
  const flush = () => {
    if (run.length) components.push({ cards: run.flat(), pairs: run.length, top: value(run[run.length - 1][0]) });
    run = [];
  };
  for (const pair of pairs) {
    const last = run.length ? value(run[run.length - 1][0]) : null;
    if (last === null || value(pair[0]) === last + 1) run.push(pair);
    else if (value(pair[0]) === last) extra.push(pair);
    else {
      flush();
      run = [pair];
    }
  }
  flush();
  for (const pair of extra) components.push({ cards: pair, pairs: 1, top: value(pair[0]) });
  for (const c of cards) if (!inPairs.has(c.id)) components.push({ cards: [c], pairs: 0, top: value(c) });
  return components;
}
