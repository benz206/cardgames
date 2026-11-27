import { Card, SUIT_SYMBOL, Suit, TrumpContext, cardPoints, classify, createDeck, rankLabel, totalPoints } from "./cards";
import { botBury, botDeclare, botFollow, botLead, unseenCards } from "./bot";
import {
  Declaration,
  DeclareOption,
  Play,
  followError,
  isThrow,
  leadError,
  lowestCard,
  team,
  throwBlocker,
  trickWinner,
} from "./rules";

export const HUMAN = 0;
export const KITTY_SIZE = 8;
export const SEAT_DIRECTIONS = ["South", "East", "North", "West"];
export const BOT_NAMES = ["Mei", "Jun", "Lin", "Hao", "Yan", "Bo", "Xin", "Kai", "Rui", "Tao", "Ning", "Wen"];
export const MUST_PLAY_RANKS = [5, 10, 13, 14];
const FULL_DECK = createDeck();

export const LADDERS = {
  standard: { label: "Full ladder", detail: "2 → A", ranks: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] },
  points: { label: "Point ranks only", detail: "5 → 10 → K → A", ranks: [5, 10, 13, 14] },
};
export type LadderId = keyof typeof LADDERS;

export interface Variant {
  ladder: LadderId;
  mustPlay: boolean;
  throws: boolean;
}

export const DEFAULT_VARIANT: Variant = { ladder: "standard", mustPlay: true, throws: true };

export type Phase = "idle" | "dealing" | "declaring" | "burying" | "playing" | "roundEnd" | "gameOver";

export interface LogEntry {
  id: number;
  seat: number | null;
  text: string;
  cards?: Card[];
  tone?: "trump" | "points" | "result" | "warn";
}

export interface FailedThrow {
  seat: number;
  attempted: Card[];
  blocker: number;
  forced: Card;
}

export interface RoundResult {
  attackerPoints: number;
  kittyPoints: number;
  kittyMultiplier: number;
  kittyAwarded: number;
  defendersHold: boolean;
  winningTeam: number;
  steps: number;
  levelsBefore: [number, number];
  stoppedAt: number | null;
  summary: string;
}

export interface GameState {
  phase: Phase;
  variant: Variant;
  names: string[];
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
  kittyIds: number[];
  trick: Play[];
  turn: number;
  lastTrick: Play[] | null;
  lastWinner: number | null;
  attackerPoints: number;
  pointCards: Card[];
  playedIds: number[];
  failedThrow: FailedThrow | null;
  result: RoundResult | null;
  log: LogEntry[];
}

export type Action =
  | { type: "newGame"; deck: Card[]; names: string[]; variant: Variant }
  | { type: "nextRound"; deck: Card[] }
  | { type: "deal"; count: number }
  | { type: "declare"; seat: number; option: DeclareOption }
  | { type: "finishDeclaring" }
  | { type: "bury"; cardIds: number[] }
  | { type: "play"; seat: number; cardIds: number[] }
  | { type: "collectTrick" };

export const initialState: GameState = {
  phase: "idle",
  variant: DEFAULT_VARIANT,
  names: ["You", "East", "North", "West"],
  levels: [0, 0],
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
  kittyIds: [],
  trick: [],
  turn: 0,
  lastTrick: null,
  lastWinner: null,
  attackerPoints: 0,
  pointCards: [],
  playedIds: [],
  failedThrow: null,
  result: null,
  log: [],
};

export const trumpContext = (s: GameState): TrumpContext => ({ rank: s.trumpRank, suit: s.trumpSuit });

export const ladderRanks = (v: Variant) => LADDERS[v.ladder].ranks;

export function levelLabel(v: Variant, index: number): string {
  const ranks = ladderRanks(v);
  return index >= ranks.length ? "Won" : rankLabel(ranks[index]);
}

export function teamName(s: GameState, t: number): string {
  return t === team(HUMAN) ? `You & ${s.names[2]}` : `${s.names[1]} & ${s.names[3]}`;
}

export function advanceLevel(index: number, steps: number, v: Variant): { index: number; stoppedAt: number | null } {
  const ranks = ladderRanks(v);
  let i = index;
  for (let n = 0; n < steps; n++) {
    i++;
    if (i >= ranks.length) return { index: i, stoppedAt: null };
    if (v.mustPlay && MUST_PLAY_RANKS.includes(ranks[i]) && n < steps - 1) return { index: i, stoppedAt: ranks[i] };
  }
  return { index: i, stoppedAt: null };
}

export const SCORE_LADDER = [
  { from: 0, to: 0, label: "Defenders +3" },
  { from: 5, to: 35, label: "Defenders +2" },
  { from: 40, to: 75, label: "Defenders +1" },
  { from: 80, to: 115, label: "Attackers take over" },
  { from: 120, to: 155, label: "Attackers +1" },
  { from: 160, to: 195, label: "Attackers +2" },
  { from: 200, to: Infinity, label: "Attackers +3" },
];

