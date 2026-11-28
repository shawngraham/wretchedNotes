import React from 'react';
import {ScrollView, StyleSheet, Text, View} from 'react-native';
import {Btn, H, P} from './Controls.tsx';
import {C, F} from './theme.ts';

export function AccessGate(props: {message: string; busy: boolean; onAllow: () => void; onClose: () => void}): React.JSX.Element {
  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.title}>WretchedNotes</Text>
        <Btn label="Close" onPress={props.onClose} style={styles.hbtn} />
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        <H>File access needed</H>
        <P>WretchedNotes keeps your games and saved progress in MyStyle/Plugins/WretchedNotes, and types prompts into your note. It needs permission to read and write files.</P>
        <P>When the system asks, choose "Always allow". If you choose "allow this time only", it will ask again every time you open the plugin.</P>
        <Btn primary disabled={props.busy} label={props.busy ? 'Waiting...' : 'Allow file access'} onPress={props.onAllow} />
        {props.message ? <Text style={styles.notice}>{props.message}</Text> : null}
      </ScrollView>
    </View>
  );
}

export function CrashScreen(props: {message: string; onRetry: () => void; onClose: () => void}): React.JSX.Element {
  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.title}>WretchedNotes</Text>
        <Btn label="Close" onPress={props.onClose} style={styles.hbtn} />
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        <H>Something went wrong</H>
        <P>The plugin hit an error and stopped instead of closing silently. Please note the text below.</P>
        <Text style={styles.notice}>{props.message}</Text>
        <Btn label="Try again" onPress={props.onRetry} />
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
  notice: {fontSize: F.small, color: C.fg, borderWidth: 3, borderColor: C.rule, padding: 10, marginVertical: 8},
});
