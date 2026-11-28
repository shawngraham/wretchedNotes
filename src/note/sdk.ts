// The ONLY module that imports sn-plugin-lib. Everything the plugin needs from the device
// goes through here, so a change of SDK version (e.g. 0.1.x -> 0.2.x coordinate model) is local.
import {
  PluginCommAPI,
  PluginFileAPI,
  PluginManager,
  PluginNoteAPI,
  RattaFileSelector,
} from 'sn-plugin-lib';
import type {Rect} from '../engine/layout.ts';
import {diag} from '../diag.ts';
import {withTimeout} from '../util.ts';

export const PERM_READ = 'plugin.permission.FILE:READ';
export const PERM_WRITE = 'plugin.permission.FILE:WRITE';

export class DeviceError extends Error {
  code: number | null;
  constructor(message: string, code: number | null = null) {
    super(message);
    this.name = 'DeviceError';
    this.code = code;
  }
}

const HINTS: Record<number, string> = {
  1500: 'The permission declaration was not recognised. Reinstall the plugin.',
  1501: 'Note write permission is off. Allow file writing for this plugin in Settings > Apps > Plugins.',
  1503: 'File read permission is off. Allow file reading for this plugin in Settings > Apps > Plugins.',
  1217: 'The file or folder is locked. Unlock it in the file manager first.',
};

function apiFail(action: string, resp: any): DeviceError {
  const code: number | null = typeof resp?.error?.code === 'number' ? resp.error.code : null;
  const detail = (code !== null && HINTS[code]) || resp?.error?.message || 'the device returned no usable answer';
  return new DeviceError(`${action}: ${detail}${code !== null ? ` (code ${code})` : ''}`, code);
}

// While a host permission dialog is up (and briefly after), the UI must ignore pen events: the native
// motion stream also reports the pen tap that answers the dialog, and it could land on a control beneath.
let promptHook: ((active: boolean) => void) | null = null;
export function setPermissionPromptHook(h: ((active: boolean) => void) | null): void {
  promptHook = h;
}

/** hasPermission === 1 is the only "granted"; request when it is not. Never assume it persists. */
export async function ensurePermission(name: string, reason: string): Promise<void> {
  const has = await withTimeout(PluginManager.hasPermission(name), 5000, 'hasPermission');
  if (has === 1) return;
  diag(`hasPermission(${name.split(':').pop()}) = ${has}; requesting`);
  promptHook?.(true);
  let choice: number;
  try {
    choice = await PluginManager.requestPermission(name, reason);
  } finally {
    setTimeout(() => promptHook?.(false), 800);
  }
  if (choice !== 1 && choice !== 2) {
    throw new DeviceError(
      choice === -1
        ? 'Permission request was dismissed. Nothing was changed.'
        : 'Permission was not allowed. You can change it in Settings > Apps > Plugins.',
    );
  }
}

/** Query only; never shows a dialog. */
export async function hasFileAccess(): Promise<boolean> {
  const [r, w] = await withTimeout(Promise.all([PluginManager.hasPermission(PERM_READ), PluginManager.hasPermission(PERM_WRITE)]), 5000, 'hasPermission');
  return r === 1 && w === 1;
}

/** Ask for both file permissions, one after the other. Call only from a deliberate user tap. */
export async function requestFileAccess(): Promise<void> {
  await ensurePermission(PERM_READ, 'WretchedNotes reads your game files and saved progress. Choose "Always allow" so it does not ask each time.');
  await ensurePermission(PERM_WRITE, 'WretchedNotes saves your progress and types prompts into your note. Choose "Always allow" so it does not ask each time.');
}

export interface NoteContext {
  path: string;
  page: number; // zero-based
}

export async function readContext(): Promise<NoteContext> {
  const [f, p] = await Promise.all([PluginCommAPI.getCurrentFilePath(), PluginCommAPI.getCurrentPageNum()]) as any[];
  if (!f?.success || typeof f.result !== 'string') throw apiFail('Could not read the current note', f);
  if (!/\.note$/i.test(f.result)) throw new DeviceError('Open a handwritten note (.note), then start WretchedNotes from its toolbar.');
  if (!p?.success || !Number.isInteger(p.result) || p.result < 0) throw apiFail('Could not read the current page', p);
  return {path: f.result, page: p.result};
}

