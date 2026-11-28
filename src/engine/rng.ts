// Small seedable generator (mulberry32) whose whole state is one integer,
// so a session can be saved and resumed with identical future rolls.

export function seedFromString(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h | 0;
}

export class Rng {
  state: number;

  constructor(state: number) {
    this.state = state | 0;
  }

  /** Uniform float in [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Integer in [0, n). */
  int(n: number): number {
    if (!(n >= 1)) throw new RangeError('int(n) needs n >= 1');
    return Math.floor(this.next() * n);
  }

  /** One die with the given number of sides, 1..sides. */
  die(sides: number): number {
    return this.int(sides) + 1;
  }

  pick<T>(items: T[]): T {
    if (items.length === 0) throw new RangeError('pick() from empty list');
    return items[this.int(items.length)];
  }

  /** In-place Fisher-Yates. */
  shuffle<T>(items: T[]): T[] {
    for (let i = items.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      const tmp = items[i];
      items[i] = items[j];
      items[j] = tmp;
    }
    return items;
  }
}

export function parseDice(spec: string): { count: number; sides: number } | null {
  const m = /^\s*(\d*)\s*[dD]\s*(\d+)\s*$/.exec(spec);
  if (!m) return null;
  const count = m[1] === '' ? 1 : parseInt(m[1], 10);
  const sides = parseInt(m[2], 10);
  if (count < 1 || count > 100 || sides < 2 || sides > 1000) return null;
  return { count, sides };
}
