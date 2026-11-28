// Owns one live game and decides what shows: the hub, or (after a toolbar button) one small window.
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
  /** Set while a toolbar button's window is wanted; null shows the hub. */
  intent: Intent | null;
  /** Keep controller state alive while another top-level screen (menu, library, help) is active. */
  hidden?: boolean;
  /** Leave quick mode for the hub. */
  onShowHub: () => void;
  /** Dismiss a quick window and put the note back in front. */
  onDismiss: () => void;
  onLibrary: () => void;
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
  return <PlayScreen ctl={ctl} onLibrary={p.onLibrary} onHelp={p.onHelp} onClose={p.onClose} onNewGame={p.onNewGame} />;
}