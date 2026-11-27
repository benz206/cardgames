import {
  Card,
  EffSuit,
  TrumpContext,
  cardPoints,
  cardValue,
  classify,
  effSuit,
  isTrump,
  pairsOf,
  tractorsOf,
  totalPoints,
} from "./cards";
import { Declaration, DeclareOption, Play, declareOptions, team, throwBeatenBy, trickWinner } from "./rules";

function cost(cards: Card[], ctx: TrumpContext): number {
  return cards.reduce((sum, c) => sum + cardValue(c, ctx) + (isTrump(c, ctx) ? 16 : 0) + cardPoints(c) * 3, 0);
}

const byCost = (ctx: TrumpContext) => (a: Card, b: Card) => cost([a], ctx) - cost([b], ctx);

function combinations<T>(items: T[], k: number): T[][] {
  if (k === 0) return [[]];
  if (items.length < k) return [];
  const [first, ...rest] = items;
  return [...combinations(rest, k - 1).map((c) => [first, ...c]), ...combinations(rest, k)];
}

export function legalFollows(hand: Card[], lead: Card[], ctx: TrumpContext): Card[][] {
  const n = lead.length;
  const suit = effSuit(lead[0], ctx);
  const shape = classify(lead, ctx);
  const k = shape?.pairs ?? pairsOf(lead).length;
  const inSuit = hand.filter((c) => effSuit(c, ctx) === suit);
  const fills = (pool: Card[], need: number): Card[][] => {
    const junk = [...pool].sort(byCost(ctx)).slice(0, need);
    const points = [...pool].sort((a, b) => cardPoints(b) - cardPoints(a) || byCost(ctx)(a, b)).slice(0, need);
    return [junk, points];
  };

  if (inSuit.length <= n) {
    const others = hand.filter((c) => effSuit(c, ctx) !== suit);
    const options = fills(others, n - inSuit.length).map((f) => [...inSuit, ...f]);
    if (inSuit.length === 0 && suit !== "T") {
      const trumps = others.filter((c) => isTrump(c, ctx));
      if (!shape) {
        if (trumps.length >= n) options.push([...trumps].sort(byCost(ctx)).slice(0, n));
      } else if (k === 0) options.push(...trumps.map((c) => [c]));
      else if (k === 1) options.push(...pairsOf(trumps));
      else options.push(...tractorsOf(trumps, ctx, k));
    }
    return options;
  }
  if (k === 0) return n === 1 ? inSuit.map((c) => [c]) : fills(inSuit, n);
  const tractors = shape && k >= 2 ? tractorsOf(inSuit, ctx, k) : [];
  if (tractors.length) return tractors;
  const pairs = pairsOf(inSuit);
  const withFill = (chosen: Card[][]) => {
    const used = new Set(chosen.flat().map((c) => c.id));
    const rest = inSuit.filter((c) => !used.has(c.id));
    const need = n - chosen.length * 2;
    return need ? fills(rest, need).map((f) => [...chosen.flat(), ...f]) : [chosen.flat()];
  };
  if (pairs.length >= k) return combinations(pairs, k).slice(0, 300).flatMap(withFill);
  return withFill(pairs);
}

function higherUnseen(card: Card, unseen: Card[], ctx: TrumpContext, needPair: boolean): boolean {
  const suit = effSuit(card, ctx);
  const value = cardValue(card, ctx);
  const higher = unseen.filter((u) => effSuit(u, ctx) === suit && cardValue(u, ctx) > value);
  return needPair ? pairsOf(higher).length > 0 : higher.length > 0;
}

