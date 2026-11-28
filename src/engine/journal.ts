// Plain-text helpers for what the plugin writes into the player's note or shows on screen.
// Words are used instead of suit glyphs: the device font may not carry them.
import type {CardPrompt, GameDefinition, SessionState} from './types.ts';

const RANK_NAMES: Record<string, string> = {A: 'Ace', K: 'King', Q: 'Queen', J: 'Jack'};

export function rankName(rank: string): string {
  return RANK_NAMES[rank] ?? rank;
}

export function suitWord(suit: string): string {
  return suit.charAt(0).toUpperCase() + suit.slice(1);
}

export function cardName(card: CardPrompt): string {
  return `${rankName(card.rank)} of ${suitWord(card.suit)}`;
}

export function statusLine(game: GameDefinition, s: SessionState): string {
  const parts: string[] = [];
  if (game.panels.tokens) parts.push(`${game.salvation.label}: ${s.tokens}`);
  if (game.panels.tower) parts.push(`${game.tower.label}: ${s.pool}/${game.tower.startingPool}`);
  return parts.join('   ');
}

export function turnText(game: GameDefinition, s: SessionState): string {
  if (!s.turn) return '';
  const t = s.turn;
  const total = t.cards?.length ?? t.count;
  return `Turn ${t.number}  (rolled ${t.dice.join(' + ')}${t.dice.length > 1 ? ` = ${t.sum}` : ''}; ${total} card${total === 1 ? '' : 's'})`;
}

/** Text of the card currently in play, for placing in the note. */
export function cardJournalText(game: GameDefinition, s: SessionState): string {
  if (!s.card || !s.turn) return '';
  const card = game.cards[s.card.id];
  if (!card) return '';
  const total = s.turn.cards?.length ?? s.turn.count;
  const lines: string[] = [];
  lines.push(`Turn ${s.turn.number}, card ${Math.min(total, s.turn.drawn + 1)}/${total}`);
  lines.push(`${cardName(card)}${card.title ? ': ' + card.title : ''}`);
  if (card.text) lines.push('', card.text);
  if (card.question) lines.push('', card.question);
  const eff: string[] = [];
  if (game.panels.tokens && card.tokens !== 0) eff.push(`${game.salvation.label} ${card.tokens > 0 ? '+' : ''}${card.tokens}`);
  if (game.panels.tower && card.blocks > 0) eff.push(`pull ${card.blocks} block${card.blocks === 1 ? '' : 's'}`);
  if (eff.length) lines.push('', '[' + eff.join('; ') + ']');
  return lines.join('\n');
}

export function endingJournalText(s: SessionState): string {
  if (!s.ended) return '';
  return `${s.ended.title}\n\n${s.ended.text}`;
}

export function openingJournalText(game: GameDefinition): string {
  return `${game.title}${game.subtitle ? ' - ' + game.subtitle : ''}\n\n${game.openingPrompt || game.premise}`;
}

/** Full session log as plain text (for the summary screen). */
export function sessionLogText(game: GameDefinition, s: SessionState): string {
  const lines = [`${game.title}: session log`, `Started ${s.startedAt}`, ''];
  for (const e of s.log) lines.push(`${e.seq}. ${e.text}`);
  lines.push('', statusLine(game, s));
  return lines.join('\n');
}
