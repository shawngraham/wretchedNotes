// Validates and normalizes a game file (schemaVersion 1) into a GameDefinition.
// Lenient on optional parts (fills defaults and warns), strict on what would break play.
import type {
  CardPrompt,
  EndingVariant,
  GameDefinition,
  LoseEnding,
  RollCheckRule,
  Suit,
  TowerBand,
  WinEnding,
} from './types.ts';
import {RANKS, SUITS} from './types.ts';
import {parseDice} from './rng.ts';
import {balanceWarning} from './balance.ts';

export interface ValidationResult {
  game: GameDefinition | null;
  errors: string[];
  warnings: string[];
}

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
function str(v: unknown, dflt = ''): string {
  return typeof v === 'string' ? v : dflt;
}
function num(v: unknown, dflt: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : dflt;
}
function bool(v: unknown, dflt: boolean): boolean {
  return typeof v === 'boolean' ? v : dflt;
}
function int(v: unknown, dflt: number): number {
  return Math.trunc(num(v, dflt));
}

export const DEFAULT_THRESHOLDS: TowerBand[] = [
  {band: 'critical', maxPool: 20, failOn: 3},
  {band: 'danger', maxPool: 50, failOn: 2},
  {band: 'safe', maxPool: 100, failOn: 1},
];

function parseEffect(v: unknown, dflt: number, dfltMsg: string): {tokens: number; message: string} {
  const o = isObj(v) ? v : {};
  return {tokens: int(o.tokens, dflt), message: str(o.message, dfltMsg)};
}

function parseRollCheck(v: unknown, warnings: string[]): RollCheckRule | null {
  if (!isObj(v)) return null;
  if (v.type !== 'roll_check') {
    warnings.push(`special.aceOfHearts: unsupported type "${String(v.type)}"; card will be treated as a plain card`);
    return null;
  }
  const dice = parseDice(str(v.die, '1d6'));
  if (!dice) {
    warnings.push(`special.aceOfHearts: bad die "${String(v.die)}"; using 1d6`);
  }
  const d = dice ?? {count: 1, sides: 6};
  return {
    type: 'roll_check',
    count: d.count,
    sides: d.sides,
    successValue: int(v.successValue, d.sides),
    onSuccess: parseEffect(v.onSuccess, 1, 'Success.'),
    onFailure: parseEffect(v.onFailure, -1, 'Failure.'),
  };
}

function parseVariants(v: unknown): EndingVariant[] {
  if (!Array.isArray(v)) return [];
  const out: EndingVariant[] = [];
  for (const e of v) {
    if (isObj(e)) out.push({title: str(e.title), text: str(e.text)});
  }
  return out;
}