export function botLead(hand: Card[], ctx: TrumpContext, unseen: Card[], defending: boolean, throws: boolean): Card[] {
  const plain = hand.filter((c) => !isTrump(c, ctx));
  const trumps = hand.filter((c) => isTrump(c, ctx));

  if (throws) {
    const suits = [...new Set(hand.map((c) => effSuit(c, ctx)))].sort((a, b) => (a === "T" ? 1 : 0) - (b === "T" ? 1 : 0));
    for (const suit of suits) {
      const cards = hand.filter((c) => effSuit(c, ctx) === suit);
      if (cards.length >= 2 && !classify(cards, ctx) && !throwBeatenBy(cards, unseen, ctx)) return cards;
    }
  }

  for (let k = 4; k >= 2; k--) {
    const tractors = tractorsOf(plain, ctx, k);
    if (tractors.length) return tractors[0];
  }
  const bossPairs = pairsOf(plain).filter((p) => !higherUnseen(p[0], unseen, ctx, true));
  if (bossPairs.length) return bossPairs.sort((a, b) => cost(b, ctx) - cost(a, ctx))[0];
  const bossSingles = plain.filter((c) => !higherUnseen(c, unseen, ctx, false));
  if (bossSingles.length) return [bossSingles.sort((a, b) => cardValue(b, ctx) - cardValue(a, ctx))[0]];

  if (defending && trumps.length >= 8) {
    const trumpPairs = pairsOf(trumps).filter((p) => cardPoints(p[0]) === 0);
    if (trumpPairs.length) return trumpPairs.sort((a, b) => cost(a, ctx) - cost(b, ctx))[0];
  }
  if (plain.length) {
    const counts = new Map<EffSuit, number>();
    for (const c of plain) counts.set(effSuit(c, ctx), (counts.get(effSuit(c, ctx)) ?? 0) + 1);
    const ranked = [...plain].sort(
      (a, b) =>
        cardPoints(a) - cardPoints(b) ||
        counts.get(effSuit(a, ctx))! - counts.get(effSuit(b, ctx))! ||
        cardValue(a, ctx) - cardValue(b, ctx),
    );
    return [ranked[0]];
  }
  const trumpPairs = pairsOf(trumps);
  if (trumpPairs.length) return trumpPairs.sort((a, b) => cost(a, ctx) - cost(b, ctx))[0];
  return [[...trumps].sort(byCost(ctx))[0]];
}

export function botFollow(hand: Card[], trick: Play[], seat: number, ctx: TrumpContext, unseen: Card[]): Card[] {
  const candidates = legalFollows(hand, trick[0].cards, ctx);
  const winnerSeat = trickWinner(trick, ctx);
  const last = trick.length === 3;
  const trickPoints = totalPoints(trick.flatMap((p) => p.cards));
  const cheapest = (list: Card[][], weight = 1) =>
    [...list].sort((a, b) => cost(a, ctx) + totalPoints(a) * weight - (cost(b, ctx) + totalPoints(b) * weight))[0];

  if (team(winnerSeat) === team(seat)) {
    const winning = trick.find((p) => p.seat === winnerSeat)!.cards;
    const safe = last || !winning.some((c) => higherUnseen(c, unseen, ctx, winning.length > 1));
    if (safe) return [...candidates].sort((a, b) => totalPoints(b) - totalPoints(a) || cost(a, ctx) - cost(b, ctx))[0];
    return cheapest(candidates, 10);
  }
  const winners = candidates.filter((c) => trickWinner([...trick, { seat, cards: c }], ctx) === seat);
  if (winners.length) {
    const best = cheapest(winners);
    const wasteful = !last && trickPoints === 0 && best.some((c) => isTrump(c, ctx) && cardValue(c, ctx) >= 12);
    if (!wasteful) return best;
  }
  return cheapest(candidates, 10);
}

export function botBury(hand: Card[], ctx: TrumpContext): Card[] {
  const counts = new Map<string, number>();
  for (const c of hand) counts.set(effSuit(c, ctx), (counts.get(effSuit(c, ctx)) ?? 0) + 1);
  const paired = new Set(pairsOf(hand).flat().map((c) => c.id));
  const score = (c: Card) =>
    (isTrump(c, ctx) ? 100 : 0) +
    cardValue(c, ctx) +
    cardPoints(c) * 2 +
    (paired.has(c.id) ? 12 : 0) +
    counts.get(effSuit(c, ctx))! * 1.5 +
    (cardValue(c, ctx) >= 11 ? 20 : 0);
  return [...hand].sort((a, b) => score(a) - score(b)).slice(0, 8);
}

export function botDeclare(hand: Card[], seat: number, rank: number, current: Declaration | null): DeclareOption | null {
  if (hand.length < 6) return null;
  if (current && team(current.seat) === team(seat)) return null;
  const options = declareOptions(hand, rank, current);
  let best: DeclareOption | null = null;
  let bestScore = 0;
  for (const option of options) {
    if (option.suit === null) {
      if (current) return option;
      continue;
    }
    const ctx = { rank, suit: option.suit };
    const share = hand.filter((c) => isTrump(c, ctx)).length / hand.length;
    const threshold = option.strength === 1 ? 0.33 : 0.3;
    if (share >= threshold && share > bestScore) {
      best = option;
      bestScore = share;
    }
  }
  return best;
}

export function unseenCards(all: Card[], known: Set<number>): Card[] {
  return all.filter((c) => !known.has(c.id));
}