export interface PageSize {
  width: number;
  height: number;
  measured: boolean;
}

// Nomad 1404x1872; Manta 1920x2560. Used only when the device will not say.
const FALLBACK: PageSize = {width: 1404, height: 1872, measured: false};

export async function pageSize(): Promise<PageSize> {
  try {
    const r = (await PluginCommAPI.getPageDisplaySize()) as any;
    const w = r?.result?.width;
    const h = r?.result?.height;
    if (r?.success && Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) return {width: w, height: h, measured: true};
  } catch {
    /* fall through */
  }
  return FALLBACK;
}

async function elementNums(ctx: NoteContext): Promise<number[]> {
  const r = (await PluginFileAPI.getElementNumList(ctx.path, ctx.page)) as any;
  if (!r?.success || !Array.isArray(r.result)) throw apiFail('Could not list page elements', r);
  return r.result as number[];
}

export interface InsertOptions {
  text: string;
  rect: Rect;
  fontSize: number;
}

/**
 * Insert one text box on the page currently displayed. Never retried automatically: a repeat could
 * duplicate the box. Verified by diffing the element list, then the note is saved.
 */
export async function insertTextBox(opt: InsertOptions, expected: NoteContext): Promise<void> {
  await ensurePermission(PERM_WRITE, 'WretchedNotes writes the prompt text into your note, so it needs file write access.');
  const now = await readContext();
  if (now.path !== expected.path || now.page !== expected.page) {
    throw new DeviceError('The note or page changed since the prompt was prepared. Nothing was inserted.');
  }
  const before = await elementNums(now);
  const resp = (await PluginNoteAPI.insertText({
    fontSize: opt.fontSize,
    textContentFull: opt.text,
    textRect: {...opt.rect},
    textAlign: 0,
    textBold: 0,
    textItalics: 0,
    textFrameWidthType: 0,
    textFrameStyle: 0,
    textEditable: 0,
  })) as any;
  if (!resp?.success) throw apiFail('Could not insert the text', resp);
  const after = await elementNums(now);
  const added = after.filter(n => !before.includes(n));
  if (added.length !== 1) {
    throw new DeviceError('The device did not confirm exactly one new text box. Check the page before trying again.');
  }
  const saved = (await PluginNoteAPI.saveCurrentNote()) as any;
  if (!saved?.success || saved.result !== true) {
    throw new DeviceError('The text was inserted but saving was not confirmed. Check the note and save it.');
  }
}

/**
 * Template names to try for a new page, best first: the current page's own template when it is a
 * system template, then a plain white or blank one, then any system template. A custom template's
 * name (non-zero md5) is not a system file, which is what error 802 reports.
 */
async function templateCandidates(ctx: NoteContext): Promise<string[]> {
  let systemNames: string[] = [];
  try {
    const r = (await PluginCommAPI.getNoteSystemTemplates()) as any;
    const list = Array.isArray(r) ? r : Array.isArray(r?.result) ? r.result : [];
    systemNames = list.map((t: any) => (typeof t === 'string' ? t : t?.name)).filter((n: unknown): n is string => typeof n === 'string' && n.length > 0);
  } catch {
    /* fall through with no system list */
  }
  const out: string[] = [];
  const add = (n: unknown) => {
    if (typeof n === 'string' && n && !out.includes(n)) out.push(n);
  };
  try {
    const info = (await PluginFileAPI.getNotePageTemplate(ctx.path, ctx.page)) as any;
    const r = info?.result;
    const own = typeof r === 'string' ? r : r?.name;
    const custom = r && r.md5 !== undefined && r.md5 !== 0 && r.md5 !== '0';
    if (own && (!custom || systemNames.includes(own))) add(own);
  } catch {
    /* use the system list */
  }
  for (const n of systemNames.filter(n => /white|blank/i.test(n))) add(n);
  for (const n of systemNames) add(n);
  return out;
}

const sleep = (ms: number) => new Promise<void>(res => setTimeout(res, ms));

// A page we added but have not yet confirmed we are on. If moving to it fails, the user turns to it by
// hand and tries again; that retry must reuse the page, never add a second one.
let pendingPage: {path: string; page: number; at: number} | null = null;
const PENDING_TTL_MS = 5 * 60 * 1000;
/** Timings in ms; tests shorten them. */
export const pageTuning = {settle: 400, wait: 2500, poll: 150};

