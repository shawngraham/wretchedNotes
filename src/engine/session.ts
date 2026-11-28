// Session reducers. Every function takes a session and returns a NEW session; none mutate input.
// Illegal actions throw EngineError (the UI disables the matching buttons, so this is a safety net).
import type {
  CardPrompt,
  CardState,
  GameDefinition,
  LoseEnding,
  Phase,
  SessionState,
  TurnCard,
} from './types.ts';
import {EngineError} from './types.ts';
import {Rng} from './rng.ts';
import {pullBlock as towerPull} from './tower.ts';
import type {PullResult} from './tower.ts';

export interface Step<T> {
  session: SessionState;
  info: T;
}

function clone(s: SessionState): SessionState {
  return JSON.parse(JSON.stringify(s)) as SessionState;
}

function logTo(s: SessionState, kind: string, text: string): void {
  s.log.push({seq: s.log.length + 1, turn: s.turnNumber, kind, text});
}

function towerOn(game: GameDefinition): boolean {
  return game.panels.tower;
}
function tokensOn(game: GameDefinition): boolean {
  return game.panels.tokens;
}

export function newSession(game: GameDefinition, seed: number, startedAt: string): SessionState {
  const rng = new Rng(seed);
  const draw = rng.shuffle(game.cardOrder.slice());
  const s: SessionState = {
    schemaVersion: 1,
    gameId: game.id,
    gameVersion: game.version,
    startedAt,
    seed: seed | 0,
    rng: rng.state,
    draw,
    discard: [],
    cycles: 0,
    pool: game.tower.startingPool,
    tokens: game.salvation.start,
    queenCount: 0,
    turnNumber: 0,
    turn: null,
    card: null,
    ended: null,
    log: [],
  };
  logTo(s, 'start', `New game: ${game.title}. ${draw.length} cards shuffled.`);
  return s;
}

export function phase(s: SessionState): Phase {
  if (s.ended) return 'ended';
  if (s.card) return 'card';
  if (s.turn && s.turn.cards.some(c => !c.resolved)) return 'choose';
  return 'roll';
}

function requireActive(s: SessionState): void {
  if (s.ended) throw new EngineError('The game has ended.');
}

export function cardOf(game: GameDefinition, s: SessionState): CardPrompt | null {
  return s.card ? game.cards[s.card.id] ?? null : null;
}

export function cardsRemaining(s: SessionState): number {
  return s.draw.length;
}

// ---------- endings ----------

function composeLose(game: GameDefinition, l: LoseEnding, idx: number | null): {title: string; text: string} {
  const v = idx !== null ? l.variants[idx] : undefined;
  let title = v?.title ?? '';
  if (!title) title = l.type === 'stability_zero' ? game.tower.collapseText : `${game.salvation.label} gone`;
  const text = [v?.text ?? '', l.message].filter(x => x && x.trim()).join('\n\n');
  return {title, text};
}

function endLose(game: GameDefinition, s: SessionState, l: LoseEnding, rng: Rng): void {
  const idx = l.variants.length ? rng.int(l.variants.length) : null;
  const c = composeLose(game, l, idx);
  s.ended = {outcome: 'lose', type: l.type, title: c.title, text: c.text, variantIndex: idx, variantCount: l.variants.length};
  logTo(s, 'ending', `Game over: ${c.title}`);
}

function checkLose(game: GameDefinition, s: SessionState, rng: Rng): boolean {
  if (s.ended) return true;
  for (const l of game.endings.lose) {
    const hit =
      (l.type === 'stability_zero' && towerOn(game) && s.pool <= 0) ||
      (l.type === 'tokens_zero' && tokensOn(game) && s.tokens <= 0);
    if (hit) {
      endLose(game, s, l, rng);
      return true;
    }
  }
  return false;
}

function matchingDeckWin(game: GameDefinition, s: SessionState) {
  return game.endings.win.find(
    w =>
      w.type === 'deck_empty' &&
      w.checks.every(c => (c === 'tokens_positive' ? s.tokens > 0 : c === 'stability_above_zero' ? s.pool > 0 : true)),
  );
}

