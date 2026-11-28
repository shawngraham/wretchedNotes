// Pure data types for the WretchedNotes engine. No React Native or sn-plugin-lib imports here.

export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
export const SUITS: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
export const RANKS: string[] = ['A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2'];

export interface CardPrompt {
  id: string; // "suit:rank"
  suit: Suit;
  rank: string;
  title: string;
  text: string;
  question: string;
  tokens: number; // delta applied to the counter after the player confirms
  blocks: number; // number of tower pulls the player must make
  special: string | null;
}

export interface Effect {
  tokens: number;
  message: string;
}

export interface RollCheckRule {
  type: 'roll_check';
  count: number; // dice
  sides: number;
  successValue: number; // total >= this is a success
  onSuccess: Effect;
  onFailure: Effect;
}

export interface TowerBand {
  band: string;
  maxPool: number;
  failOn: number;
}

export interface WinEnding {
  type: string; // "deck_empty"
  checks: string[]; // "tokens_positive", "stability_above_zero"
  message: string;
}

export interface EndingVariant {
  title: string;
  text: string;
}

export interface LoseEnding {
  type: string; // "stability_zero" | "tokens_zero"
  message: string;
  variants: EndingVariant[];
}

export interface GameDefinition {
  schemaVersion: 1;
  id: string;
  title: string;
  subtitle: string;
  author: string;
  version: string;
  system: string;
  playerCount: number;
  premise: string;
  language: string;
  license: string;
  introduction: string;
  openingPrompt: string;
  panels: { oracle: boolean; cards: boolean; tower: boolean; tokens: boolean };
  deck: { reshuffle: boolean; showRemaining: boolean; trackHistory: boolean; includeJokers: boolean };
  labels: {
    suits: Record<Suit, { name: string; description: string }>;
    turnFlavor: string;
    newGame: string;
    turnDice: string;
  };
  oracle: {
    binary: { split: number; negative: string; positive: string };
    interpret: { max: number; label: string }[];
  };
  tower: {
    startingPool: number;
    label: string;
    description: string;
    thresholds: TowerBand[]; // sorted ascending by maxPool
    messages: Record<string, string[]>;
    collapseText: string;
  };
  salvation: {
    start: number;
    direction: string;
    label: string;
    description: string;
    allowNegative: boolean;
    step: number;
    manualAdjust: boolean;
  };
  special: {
    aceOfHearts: RollCheckRule | null;
    queenTracker: { threshold: number; ending: EndingVariant | null } | null;
  };
  turn: { dice: number; min: number; max: number }; // roll `dice` d6, clamp to min..max = cards to draw
  endings: { win: WinEnding[]; lose: LoseEnding[] };
  cardOrder: string[]; // ids in canonical order
  cards: Record<string, CardPrompt>;
}

export interface LogEntry {
  seq: number;
  turn: number;
  kind: string;
  text: string;
}

export interface TurnCard {
  id: string;
  resolved: boolean;
}

export interface TurnState {
  number: number;
  dice: number[];
  sum: number;
  count: number; // cards rolled for this turn
  drawn: number; // count of cards resolved so far this turn
  cards: TurnCard[]; // all cards pulled for this turn
}


export interface CardState {
  id: string;
  tokenApplied: boolean;
  pullsDone: number;
  pullsRequired: number;
  special: null | { resolved: boolean; roll: number | null; success: boolean | null };
}

export interface EndedState {
  outcome: 'win' | 'lose' | 'neutral';
  type: string;
  title: string;
  text: string;
  variantIndex: number | null;
  variantCount: number;
}

export interface SessionState {
  schemaVersion: 1;
  gameId: string;
  gameVersion: string;
  startedAt: string;
  seed: number;
  rng: number;
  draw: string[]; // top of pile is the END of the array
  discard: string[];
  cycles: number;
  pool: number;
  tokens: number;
  queenCount: number;
  turnNumber: number;
  turn: TurnState | null;
  card: CardState | null;
  ended: EndedState | null;
  log: LogEntry[];
}

export type Phase = 'roll' | 'choose' | 'card' | 'ended';

export class EngineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EngineError';
  }
}
