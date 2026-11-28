#!/usr/bin/env python3
"""One-way converter: wretched-generator game folder -> one plugin GameDefinition JSON file.

Usage:
    python3 wretched_generator_to_json.py GAME_DIR [-o OUT.json] [--id ID]
            [--license TEXT] [--keep-emoji] [--strict]

GAME_DIR holds config.yaml and cards.yaml (required) and story.md (optional).
theme.yaml, ui.*, build.* and similar browser-only settings are not converted;
each ignored setting is listed on stderr. Requires PyYAML.
Exit status: 0 success, 1 unusable input or write failure, 2 warnings under --strict.
"""
import argparse
import json
import re
import sys
from pathlib import Path

try:
    import yaml
except ImportError:  # pragma: no cover
    sys.exit("PyYAML is required: pip install pyyaml")

SUITS = ("spades", "hearts", "diamonds", "clubs")
RANKS = ("A", "K", "Q", "J", "10", "9", "8", "7", "6", "5", "4", "3", "2")
SCHEMA_VERSION = 1
# Pictographs the Supernote text box may not have glyphs for. Suit symbols (U+2660-2667) are kept.
EMOJI = re.compile("[\U0001F000-\U0001FAFF⭐⭕️‍]")


class Report:
    def __init__(self):
        self.warnings = []

    def warn(self, msg):
        self.warnings.append(msg)
        print("warning: " + msg, file=sys.stderr)


def load_yaml(path, required=True):
    if not path.exists():
        if required:
            sys.exit(f"error: {path.name} not found in {path.parent}")
        return None
    try:
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
    except yaml.YAMLError as exc:
        sys.exit(f"error: {path.name} is not valid YAML: {exc}")
    if not isinstance(data, dict):
        sys.exit(f"error: {path.name} must contain a mapping at the top level")
    return data


def clean(text, keep_emoji=False):
    """Un-wrap hard-wrapped block scalars, keep blank-line paragraph breaks, drop emphasis marks."""
    if text is None:
        return ""
    text = str(text).replace("\r\n", "\n")
    if not keep_emoji:
        text = EMOJI.sub("", text)
    paragraphs = []
    for block in re.split(r"\n\s*\n", text.strip()):
        line = " ".join(part.strip() for part in block.split("\n") if part.strip())
        line = re.sub(r"\s{2,}", " ", line).strip()
        if line:
            paragraphs.append(line)
    return "\n\n".join(paragraphs)


def strip_emphasis(text):
    text = re.sub(r"\*\*(.+?)\*\*", r"\1", text)
    text = re.sub(r"(?<!\w)\*(.+?)\*(?!\w)", r"\1", text)
    text = re.sub(r"(?<!\w)_(.+?)_(?!\w)", r"\1", text)
    return text


def split_question(text):
    """If the last paragraph is a single italic line (*...*), return (body, question)."""
    paragraphs = text.split("\n\n")
    if len(paragraphs) > 1:
        m = re.fullmatch(r"\*(?!\*)(.+?)\*", paragraphs[-1].strip())
        if m:
            return "\n\n".join(paragraphs[:-1]), m.group(1).strip()
    return text, None


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", str(text).lower()).strip("-") or "game"


def as_int(value, where, report, default=0):
    if value is None:
        return default
    if isinstance(value, bool) or not isinstance(value, int):
        report.warn(f"{where}: expected a whole number, got {value!r}; using {default}")
        return default
    return value