function applyDeckEmptyEnding(game: GameDefinition, s: SessionState): void {
  const win = matchingDeckWin(game, s);
  if (win) {
    s.ended = {outcome: 'win', type: win.type, title: 'The deck is spent', text: win.message, variantIndex: null, variantCount: 0};
    logTo(s, 'ending', 'You reached the end of the deck.');
  } else {
    s.ended = {
      outcome: 'neutral',
      type: 'deck_empty',
      title: 'The deck is spent',
      text: 'No cards remain. Write how your story ends.',
      variantIndex: null,
      variantCount: 0,
    };
    logTo(s, 'ending', 'Deck spent without a win ending.');
  }
}

/** After an ending that offers several variants, draw a different one. */
export function redrawEnding(game: GameDefinition, prev: SessionState): SessionState {
  const s = clone(prev);
  const e = s.ended;
  if (!e || e.outcome !== 'lose' || e.variantCount < 2 || e.variantIndex === null) {
    throw new EngineError('This ending has no other variants.');
  }
  const l = game.endings.lose.find(x => x.type === e.type);
  if (!l) throw new EngineError('Ending definition not found.');
  const rng = new Rng(s.rng);
  let idx = rng.int(l.variants.length - 1);
  if (idx >= e.variantIndex) idx++; // choose among the others
  const c = composeLose(game, l, idx);
  s.ended = {...e, variantIndex: idx, title: c.title, text: c.text};
  s.rng = rng.state;
  logTo(s, 'ending', `Ending redrawn: ${c.title}`);
  return s;
}

// ---------- turn / cards ----------

/** Roll the turn die and pull all cards for this turn into the player's hand to resolve in any order. */
export function rollAndDrawTurn(
  game: GameDefinition,
  prev: SessionState,
): Step<{dice: number[]; sum: number; count: number; cards: CardPrompt[]}> {
  requireActive(prev);
  if (phase(prev) !== 'roll') throw new EngineError('Finish the current turn before drawing again.');
  const s = clone(prev);
  const rng = new Rng(s.rng);
  const dice: number[] = [];
  for (let i = 0; i < game.turn.dice; i++) dice.push(rng.die(6));
  const sum = dice.reduce((a, b) => a + b, 0);
  const count = Math.min(game.turn.max, Math.max(game.turn.min, sum));
  s.turnNumber += 1;

  const drawnCards: TurnCard[] = [];
  const prompts: CardPrompt[] = [];

  for (let i = 0; i < count; i++) {
    if (s.draw.length === 0) {
      // Win is checked BEFORE the discard pile is reshuffled.
      if (matchingDeckWin(game, s)) break;
      if (game.deck.reshuffle && s.discard.length > 0) {
        s.draw = rng.shuffle(s.discard.slice());
        s.discard = [];
        s.cycles += 1;
        logTo(s, 'reshuffle', `Deck reshuffled (pass ${s.cycles + 1}).`);
      } else {
        break;
      }
    }
    const id = s.draw.pop();
    if (id === undefined) break;
    const prompt = game.cards[id];
    if (!prompt) throw new EngineError(`Unknown card ${id}.`);
    drawnCards.push({id, resolved: false});
    prompts.push(prompt);
  }

  logTo(
    s,
    'turn',
    `Turn ${s.turnNumber}: rolled ${dice.join(' + ')}${dice.length > 1 ? ` = ${sum}` : ''}. Pulled ${drawnCards.length} card${drawnCards.length === 1 ? '' : 's'}.`,
  );

  if (drawnCards.length === 0) {
    applyDeckEmptyEnding(game, s);
  } else {
    s.turn = {number: s.turnNumber, dice, sum, count, drawn: 0, cards: drawnCards};
  }
  s.rng = rng.state;
  return {session: s, info: {dice, sum, count, cards: prompts}};
}

