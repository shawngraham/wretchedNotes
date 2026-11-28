// The hub: status and the next step.
import React, {useState} from 'react';
import {ScrollView, StyleSheet, Text, View} from 'react-native';
import {bandFor} from '../engine/tower.ts';
import {cardName, statusLine} from '../engine/journal.ts';
import {Btn, H, P, Rule} from './Controls.tsx';
import {QuickScreen} from './QuickScreen.tsx';
import type {QuickKind} from './QuickScreen.tsx';
import type {GameController} from './useGame.ts';
import {C, F} from './theme.ts';

interface Props {
  ctl: GameController;
  onLibrary: () => void;
  onHelp: () => void;
  onClose: () => void;
  onNewGame: () => void;
}

export function PlayScreen({ctl, onLibrary, onHelp, onClose, onNewGame}: Props): React.JSX.Element {
  const {game, s, ph, card} = ctl;
  const [quick, setQuick] = useState<{kind: QuickKind; seq: number} | null>(null);
  const [seq, setSeq] = useState(0);
  const open = (kind: QuickKind) => {
    setSeq(n => n + 1);
    setQuick({kind, seq: seq + 1});
  };
  const band = bandFor(game, s.pool);
  const lastLog = s.log.slice(-3).map(e => e.text);

  const next =
    ph === 'roll'
      ? {
          label: s.turnNumber === 0 ? 'Begin: draw cards' : `Turn ${s.turnNumber + 1}: draw cards`,
          kind: 'draw' as QuickKind,
        }
      : ph === 'choose' && s.turn
        ? {
            label: `Choose card (${s.turn.drawn} of ${s.turn.cards.length} done)`,
            kind: 'draw' as QuickKind,
          }
        : ph === 'card'
          ? {label: 'Show the card in play', kind: 'draw' as QuickKind}
          : {label: 'Show the ending', kind: 'draw' as QuickKind};

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View style={{flex: 1}}>
          <Text style={styles.title} numberOfLines={1}>{game.title}</Text>
          <Text style={styles.status}>{statusLine(game, s)}</Text>
        </View>
        <Btn label="Close" onPress={onClose} style={styles.hbtn} />
      </View>

      {game.panels.tower && (
        <View style={styles.towerWrap}>
          <View style={styles.towerOuter}>
            <View style={[styles.towerInner, {width: `${Math.max(0, Math.min(100, (s.pool / game.tower.startingPool) * 100))}%`}]} />
          </View>
          <Text style={styles.small}>
            {game.tower.label}: {s.pool} dice left. Pulls now lose dice showing {band.failOn} or lower.
          </Text>
        </View>
      )}

      <ScrollView style={{flex: 1}} contentContainerStyle={styles.body}>
        {s.turnNumber === 0 && ph === 'roll' && (
          <>
            <H>{game.title}</H>
            <P>{game.openingPrompt || game.premise}</P>
            <Rule />
          </>
        )}
        {ph === 'card' && card && (
          <P dim>Card in play: {cardName(card)}{card.title ? `: ${card.title}` : ''}</P>
        )}
        <P dim>Write in your note as usual. Open the toolbar and tap Draw cards, Pull block or Oracle when the game calls for it. Each opens a small window, then closes so you can keep writing.</P>
        <Btn primary label={next.label} onPress={() => open(next.kind)} />

        {lastLog.length > 0 && (
          <>
            <Rule />
            {lastLog.map((t, i) => (
              <Text key={`${s.log.length}-${i}`} style={styles.small}>{t}</Text>
            ))}
          </>
        )}

        {ctl.saveError ? <Text style={styles.notice}>{ctl.saveError}</Text> : null}
        {ctl.notice && !quick ? <Text style={styles.notice}>{ctl.notice}</Text> : null}

        {game.panels.tokens && game.salvation.manualAdjust && ph !== 'ended' && (
          <>
            <Rule />
            <Text style={styles.small}>Adjust {game.salvation.label} by hand</Text>
            <View style={styles.row}>
              <Btn style={styles.half} label="-1" onPress={() => ctl.doAdjust(-1)} />
              <Btn style={styles.half} label="+1" onPress={() => ctl.doAdjust(1)} />
            </View>
          </>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <View style={styles.row}>
          <Btn style={styles.half} label="Library" onPress={onLibrary} />
          <Btn style={styles.half} label="Help" onPress={onHelp} />
        </View>
      </View>

      {(quick || ph === 'ended') && (
        <QuickScreen
          ctl={ctl}
          kind={quick?.kind ?? 'draw'}
          seq={quick?.seq ?? 0}
          closeLabel="Back"
          onClose={() => setQuick(null)}
          onNewGame={onNewGame}
          onOpenHub={onLibrary}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: C.bg},
  header: {flexDirection: 'row', alignItems: 'center', padding: 12, borderBottomWidth: 3, borderColor: C.rule},
  title: {fontSize: F.big, fontWeight: '800', color: C.fg},
  status: {fontSize: F.body, color: C.fg},
  hbtn: {minWidth: 110, marginVertical: 0},
  towerWrap: {paddingHorizontal: 12, paddingTop: 8},
  towerOuter: {height: 22, borderWidth: 3, borderColor: C.rule},
  towerInner: {height: '100%', backgroundColor: C.fg},
  small: {fontSize: F.small, color: C.fg, marginTop: 4},
  body: {padding: 12, paddingBottom: 24},
  notice: {fontSize: F.body, color: C.fg, borderWidth: 3, borderColor: C.rule, padding: 10, marginTop: 10},
  row: {flexDirection: 'row'},
  half: {flex: 1, marginHorizontal: 4},
  footer: {padding: 8, borderTopWidth: 3, borderColor: C.rule},
});