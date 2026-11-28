// Tiny event hub: index.js reports every toolbar-button press here. The press that opens the plugin view
// usually arrives BEFORE the UI has mounted, so the latest press is held until a listener takes it.
import type {ButtonKey} from '../note/sdk.ts';

export interface Press {
  key: ButtonKey;
  seq: number;
}

const listeners = new Set<(p: Press) => void>();
let seq = 0;
let held: {press: Press; at: number} | null = null;
const HOLD_MS = 15000;

/** Subscribe. A press that arrived earlier and is still fresh is delivered at once, once. */
export function onPress(fn: (p: Press) => void): () => void {
  listeners.add(fn);
  if (held && Date.now() - held.at < HOLD_MS) {
    const p = held.press;
    held = null;
    fn(p);
  }
  return () => {
    listeners.delete(fn);
  };
}

export function emitPress(key: ButtonKey): void {
  const press = {key, seq: ++seq};
  if (listeners.size === 0) {
    held = {press, at: Date.now()};
    return;
  }
  held = null;
  for (const fn of listeners) fn(press);
}
