// Thin wrapper over react-native-fs. All shared-storage access is gated by the plugin permissions.
import RNFS from 'react-native-fs';
import {ensurePermission, PERM_READ, PERM_WRITE} from '../note/sdk.ts';
import {withTimeout} from '../util.ts';
import {diag} from '../diag.ts';

const MS = 6000;
const g = <T,>(p: Promise<T>, what: string): Promise<T> => withTimeout(p, MS, what);

export const ROOT = `${RNFS.ExternalStorageDirectoryPath}/MyStyle/Plugins/WretchedNotes`;
diag(`storage root = ${RNFS.ExternalStorageDirectoryPath}`);
export const GAMES_DIR = `${ROOT}/games`;
export const SESSIONS_DIR = `${ROOT}/sessions`;

const READ_WHY = 'WretchedNotes reads your game files and saved sessions.';
const WRITE_WHY = 'WretchedNotes saves your game progress.';

export async function readText(path: string): Promise<string> {
  await ensurePermission(PERM_READ, READ_WHY);
  return g(RNFS.readFile(path, 'utf8'), 'readFile');
}

export async function exists(path: string): Promise<boolean> {
  await ensurePermission(PERM_READ, READ_WHY);
  return g(RNFS.exists(path), 'exists');
}

export async function listJson(dir: string): Promise<string[]> {
  await ensurePermission(PERM_READ, READ_WHY);
  if (!(await g(RNFS.exists(dir), 'exists'))) return [];
  const items = await g(RNFS.readDir(dir), 'readDir');
  return items.filter(i => i.isFile() && /\.json$/i.test(i.name)).map(i => i.path);
}

export async function ensureDir(dir: string): Promise<void> {
  await ensurePermission(PERM_WRITE, WRITE_WHY);
  if (!(await g(RNFS.exists(dir), 'exists'))) await g(RNFS.mkdir(dir), 'mkdir');
}

/**
 * Overwrite (or create) a file. Never deletes or renames over an existing file: the plugin holds
 * FILE:READ and FILE:WRITE only, and unlink needs FILE:DELETE. Crash-safe saving is done by the
 * caller with two alternating slot files (see stores.ts).
 */
export async function writeText(path: string, text: string): Promise<void> {
  await ensurePermission(PERM_WRITE, WRITE_WHY);
  await g(RNFS.writeFile(path, text, 'utf8'), 'writeFile');
}