export function scoreRound(points: number): { defendersHold: boolean; steps: number } {
  if (points === 0) return { defendersHold: true, steps: 3 };
  if (points < 40) return { defendersHold: true, steps: 2 };
  if (points < 80) return { defendersHold: true, steps: 1 };
  if (points < 120) return { defendersHold: false, steps: 0 };
  return { defendersHold: false, steps: Math.floor((points - 120) / 40) + 1 };
}

function addLog(s: GameState, ...entries: Omit<LogEntry, "id">[]): LogEntry[] {
  return [...s.log, ...entries.map((e, i) => ({ ...e, id: s.log.length + i }))];
}

function applyDeclaration(s: GameState, seat: number, option: DeclareOption): GameState {
  const what = option.suit === null ? "no trump" : `${SUIT_SYMBOL[option.suit]} trump`;
  return {
    ...s,
    declaration: { ...option, seat },
    trumpSuit: option.suit,
    log: addLog(s, { seat, text: `declared ${what}`, cards: option.cards, tone: "trump" }),
  };
}

function botsRespond(s: GameState): GameState {
  let state = s;
  for (const seat of [1, 2, 3]) {
    if (state.hands[seat].length < 8) continue;
    const option = botDeclare(state.hands[seat], seat, state.trumpRank, state.declaration);
    if (option) state = applyDeclaration(state, seat, option);
  }
  return state;
}

function startRound(s: GameState, deck: Card[], dealer: number | null): GameState {
  return {
    ...initialState,
    phase: "dealing",
    variant: s.variant,
    names: s.names,
    levels: s.levels,
    round: s.round + 1,
    dealer,
    nextDealer: dealer ?? 0,
    trumpRank: ladderRanks(s.variant)[dealer === null ? s.levels[0] : s.levels[team(dealer)]],
    deck,
    dealSeat: dealer ?? 0,
  };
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
  const advanced = advanceLevel(levels[winningTeam], steps, s.variant);
  levels[winningTeam] = advanced.index;
  const nextDealer = defendersHold ? (dealer + 2) % 4 : (dealer + 1) % 4;
  const name = teamName(s, winningTeam);
  const up = advanced.index - s.levels[winningTeam];
  const summary = defendersHold
    ? `${name} held the attackers to ${attackerPoints} points${up ? ` and go up ${up} level${up > 1 ? "s" : ""}` : ""}.`
    : `${name} scored ${attackerPoints} points and take over as defenders${up ? `, going up ${up} level${up > 1 ? "s" : ""}` : ""}.`;
  const gameOver = levels[winningTeam] >= ladderRanks(s.variant).length;
  const pointCards = attackersTookLast ? [...s.pointCards, ...s.kitty.filter((c) => cardPoints(c) > 0)] : s.pointCards;
  return {
    ...s,
    phase: gameOver ? "gameOver" : "roundEnd",
    levels,
    nextDealer,
    attackerPoints,
    pointCards,
    lastTrick,
    lastWinner,
    trick: [],
    result: {
      attackerPoints,
      kittyPoints,
      kittyMultiplier,
      kittyAwarded,
      defendersHold,
      winningTeam,
      steps,
      levelsBefore: s.levels,
      stoppedAt: advanced.stoppedAt,
      summary,
    },
    log: addLog(s, { seat: null, text: gameOver ? `${name} won the game!` : summary, tone: "result" }),
  };
}

function describePlay(cards: Card[], ctx: TrumpContext, leading: boolean): string {
  const shape = classify(cards, ctx);
  if (leading && !shape) return `threw ${cards.length} cards`;
  const verb = leading ? "led" : "played";
  if (shape?.pairs === 1) return `${verb} a pair`;
  if (shape && shape.pairs >= 2) return `${verb} a ${shape.pairs}-pair tractor`;
  return verb;
}

function playCards(s: GameState, seat: number, cards: Card[], extraLog: Omit<LogEntry, "id">[] = []): GameState {
  const ids = new Set(cards.map((c) => c.id));
  const leading = s.trick.length === 0;
  return {
    ...s,
    hands: s.hands.map((h, i) => (i === seat ? h.filter((c) => !ids.has(c.id)) : h)),
    trick: [...s.trick, { seat, cards }],
    turn: (s.turn + 1) % 4,
    playedIds: [...s.playedIds, ...ids],
    log: addLog(s, ...extraLog, { seat, text: describePlay(cards, trumpContext(s), leading), cards }),
  };
}

