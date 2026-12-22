# wretchedNotes
A plugin for supernote manta to play Wretched &amp; Alone style solo journaling role playing games

Current version 0.4.1. Updated on Inkhub, but for whatever reason on Inkhub it's still the 0.3.0 version. Maybe they're re-evaluating it. 0.4.1 has minor UI quality-of-life flow enhancements, plus an additional demo game.



Still testing this wretched thing.

<img src="start.png" width="300">

## Install

Assuming your Supernote Manta is updated with the latest firmware such that you have plugin support (the little puzzle-piece icon appears in the main note toolbar):

- download the `WretchedNotes.snplg` file to your computer
- sync that file to your device, and put it in your Mystyles folder
- On the main note toolbar, tap the puzzle-piece, then 'Manage Plugins'
- Select Plugin Package, and select the WretchedNotes.snplg file.
- For permissions, select Read Files > Allow and Modify Files > Allow.

## Playing
Now, make a new note for your Wretched experience. Tap the plugin icon, and select 'Wretched Notes'. Tap the 'help' button to learn how to play the game. Then 'play a new game'.

In essence, you roll the die to figure out how many cards to pull for a turn. You resolve any special circumstances, and write your response in your journal/note. Then dismiss the card and select the next one. As the tower of your sanity crumbles, how will you respond? 

## Help

The in-game help file reads like this:

<H3>Playing from the toolbar</H3>
        <P>Choose a game, then write in your note as you normally would. When the game calls for something, open the note's toolbar and tap one of the WretchedNotes buttons. Each opens one small window; read it, do what it says, and tap Close to go straight back to writing.</P>
        <P>Roll: rolls the turn die. The number is how many cards you draw this turn.</P>
        <P>Draw card: shows the next card. Do its steps in order (roll the check, apply tokens, pull each block), then tap Done. The window then offers the next card or the next turn.</P>
        <P>Pull block: makes the pull the open card asks for, or an extra pull when a rule says so.</P>
        <P>Oracle: answers Yes / No or Interpret.</P>
        <P>When you have finished writing, press the Draw card again to see it, finish with it, or select a new card to interpret. The main WretchedNotes button opens the full screen with the game status, the library and this help.</P>
        <P>The game ends when the tower is gone, your tokens reach zero or below, or the deck runs out with the win conditions met. The ending opens in its own window.</P>
        <H3>The tower</H3>
        <P>A pull rolls every die still in the tower and removes the ones showing the failing numbers. The fewer dice remain, the more faces fail. When the last die goes, the tower falls.</P>
        <H3>Your own games</H3>
        <P>Games are JSON files made on a computer. Copy one into MyStyle/Plugins/WretchedNotes/games on the device, or use "Add a game file" in the library. At github.com/shwangraham/wretched-generator there are instructions for how to write your game files and then there is a converter script to create the necessary JSON file that this plugin can play.</P>
        <H3>Permissions</H3>
        <P>WretchedNotes needs file read and write access to keep your games and saved progress, and to type prompts into your note. If you choose "allow this time only", it asks again next time.</P>
        <H3>If progress will not save</H3>
        <P>A boxed message appears. You can keep playing, but closing the plugin may lose the game. Allow file access in Settings, then Apps, then Plugins.</P>
        <H3>Credits</H3>
        <P>This work is based on The Wretched (found at http://loottheroom.itch.io/wretched), product of Chris Bissette and Loot The Room, and licensed for our use under the Creative Commons Attribution 3.0 Unported license (http://creativecommons.org/licenses/by/3.0/).</P>
      </
