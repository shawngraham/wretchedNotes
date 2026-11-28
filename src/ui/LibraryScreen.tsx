import React, {useEffect, useState} from 'react';
import {diagLines, onDiag} from '../diag.ts';
import {ScrollView, StyleSheet, Text, View} from 'react-native';
import type {Library} from '../storage/stores.ts';
import {Btn, H, P, Rule} from './Controls.tsx';
import {C, F} from './theme.ts';

interface Props {
  library: Library | null;
  saved: Record<string, boolean>;
  message: string;
  onContinue: (id: string) => void;
  onNew: (id: string) => void;
  onImport: () => void;
  onHelp: () => void;
  onClose: () => void;
  onReload: () => void;
}

export function LibraryScreen(p: Props): React.JSX.Element {
  const [showLog, setShowLog] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => onDiag(() => tick(n => n + 1)), []);
  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.title}>WretchedNotes</Text>
        <Btn label="Close" onPress={p.onClose} style={styles.hbtn} />
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        <P dim>Journal by hand in your note. WretchedNotes supplies the prompts, dice, cards and tower.</P>
        {p.message ? <Text style={styles.notice}>{p.message}</Text> : null}
        {p.library?.storageError ? (
          <Text style={styles.notice}>Could not read the games folder: {p.library.storageError}</Text>
        ) : null}
        {!p.library && <P>Loading...</P>}
        {p.library?.entries.map(e => {
          const g = e.game;
          const has = !!p.saved[g.id];
          return (
            <View key={g.id} style={styles.card}>
              <H>{g.title}</H>
              {g.subtitle ? <P>{g.subtitle}</P> : null}
              <Text style={styles.small}>
                {g.author ? `By ${g.author}. ` : ''}Version {g.version}. {e.source === 'file' ? 'From your games folder.' : 'Included.'}
              </Text>
              <Text style={styles.small}>Licence: {g.license || 'not stated'}</Text>
              {g.premise ? <P dim>{g.premise}</P> : null}
              {e.warnings.slice(0, 4).map((w, i) => (
                <Text key={i} style={styles.small}>Note: {w}</Text>
              ))}
              {e.warnings.length > 4 ? <Text style={styles.small}>... and {e.warnings.length - 4} more notes.</Text> : null}
              <View style={styles.row}>
                {has && <Btn primary style={styles.half} label="Continue" onPress={() => p.onContinue(g.id)} />}
                <Btn primary={!has} style={styles.half} label={has ? 'New game' : 'Play'} onPress={() => p.onNew(g.id)} />
              </View>
            </View>
          );
        })}
        {p.library?.problems.map((pr, i) => (
          <View key={i} style={styles.card}>
            <H>Cannot use {pr.name}</H>
            {pr.errors.map((er, j) => (
              <Text key={j} style={styles.small}>{er}</Text>
            ))}
          </View>
        ))}
        <Rule />
        <Btn label="Add a game file (.json)" onPress={p.onImport} />
        <View style={styles.row}>
          <Btn style={styles.half} label="Refresh" onPress={p.onReload} />
          <Btn style={styles.half} label="Help" onPress={p.onHelp} />
        </View>
        <Btn label={showLog ? 'Hide diagnostic log' : 'Show diagnostic log'} onPress={() => setShowLog(v => !v)} />
        {showLog && diagLines().map((l, i) => (
          <Text key={i} style={styles.small}>{l}</Text>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: C.bg},
  header: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, borderBottomWidth: 3, borderColor: C.rule},
  title: {fontSize: F.title, fontWeight: '800', color: C.fg},
  hbtn: {minWidth: 110, marginVertical: 0},
  body: {padding: 12, paddingBottom: 32},
  card: {borderWidth: 3, borderColor: C.rule, padding: 12, marginVertical: 8},
  small: {fontSize: F.small, color: C.fg, marginBottom: 4},
  notice: {fontSize: F.body, color: C.fg, borderWidth: 3, borderColor: C.rule, padding: 10, marginVertical: 8},
  row: {flexDirection: 'row'},
  half: {flex: 1, marginHorizontal: 4},
});
