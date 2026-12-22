import {normalizeGame} from '../engine/validate.ts';
import type {GameDefinition, SessionState} from '../engine/types.ts';
import {ensureDir, GAMES_DIR, listJson, readText, ROOT, SESSIONS_DIR, writeText} from './fs.ts';

// Bundled games ship inside the plugin. Add new ones to this list.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const BUNDLED: unknown[] = [require('../games/what-lies-beneath.json'),
                            require('../games/whoever-finds-this-paper.json'),];

export interface LibraryEntry {
  game: GameDefinition;
  source: 'bundled' | 'file';
  path: string | null;
  warnings: string[];
}

export interface LibraryProblem {
  name: string;
  errors: string[];
}

export interface Library {
  entries: LibraryEntry[];
  problems: LibraryProblem[];
  storageError: string | null;
}

/** Bundled games only: synchronous, touches no storage, so something always shows. */
export function loadBundledLibrary(): Library {
  const entries: LibraryEntry[] = [];
  const problems: LibraryProblem[] = [];
  BUNDLED.forEach((raw, i) => {
    try {
      const r = normalizeGame(raw);
      if (r.game) entries.push({game: r.game, source: 'bundled', path: null, warnings: r.warnings});
      else problems.push({name: `bundled game ${i + 1}`, errors: r.errors});
    } catch (e) {
      problems.push({name: `bundled game ${i + 1}`, errors: [`Error while reading it: ${(e as Error).message}`]});
    }
  });
  return {entries, problems, storageError: null};
}

export async function loadLibrary(): Promise<Library> {
  const base = loadBundledLibrary();
  const entries = base.entries;
  const problems = base.problems;
  let storageError: string | null = null;
  try {
    for (const path of await listJson(GAMES_DIR)) {
      const name = path.split('/').pop() ?? path;
      try {
        const r = normalizeGame(JSON.parse(await readText(path)));
        if (!r.game) {
          problems.push({name, errors: r.errors});
          continue;
        }
        // A file with the same id replaces the bundled copy, so authors can iterate on a game.
        const i = entries.findIndex(e => e.game.id === r.game!.id);
        const entry: LibraryEntry = {game: r.game, source: 'file', path, warnings: r.warnings};
        if (i >= 0) entries[i] = entry;
        else entries.push(entry);
      } catch (e) {
        problems.push({name, errors: [`Not valid JSON: ${(e as Error).message}`]});
      }
    }
  } catch (e) {
    storageError = (e as Error).message;
  }
  return {entries, problems, storageError};
}

/** Copy a chosen game file into the games folder after validating it. Returns the game id. */
export async function importGameFile(path: string): Promise<{game: GameDefinition; warnings: string[]}> {
  const raw = JSON.parse(await readText(path));
  const r = normalizeGame(raw);
  if (!r.game) throw new Error(`Cannot use this file:\n${r.errors.join('\n')}`);
  await ensureDir(GAMES_DIR);
  await writeText(`${GAMES_DIR}/${r.game.id}.json`, JSON.stringify(raw, null, 2));
  return {game: r.game, warnings: r.warnings};
}

// Sessions are saved to two alternating slot files, each wrapped with a sequence number. A save only ever
// overwrites the OLDER slot, so an interrupted write leaves the newer one intact. No file is deleted.
const slotPath = (gameId: string, slot: 0 | 1) => `${SESSIONS_DIR}/${gameId}.${slot === 0 ? 'a' : 'b'}.json`;
const legacyPath = (gameId: string) => `${SESSIONS_DIR}/${gameId}.json`;

interface SlotFile {
  seq: number;
  session: SessionState;
}

const slotState = new Map<string, {slot: 0 | 1; seq: number}>(); // the slot most recently written or loaded

async function readSlot(path: string): Promise<SlotFile | null> {
  try {
    const text = await readText(path).catch(() => null);
    if (!text) return null;
    const o = JSON.parse(text);
    if (o && typeof o.seq === 'number' && o.session) return o as SlotFile;
    if (o && o.schemaVersion === 1) return {seq: 0, session: o as SessionState}; // 0.1.2 and earlier: bare session
    return null;
  } catch {
    return null;
  }
}

function normalizeSession(s: SessionState): SessionState {
  if (s.turn && !Array.isArray(s.turn.cards)) {
    const cards = s.card ? [{id: s.card.id, resolved: false}] : [];
    return {...s, turn: {...s.turn, cards}};
  }
  return s;
}

function usable(game: GameDefinition, s: SessionState): boolean {
  if (!s || s.schemaVersion !== 1 || s.gameId !== game.id) return false;
  const turnIds = Array.isArray(s.turn?.cards) ? s.turn!.cards.map(c => c.id) : [];
  // A saved game is only resumable if every card it refers to still exists.
  const ids = [...s.draw, ...s.discard, ...turnIds, ...(s.card ? [s.card.id] : [])];
  return !ids.some(id => !game.cards[id]);
}

export async function loadSession(game: GameDefinition): Promise<SessionState | null> {
  const a = await readSlot(slotPath(game.id, 0));
  const b = await readSlot(slotPath(game.id, 1));
  const legacy = a || b ? null : await readSlot(legacyPath(game.id));
  const candidates: {file: SlotFile; slot: 0 | 1}[] = [];
  if (a && usable(game, a.session)) candidates.push({file: a, slot: 0});
  if (b && usable(game, b.session)) candidates.push({file: b, slot: 1});
  if (legacy && usable(game, legacy.session)) candidates.push({file: legacy, slot: 1});
  if (!candidates.length) return null;
  candidates.sort((x, y) => y.file.seq - x.file.seq);
  const best = candidates[0];
  slotState.set(game.id, {slot: best.slot, seq: best.file.seq});
  return normalizeSession(best.file.session);
}

let saveChain: Promise<void> = Promise.resolve();

/** Saves are queued so quick successive taps cannot reach the disk out of order. */
export function saveSession(s: SessionState): Promise<void> {
  const run = async () => {
    await ensureDir(SESSIONS_DIR);
    const prev = slotState.get(s.gameId);
    const slot: 0 | 1 = prev ? (prev.slot === 0 ? 1 : 0) : 0;
    const seq = Math.max(Date.now(), (prev?.seq ?? 0) + 1);
    await writeText(slotPath(s.gameId, slot), JSON.stringify({seq, session: s}));
    slotState.set(s.gameId, {slot, seq});
  };
  const result = saveChain.then(run);
  saveChain = result.catch(() => undefined);
  return result;
}

// ---- small settings file ----
export interface Settings {
  lastGameId: string | null;
}

export async function loadSettings(): Promise<Settings> {
  try {
    const text = await readText(`${ROOT}/settings.json`).catch(() => null);
    if (!text) return {lastGameId: null};
    const o = JSON.parse(text);
    return {lastGameId: typeof o.lastGameId === 'string' ? o.lastGameId : null};
  } catch {
    return {lastGameId: null};
  }
}

export async function saveSettings(s: Settings): Promise<void> {
  await ensureDir(ROOT);
  await writeText(`${ROOT}/settings.json`, JSON.stringify(s));
}