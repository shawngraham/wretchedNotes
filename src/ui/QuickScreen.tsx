// Small prompt/tool modals opened from WretchedNotes or PlayScreen.
// Each shows ONE thing, lets the player act, and closes so they can go back to writing.
import React, {useEffect, useRef, useState} from 'react';
import {bandFor} from '../engine/tower.ts';
import {cardName} from '../engine/journal.ts';
import {
  CardModal,
  EndModal,
  OpeningModal,
  OracleModal,
  PullModal,
  ResultModal,
  TurnCardsModal,
  TurnModal,
} from './Modals.tsx';
import type {TurnCardChoice} from './Modals.tsx';
import type {GameController} from './useGame.ts';

export type QuickKind = 'draw' | 'pull' | 'oracle' | 'opening' | 'continue';

interface Props {
  ctl: GameController;
  kind: QuickKind;
  /** Changes with every press so the same button pressed twice acts twice. */
  seq: number;
  /** Dismiss the window. Standalone, this also closes the plugin view; over the hub it just returns to the hub. */
  onClose: () => void;
  closeLabel?: string;
  onNewGame: () => void;
  /** Leave the quick window for the main WretchedNotes menu. */
  onOpenHub: () => void;
}

export function QuickScreen({ctl, kind: initialKind, seq, onClose, closeLabel, onNewGame, onOpenHub}: Props): React.JSX.Element | null {
  const {game, s, ph, card, steps} = ctl;
  const [kind, setKind] = useState<QuickKind>(initialKind);
  const handled = useRef(-1);

  const act = (k: QuickKind) => {
    ctl.setResult(null);
    ctl.setNotice('');
    if (k === 'draw') {
      ctl.setHiddenFor('');
      if (ph === 'roll') ctl.rollAndDraw();
    }
  };

  const go = (k: QuickKind) => {
    setKind(k);
    act(k);
  };

  useEffect(() => {
    if (handled.current === seq) return;
    handled.current = seq;
    setKind(initialKind);
    act(initialKind);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seq, initialKind]);

  // ---- the game is over: the ending, whichever button was pressed ----
  if (ph === 'ended' && s.ended) {
    const heading = s.ended.outcome === 'win' ? 'You reached the end' : s.ended.outcome === 'lose' ? 'Game over' : 'The end';
    return (
      <EndModal
        outcome={heading}
        title={s.ended.title}
        text={s.ended.text}
        canRedraw={s.ended.variantCount > 1}
        newGameLabel={game.labels.newGame}
        notice={ctl.notice}
        onRedraw={ctl.redraw}
        onNewGame={onNewGame}
        onMenu={onOpenHub}
      />
    );
  }

  // ---- New game story / first entry prompt ----
  if (kind === 'opening' || (kind === 'continue' && ph === 'roll' && s.turnNumber === 0)) {
    return (
      <OpeningModal
        title={game.title}
        subtitle={game.subtitle}
        story={game.openingPrompt || game.premise}
        notice={ctl.notice}
        onBeginWriting={onClose}
      />
    );
  }

  // ---- Pull block ----
  if (kind === 'pull') {
    const towerOn = game.panels.tower;
    const band = bandFor(game, s.pool);
    const now = steps.find(st => st.state === 'now');
    const nowIsPull = !!now && now.key.startsWith('pull');
    const lastDone = [...steps].reverse().find(st => st.state === 'done' && st.key.startsWith('pull') && st.detail);
    let intro = '';
    if (!towerOn) intro = 'This game has no tower.';
    else if (s.pool <= 0) intro = 'The tower is gone.';
    else if (ph === 'card' && now && nowIsPull) intro = `${cardName(card!)} asks for this pull.`;
    else if (ph === 'card' && now) intro = `${cardName(card!)} has a step to do before its pulls: ${now.label}.`;
    else if (ph === 'card') intro = `${cardName(card!)} needs no more pulls.`;
    else if (ph === 'choose') intro = 'Choose a card from the current turn first, or pull an extra block.';
    else intro = 'No card is open, so no pull is required right now.';
    return (
      <PullModal
        towerLabel={game.tower.label}
        status={towerOn ? `${s.pool} dice left. A pull now loses dice showing ${band.failOn} or lower.` : ''}
        intro={intro}
        mainLabel={towerOn && s.pool > 0 && nowIsPull ? now!.label : null}
        extraLabel={towerOn && s.pool > 0 && !ctl.result ? 'Pull one extra block (a rule says so)' : null}
        lastResult={lastDone?.detail ? `Last pull: ${lastDone.detail}` : ''}
        result={ctl.result}
        notice={ctl.notice}
        onMain={() => now?.onPress()}
        onExtra={ctl.doExtraPull}
        onShowCard={ph === 'card' && now && !nowIsPull ? () => go('draw') : ph === 'choose' ? () => go('draw') : null}
        onClose={onClose}
        closeLabel={closeLabel}
      />
    );
  }

  // ---- Oracle ----
  if (kind === 'oracle') {
    if (!game.panels.oracle) {
      return (
        <TurnModal
          title="Oracle"
          text="This game has no oracle."
          actionLabel="Write in your journal"
          notice=""
          onAction={onClose}
          onClose={onClose}
          closeLabel={closeLabel}
        />
      );
    }
    return (
      <OracleModal
        result={ctl.result}
        notice={ctl.notice}
        onYesNo={ctl.doYesNo}
        onInterpret={ctl.doInterpret}
        onClose={onClose}
        closeLabel={closeLabel}
      />
    );
  }

  // ---- Active card prompt modal ----
  if (ph === 'card' && card && s.turn && ctl.hiddenFor !== ctl.key) {
    const totalCards = s.turn.cards?.length ?? s.turn.count;
    const cardPos = Math.min(totalCards, s.turn.drawn + 1);
    return (
      <>
        <CardModal
          heading={cardName(card)}
          turnLine={`Turn ${s.turn.number}, card ${cardPos} of ${totalCards}`}
          title={card.title}
          text={card.text}
          question={card.question}
          steps={steps}
          canFinish={ctl.needs.canFinish}
          notice={ctl.result ? '' : ctl.notice}
          extras={{
            oracle: game.panels.oracle,
            tower: game.panels.tower && s.pool > 0,
            tokens: game.panels.tokens && game.salvation.manualAdjust,
            onYesNo: ctl.doYesNo,
            onInterpret: ctl.doInterpret,
            onExtraPull: ctl.doExtraPull,
            onAdjust: ctl.doAdjust,
          }}
          onFinish={() => {
            ctl.finish();
          }}
          onHide={() => {
            ctl.setHiddenFor(ctl.key);
            onClose();
          }}
          hideLabel={closeLabel}
        />
        {ctl.result && (
          <ResultModal
            result={ctl.result}
            notice={ctl.notice}
            onOk={() => {
              ctl.setResult(null);
              ctl.setNotice('');
            }}
          />
        )}
      </>
    );
  }

  if (ph === 'card') {
    return (
      <TurnModal
        title="Card in play"
        text={card ? `${cardName(card)}${card.title ? `: ${card.title}` : ''}` : ''}
        actionLabel="Show card"
        notice=""
        onAction={() => ctl.setHiddenFor('')}
        onClose={onClose}
        closeLabel={closeLabel}
      />
    );
  }

  // ---- Turn cards pulled: user chooses which order to resolve them ----
  if (ph === 'choose' && s.turn) {
    const choices: TurnCardChoice[] = s.turn.cards.map(tc => {
      const c = game.cards[tc.id];
      const eff: string[] = [];
      if (c) {
        if (c.special === 'roll_for_token_adjustment' && game.special.aceOfHearts) eff.push('Roll check');
        if (game.panels.tokens && c.tokens !== 0) eff.push(`${game.salvation.label} ${c.tokens > 0 ? '+' : ''}${c.tokens}`);
        if (game.panels.tower && c.blocks > 0) eff.push(`Pull ${c.blocks} block${c.blocks === 1 ? '' : 's'}`);
      }
      return {
        id: tc.id,
        label: c ? `${cardName(c)}${c.title ? ': ' + c.title : ''}` : tc.id,
        sub: eff.length ? eff.join(' · ') : c ? game.labels.suits[c.suit].name : undefined,
        resolved: tc.resolved,
      };
    });
    const rollStr = s.turn.dice.length > 1 ? `${s.turn.dice.join(' + ')} = ${s.turn.sum}` : `${s.turn.sum}`;
    return (
      <TurnCardsModal
        turnNumber={s.turn.number}
        rollText={`Rolled ${rollStr}`}
        cards={choices}
        notice={ctl.notice}
        onSelect={ctl.selectCard}
        onClose={onClose}
        closeLabel={closeLabel}
      />
    );
  }

  // ---- ph === 'roll' (between turns: draw more cards or return to journal) ----
  const turnFinished = s.turnNumber > 0;
  return (
    <TurnModal
      title={turnFinished ? `Turn ${s.turnNumber} complete` : 'Turn 1'}
      text={
        turnFinished
          ? `All cards for Turn ${s.turnNumber} are resolved. Write in your journal, or draw cards for Turn ${s.turnNumber + 1}.${game.labels.turnFlavor ? '\n\n' + game.labels.turnFlavor : ''}`
          : game.labels.turnFlavor || 'Roll the die and draw cards for this turn.'
      }
      actionLabel="Draw cards"
      notice={ctl.notice}
      onAction={() => go('draw')}
      onClose={onClose}
      closeLabel={closeLabel}
    />
  );
}