export function normalizeGame(raw: unknown): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!isObj(raw)) {
    return {game: null, errors: ['Game file is not a JSON object.'], warnings};
  }
  if (raw.schemaVersion !== 1) {
    errors.push(`Unsupported schemaVersion ${String(raw.schemaVersion)} (this plugin reads version 1).`);
  }
  const id = str(raw.id).trim();
  if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(id)) {
    errors.push('id must be 1-64 characters: lowercase letters, digits, "-" or "_".');
  }
  const title = str(raw.title).trim();
  if (!title) errors.push('title is required.');

  // ---- cards ----
  const cards: Record<string, CardPrompt> = {};
  const cardOrder: string[] = [];
  const cp = isObj(raw.cardPrompts) ? raw.cardPrompts : null;
  if (!cp) {
    errors.push('cardPrompts is required.');
  } else {
    for (const suit of SUITS) {
      const bySuit = cp[suit];
      if (!isObj(bySuit)) {
        warnings.push(`cardPrompts.${suit} is missing; that suit will not be in the deck.`);
        continue;
      }
      for (const rank of RANKS) {
        const c = bySuit[rank];
        if (!isObj(c)) {
          warnings.push(`cardPrompts.${suit}.${rank} is missing; that card will not be in the deck.`);
          continue;
        }
        const cid = `${suit}:${rank}`;
        const text = str(c.text);
        const t = str(c.title);
        if (!text && !t) {
          warnings.push(`${cid} has no title or text; skipped.`);
          continue;
        }
        cards[cid] = {
          id: cid,
          suit,
          rank,
          title: t,
          text,
          question: str(c.question),
          tokens: int(c.tokens, 0),
          blocks: Math.max(0, int(c.blocks, 0)),
          special: typeof c.special === 'string' && c.special ? c.special : null,
        };
        cardOrder.push(cid);
      }
    }
    for (const k of Object.keys(cp)) {
      if (!(SUITS as string[]).includes(k)) warnings.push(`cardPrompts.${k} is not a known suit; ignored.`);
    }
    if (cardOrder.length === 0) errors.push('cardPrompts contains no usable cards.');
  }

  // ---- turn ----
  // One die decides how many cards are drawn this turn (as in the W&A SRD). `dice` may be set to 2 by an author.
  const turnRaw = isObj(raw.turn) ? raw.turn : {};
  let tdice = Math.trunc(num(turnRaw.dice, 1));
  if (tdice !== 1 && tdice !== 2) {
    warnings.push('turn.dice must be 1 or 2; using 1.');
    tdice = 1;
  }
  const capMax = 6 * tdice;
  let tmin = Math.max(1, int(turnRaw.min, 1));
  let tmax = Math.max(1, int(turnRaw.max, capMax));
  if (turnRaw.dice === undefined && (tmax > capMax || tmin > 1)) {
    warnings.push(`turn has no "dice" field, so one die is rolled; min ${tmin} / max ${tmax} are clamped to the range of one die.`);
  }
  if (tmax > capMax) tmax = capMax;
  if (tmin > tmax) {
    warnings.push('turn.min is greater than turn.max; swapped.');
    const x = tmin;
    tmin = tmax;
    tmax = x;
  }
  if (turnRaw.mode !== undefined && turnRaw.mode !== 'sum') {
    warnings.push(`turn.mode "${String(turnRaw.mode)}" is not supported; using the sum of the dice.`);
  }

  // ---- tower ----
  const tr = isObj(raw.tower) ? raw.tower : {};
  let thresholds: TowerBand[] = [];
  if (Array.isArray(tr.thresholds)) {
    for (const t of tr.thresholds) {
      if (!isObj(t)) continue;
      const failOn = int(t.failOn, 1);
      const maxPool = int(t.maxPool, 0);
      if (failOn < 1 || failOn > 5 || maxPool < 1) {
        warnings.push('tower.thresholds: entry with out-of-range failOn (1-5) or maxPool (>=1) ignored.');
        continue;
      }
      thresholds.push({band: str(t.band, `band${thresholds.length}`), maxPool, failOn});
    }
  }
  if (thresholds.length === 0) {
    if (tr.thresholds !== undefined) warnings.push('tower.thresholds unusable; using defaults.');
    thresholds = DEFAULT_THRESHOLDS.map(b => ({...b}));
  }
  thresholds.sort((a, b) => a.maxPool - b.maxPool);
  const startingPool = Math.max(1, int(tr.startingPool, 100));
  if (startingPool > 400) warnings.push('tower.startingPool is very large; display may be crowded.');
  const last = thresholds[thresholds.length - 1];
  if (last.maxPool < startingPool) {
    warnings.push('tower.thresholds do not cover the starting pool; widest band extended.');
    last.maxPool = startingPool;
  }
  const messages: Record<string, string[]> = {};
  if (isObj(tr.messages)) {
    for (const [band, list] of Object.entries(tr.messages)) {
      if (Array.isArray(list)) messages[band] = list.filter((x): x is string => typeof x === 'string');
    }
  }

  // ---- counter ----
  const sr = isObj(raw.salvation) ? raw.salvation : {};
  const salvation = {
    start: int(sr.start, 10),
    direction: str(sr.direction, 'free'),
    label: str(sr.label, 'Tokens'),
    description: str(sr.description),
    allowNegative: bool(sr.allowNegative, false),
    step: Math.max(1, int(sr.step, 1)),
    manualAdjust: bool(sr.manualAdjust, true),
  };

  // ---- special ----
  const spr = isObj(raw.special) ? raw.special : {};
  let queenTracker: GameDefinition['special']['queenTracker'] = null;
  if (isObj(spr.queenTracker)) {
    const q = spr.queenTracker;
    let ending: EndingVariant | null = null;
    if (isObj(q.ending)) ending = {title: str(q.ending.title), text: str(q.ending.text)};
    queenTracker = {threshold: Math.max(1, int(q.threshold, 4)), ending};
  }
  const aceOfHearts = parseRollCheck(spr.aceOfHearts, warnings);
  for (const c of Object.values(cards)) {
    if (c.special === 'roll_for_token_adjustment' && !aceOfHearts) {
      warnings.push(`${c.id} asks for a roll check but special.aceOfHearts is absent; treated as a plain card.`);
    } else if (c.special && c.special !== 'roll_for_token_adjustment') {
      warnings.push(`${c.id}: unknown special "${c.special}"; ignored.`);
    }
  }

  // ---- endings ----
  const er = isObj(raw.endings) ? raw.endings : {};
  const win: WinEnding[] = [];
  const lose: LoseEnding[] = [];
  if (Array.isArray(er.win)) {
    for (const w of er.win) {
      if (!isObj(w)) continue;
      const type = str(w.type);
      if (type !== 'deck_empty') {
        warnings.push(`endings.win: type "${type}" is not supported; ignored.`);
        continue;
      }
      const checks = Array.isArray(w.checks) ? w.checks.filter((x): x is string => typeof x === 'string') : [];
      for (const c of checks) {
        if (c !== 'tokens_positive' && c !== 'stability_above_zero') warnings.push(`endings.win: unknown check "${c}"; ignored.`);
      }
      win.push({type, checks: checks.filter(c => c === 'tokens_positive' || c === 'stability_above_zero'), message: str(w.message)});
    }
  }
  if (Array.isArray(er.lose)) {
    for (const l of er.lose) {
      if (!isObj(l)) continue;
      const type = str(l.type);
      if (type !== 'stability_zero' && type !== 'tokens_zero') {
        warnings.push(`endings.lose: type "${type}" is not supported; ignored.`);
        continue;
      }
      lose.push({type, message: str(l.message), variants: parseVariants(l.variants)});
    }
  }
  if (win.length === 0) {
    warnings.push('No win ending found; adding a default "deck_empty" ending.');
    win.push({type: 'deck_empty', checks: [], message: 'You reach the end of the deck. Write how your story ends.'});
  }
  if (!lose.some(l => l.type === 'stability_zero')) {
    warnings.push('No stability_zero ending found; adding a default.');
    lose.push({type: 'stability_zero', message: 'The tower has fallen. Write your final entry.', variants: []});
  }
  if (!lose.some(l => l.type === 'tokens_zero')) {
    warnings.push('No tokens_zero ending found; adding a default.');
    lose.push({type: 'tokens_zero', message: 'Your tokens are gone. Write your final entry.', variants: []});
  }

  // ---- oracle ----
  const or = isObj(raw.oracle) ? raw.oracle : {};
  const ob = isObj(or.binary) ? or.binary : {};
  const interpret: {max: number; label: string}[] = [];
  if (Array.isArray(or.interpret)) {
    for (const b of or.interpret) {
      if (isObj(b)) interpret.push({max: int(b.max, 12), label: str(b.label)});
    }
  }
  if (interpret.length === 0) {
    interpret.push({max: 5, label: 'Unfavourable'}, {max: 8, label: 'Uncertain'}, {max: 12, label: 'Favourable'});
  }
  interpret.sort((a, b) => a.max - b.max);

  // ---- labels ----
  const lr = isObj(raw.labels) ? raw.labels : {};
  const ls = isObj(lr.suits) ? lr.suits : {};
  const suits = {} as Record<Suit, {name: string; description: string}>;
  for (const s of SUITS) {
    const e = isObj(ls[s]) ? (ls[s] as Obj) : {};
    suits[s] = {name: str(e.name, s[0].toUpperCase() + s.slice(1)), description: str(e.description)};
  }

  const pr = isObj(raw.panels) ? raw.panels : {};
  const dr = isObj(raw.deck) ? raw.deck : {};
  const deck = {
    reshuffle: bool(dr.reshuffle, true),
    showRemaining: bool(dr.showRemaining, true),
    trackHistory: bool(dr.trackHistory, true),
    includeJokers: bool(dr.includeJokers, false),
  };
  if (deck.includeJokers) warnings.push('deck.includeJokers is not supported; jokers are not added.');
  if (raw.language !== undefined && typeof raw.language !== 'string') warnings.push('language should be a string.');
  if (!str(raw.license).trim()) warnings.push('No license stated in this game file.');

  if (errors.length) return {game: null, errors, warnings};

  const game: GameDefinition = {
    schemaVersion: 1,
    id,
    title,
    subtitle: str(raw.subtitle),
    author: str(raw.author),
    version: str(raw.version, '1.0.0'),
    system: str(raw.system, 'wretched-and-alone'),
    playerCount: Math.max(1, int(raw.playerCount, 1)),
    premise: str(raw.premise),
    language: str(raw.language, 'en'),
    license: str(raw.license),
    introduction: str(raw.introduction),
    openingPrompt: str(raw.openingPrompt),
    panels: {
      oracle: bool(pr.oracle, true),
      cards: bool(pr.cards, true),
      tower: bool(pr.tower, true),
      tokens: bool(pr.tokens, true),
    },
    deck,
    labels: {
      suits,
      turnFlavor: str(lr.turnFlavor),
      newGame: str(lr.newGame, 'New game'),
      turnDice: str(lr.turnDice, 'Turn dice'),
    },
    oracle: {
      binary: {
        split: Math.min(5, Math.max(1, int(ob.split, 3))),
        negative: str(ob.negative, 'No'),
        positive: str(ob.positive, 'Yes'),
      },
      interpret,
    },
    tower: {
      startingPool,
      label: str(tr.label, 'Tower'),
      description: str(tr.description),
      thresholds,
      messages,
      collapseText: str(tr.collapseText, 'The tower falls.'),
    },
    salvation,
    special: {aceOfHearts, queenTracker},
    turn: {dice: tdice, min: tmin, max: tmax},
    endings: {win, lose},
    cardOrder,
    cards,
  };
  const bw = balanceWarning(game);
  if (bw) warnings.push(bw);
  return {game, errors, warnings};
}
