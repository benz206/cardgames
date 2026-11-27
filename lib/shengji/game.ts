import { Card, SUIT_SYMBOL, Suit, TrumpContext, createDeck, totalPoints } from "./cards";
import { botBury, botDeclare, botFollow, botLead, unseenCards } from "./bot";
import { Declaration, DeclareOption, Play, followError, leadError, team, trickWinner } from "./rules";

export const HUMAN = 0;
export const SEAT_NAMES = ["You", "East", "North", "West"];
export const KITTY_SIZE = 8;
const FULL_DECK = createDeck();

export type Phase = "idle" | "dealing" | "declaring" | "burying" | "playing" | "roundEnd" | "gameOver";

export interface RoundResult {
  attackerPoints: number;
  kittyPoints: number;
  kittyMultiplier: number;
  kittyAwarded: number;
  defendersHold: boolean;
  steps: number;
  summary: string;
}

export interface GameState {
  phase: Phase;
  levels: [number, number];
  round: number;
  dealer: number | null;
  nextDealer: number;
  trumpRank: number;
  trumpSuit: Suit | null;
  declaration: Declaration | null;
  deck: Card[];
  dealSeat: number;
  hands: Card[][];
  kitty: Card[];
  trick: Play[];
  turn: number;
  lastTrick: Play[] | null;
  lastWinner: number | null;
  attackerPoints: number;
  playedIds: number[];
  result: RoundResult | null;
  message: string;
}

export type Action =
  | { type: "newGame"; deck: Card[] }
  | { type: "nextRound"; deck: Card[] }
  | { type: "deal"; count: number }
  | { type: "declare"; seat: number; option: DeclareOption }
  | { type: "finishDeclaring" }
  | { type: "bury"; cardIds: number[] }
  | { type: "play"; seat: number; cardIds: number[] }
  | { type: "collectTrick" };

export const initialState: GameState = {
  phase: "idle",
  levels: [2, 2],
  round: 0,
  dealer: null,
  nextDealer: 0,
  trumpRank: 2,
  trumpSuit: null,
  declaration: null,
  deck: [],
  dealSeat: 0,
  hands: [[], [], [], []],
  kitty: [],
  trick: [],
  turn: 0,
  lastTrick: null,
  lastWinner: null,
  attackerPoints: 0,
  playedIds: [],
  result: null,
  message: "",
};

export const trumpContext = (s: GameState): TrumpContext => ({ rank: s.trumpRank, suit: s.trumpSuit });

function describeDeclaration(d: Declaration): string {
  const what = d.suit === null ? "no trump" : `${SUIT_SYMBOL[d.suit]} as trump`;
  return `${SEAT_NAMES[d.seat]} declared ${what}${d.strength >= 2 ? " with a pair" : ""}`;
}

function applyDeclaration(s: GameState, seat: number, option: DeclareOption): GameState {
  const declaration = { ...option, seat };
  return { ...s, declaration, trumpSuit: option.suit, message: describeDeclaration(declaration) };
}

function botsRespond(s: GameState): GameState {
  let state = s;
  for (const seat of [1, 2, 3]) {
    const option = botDeclare(state.hands[seat], seat, state.trumpRank, state.declaration);
    if (option) state = applyDeclaration(state, seat, option);
  }
  return state;
}

function startRound(s: GameState, deck: Card[], dealer: number | null, levels: [number, number]): GameState {
  return {
    ...initialState,
    phase: "dealing",
    levels,
    round: s.round + 1,
    dealer,
    nextDealer: dealer ?? 0,
    trumpRank: dealer === null ? levels[0] : levels[team(dealer)],
    deck,
    dealSeat: dealer ?? 0,
    message: "Dealing… declare trump by showing a card of the trump rank",
  };
}

function scoreRound(points: number): { defendersHold: boolean; steps: number } {
  if (points === 0) return { defendersHold: true, steps: 3 };
  if (points < 40) return { defendersHold: true, steps: 2 };
  if (points < 80) return { defendersHold: true, steps: 1 };
  if (points < 120) return { defendersHold: false, steps: 0 };
  return { defendersHold: false, steps: Math.floor((points - 120) / 40) + 1 };
}

function endRound(s: GameState, lastWinner: number, lastTrick: Play[]): GameState {
  const dealer = s.dealer!;
  const attackersTookLast = team(lastWinner) !== team(dealer);
  const kittyPoints = totalPoints(s.kitty);
  const kittyMultiplier = 2 * lastTrick[0].cards.length;
  const kittyAwarded = attackersTookLast ? kittyPoints * kittyMultiplier : 0;
  const attackerPoints = s.attackerPoints + kittyAwarded;
  const { defendersHold, steps } = scoreRound(attackerPoints);
  const winningTeam = defendersHold ? team(dealer) : 1 - team(dealer);
  const levels: [number, number] = [...s.levels];
  levels[winningTeam] += steps;
  const nextDealer = defendersHold ? (dealer + 2) % 4 : (dealer + 1) % 4;
  const usName = winningTeam === team(HUMAN) ? "Your team" : "East & West";
  const summary = defendersHold
    ? `${usName} defended with the attackers on ${attackerPoints} points${steps ? `, going up ${steps} level${steps > 1 ? "s" : ""}` : ""}.`
    : `${usName} took ${attackerPoints} points and become the defenders${steps ? `, going up ${steps} level${steps > 1 ? "s" : ""}` : ""}.`;
  const gameOver = levels[winningTeam] > 14;
  return {
    ...s,
    phase: gameOver ? "gameOver" : "roundEnd",
    levels,
    nextDealer,
    attackerPoints,
    lastTrick,
    lastWinner,
    trick: [],
    result: { attackerPoints, kittyPoints, kittyMultiplier, kittyAwarded, defendersHold, steps, summary },
    message: gameOver ? `${usName} won the game!` : summary,
  };
}