def convert_cards(cards, keep_emoji, report):
    out, missing, extra = {}, [], []
    for suit in SUITS:
        suit_cards = cards.get(suit)
        if not isinstance(suit_cards, dict):
            report.warn(f"cards.yaml: suit '{suit}' is missing")
            missing += [f"{rank} of {suit}" for rank in RANKS]
            continue
        entries = {str(k): v for k, v in suit_cards.items()}  # YAML may parse an unquoted 10 as an integer
        out[suit] = {}
        for rank in RANKS:
            card = entries.get(rank)
            if not isinstance(card, dict):
                missing.append(f"{rank} of {suit}")
                continue
            where = f"cards.yaml {suit} {rank}"
            if not card.get("title") or not card.get("description"):
                report.warn(f"{where}: needs both a title and a description")
            body, question = split_question(clean(card.get("description"), keep_emoji))
            entry = {
                "title": clean(card.get("title"), keep_emoji),
                "text": strip_emphasis(body),
                "tokens": as_int(card.get("tokens"), where + " tokens", report),
                "blocks": as_int(card.get("blocks"), where + " blocks", report),
            }
            if question:
                entry["question"] = strip_emphasis(question)
            if card.get("special"):
                entry["special"] = str(card["special"])
            out[suit][rank] = entry
        extra += [f"{suit} {k}" for k in entries if k not in RANKS]
    for name in cards:
        if name not in SUITS and name != "special_cards":
            report.warn(f"cards.yaml: unknown top-level key '{name}' ignored")
    if missing:
        report.warn(f"cards.yaml: {len(missing)} of 52 cards missing: " + ", ".join(missing[:8]) + (" ..." if len(missing) > 8 else ""))
    if extra:
        report.warn("cards.yaml: unknown ranks ignored: " + ", ".join(extra))
    return out


def convert_tower(stab, keep_emoji, report):
    start = as_int(stab.get("initial"), "stability.initial", report, 100)
    th = stab.get("thresholds") or {}
    fails = stab.get("failure_thresholds") or {}
    scaling = stab.get("risk_scaling", True)
    safe_fail = as_int(fails.get("safe"), "failure_thresholds.safe", report, 1)
    bands = [{"band": "safe", "maxPool": start, "failOn": safe_fail}]
    if scaling:
        danger = as_int(th.get("danger"), "thresholds.danger", report, 50)
        critical = as_int(th.get("critical"), "thresholds.critical", report, 20)
        bands.append({"band": "danger", "maxPool": danger, "failOn": as_int(fails.get("danger"), "failure_thresholds.danger", report, 2)})
        bands.append({"band": "critical", "maxPool": critical, "failOn": as_int(fails.get("critical"), "failure_thresholds.critical", report, 3)})
    bands.sort(key=lambda b: b["maxPool"], reverse=True)
    # Ascending order, as the plugin schema expects.
    bands.sort(key=lambda b: b["maxPool"])
    tower = {"startingPool": start, "thresholds": bands}
    if stab.get("name"):
        tower["label"] = clean(stab["name"], keep_emoji)
    if stab.get("description"):
        tower["description"] = clean(stab["description"], keep_emoji)
    msgs = stab.get("messages")
    if isinstance(msgs, dict):
        tower["messages"] = {k: [clean(m, keep_emoji) for m in v] for k, v in msgs.items() if isinstance(v, list)}
    if stab.get("collapse_message"):
        tower["collapseText"] = clean(stab["collapse_message"], keep_emoji)
    return tower


def convert_tokens(tok, keep_emoji, report):
    out = {"start": as_int(tok.get("initial"), "tokens.initial", report, 10), "direction": "free"}
    if tok.get("name"):
        out["label"] = clean(tok["name"], keep_emoji)
    if tok.get("description"):
        out["description"] = clean(tok["description"], keep_emoji)
    out["allowNegative"] = bool(tok.get("allow_negative", False))
    ctl = tok.get("controls") or {}
    out["step"] = as_int(ctl.get("increment"), "tokens.controls.increment", report, 1)
    out["manualAdjust"] = bool(ctl.get("show_manual_adjust", True))
    return out


