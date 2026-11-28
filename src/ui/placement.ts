// Puts prompt text into the open note. Pure layout lives in engine/layout.ts; device calls in note/sdk.ts.
import {DEFAULT_LAYOUT, paginateText, placeTextBox} from '../engine/layout.ts';
import type {TextLayoutOptions} from '../engine/layout.ts';
import {addPageAfter, closeView, insertTextBox, pageSize, readContext, showView} from '../note/sdk.ts';
import type {PageSize} from '../note/sdk.ts';

export function layoutFor(size: PageSize): TextLayoutOptions {
  const k = size.width / 1404; // sizes in DEFAULT_LAYOUT are tuned for the Nomad
  return {...DEFAULT_LAYOUT, fontSize: Math.round(DEFAULT_LAYOUT.fontSize * k), margin: Math.round(DEFAULT_LAYOUT.margin * k)};
}

/** Every prompt goes on a NEW page inserted straight after the page being shown, never over existing ink. */
async function writeChain(text: string): Promise<void> {
  let ctx = await readContext();
  const size = await pageSize();
  const layout = layoutFor(size);
  const chunks = paginateText(text, size.width, size.height, layout);
  for (let i = 0; i < chunks.length; i++) {
    ctx = await addPageAfter(ctx);
    const placement = placeTextBox(chunks[i], size.width, size.height, layout);
    await insertTextBox({text: chunks[i], rect: placement.rect, fontSize: layout.fontSize}, ctx);
  }
}

/**
 * Writes the text and returns the plugin view to the note. The insertion and the view close run
 * together (the host needs the note visible); on failure the view is shown again with the error.
 * Resolves to null on success, or an error message. Never retries.
 */
export async function writeAndReturn(text: string): Promise<string | null> {
  if (!text.trim()) return 'There is nothing to write.';
  try {
    await Promise.all([writeChain(text), closeView('after writing text to the note')]);
    return null;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    try {
      await showView();
    } catch {
      /* the message is still returned and shown if the view comes back */
    }
    return message;
  }
}
