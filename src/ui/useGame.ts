// One live game: the session, every action the player can take, and the small bits of UI state they need.
// The hub screen and the quick toolbar modals both read from the same instance, so they never disagree.
import {useCallback, useMemo, useRef, useState} from 'react';
import type {GameDefinition, Phase, SessionState} from '../engine/types.ts';
import {
  adjustTokens,
  applyCardTokens,
  cardNeeds,
  cardOf,
  finishCard,
  oracleBinary,
  oracleInterpret,
  phase,
  pullBlock,
  redrawEnding,
  rollAndDrawTurn,
  rollSpecial,
  selectTurnCard,
} from '../engine/session.ts';
import type {ResultInfo, StepRow} from './Modals.tsx';

/** Identifies the card in play, so per-card UI state (results, hidden) resets on the next card. */
export function cardKeyOf(s: SessionState): string {
  return s.card ? `${s.turnNumber}:${s.turn ? s.turn.drawn : 0}:${s.card.id}` : '';
}

export function pullText(i: {removed: number; before: number; after: number; message: string}): string {
  return `${i.removed} of ${i.before} dice removed, ${i.after} left.${i.message ? ' ' + i.message : ''}`;
}

export function useGame(game: GameDefinition, initial: SessionState, onSave: (s: SessionState) => Promise<void>) {
  const [s, setS] = useState<SessionState>(initial);
  const [notice, setNotice] = useState('');
  const [saveError, setSaveError] = useState('');
  const [result, setResult] = useState<ResultInfo | null>(null);
  const [stepResults, setStepResults] = useState<{key: string; map: Record<string, string>}>({key: '', map: {}});
  const [hiddenFor, setHiddenFor] = useState('');
  const sessionRef = useRef(s);
  sessionRef.current = s;

  const commit = useCallback(
    (next: SessionState) => {
      sessionRef.current = next;
      setS(next);
      onSave(next).then(
        () => setSaveError(''),
        e => setSaveError(`Progress is not being saved: ${(e as Error).message}`),
      );
    },
    [onSave],
  );

  /** Run a reducer; show engine errors instead of crashing. Returns true when it ran. */
  const run = useCallback(
    <T,>(fn: (cur: SessionState) => T, apply: (r: T) => SessionState): boolean => {
      try {
        setNotice('');
        commit(apply(fn(sessionRef.current)));
        return true;
      } catch (e) {
        setNotice((e as Error).message);
        return false;
      }
    },
    [commit],
  );

  const addStepResult = useCallback((step: string, text: string) => {
    const key = cardKeyOf(sessionRef.current);
    setStepResults(prev => ({key, map: {...(prev.key === key ? prev.map : {}), [step]: text}}));
  }, []);

  const ph: Phase = phase(s);
  const card = cardOf(game, s);
  const needs = cardNeeds(s);
  const key = cardKeyOf(s);
  const results = stepResults.key === key ? stepResults.map : {};

  // ---- actions ----
  const rollAndDraw = () => run(g => rollAndDrawTurn(game, g), r => r.session);
  const selectCard = (cardId: string) => run(g => selectTurnCard(game, g, cardId), r => r.session);
  const doSpecial = () =>
    run(g => rollSpecial(game, g), r => {
      addStepResult('special', `Rolled ${r.info.total}. ${r.info.message}`);
      return r.session;
    });
  const doTokens = () =>
    run(g => applyCardTokens(game, g), r => {
      addStepResult('tokens', `${game.salvation.label} is now ${r.info.tokens}.`);
      return r.session;
    });
  const doPull = (index: number) =>
    run(g => pullBlock(game, g), r => {
      addStepResult(`pull${index}`, pullText(r.info));
      return r.session;
    });
  /** A pull the rules ask for outside any card. Never counts toward the card. */
  const doExtraPull = () =>
    run(g => pullBlock(game, g, {extra: true}), r => {
      const detail = pullText(r.info);
      setResult({title: `Extra pull on ${game.tower.label}`, big: `${r.info.removed} removed`, detail});
      return r.session;
    });
  const doYesNo = () =>
    run(g => oracleBinary(game, g), r => {
      setResult({
        title: 'Oracle: Yes / No',
        big: r.info.label,
        detail: `Rolled ${r.info.roll}.`,
      });
      return r.session;
    });
  const doInterpret = () =>
    run(g => oracleInterpret(game, g), r => {
      setResult({
        title: 'Oracle: Interpret',
        big: r.info.label,
        detail: `Rolled ${r.info.dice.join(' + ')} = ${r.info.total}.`,
      });
      return r.session;
    });
  const doAdjust = (delta: number) => run(g => adjustTokens(game, g, delta), r => r);
  /** Finishes the card. Returns true if the game is still active (caller can return to the note). */
  const finish = (): boolean => {
    let stillActive = false;
    run(g => finishCard(game, g), r => {
      stillActive = !r.ended;
      return r;
    });
    return stillActive;
  };
  const redraw = () => run(g => redrawEnding(game, g), r => r);

  // ---- the card's steps, in the order they must be done ----
  const steps: StepRow[] = useMemo(() => {
    if (!s.card || !card) return [];
    const rows: StepRow[] = [];
    if (s.card.special) {
      rows.push({key: 'special', label: 'Roll the check', state: s.card.special.resolved ? 'done' : 'later', detail: results.special, onPress: doSpecial});
    }
    if (game.panels.tokens && card.tokens !== 0) {
      rows.push({
        key: 'tokens',
        label: `Apply ${card.tokens > 0 ? '+' : ''}${card.tokens} ${game.salvation.label}`,
        state: s.card.tokenApplied ? 'done' : 'later',
        detail: results.tokens,
        onPress: doTokens,
      });
    }
    for (let i = 0; i < s.card.pullsRequired; i++) {
      rows.push({
        key: `pull${i}`,
        label: `Pull block ${i + 1} of ${s.card.pullsRequired}`,
        state: i < s.card.pullsDone ? 'done' : 'later',
        detail: results[`pull${i}`],
        onPress: () => doPull(i),
      });
    }
    const first = rows.findIndex(r => r.state === 'later');
    if (first >= 0) rows[first] = {...rows[first], state: 'now'};
    return rows;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, card, stepResults]);

  return {
    game, s, ph, card, needs, key, steps,
    notice, setNotice, saveError, result, setResult, hiddenFor, setHiddenFor,
    rollAndDraw, selectCard, doExtraPull, doYesNo, doInterpret, doAdjust, finish, redraw,
  };
}

export type GameController = ReturnType<typeof useGame>;