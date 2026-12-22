// Owns one live game and decides what shows: the status screen, or one small prompt/tool modal.
import React from 'react';
import type {GameDefinition, SessionState} from '../engine/types.ts';
import {PlayScreen} from './PlayScreen.tsx';
import {QuickScreen} from './QuickScreen.tsx';
import type {QuickKind} from './QuickScreen.tsx';
import {useGame} from './useGame.ts';

export interface Intent {
  key: QuickKind;
  seq: number;
}

interface Props {
  game: GameDefinition;
  initial: SessionState;
  onSave: (s: SessionState) => Promise<void>;
  /** Set while a quick prompt/tool window is wanted; null shows the status screen. */
  intent: Intent | null;
  /** Keep controller state alive while another top-level screen (menu, help) is active. */
  hidden?: boolean;
  /** Return to the main WretchedNotes menu. */
  onShowHub: () => void;
  /** Dismiss a quick window and put the note back in front. */
  onDismiss: () => void;
  onHelp: () => void;
  onClose: () => void;
  onNewGame: () => void;
}

export function GameHost(p: Props): React.JSX.Element | null {
  const ctl = useGame(p.game, p.initial, p.onSave);
  if (p.hidden) return null;
  if (p.intent) {
    return (
      <QuickScreen
        ctl={ctl}
        kind={p.intent.key}
        seq={p.intent.seq}
        onClose={p.onDismiss}
        onNewGame={p.onNewGame}
        onOpenHub={p.onShowHub}
      />
    );
  }
  return <PlayScreen ctl={ctl} onMenu={p.onShowHub} onHelp={p.onHelp} onClose={p.onClose} onNewGame={p.onNewGame} />;
}