def convert_endings(cond, keep_emoji, report):
    endings = {"win": [], "lose": []}
    for side in ("win", "lose"):
        for item in (cond or {}).get(side) or []:
            if not isinstance(item, dict) or "type" not in item:
                report.warn(f"conditions.{side}: entry without a type ignored")
                continue
            entry = {"type": str(item["type"])}
            if item.get("additional_checks"):
                entry["checks"] = [str(c) for c in item["additional_checks"]]
            if item.get("message"):
                entry["message"] = clean(item["message"], keep_emoji)
            if item.get("endings"):
                entry["variants"] = [
                    {"title": clean(e.get("title"), keep_emoji), "text": clean(e.get("text"), keep_emoji)}
                    for e in item["endings"] if isinstance(e, dict)
                ]
            endings[side].append(entry)
    return endings


def convert_special(cfg_special, card_special, keep_emoji, report):
    out = {}
    qt = (cfg_special or {}).get("queen_tracker") or {}
    if qt.get("enabled"):
        out["queenTracker"] = {"threshold": as_int(qt.get("threshold"), "queen_tracker.threshold", report, 4)}
        ending = qt.get("ending")
        if isinstance(ending, dict):
            out["queenTracker"]["ending"] = {"title": clean(ending.get("title"), keep_emoji), "text": clean(ending.get("text"), keep_emoji)}
    if ((cfg_special or {}).get("ace_of_hearts") or {}).get("enabled"):
        rule = (card_special or {}).get("ace_of_hearts")
        if isinstance(rule, dict):
            def effect(e):
                e = e or {}
                return {"tokens": as_int(e.get("tokens"), "ace_of_hearts effect tokens", report), "message": clean(e.get("message"), keep_emoji)}
            out["aceOfHearts"] = {
                "type": str(rule.get("type", "roll_check")),
                "die": str(rule.get("die", "1d6")),
                "successValue": as_int(rule.get("success_value"), "ace_of_hearts.success_value", report, 6),
                "onSuccess": effect(rule.get("on_success")),
                "onFailure": effect(rule.get("on_failure")),
            }
        else:
            report.warn("config.yaml enables ace_of_hearts but cards.yaml has no special_cards.ace_of_hearts; rule dropped")
    ts = (cfg_special or {}).get("turn_sequence") or {}
    turn = None
    if ts.get("roll_determines_cards"):
        # The W&A SRD uses ONE die for the number of tasks per turn; the generator's 2d6 (min/max cards)
        # gives too many cards for the plugin, so the plugin's rule is one d6 = that many cards.
        report.warn("turn_sequence: generator rolls 2d6 for cards; converted to one d6 (1-6 cards) as in the W&A SRD")
        turn = {"mode": "sum", "dice": 1, "min": 1, "max": 6}
    return out, turn


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("game_dir", type=Path)
    ap.add_argument("-o", "--output", type=Path)
    ap.add_argument("--id")
    ap.add_argument("--license", dest="licence", help="licence statement written into the JSON (not guessed)")
    ap.add_argument("--keep-emoji", action="store_true")
    ap.add_argument("--strict", action="store_true", help="exit 2 if any warning was raised")
    args = ap.parse_args()

    report = Report()
    folder = args.game_dir
    if not folder.is_dir():
        sys.exit(f"error: {folder} is not a folder")
    config = load_yaml(folder / "config.yaml")
    cards = load_yaml(folder / "cards.yaml")
    keep = args.keep_emoji

    game = config.get("game") or {}
    mech = config.get("mechanics") or {}
    if not game.get("title"):
        sys.exit("error: config.yaml needs game.title")

    out = {"schemaVersion": SCHEMA_VERSION, "id": args.id or slug(game["title"]), "title": clean(game["title"], keep)}
    for src, dst in (("subtitle", "subtitle"), ("author", "author"), ("version", "version")):
        if game.get(src):
            out[dst] = clean(game[src], keep)
    out["system"] = "wretched-and-alone"
    out["playerCount"] = 1
    if game.get("description"):
        out["premise"] = clean(game["description"], keep)
    lang = (config.get("locale") or {}).get("language")
    if lang:
        out["language"] = str(lang)
    if args.licence:
        out["license"] = args.licence
    else:
        report.warn("no --license given: the output carries no licence statement; do not distribute it until one is added")

    story = folder / "story.md"
    if story.exists():
        text = story.read_text(encoding="utf-8")
        text = re.sub(r"^#{1,6}\s*", "", text, flags=re.M)
        text = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text)
        out["introduction"] = strip_emphasis(clean(text, keep))
    flow = (config.get("flow") or {}).get("starting_prompt")
    if flow:
        out["openingPrompt"] = clean(flow, keep)

    systems = set(mech.get("systems") or [])
    if systems:
        out["panels"] = {"oracle": "dice" in systems, "cards": "cards" in systems,
                         "tower": "stability" in systems, "tokens": "tokens" in systems}

    deck = mech.get("deck") or {}
    out["deck"] = {"includeJokers": False, "reshuffle": bool(deck.get("reshuffle", True)),
                   "trackHistory": bool(deck.get("track_history", True)), "showRemaining": bool(deck.get("show_remaining_count", True))}
    if deck.get("type") not in (None, "standard_52"):
        report.warn(f"mechanics.deck.type {deck.get('type')!r} is not standard_52; the plugin uses a 52-card deck")

    labels = {}
    suits_cfg = deck.get("suits") or {}
    if suits_cfg:
        labels["suits"] = {s: {"name": clean((v or {}).get("name"), keep), "description": clean((v or {}).get("description"), keep)}
                           for s, v in suits_cfg.items() if s in SUITS}
    ui_labels = (config.get("ui") or {}).get("labels") or {}
    if ui_labels.get("turn_flavor"):
        labels["turnFlavor"] = clean(ui_labels["turn_flavor"], keep)
    if ui_labels.get("new_game_label"):
        labels["newGame"] = clean(ui_labels["new_game_label"], keep)
    dice = mech.get("dice") or {}
    main_die = dice.get("main") or {}
    if main_die.get("name"):
        labels["turnDice"] = clean(main_die["name"], keep)
    if labels:
        out["labels"] = labels

    oracle = {}
    binary = dice.get("binary")
    if isinstance(binary, dict):
        oracle["binary"] = {"split": as_int(binary.get("split"), "dice.binary.split", report, 3),
                            "negative": clean(binary.get("negative"), keep), "positive": clean(binary.get("positive"), keep)}
    interpret = dice.get("interpret")
    if isinstance(interpret, list):
        oracle["interpret"] = sorted(
            [{"max": as_int(b.get("max"), "dice.interpret max", report, 12), "label": clean(b.get("label"), keep)} for b in interpret if isinstance(b, dict)],
            key=lambda b: b["max"])
    if oracle:
        out["oracle"] = oracle

    if mech.get("stability"):
        out["tower"] = convert_tower(mech["stability"], keep, report)
    if mech.get("tokens"):
        out["salvation"] = convert_tokens(mech["tokens"], keep, report)

    special, turn = convert_special(config.get("special"), cards.get("special_cards"), keep, report)
    if special:
        out["special"] = special
    if turn:
        out["turn"] = turn
    out["endings"] = convert_endings(config.get("conditions"), keep, report)
    out["cardPrompts"] = convert_cards(cards, keep, report)

    ignored = [k for k in ("ui", "build", "theme") if k in config]
    if ignored:
        print("note: not converted (browser and build settings; only ui.labels is read): " + ", ".join(ignored), file=sys.stderr)

    target = args.output or folder / (out["id"] + ".json")
    try:
        target.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    except OSError as exc:
        sys.exit(f"error: cannot write {target}: {exc}")
    total = sum(len(v) for v in out["cardPrompts"].values())
    print(f"wrote {target}: {total} of 52 cards, {len(report.warnings)} warning(s)", file=sys.stderr)
    sys.exit(2 if (args.strict and report.warnings) else 0)


if __name__ == "__main__":
    main()