export function clearPendingPage(): void {
  pendingPage = null;
}

async function waitForPage(path: string, target: number, ms: number): Promise<NoteContext | null> {
  const seen: number[] = [];
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      const now = await readContext();
      if (seen[seen.length - 1] !== now.page) seen.push(now.page);
      if (now.page === target && now.path === path) return now;
    } catch {
      /* the note may be busy; keep waiting */
    }
    await sleep(pageTuning.poll);
  }
  diag(`waitForPage: wanted ${target}, saw ${seen.join(',') || 'nothing'}`);
  return null;
}

/**
 * Add a blank page after the current one and move to it. Only the insert changes the note; moving is
 * repeated safely. If the device never confirms the move, the page is remembered so that trying again
 * uses it instead of adding another.
 */
export async function addPageAfter(ctx: NoteContext): Promise<NoteContext> {
  await ensurePermission(PERM_WRITE, 'WretchedNotes adds a page to your note, so it needs file write access.');
  const target = ctx.page + 1;

  const pend = pendingPage;
  if (pend && Date.now() - pend.at > PENDING_TTL_MS) pendingPage = null;
  if (pendingPage && pendingPage.path === ctx.path) {
    if (ctx.page === pendingPage.page) {
      diag(`reusing the page added earlier (${ctx.page + 1})`);
      pendingPage = null;
      return ctx;
    }
    if (target === pendingPage.page) {
      diag(`page ${target + 1} was added earlier; moving to it without adding another`);
      return moveToPage(ctx.path, target);
    }
  }

  const candidates = await templateCandidates(ctx);
  diag(`page template candidates: ${candidates.join(', ') || '(none)'}`);
  if (!candidates.length) {
    throw new DeviceError('Could not find a page template to use. Add a page by hand, then insert again.');
  }
  let resp: any = null;
  const tried: string[] = [];
  for (const template of candidates) {
    tried.push(template);
    resp = (await PluginFileAPI.insertNotePage({notePath: ctx.path, page: target, template})) as any;
    if (resp?.success) break;
    // 802 = that template file does not exist, so no page was added and the next candidate is safe to try.
    // Any other failure is not retried.
    if (resp?.error?.code !== 802) break;
  }
  if (!resp?.success) {
    const e = apiFail('Could not add a page', resp);
    e.message += ` Templates tried: ${tried.join(', ')}.`;
    throw e;
  }
  pendingPage = {path: ctx.path, page: target, at: Date.now()};
  // Let the note app finish taking in the new page; a jump sent while it is still reloading can be dropped.
  await sleep(pageTuning.settle);
  return moveToPage(ctx.path, target);
}

async function moveToPage(path: string, target: number): Promise<NoteContext> {
  let lastError = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    let jumped: any = null;
    try {
      jumped = await PluginCommAPI.jumpToPage(target);
    } catch (e) {
      lastError = (e as Error).message;
    }
    diag(`jumpToPage(${target}) attempt ${attempt}: ${jumped?.success ? 'ok' : jumped?.error?.message ?? lastError ?? 'no answer'}`);
    const now = await waitForPage(path, target, pageTuning.wait);
    if (now) {
      pendingPage = null;
      return now;
    }
  }
  throw new DeviceError(
    `The new page was added (page ${target + 1}), but the device did not move to it. Turn to page ${target + 1} yourself, then press the button again. It will use that page and not add another.`,
  );
}

export async function pickGameFile(): Promise<string | null> {
  await ensurePermission(PERM_READ, 'WretchedNotes reads game files you choose.');
  const files = await RattaFileSelector.selectFile({
    selectType: 1,
    suffixList: ['json', 'JSON'],
    maxNum: 1,
    title: 'Choose a game file',
    rightButtonText: 'Choose',
  });
  // The native picker can end a one-time permission session, so re-check.
  if (files && files.length) await ensurePermission(PERM_READ, 'WretchedNotes reads game files you choose.');
  return files && files.length && files[0] ? files[0] : null;
}

export async function closeView(reason = 'unspecified'): Promise<boolean> {
  diag(`closePluginView requested by: ${reason}`);
  return PluginManager.closePluginView();
}