export function gameReducer(s: GameState, action: Action): GameState {
  switch (action.type) {
    case "newGame":
      return startRound(initialState, action.deck, null, [2, 2]);
    case "nextRound":
      return startRound(s, action.deck, s.nextDealer, s.levels);
    case "deal": {
      if (s.phase !== "dealing") return s;
      let state = s;
      for (let i = 0; i < action.count && state.deck.length > KITTY_SIZE; i++) {
        const [card, ...deck] = state.deck;
        const hands = state.hands.map((h, seat) => (seat === state.dealSeat ? [...h, card] : h));
        state = botsRespond({ ...state, deck, hands, dealSeat: (state.dealSeat + 1) % 4 });
      }
      if (state.deck.length === KITTY_SIZE) {
        state = { ...state, phase: "declaring", kitty: state.deck, deck: [] };
      }
      return state;
    }
    case "declare": {
      if (s.phase !== "dealing" && s.phase !== "declaring") return s;
      const state = applyDeclaration(s, action.seat, action.option);
      return action.seat === HUMAN ? botsRespond(state) : state;
    }
    case "finishDeclaring": {
      if (s.phase !== "declaring") return s;
      let { dealer, trumpSuit, message } = s;
      if (!s.declaration) {
        const flipped = s.kitty.find((c) => c.suit !== "J");
        trumpSuit = (flipped?.suit as Suit | undefined) ?? null;
        dealer = dealer ?? HUMAN;
        message = `Nobody declared, so trump was flipped from the kitty: ${trumpSuit ? SUIT_SYMBOL[trumpSuit] : "no trump"}`;
      } else {
        dealer = dealer ?? s.declaration.seat;
      }
      const hands = s.hands.map((h, seat) => (seat === dealer ? [...h, ...s.kitty] : h));
      return {
        ...s,
        phase: "burying",
        dealer,
        nextDealer: dealer,
        trumpSuit,
        hands,
        kitty: [],
        message: `${message}. ${dealer === HUMAN ? "You pick" : `${SEAT_NAMES[dealer]} picks`} up the kitty.`,
      };
    }
    case "bury": {
      if (s.phase !== "burying" || action.cardIds.length !== KITTY_SIZE) return s;
      const dealer = s.dealer!;
      const buried = new Set(action.cardIds);
      const kitty = s.hands[dealer].filter((c) => buried.has(c.id));
      if (kitty.length !== KITTY_SIZE) return s;
      const hands = s.hands.map((h, seat) => (seat === dealer ? h.filter((c) => !buried.has(c.id)) : h));
      return { ...s, phase: "playing", hands, kitty, turn: dealer, message: `${SEAT_NAMES[dealer]} lead${dealer === HUMAN ? "" : "s"} the first trick` };
    }
    case "play": {
      if (s.phase !== "playing" || action.seat !== s.turn || s.trick.length === 4) return s;
      const hand = s.hands[action.seat];
      const chosen = new Set(action.cardIds);
      const cards = hand.filter((c) => chosen.has(c.id));
      if (cards.length !== action.cardIds.length) return s;
      const ctx = trumpContext(s);
      const error = s.trick.length === 0 ? leadError(cards, ctx) : followError(cards, hand, s.trick[0].cards, ctx);
      if (error) return { ...s, message: error };
      const hands = s.hands.map((h, seat) => (seat === action.seat ? h.filter((c) => !chosen.has(c.id)) : h));
      return {
        ...s,
        hands,
        trick: [...s.trick, { seat: action.seat, cards }],
        turn: (s.turn + 1) % 4,
        playedIds: [...s.playedIds, ...action.cardIds],
        message: "",
      };
    }
    case "collectTrick": {
      if (s.phase !== "playing" || s.trick.length !== 4) return s;
      const winner = trickWinner(s.trick, trumpContext(s));
      const points = totalPoints(s.trick.flatMap((p) => p.cards));
      const attackersWon = team(winner) !== team(s.dealer!);
      const state = { ...s, attackerPoints: s.attackerPoints + (attackersWon ? points : 0) };
      if (s.hands.every((h) => h.length === 0)) return endRound(state, winner, s.trick);
      return {
        ...state,
        trick: [],
        lastTrick: s.trick,
        lastWinner: winner,
        turn: winner,
        message: `${SEAT_NAMES[winner]} won the trick${points ? ` (${points} points${attackersWon ? " to the attackers" : ", saved"})` : ""}`,
      };
    }
  }
}

export function botPlay(s: GameState, seat: number): Card[] {
  const ctx = trumpContext(s);
  const hand = s.hands[seat];
  const known = new Set([...s.playedIds, ...hand.map((c) => c.id), ...(seat === s.dealer ? s.kitty.map((c) => c.id) : [])]);
  const unseen = unseenCards(FULL_DECK, known);
  if (s.trick.length === 0) return botLead(hand, ctx, unseen, team(seat) === team(s.dealer!));
  return botFollow(hand, s.trick, seat, ctx, unseen);
}

export function botBuryFor(s: GameState): number[] {
  return botBury(s.hands[s.dealer!], trumpContext(s)).map((c) => c.id);
}

export function currentWinner(s: GameState): number | null {
  return s.trick.length ? trickWinner(s.trick, trumpContext(s)) : null;
}
