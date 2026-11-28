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
        <H>Playing from the toolbar</H>
        <P>Choose a game, then write in your note as you normally would. When the game calls for something, open the note's toolbar and tap one of the WretchedNotes buttons. Each opens one small window; read it, do what it says, and tap Close to go straight back to writing.</P>
        <P>Roll: rolls the turn die. The number is how many cards you draw this turn.</P>
        <P>Draw card: shows the next card. Do its steps in order (roll the check, apply tokens, pull each block), then tap Done. The window then offers the next card or the next turn.</P>
        <P>Pull block: makes the pull the open card asks for, or an extra pull when a rule says so.</P>
        <P>Oracle: answers Yes / No or Interpret.</P>
        <P>When you have finished writing, press the Draw card again to see it, finish with it, or select a new card to interpret. The main WretchedNotes button opens the full screen with the game status, the library and this help.</P>
        <P>The game ends when the tower is gone, your tokens reach zero or below, or the deck runs out with the win conditions met. The ending opens in its own window.</P>
        <H>The tower</H>
        <P>A pull rolls every die still in the tower and removes the ones showing the failing numbers. The fewer dice remain, the more faces fail. When the last die goes, the tower falls.</P>
        <H>Your own games</H>
        <P>Games are JSON files made on a computer. Copy one into MyStyle/Plugins/WretchedNotes/games on the device, or use "Add a game file" in the library. At github.com/shwangraham/wretched-generator there are instructions for how to write your game files and then there is a converter script to create the necessary JSON file that this plugin can play.</P>
        <H>Permissions</H>
        <P>WretchedNotes needs file read and write access to keep your games and saved progress, and to type prompts into your note. If you choose "allow this time only", it asks again next time.</P>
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
