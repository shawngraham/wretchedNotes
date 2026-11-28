// E-ink: black on white, heavy borders, no colour, no animation.
export const C = {
  bg: '#ffffff',
  fg: '#000000',
  dim: '#555555',
  rule: '#000000',
  faint: '#dddddd',
} as const;

export const F = {
  small: 18,
  body: 22,
  big: 26,
  title: 32,
} as const;

export const MIN_TAP = 64; // dp; generous for pen and finger