export async function showView(): Promise<boolean> {
  diag('showPluginView requested');
  return PluginManager.showPluginView();
}

export interface PenMotion {
  x: number;
  y: number;
  toolType: number;
  action: number;
  eventTime: number;
  pointerCount: number;
}

export function subscribePen(handler: (m: PenMotion) => void): () => void {
  const sub = PluginManager.registerMotionListener(1, {
    onMsg: (msg: any) => {
      handler({
        x: msg.x,
        y: msg.y,
        toolType: msg.toolType,
        action: msg.action,
        eventTime: msg.eventTime,
        pointerCount: msg.pointerCount ?? 1,
      });
    },
  } as any);
  return () => sub.remove();
}

export async function pluginDir(): Promise<string | null> {
  const p = await PluginManager.getPluginDirPath();
  return p ?? null;
}

/** Toolbar buttons. WretchedNotes opens the submenu; the action buttons unlock once a game is underway. */
export const BUTTONS = {
  hub: {id: 100, name: 'WretchedNotes'},
  draw: {id: 102, name: 'Draw cards'},
  pull: {id: 103, name: 'Pull block'},
  oracle: {id: 104, name: 'Oracle'},
} as const;
export type ButtonKey = keyof typeof BUTTONS;
export const BUTTON_ID = BUTTONS.hub.id;

export function buttonKeyFor(id: number): ButtonKey | null {
  for (const k of Object.keys(BUTTONS) as ButtonKey[]) if (BUTTONS[k].id === id) return k;
  return null;
}

let savedIcons: Record<ButtonKey, string> | null = null;
const registeredActions = new Set<Exclude<ButtonKey, 'hub'>>();

/**
 * Make the gameplay toolbar buttons available only while a game is underway.
 * Registers them on first use and enables/disables them with setButtonState.
 */
export async function syncActionButtons(
  active: boolean,
  panels?: {tower?: boolean; oracle?: boolean},
): Promise<void> {
  const states: Array<[Exclude<ButtonKey, 'hub'>, boolean]> = [
    ['draw', active],
    ['pull', active && (panels?.tower ?? true)],
    ['oracle', active && (panels?.oracle ?? true)],
  ];
  for (const [key, enabled] of states) {
    const btn = BUTTONS[key];
    if (enabled && !registeredActions.has(key) && savedIcons) {
      try {
        const ok = await PluginManager.registerButton(1, ['NOTE'], {
          id: btn.id,
          name: btn.name,
          icon: savedIcons[key],
          showType: 1,
        });
        diag(`registerButton ${key}: ${ok}`);
        if (ok) registeredActions.add(key);
      } catch (e) {
        diag(`registerButton ${key} failed: ${(e as Error).message}`);
      }
    }
    if (registeredActions.has(key)) {
      try {
        await PluginManager.setButtonState(btn.id, enabled);
      } catch (e) {
        diag(`setButtonState ${key}=${enabled} failed: ${(e as Error).message}`);
      }
    }
  }
}

/** Called once from index.js, after the root component is registered. */
export function initPlugin(opts: {icons: Record<ButtonKey, string>; onPress: (key: ButtonKey) => void}): void {
  savedIcons = opts.icons;
  void PluginManager.init();
  diag('initPlugin');
  try {
    PluginManager.registerPluginLifeListener({onMsg: (m: unknown) => diag(`plugin life: ${JSON.stringify(m)}`)} as any);
  } catch (e) {
    diag(`life listener failed: ${(e as Error).message}`);
  }
  // Only the main WretchedNotes icon is placed on the menu bar until a game starts or resumes.
  PluginManager.registerButton(1, ['NOTE'], {
    id: BUTTONS.hub.id,
    name: BUTTONS.hub.name,
    icon: opts.icons.hub,
    showType: 1,
  })
    .then(ok => diag(`registerButton hub: ${ok}`))
    .catch(e => diag(`registerButton hub failed: ${(e as Error).message}`));

  // The listener also receives the last button press that arrived before it was registered.
  PluginManager.registerButtonListener({
    onButtonPress: (e: {id: number; pressEvent?: number}) => {
      diag(`toolbar button id=${e.id} pressEvent=${e.pressEvent}`);
      const key = buttonKeyFor(e.id);
      if (key) opts.onPress(key);
    },
  } as any);
}