/** Pick one unresolved card from the current turn's pulled cards to resolve next. */
export function selectTurnCard(game: GameDefinition, prev: SessionState, cardId: string): Step<CardPrompt> {
  requireActive(prev);
  if (phase(prev) !== 'choose') throw new EngineError('No card can be selected right now.');
  const s = clone(prev);
  const turn = s.turn!;
  const entry = turn.cards.find(c => !c.resolved && c.id === cardId);
  if (!entry) throw new EngineError('That card is not available in this turn.');
  const prompt = game.cards[cardId];
  if (!prompt) throw new EngineError(`Unknown card ${cardId}.`);

  const hasRule = prompt.special === 'roll_for_token_adjustment' && game.special.aceOfHearts !== null;
  const card: CardState = {
    id: cardId,
    tokenApplied: prompt.tokens === 0 || !tokensOn(game),
    pullsDone: 0,
    pullsRequired: towerOn(game) ? prompt.blocks : 0,
    special: hasRule ? {resolved: false, roll: null, success: null} : null,
  };
  s.card = card;
  if (prompt.rank === 'Q' && game.special.queenTracker) {
    s.queenCount += 1;
    logTo(s, 'queen', `Queen ${s.queenCount} of ${game.special.queenTracker.threshold}.`);
  }
  logTo(s, 'card', `Turn ${turn.number} (${turn.drawn + 1}/${turn.cards.length}): ${prompt.title || prompt.id}`);
  return {session: s, info: prompt};
}

export function applyCardTokens(game: GameDefinition, prev: SessionState): Step<{delta: number; tokens: number}> {
  requireActive(prev);
  if (!prev.card) throw new EngineError('No card in play.');
  if (prev.card.tokenApplied) throw new EngineError('Tokens already applied for this card.');
  const prompt = game.cards[prev.card.id];
  const s = clone(prev);
  const rng = new Rng(s.rng);
  const delta = prompt.tokens;
  s.tokens = clampTokens(game, s.tokens + delta);
  s.card!.tokenApplied = true;
  logTo(s, 'tokens', `${game.salvation.label} ${delta >= 0 ? '+' : ''}${delta} (now ${s.tokens}).`);
  checkLose(game, s, rng);
  s.rng = rng.state;
  return {session: s, info: {delta, tokens: s.tokens}};
}

function clampTokens(game: GameDefinition, v: number): number {
  return game.salvation.allowNegative ? v : Math.max(0, v);
}

/** One tower pull. Counts toward the current card if it still owes pulls, unless `extra` (a pull the rules text asks for). */
export function pullBlock(game: GameDefinition, prev: SessionState, opts: {extra?: boolean} = {}): Step<PullResult> {
  requireActive(prev);
  if (!towerOn(game)) throw new EngineError('This game has no tower.');
  if (prev.pool <= 0) throw new EngineError('The tower is already gone.');
  const s = clone(prev);
  const rng = new Rng(s.rng);
  const res = towerPull(game, s.pool, rng);
  s.pool = res.after;
  const owes = !opts.extra && s.card !== null && s.card.pullsDone < s.card.pullsRequired;
  if (owes) s.card!.pullsDone += 1;
  logTo(
    s,
    'pull',
    `${owes ? 'Pull' : 'Extra pull'}: ${res.removed} removed (${res.before} -> ${res.after}).` + (res.message ? ` ${res.message}` : ''),
  );
  checkLose(game, s, rng);
  s.rng = rng.state;
  return {session: s, info: res};
}

export function rollSpecial(
  game: GameDefinition,
  prev: SessionState,
): Step<{dice: number[]; total: number; success: boolean; message: string; delta: number}> {
  requireActive(prev);
  const rule = game.special.aceOfHearts;
  if (!prev.card || !prev.card.special || !rule) throw new EngineError('No roll check to make.');
  if (prev.card.special.resolved) throw new EngineError('Roll check already made.');
  const s = clone(prev);
  const rng = new Rng(s.rng);
  const dice: number[] = [];
  for (let i = 0; i < rule.count; i++) dice.push(rng.die(rule.sides));
  const total = dice.reduce((a, b) => a + b, 0);
  const success = total >= rule.successValue;
  const eff = success ? rule.onSuccess : rule.onFailure;
  if (tokensOn(game)) s.tokens = clampTokens(game, s.tokens + eff.tokens);
  s.card!.special = {resolved: true, roll: total, success};
  logTo(s, 'special', `Rolled ${dice.join('+')}${dice.length > 1 ? ` = ${total}` : ''}: ${eff.message} (${game.salvation.label} now ${s.tokens}).`);
  checkLose(game, s, rng);
  s.rng = rng.state;
  return {session: s, info: {dice, total, success, message: eff.message, delta: tokensOn(game) ? eff.tokens : 0}};
}

export interface CardNeeds {
  special: boolean;
  tokens: boolean;
  pulls: number;
  canFinish: boolean;
}

