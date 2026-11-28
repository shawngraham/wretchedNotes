# Writing a Game for WretchedNotes (`schemaVersion: 1`)

WretchedNotes reads standalone `.json` game files. You can write one in any text or code editor on your computer—no build step or external tool required.

*(If you already have a [`wretched-generator`](https://github.com/shawngraham/wretched-generator/) folder with `config.yaml` and `cards.yaml`, you can convert it with:  
`python3 tools/wretched_generator_to_json.py GAME_DIR -o out.json --license "..."`)*

---

## 1. Installing and Testing Your File

1. Save your file as `<id>.json` (matching the `"id"` field inside the JSON).
2. Put it on your Supernote in one of two ways:
   - Copy it directly to `MyStyle/Plugins/WretchedNotes/games/<id>.json`, **or**
   - Copy it anywhere on the device and choose **WretchedNotes → Library → Add a game file (.json)**, which validates and imports it into that folder.
3. Any validation **errors** (preventing play) or **warnings** (missing optional fields, missing cards, or tower balance warnings) are shown right on the **Library** card for your game.
4. If your file uses the same `"id"` as a bundled game (such as `"what-lies-beneath"`), your file overrides the bundled copy—handy for testing edits.

### Plain-Text & E-Ink Tips
- Avoid emojis or uncommon Unicode glyphs; the Supernote system font may not render them.
- Card names are automatically displayed as words (e.g., *Queen of Spades*), so you do not need suit symbols in your text.
- Use `\n\n` inside strings for paragraph breaks.

---

## 2. Required Top-Level Fields

Every game JSON must be a single JSON object containing these four fields:

| Field | Type | Rules |
| --- | --- | --- |
| `schemaVersion` | number | Must be `1`. |
| `id` | string | `1–64` characters: lowercase letters `a–z`, digits `0–9`, `-`, or `_` (must start with a letter or digit). |
| `title` | string | Non-empty display title of the game. |
| `cardPrompts` | object | Deck prompts grouped by suit and rank (see below). |

### `cardPrompts`
Object keyed by the four suits (`"spades"`, `"hearts"`, `"diamonds"`, `"clubs"`), each keyed by the 13 ranks (`"A"`, `"K"`, `"Q"`, `"J"`, `"10"`, `"9"`, `"8"`, `"7"`, `"6"`, `"5"`, `"4"`, `"3"`, `"2"`).

* Rank keys must be **strings** (write `"10"`, not `10`).
* Missing suits or ranks are omitted from the deck with a warning; at least one usable card is required.
* Jokers are not supported.

Each card object has:

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `title` | string | `""` | Short heading for the card. (A card with neither `title` nor `text` is skipped.) |
| `text` | string | `""` | Main narrative prompt displayed to the player. |
| `question` | string | `""` | Optional reflection prompt shown below `text` for journaling. |
| `tokens` | integer | `0` | Change applied to the token counter (`salvation`), positive or negative. |
| `blocks` | integer `>= 0` | `0` | Number of tower pulls required by this card. |
| `special` | string | `null` | Optional special rule. Only `"roll_for_token_adjustment"` is supported (requires `special.aceOfHearts`). |

---

## 3. Optional Fields & Defaults

All fields below are optional. If omitted, the plugin fills in the defaults shown in brackets.

### Metadata & Intro
* `subtitle` (`""`): Short tagline shown under the title.
* `author` (`""`): Creator name.
* `version` (`"1.0.0"`): Version string.
* `system` (`"wretched-and-alone"`): System identifier.
* `playerCount` (`1`): Integer `>= 1`.
* `premise` (`""`): Short blurb shown in the Library (also used as a fallback if `openingPrompt` is empty).
* `openingPrompt` (`""`): Story/setup text shown in the **Write your first entry** modal when starting a new game.
* `introduction` (`""`): Optional longer background text.
* `language` (`"en"`): Language code.
* `license` (`""`): Licence statement (a warning is shown if left blank).

### `panels` (Feature Toggles)
Turns game mechanics and their toolbar buttons/UI on or off. All default to `true`:
```json
"panels": {
  "oracle": true,
  "cards": true,
  "tower": true,
  "tokens": true
}
```
* Setting `"tower": false` hides the tower bar, skips card `blocks` pulls, and disables the **Pull block** toolbar button.
* Setting `"oracle": false` disables the **Oracle** toolbar button and in-card oracle actions.
* Setting `"tokens": false` hides the token counter and skips card `tokens` steps.

### `deck`
```json
"deck": {
  "reshuffle": true,
  "showRemaining": true,
  "trackHistory": true,
  "includeJokers": false
}
```
* `reshuffle` (`true`): If `true` and no `deck_empty` win condition is met when the final turn finishes, the discard pile is reshuffled to continue play. If `false`, running out of cards ends the game even without a win condition.
* `includeJokers` (`false`): Must be `false`; jokers are ignored with a warning.

### `labels`
Customizes UI terminology for your theme:
```json
"labels": {
  "suits": {
    "spades":   { "name": "Spades",   "description": "" },
    "hearts":   { "name": "Hearts",   "description": "" },
    "diamonds": { "name": "Diamonds", "description": "" },
    "clubs":    { "name": "Clubs",    "description": "" }
  },
  "turnFlavor": "",
  "newGame": "New game",
  "turnDice": "Turn dice"
}
```

### `turn` (Cards Drawn Per Turn)
When the player taps **Draw cards**, the plugin rolls `dice` d6, clamps the sum to `[min, max]`, pulls that many cards at once, and lets the player choose the order to resolve them.
```json
"turn": {
  "dice": 1,
  "min": 1,
  "max": 6
}
```
* `dice`: `1` or `2` (default `1`).
* `min`: integer `>= 1` (default `1`).
* `max`: integer up to `6 * dice` (default `6 * dice`).

### `tower` (Dice-Pool Stability Tower)
Simulates a Jenga tower as a pool of d6 dice. On each pull, every die still in the pool is rolled, and any die showing `failOn` or lower for the current pool band is removed. When `pool <= 0`, the tower collapses.

```json
"tower": {
  "startingPool": 100,
  "label": "Tower",
  "description": "",
  "collapseText": "The tower falls.",
  "thresholds": [
    { "band": "critical", "maxPool": 20, "failOn": 3 },
    { "band": "danger",   "maxPool": 50, "failOn": 2 },
    { "band": "safe",     "maxPool": 100, "failOn": 1 }
  ],
  "messages": {
    "safe":     ["Everything holds steady."],
    "danger":   ["Something creaks under the strain."],
    "critical": ["One wrong move could bring it all down."]
  }
}
```
* `startingPool`: integer `>= 1` (default `100`; pools above `400` trigger a display warning).
* `thresholds`: list of `{ "band", "maxPool" (>= 1), "failOn" (1–5) }`. Automatically sorted ascending by `maxPool`; the highest band is extended to cover `startingPool` if needed.
* `messages`: optional flavor lines keyed by `band` name; one is picked at random after each pull based on the band the pool lands in.

### `salvation` (Token Counter)
Tracks resources, hope, evidence, supplies, etc.:
```json
"salvation": {
  "start": 10,
  "label": "Tokens",
  "description": "",
  "allowNegative": false,
  "manualAdjust": true,
  "direction": "free",
  "step": 1
}
```
* `start`: starting integer (default `10`).
* `allowNegative` (`false`): if `false`, token reductions clamp at `0`. (Note: if a `tokens_zero` lose ending is configured, reaching `0` or below still triggers game over immediately.)
* `manualAdjust` (`true`): allows `+1` / `-1` adjustments by hand.

### `oracle`
Powers the **Oracle** modal (**Yes / No** rolls `1d6`; **Interpret** rolls `2d6`):
```json
"oracle": {
  "binary": {
    "split": 3,
    "negative": "No",
    "positive": "Yes"
  },
  "interpret": [
    { "max": 5,  "label": "Unfavourable" },
    { "max": 8,  "label": "Uncertain" },
    { "max": 12, "label": "Favourable" }
  ]
}
```
* `binary.split`: integer `1–5` (default `3`). A `1d6` roll strictly greater than `split` gives `positive`; otherwise `negative`.
* `interpret`: sorted ascending by `max`; the first band with `2d6 total <= max` is chosen.

### `special`
Optional built-in special mechanics:
```json
"special": {
  "aceOfHearts": {
    "type": "roll_check",
    "die": "1d6",
    "successValue": 6,
    "onSuccess": { "tokens": 1,  "message": "Rolled a 6! Gain 1 token." },
    "onFailure": { "tokens": -1, "message": "Failed the check. Lose 1 token." }
  },
  "queenTracker": {
    "threshold": 4,
    "ending": {
      "title": "The Fourth Queen",
      "text": "All four Queens have been drawn. Write how your story ends."
    }
  }
}
```
* `aceOfHearts`: resolved when any card with `"special": "roll_for_token_adjustment"` is played. `die` uses `NdM` format (e.g., `"1d6"`, `"2d6"`), and `total >= successValue` triggers `onSuccess`.
* `queenTracker`: counts cards with rank `"Q"` as they are selected; finishing the `threshold`-th Queen triggers a neutral ending. (Omit `queenTracker` if you do not want this rule.)

### `endings`
Defines win and loss triggers. Defaults are added automatically if omitted.
```json
"endings": {
  "win": [
    {
      "type": "deck_empty",
      "checks": ["tokens_positive", "stability_above_zero"],
      "message": "You survived to the end of the deck."
    }
  ],
  "lose": [
    {
      "type": "stability_zero",
      "message": "The tower has fallen. Write your final entry.",
      "variants": [
        { "title": "Collapsed", "text": "Your structure gives way." },
        { "title": "Buried",    "text": "There is no way back out." }
      ]
    },
    {
      "type": "tokens_zero",
      "message": "Your tokens are gone. Write your final entry.",
      "variants": []
    }
  ]
}
```
* `win`: currently supports `"type": "deck_empty"` with optional `checks` from `["tokens_positive", "stability_above_zero"]`. Checked once the last card of the turn finishes and the draw pile is empty, **before** reshuffling.
* `lose`: supports `"stability_zero"` (when `pool <= 0` and `panels.tower` is `true`) and `"tokens_zero"` (when `tokens <= 0` and `panels.tokens` is `true`). If `variants` has 2 or more items, one is picked at random and the player can choose **Different ending** to redraw.

---

## 4. Balancing Tower Pulls

WretchedNotes computes exact survival probabilities for your tower across the sum of `blocks` on all cards in your deck.
* If the chance of the tower surviving the entire deck is **under 5%**, the Library displays a balance warning telling you the deck's total pulls vs. the tower's median lifespan.
* As a rough guide for the default `startingPool: 100` (`1 / 2 / 3` fail thresholds at `100 / 50 / 20`), keeping total deck `blocks` around **25–35** gives a tense game where reaching the end of the deck is challenging but achievable.

---

## 5. Starter Template

Save this as `my-game.json` and fill in your 52 cards (or start with a handful of cards while testing):

```json
{
  "schemaVersion": 1,
  "id": "my-game",
  "title": "My Wretched Game",
  "subtitle": "A Solo Journaling Game",
  "author": "Your Name",
  "version": "1.0.0",
  "premise": "A one-sentence hook describing who you are and what is at stake.",
  "license": "CC BY 4.0",
  "openingPrompt": "Describe where you are and what brought you here before drawing your first cards.",
  "panels": {
    "oracle": true,
    "cards": true,
    "tower": true,
    "tokens": true
  },
  "deck": {
    "reshuffle": true
  },
  "labels": {
    "suits": {
      "spades":   { "name": "Discoveries", "description": "What you uncover" },
      "hearts":   { "name": "Allies & Rivals", "description": "People and memories" },
      "diamonds": { "name": "Supplies", "description": "Tools and fortune" },
      "clubs":    { "name": "Peril", "description": "Strain and danger" }
    },
    "turnFlavor": "Draw cards to see what today brings.",
    "newGame": "Play Again",
    "turnDice": "the die"
  },
  "turn": {
    "dice": 1,
    "min": 1,
    "max": 6
  },
  "tower": {
    "startingPool": 100,
    "label": "Stability",
    "description": "How well things are holding together",
    "thresholds": [
      { "band": "critical", "maxPool": 20,  "failOn": 3 },
      { "band": "danger",   "maxPool": 50,  "failOn": 2 },
      { "band": "safe",     "maxPool": 100, "failOn": 1 }
    ],
    "messages": {
      "safe":     ["Things hold steady."],
      "danger":   ["The pressure is mounting."],
      "critical": ["Everything is on the brink."]
    },
    "collapseText": "Stability has collapsed."
  },
  "salvation": {
    "start": 10,
    "label": "Hope",
    "description": "What keeps you going",
    "allowNegative": false,
    "manualAdjust": true
  },
  "oracle": {
    "binary": { "split": 3, "negative": "No", "positive": "Yes" },
    "interpret": [
      { "max": 5,  "label": "Worse than expected" },
      { "max": 8,  "label": "Complicated" },
      { "max": 12, "label": "Better than expected" }
    ]
  },
  "special": {
    "aceOfHearts": {
      "type": "roll_check",
      "die": "1d6",
      "successValue": 6,
      "onSuccess": { "tokens": 1,  "message": "Rolled a 6! Gain 1 Hope." },
      "onFailure": { "tokens": -1, "message": "Not enough. Lose 1 Hope." }
    }
  },
  "endings": {
    "win": [
      {
        "type": "deck_empty",
        "checks": ["tokens_positive", "stability_above_zero"],
        "message": "You made it through to the end. Write your final entry."
      }
    ],
    "lose": [
      {
        "type": "stability_zero",
        "message": "Write how your story ends...",
        "variants": [
          { "title": "Collapse", "text": "The situation falls apart completely." }
        ]
      },
      {
        "type": "tokens_zero",
        "message": "Your Hope has run out. Write your final entry.",
        "variants": []
      }
    ]
  },
  "cardPrompts": {
    "spades": {
      "A": {
        "title": "First Sign",
        "text": "You find unmistakable proof that something unusual is happening here.",
        "question": "What did you find, and why does it unsettle you?",
        "tokens": 1,
        "blocks": 0
      }
    },
    "hearts": {
      "A": {
        "title": "A Distant Signal",
        "text": "You try to reach out for help. Roll a die—on a 6, someone answers.",
        "question": "Who were you hoping to hear from?",
        "tokens": 0,
        "blocks": 0,
        "special": "roll_for_token_adjustment"
      }
    },
    "diamonds": {
      "A": {
        "title": "Hidden Cache",
        "text": "You uncover useful supplies tucked out of sight.",
        "question": "What do you salvage?",
        "tokens": 2,
        "blocks": 0
      }
    },
    "clubs": {
      "A": {
        "title": "Sudden Setback",
        "text": "Something breaks at the worst possible moment.",
        "question": "How do you recover?",
        "tokens": 0,
        "blocks": 2
      }
    }
  }
}
```
