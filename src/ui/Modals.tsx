import React, {useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import type {Library} from '../storage/stores.ts';
import {Btn, H, P, Rule} from './Controls.tsx';
import {Sheet} from './Sheet.tsx';
import {C, F} from './theme.ts';

export interface StepRow {
  key: string;
  label: string;
  state: 'done' | 'now' | 'later';
  detail?: string;
  onPress: () => void;
}

export interface ExtraActions {
  oracle: boolean;
  tower: boolean;
  tokens: boolean;
  onYesNo: () => void;
  onInterpret: () => void;
  onExtraPull: () => void;
  onAdjust: (delta: number) => void;
}

export function WretchedMenuModal(props: {
  canContinue: boolean;
  continueSub?: string;
  newSub?: string;
  hasActiveGame: boolean;
  activeTitle?: string;
  promptLabel?: string;
  promptSub?: string;
  panels?: {tower: boolean; oracle: boolean};
  onNewGame: () => void;
  onContinue: () => void;
  onResumePrompt?: () => void;
  onStopGame?: () => void;
  onPullBlock?: () => void;
  onOracle?: () => void;
  onStatus?: () => void;
  onGames: () => void;
  onHelp: () => void;
  onClose: () => void;
}): React.JSX.Element {
  return (
    <Sheet
      layer={1}
      title="WretchedNotes"
      footer={
        <View style={styles.row}>
          <Btn style={styles.half} label="Games" onPress={props.onGames} />
          <Btn style={styles.half} label="Help" onPress={props.onHelp} />
          <Btn style={styles.half} label="Close" onPress={props.onClose} />
        </View>
      }>
      {props.hasActiveGame ? (
        <>
          {props.activeTitle ? <Text style={styles.small}>In play: {props.activeTitle}</Text> : null}
          {props.onResumePrompt && (
            <Btn
              primary
              label={props.promptLabel ?? 'Return to game prompt'}
              sub={props.promptSub}
              onPress={props.onResumePrompt}
            />
          )}
          {(props.panels?.tower || props.panels?.oracle) && (
            <View style={styles.row}>
              {props.panels?.tower && props.onPullBlock && (
                <Btn style={styles.half} label="Pull block" onPress={props.onPullBlock} />
              )}
              {props.panels?.oracle && props.onOracle && (
                <Btn style={styles.half} label="Oracle" onPress={props.onOracle} />
              )}
            </View>
          )}
          {props.onStatus && <Btn label="Status & session log" onPress={props.onStatus} />}
          <Rule />
          <View style={styles.row}>
            {props.onStopGame && <Btn style={styles.half} label="Stop game" onPress={props.onStopGame} />}
            <Btn style={styles.half} label="Play a new game" onPress={props.onNewGame} />
          </View>
        </>
      ) : (
        <>
          <Btn primary label="Play a new game" sub={props.newSub} onPress={props.onNewGame} />
          <Btn
            disabled={!props.canContinue}
            label="Continue existing game"
            sub={props.canContinue ? props.continueSub : 'No saved game found'}
            onPress={props.onContinue}
          />
        </>
      )}
    </Sheet>
  );
}

export function GamesModal(props: {
  library: Library | null;
  saved: Record<string, boolean>;
  message: string;
  onContinue: (id: string) => void;
  onNew: (id: string) => void;
  onImport: () => void;
  onReload: () => void;
  onClose: () => void;
}): React.JSX.Element {
  return (
    <Sheet
      layer={2}
      title="Games"
      footer={
        <View style={styles.row}>
          <Btn style={styles.half} label="Refresh" onPress={props.onReload} />
          <Btn style={styles.half} primary label="Close" onPress={props.onClose} />
        </View>
      }>
      {props.message ? <Text style={styles.notice}>{props.message}</Text> : null}
      {props.library?.storageError ? (
        <Text style={styles.notice}>Could not read the games folder: {props.library.storageError}</Text>
      ) : null}
      {!props.library && <P>Loading...</P>}
      {props.library?.entries.map(e => {
        const g = e.game;
        const has = !!props.saved[g.id];
        return (
          <View key={g.id} style={styles.gameCard}>
            <H>{g.title}</H>
            {g.subtitle ? <P>{g.subtitle}</P> : null}
            <Text style={styles.detail}>
              {g.author ? `By ${g.author}. ` : ''}Version {g.version}. {e.source === 'file' ? 'From your games folder.' : 'Included.'}
            </Text>
            {g.premise ? <P dim>{g.premise}</P> : null}
            {e.warnings.slice(0, 3).map((w, i) => (
              <Text key={i} style={styles.detail}>Note: {w}</Text>
            ))}
            {e.warnings.length > 3 ? <Text style={styles.detail}>... and {e.warnings.length - 3} more notes.</Text> : null}
            <View style={styles.row}>
              {has && <Btn primary style={styles.half} label="Continue" onPress={() => props.onContinue(g.id)} />}
              <Btn primary={!has} style={styles.half} label={has ? 'New game' : 'Play'} onPress={() => props.onNew(g.id)} />
            </View>
          </View>
        );
      })}
      {props.library?.problems.map((pr, i) => (
        <View key={i} style={styles.gameCard}>
          <H>Cannot use {pr.name}</H>
          {pr.errors.map((er, j) => (
            <Text key={j} style={styles.detail}>{er}</Text>
          ))}
        </View>
      ))}
      <Rule />
      <Btn label="Add a game file (.json)" onPress={props.onImport} />
    </Sheet>
  );
}

export function OpeningModal(props: {
  title: string;
  subtitle?: string;
  story: string;
  notice: string;
  onBeginWriting: () => void;
}): React.JSX.Element {
  return (
    <Sheet
      layer={1}
      title={props.title}
      footer={<Btn primary label="Write your first entry" onPress={props.onBeginWriting} />}>
      {props.subtitle ? <Text style={styles.small}>{props.subtitle}</Text> : null}
      <P>{props.story}</P>
      {props.notice ? <Text style={styles.notice}>{props.notice}</Text> : null}
    </Sheet>
  );
}

export interface TurnCardChoice {
  id: string;
  label: string;
  sub?: string;
  resolved: boolean;
}

export function TurnCardsModal(props: {
  turnNumber: number;
  rollText: string;
  cards: TurnCardChoice[];
  notice: string;
  onSelect: (id: string) => void;
  onClose: () => void;
  closeLabel?: string;
}): React.JSX.Element {
  const remaining = props.cards.filter(c => !c.resolved).length;
  return (
    <Sheet
      layer={1}
      title={`Turn ${props.turnNumber}`}
      footer={<Btn label={props.closeLabel ?? 'Write in your journal'} onPress={props.onClose} />}>
      <Text style={styles.big}>{props.rollText}</Text>
      <P>
        {remaining === props.cards.length
          ? `Pulled ${props.cards.length} card${props.cards.length === 1 ? '' : 's'}. Choose which order to resolve them:`
          : `${remaining} of ${props.cards.length} card${props.cards.length === 1 ? '' : 's'} left to resolve. Choose the next card:`}
      </P>
      {props.cards.map((c, idx) => (
        <Btn
          key={`${c.id}-${idx}`}
          disabled={c.resolved}
          label={c.resolved ? `Done: ${c.label}` : c.label}
          sub={c.resolved ? undefined : c.sub}
          onPress={() => props.onSelect(c.id)}
        />
      ))}
      {props.notice ? <Text style={styles.notice}>{props.notice}</Text> : null}
    </Sheet>
  );
}

export function CardModal(props: {
  heading: string;
  turnLine: string;
  title: string;
  text: string;
  question: string;
  steps: StepRow[];
  canFinish: boolean;
  notice: string;
  extras: ExtraActions;
  onFinish: () => void;
  onHide: () => void;
  hideLabel?: string;
}): React.JSX.Element {
  const [more, setMore] = useState(false);
  const x = props.extras;
  const anyExtra = x.oracle || x.tower || x.tokens;
  return (
    <Sheet
      layer={1}
      title={props.heading}
      footer={
        <>
          <Btn
            primary={props.canFinish}
            disabled={!props.canFinish}
            label="Finished with card"
            onPress={props.onFinish}
          />
          {anyExtra ? (
            <View style={styles.row}>
              <Btn
                style={styles.half}
                label={more ? 'Fewer options' : 'Oracle and more'}
                onPress={() => setMore(m => !m)}
              />
              <Btn
                style={styles.half}
                label={props.hideLabel ?? 'Write in your journal'}
                onPress={props.onHide}
              />
            </View>
          ) : (
            <Btn label={props.hideLabel ?? 'Write in your journal'} onPress={props.onHide} />
          )}
        </>
      }>
      <Text style={styles.small}>{props.turnLine}</Text>
      {props.title ? <H>{props.title}</H> : null}
      <P>{props.text}</P>
      {props.question ? <P>{props.question}</P> : null}
      {props.steps.length > 0 && <Rule />}
      {props.steps.map(st => (
        <View key={st.key}>
          <Btn
            primary={st.state === 'now'}
            disabled={st.state !== 'now'}
            label={st.state === 'done' ? `Done: ${st.label}` : st.label}
            onPress={st.onPress}
          />
          {st.state === 'done' && st.detail ? <Text style={styles.detail}>{st.detail}</Text> : null}
        </View>
      ))}
      {props.notice ? <Text style={styles.notice}>{props.notice}</Text> : null}
      {more && anyExtra && (
        <>
          <Rule />
          {x.oracle && (
            <View style={styles.row}>
              <Btn style={styles.half} label="Oracle: Yes / No" onPress={x.onYesNo} />
              <Btn style={styles.half} label="Oracle: Interpret" onPress={x.onInterpret} />
            </View>
          )}
          {x.tower && <Btn label="Pull one extra block" onPress={x.onExtraPull} />}
          {x.tokens && (
            <View style={styles.row}>
              <Btn style={styles.half} label="Counter -1" onPress={() => x.onAdjust(-1)} />
              <Btn style={styles.half} label="Counter +1" onPress={() => x.onAdjust(1)} />
            </View>
          )}
        </>
      )}
    </Sheet>
  );
}

export interface ResultInfo {
  title: string;
  big: string;
  detail: string;
}

export function ResultModal(props: {result: ResultInfo; notice: string; onOk: () => void}): React.JSX.Element {
  return (
    <Sheet
      layer={2}
      title={props.result.title}
      footer={<Btn primary label="OK" onPress={props.onOk} />}>
      <Text style={styles.big}>{props.result.big}</Text>
      {props.result.detail ? <P>{props.result.detail}</P> : null}
      {props.notice ? <Text style={styles.notice}>{props.notice}</Text> : null}
    </Sheet>
  );
}

/** The next step of a turn: roll the die, or draw cards. */
export function TurnModal(props: {
  title: string;
  big?: string;
  text: string;
  actionLabel: string;
  notice: string;
  onAction: () => void;
  onClose: () => void;
  closeLabel?: string;
}): React.JSX.Element {
  return (
    <Sheet
      layer={1}
      title={props.title}
      footer={
        <View style={styles.row}>
          <Btn style={styles.half} label={props.closeLabel ?? 'Write in your journal'} onPress={props.onClose} />
          <Btn style={styles.half} primary label={props.actionLabel} onPress={props.onAction} />
        </View>
      }>
      {props.big ? <Text style={styles.big}>{props.big}</Text> : null}
      <P>{props.text}</P>
      {props.notice ? <Text style={styles.notice}>{props.notice}</Text> : null}
    </Sheet>
  );
}

/** Pull-a-block window: the pull the open card needs, or an extra pull the rules call for. */
export function PullModal(props: {
  towerLabel: string;
  status: string;
  intro: string;
  mainLabel: string | null; // the card's own next step, when it is a pull
  extraLabel: string | null; // an extra pull outside the card
  lastResult: string;
  result: ResultInfo | null;
  notice: string;
  onMain: () => void;
  onExtra: () => void;
  onShowCard: (() => void) | null;
  onClose: () => void;
  closeLabel?: string;
}): React.JSX.Element {
  return (
    <Sheet
      layer={1}
      title={props.towerLabel}
      footer={
        <Btn
          primary={!props.result && !props.mainLabel && !props.onShowCard}
          label={props.closeLabel ?? 'Write in your journal'}
          onPress={props.onClose}
        />
      }>
      <Text style={styles.small}>{props.status}</Text>
      <P>{props.intro}</P>
      {props.mainLabel ? <Btn primary label={props.mainLabel} onPress={props.onMain} /> : null}
      {props.onShowCard ? <Btn label="Show the card" onPress={props.onShowCard} /> : null}
      {props.lastResult ? <Text style={styles.detail}>{props.lastResult}</Text> : null}
      {props.result ? (
        <>
          <Rule />
          <Text style={styles.big}>{props.result.big}</Text>
          {props.result.detail ? <P>{props.result.detail}</P> : null}
        </>
      ) : null}
      {props.extraLabel ? <Btn label={props.extraLabel} onPress={props.onExtra} /> : null}
      {props.notice ? <Text style={styles.notice}>{props.notice}</Text> : null}
    </Sheet>
  );
}

export function OracleModal(props: {
  result: ResultInfo | null;
  notice: string;
  onYesNo: () => void;
  onInterpret: () => void;
  onClose: () => void;
  closeLabel?: string;
}): React.JSX.Element {
  return (
    <Sheet
      layer={1}
      title="Oracle"
      footer={<Btn primary label={props.closeLabel ?? 'Write in your journal'} onPress={props.onClose} />}>
      {props.result ? (
        <>
          <Text style={styles.small}>{props.result.title}</Text>
          <Text style={styles.big}>{props.result.big}</Text>
          {props.result.detail ? <P>{props.result.detail}</P> : null}
          <Rule />
        </>
      ) : (
        <P>Ask your question, then choose how to answer it.</P>
      )}
      <View style={styles.row}>
        <Btn style={styles.half} label="Yes / No" onPress={props.onYesNo} />
        <Btn style={styles.half} label="Interpret" onPress={props.onInterpret} />
      </View>
      {props.notice ? <Text style={styles.notice}>{props.notice}</Text> : null}
    </Sheet>
  );
}

/** Shown when a game prompt is requested and no game is in play. */
export function NoGameModal(props: {loading: boolean; onOpen: () => void; onClose: () => void}): React.JSX.Element {
  return (
    <Sheet
      layer={1}
      title={props.loading ? 'Loading' : 'No game in play'}
      footer={
        <View style={styles.row}>
          <Btn style={styles.half} label="Close" onPress={props.onClose} />
          {!props.loading && <Btn style={styles.half} primary label="Choose a game" onPress={props.onOpen} />}
        </View>
      }>
      <P>{props.loading ? 'Finding your game.' : 'Open WretchedNotes to start a new game or continue an existing one.'}</P>
    </Sheet>
  );
}

export function EndModal(props: {
  title: string;
  text: string;
  outcome: string;
  canRedraw: boolean;
  newGameLabel: string;
  notice: string;
  onRedraw: () => void;
  onNewGame: () => void;
  onMenu: () => void;
}): React.JSX.Element {
  return (
    <Sheet
      layer={1}
      title={props.outcome}
      footer={
        <>
          {props.canRedraw && <Btn label="Different ending" onPress={props.onRedraw} />}
          <View style={styles.row}>
            <Btn style={styles.half} label="Main menu" onPress={props.onMenu} />
            <Btn style={styles.half} primary label={props.newGameLabel} onPress={props.onNewGame} />
          </View>
        </>
      }>
      <H>{props.title}</H>
      <P>{props.text}</P>
      {props.notice ? <Text style={styles.notice}>{props.notice}</Text> : null}
    </Sheet>
  );
}

export function ConfirmModal(props: {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}): React.JSX.Element {
  return (
    <Sheet
      layer={3}
      title={props.title}
      footer={
        <View style={styles.row}>
          <Btn style={styles.half} label="Cancel" onPress={props.onCancel} />
          <Btn style={styles.half} primary label={props.confirmLabel} onPress={props.onConfirm} />
        </View>
      }>
      <P>{props.message}</P>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: {flexDirection: 'row'},
  half: {flex: 1, marginHorizontal: 4},
  gameCard: {borderWidth: 3, borderColor: C.rule, padding: 10, marginVertical: 6},
  small: {fontSize: F.small, color: C.dim, marginBottom: 6},
  detail: {fontSize: F.small, color: C.fg, marginLeft: 8, marginBottom: 4},
  big: {fontSize: 44, fontWeight: '800', color: C.fg, textAlign: 'center', marginVertical: 18},
  notice: {fontSize: F.body, color: C.fg, borderWidth: 3, borderColor: C.rule, padding: 10, marginTop: 10},
});