export function gameReducer(s: GameState, action: Action): GameState {
  switch (action.type) {
    case "newGame":
      return startRound({ ...initialState, variant: action.variant, names: action.names }, action.deck, null);
    case "nextRound":
      return startRound(s, action.deck, s.nextDealer);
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
      let { dealer, trumpSuit, log } = s;
      if (!s.declaration) {
        const flipped = s.kitty.find((c) => c.suit !== "J");
        trumpSuit = (flipped?.suit as Suit | undefined) ?? null;
        dealer = dealer ?? HUMAN;
        log = addLog(s, {
          seat: null,
          text: `Nobody declared, so trump was flipped from the kitty: ${trumpSuit ? SUIT_SYMBOL[trumpSuit] : "no trump"}`,
          cards: flipped ? [flipped] : undefined,
          tone: "trump",
        });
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
        kittyIds: s.kitty.map((c) => c.id),
        log: [...log, { id: log.length, seat: dealer, text: "picked up the kitty" }],
      };
    }
    case "bury": {
      if (s.phase !== "burying" || action.cardIds.length !== KITTY_SIZE) return s;
      const dealer = s.dealer!;
      const buried = new Set(action.cardIds);
      const kitty = s.hands[dealer].filter((c) => buried.has(c.id));
      if (kitty.length !== KITTY_SIZE) return s;
      const hands = s.hands.map((h, seat) => (seat === dealer ? h.filter((c) => !buried.has(c.id)) : h));
      return {
        ...s,
        phase: "playing",
        hands,
        kitty,
        turn: dealer,
        log: addLog(s, { seat: dealer, text: "buried 8 cards", cards: dealer === HUMAN ? kitty : undefined }),
      };
    }
    case "play": {
      if (s.phase !== "playing" || action.seat !== s.turn || s.trick.length === 4) return s;
      const hand = s.hands[action.seat];
      const chosen = new Set(action.cardIds);
      const cards = hand.filter((c) => chosen.has(c.id));
      if (cards.length !== action.cardIds.length) return s;
      const ctx = trumpContext(s);
      const leading = s.trick.length === 0;
      const error = leading ? leadError(cards, ctx, s.variant.throws) : followError(cards, hand, s.trick[0].cards, ctx);
      if (error) return s;
      if (leading && isThrow(cards, ctx)) {
        const blocker = throwBlocker(cards, action.seat, s.hands, ctx);
        if (blocker !== null) {
          const forced = lowestCard(cards, ctx);
          const failed = { ...s, failedThrow: { seat: action.seat, attempted: cards, blocker, forced } };
          return playCards(failed, action.seat, [forced], [
            { seat: action.seat, text: `tried to throw ${cards.length} cards, but ${s.names[blocker]} can beat it`, cards, tone: "warn" },
          ]);
        }
      }
      return playCards({ ...s, failedThrow: leading ? null : s.failedThrow }, action.seat, cards);
    }
    case "collectTrick": {
      if (s.phase !== "playing" || s.trick.length !== 4) return s;
      const winner = trickWinner(s.trick, trumpContext(s));
      const cards = s.trick.flatMap((p) => p.cards);
      const points = totalPoints(cards);
      const attackersWon = team(winner) !== team(s.dealer!);
      const state: GameState = {
        ...s,
        failedThrow: null,
        attackerPoints: s.attackerPoints + (attackersWon ? points : 0),
        pointCards: attackersWon ? [...s.pointCards, ...cards.filter((c) => cardPoints(c) > 0)] : s.pointCards,
        log: addLog(s, {
          seat: winner,
          text: `won the trick${points ? (attackersWon ? `: +${points} for the attackers` : `, saving ${points}`) : ""}`,
          tone: points && attackersWon ? "points" : undefined,
        }),
      };
      if (s.hands.every((h) => h.length === 0)) return endRound(state, winner, s.trick);
      return { ...state, trick: [], lastTrick: s.trick, lastWinner: winner, turn: winner };
    }
  }
}

export function botPlay(s: GameState, seat: number): Card[] {
  const ctx = trumpContext(s);
  const hand = s.hands[seat];
  const known = new Set([...s.playedIds, ...hand.map((c) => c.id), ...(seat === s.dealer ? s.kitty.map((c) => c.id) : [])]);
  const unseen = unseenCards(FULL_DECK, known);
  if (s.trick.length === 0) return botLead(hand, ctx, unseen, team(seat) === team(s.dealer!), s.variant.throws);
  return botFollow(hand, s.trick, seat, ctx, unseen);
}

export function botBuryFor(s: GameState): number[] {
  return botBury(s.hands[s.dealer!], trumpContext(s)).map((c) => c.id);
}

function noise(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

export function thinkMs(s: GameState, speed: number): number {
  const r = noise(s.round * 997 + s.playedIds.length * 31 + s.turn * 7 + s.trick.length);
  if (s.phase === "burying") return (2200 + r * 1600) * speed;
  const leading = s.trick.length === 0;
  const pressure = totalPoints(s.trick.flatMap((p) => p.cards)) > 0 ? 400 : 0;
  const size = s.trick[0]?.cards.length ?? 1;
  return ((leading ? 1100 : 650) + r * 1300 + pressure + (size - 1) * 180) * speed;
}