export function cardNeeds(s: SessionState): CardNeeds {
  if (!s.card || s.ended) return {special: false, tokens: false, pulls: 0, canFinish: false};
  const special = !!s.card.special && !s.card.special.resolved;
  const tokens = !s.card.tokenApplied;
  const pulls = Math.max(0, s.card.pullsRequired - s.card.pullsDone);
  return {special, tokens, pulls, canFinish: !special && !tokens && pulls === 0};
}

export function finishCard(game: GameDefinition, prev: SessionState): SessionState {
  requireActive(prev);
  if (!prev.card) throw new EngineError('No card in play.');
  if (!cardNeeds(prev).canFinish) throw new EngineError('The card still has steps to complete.');
  const s = clone(prev);
  const rng = new Rng(s.rng);
  const finishedId = s.card!.id;
  s.discard.push(finishedId);
  s.card = null;

  if (s.turn) {
    const entry = s.turn.cards.find(c => !c.resolved && c.id === finishedId);
    if (entry) entry.resolved = true;
    s.turn.drawn = s.turn.cards.filter(c => c.resolved).length;
    if (s.turn.cards.every(c => c.resolved)) s.turn = null;
  }

  const turnDone = s.turn === null;
  const q = game.special.queenTracker;
  if (q && s.queenCount >= q.threshold) {
    const title = q.ending?.title || 'The fourth Queen';
    const text = q.ending?.text || 'The Queens have all appeared. Write how your story ends.';
    s.ended = {outcome: 'neutral', type: 'queen_tracker', title, text, variantIndex: null, variantCount: 0};
    logTo(s, 'ending', `Ending: ${title}`);
  } else if (turnDone && s.draw.length === 0) {
    // Win is checked BEFORE the discard pile is reshuffled.
    if (matchingDeckWin(game, s)) {
      applyDeckEmptyEnding(game, s);
    } else if (game.deck.reshuffle && s.discard.length > 0) {
      s.draw = rng.shuffle(s.discard.slice());
      s.discard = [];
      s.cycles += 1;
      logTo(s, 'reshuffle', `Deck reshuffled (pass ${s.cycles + 1}).`);
    } else {
      applyDeckEmptyEnding(game, s);
    }
  }
  s.rng = rng.state;
  return s;
}

// ---------- oracle ----------

export function oracleBinary(game: GameDefinition, prev: SessionState): Step<{roll: number; positive: boolean; label: string}> {
  requireActive(prev);
  const s = clone(prev);
  const rng = new Rng(s.rng);
  const roll = rng.die(6);
  const positive = roll > game.oracle.binary.split;
  const label = positive ? game.oracle.binary.positive : game.oracle.binary.negative;
  s.rng = rng.state;
  logTo(s, 'oracle', `Oracle: rolled ${roll}: ${label}.`);
  return {session: s, info: {roll, positive, label}};
}

export function oracleInterpret(game: GameDefinition, prev: SessionState): Step<{dice: number[]; total: number; label: string}> {
  requireActive(prev);
  const s = clone(prev);
  const rng = new Rng(s.rng);
  const dice = [rng.die(6), rng.die(6)];
  const total = dice[0] + dice[1];
  const bands = game.oracle.interpret;
  const band = bands.find(b => total <= b.max) ?? bands[bands.length - 1];
  s.rng = rng.state;
  logTo(s, 'oracle', `Interpretation: rolled ${dice[0]} + ${dice[1]} = ${total}: ${band.label}.`);
  return {session: s, info: {dice, total, label: band.label}};
}

// ---------- manual counter ----------

export function adjustTokens(game: GameDefinition, prev: SessionState, delta: number): SessionState {
  requireActive(prev);
  if (!game.salvation.manualAdjust) throw new EngineError('Manual adjustment is not allowed in this game.');
  if (!Number.isInteger(delta) || delta === 0) throw new EngineError('Adjustment must be a non-zero whole number.');
  const s = clone(prev);
  const rng = new Rng(s.rng);
  s.tokens = clampTokens(game, s.tokens + delta);
  logTo(s, 'adjust', `${game.salvation.label} adjusted by hand ${delta > 0 ? '+' : ''}${delta} (now ${s.tokens}).`);
  checkLose(game, s, rng);
  s.rng = rng.state;
  return s;
}