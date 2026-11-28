// Estimates for placing typed text into a note page. Pure arithmetic: the real glyph metrics
// are only known on the device, so every number here is an estimate with explicit tolerance,
// and the plugin verifies the inserted element afterwards (see the spec, section 8).

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface TextLayoutOptions {
  fontSize: number; // pixels
  margin: number; // pixels, left/right/top/bottom page margin
  lineHeightRatio: number; // line height / font size
  charWidthRatio: number; // average glyph advance / font size (0.5-0.6 for proportional sans)
}

export const DEFAULT_LAYOUT: TextLayoutOptions = {
  fontSize: 36,
  margin: 80,
  lineHeightRatio: 1.35,
  charWidthRatio: 0.56,
};

export function charsPerLine(boxWidth: number, o: TextLayoutOptions): number {
  return Math.max(8, Math.floor(boxWidth / (o.fontSize * o.charWidthRatio)));
}

/** Greedy word-wrap. Words longer than the line are split. Blank lines are preserved. */
export function wrapLines(text: string, perLine: number): string[] {
  const out: string[] = [];
  for (const para of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (para.trim() === '') {
      out.push('');
      continue;
    }
    let line = '';
    for (let word of para.split(/\s+/).filter(Boolean)) {
      while (word.length > perLine) {
        if (line) {
          out.push(line);
          line = '';
        }
        out.push(word.slice(0, perLine));
        word = word.slice(perLine);
      }
      if (!line) line = word;
      else if (line.length + 1 + word.length <= perLine) line += ' ' + word;
      else {
        out.push(line);
        line = word;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

export function linesPerPage(pageHeight: number, o: TextLayoutOptions): number {
  return Math.max(1, Math.floor((pageHeight - 2 * o.margin) / (o.fontSize * o.lineHeightRatio)));
}

/** Split text into chunks that each fit on one page of the given size. */
export function paginateText(text: string, pageWidth: number, pageHeight: number, o: TextLayoutOptions): string[] {
  const perLine = charsPerLine(pageWidth - 2 * o.margin, o);
  const maxLines = linesPerPage(pageHeight, o);
  const lines = wrapLines(text, perLine);
  const pages: string[] = [];
  for (let i = 0; i < lines.length; i += maxLines) {
    pages.push(lines.slice(i, i + maxLines).join('\n').replace(/\n+$/g, ''));
  }
  return pages.length ? pages : [''];
}

export interface Placement {
  rect: Rect;
  lines: number;
  fits: boolean;
}

/**
 * A text box across the top of the page, as tall as the text needs (estimated).
 * `top` lets callers stack boxes below existing content.
 */
export function placeTextBox(
  text: string,
  pageWidth: number,
  pageHeight: number,
  o: TextLayoutOptions,
  top: number = o.margin,
): Placement {
  const width = pageWidth - 2 * o.margin;
  const perLine = charsPerLine(width, o);
  const lines = wrapLines(text, perLine).length;
  const height = Math.ceil(lines * o.fontSize * o.lineHeightRatio) + Math.ceil(o.fontSize * 0.5);
  const bottom = top + height;
  return {
    rect: {left: o.margin, top, right: o.margin + width, bottom},
    lines,
    fits: bottom <= pageHeight - o.margin,
  };
}
