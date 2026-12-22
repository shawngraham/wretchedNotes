import React from 'react';
import {ScrollView, StyleSheet, Text, View} from 'react-native';
import {Btn, H, P} from './Controls.tsx';
import {C, F} from './theme.ts';

export function HelpScreen({onBack}: {onBack: () => void}): React.JSX.Element {
  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.title}>Help</Text>
        <Btn label="Back" onPress={onBack} style={styles.hbtn} />
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        <H>Playing from WretchedNotes</H>
        <P>Start a new notebook, open Plugins from the toolbar, and tap WretchedNotes. Choose "Play a new game" to read the opening story and begin writing your first journal entry, or "Continue existing game" to jump back into your saved turn.</P>
        <P>Write in your note as you normally would. Whenever you need cards, a block pull, or the oracle, tap WretchedNotes on the toolbar:</P>
        <P>Draw cards: rolls the turn die and pulls all cards for the turn. Choose which order to resolve them.</P>
        <P>Card prompts: complete the card's steps in order (roll checks, apply tokens, pull blocks), then tap "Finished with card" to return to the turn's remaining cards or draw the next turn. Tap "Write in your journal" anytime to close the window and write in your note.</P>
        <P>Pull block / Oracle: make an extra pull when a rule asks for one, or ask the oracle Yes / No or Interpret.</P>
        <P>Stop game: pauses your active session and returns to the main menu (your progress stays saved on the device).</P>
        <P>The game ends when the tower collapses, your tokens reach zero or below, or the deck runs out with the win conditions met.</P>
        <H>The tower</H>
        <P>A pull rolls every die still in the tower and removes the ones showing the failing numbers. The fewer dice remain, the more faces fail. When the last die goes, the tower falls.</P>
        <H>Your own games</H>
        <P>Games are JSON files made on a computer. Copy one into MyStyle/Plugins/WretchedNotes/games on the device, or tap "Games" in the menu and use "Add a game file (.json)". See GAME_FORMAT.md for the file specification.</P>
        <H>Permissions</H>
        <P>WretchedNotes needs file read and write access to keep your games and saved progress. If you choose "allow this time only", it asks again next time.</P>
        <H>If progress will not save</H>
        <P>A boxed message appears. You can keep playing, but closing the plugin may lose the game. Allow file access in Settings, then Apps, then Plugins.</P>
        <H>Credits</H>
        <P>This work is based on The Wretched (found at http://loottheroom.itch.io/wretched), product of Chris Bissette and Loot The Room, and licensed for our use under the Creative Commons Attribution 3.0 Unported license (http://creativecommons.org/licenses/by/3.0/).</P>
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
});