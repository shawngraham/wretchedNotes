// The Supernote pen (EMR) may not reach React Native Pressables inside a plugin view, so taps are
// also derived from the native motion stream and matched against measured control bounds.
// Touch and pen events for the same tap are de-duplicated by timestamp (or wall clock).
import {PixelRatio} from 'react-native';
import type {PenMotion} from '../note/sdk.ts';

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Target {
  layer: number;
  measure: () => Promise<Bounds | null>;
  bounds: Bounds | null;
  disabled: () => boolean;
  press: () => void;
}

const inside = (b: Bounds, x: number, y: number) =>
  b.width > 0 && b.height > 0 && x >= b.x && y >= b.y && x <= b.x + b.width && y <= b.y + b.height;

export class InputRouter {
  private targets = new Map<string, Target>();
  private down: {id: string | null; x: number; y: number; moved: boolean} | null = null;
  private echo: {id: string; origin: 'touch' | 'pen'; stamp: number; wall: number} | null = null;
  private active = true;

  register(id: string, t: Omit<Target, 'bounds'>): () => void {
    this.targets.set(id, {...t, bounds: null});
    void this.remeasure(id);
    return () => {
      this.targets.delete(id);
    };
  }

  /** Pause or resume pen/touch routing (paused while a host dialog is showing). */
  setActive(a: boolean): void {
    this.active = a;
    if (!a) this.down = null;
  }

  async remeasure(id?: string): Promise<void> {
    const list = id ? [[id, this.targets.get(id)] as const] : Array.from(this.targets.entries());
    await Promise.all(
      list.map(async ([key, t]) => {
        if (!t) return;
        const b = await t.measure();
        const cur = this.targets.get(key);
        if (cur) cur.bounds = b;
      }),
    );
  }

  /** Highest layer among mounted controls: while a sheet is open only its buttons respond. */
  private topLayer(): number {
    let top = 0;
    for (const t of this.targets.values()) if (t.layer > top) top = t.layer;
    return top;
  }

  private fire(id: string, origin: 'touch' | 'pen', stamp: number): void {
    const t = this.targets.get(id);
    if (!this.active || !t || t.disabled() || t.layer < this.topLayer()) return;
    const e = this.echo;
    const now = Date.now();
    if (e && e.id === id && e.origin !== origin) {
      const near = stamp > 0 && e.stamp > 0 ? Math.abs(stamp - e.stamp) < 32 : now - e.wall < 160;
      if (near) return;
    }
    this.echo = {id, origin, stamp, wall: now};
    t.press();
  }

  /** Called by the control's own onPress (finger or any pen event RN does deliver). */
  touch(id: string, stamp = 0): void {
    this.fire(id, 'touch', stamp);
  }

  motion(m: PenMotion): void {
    if (!this.active || m.toolType !== 2) return;
    const d = PixelRatio.get();
    const x = m.x / d;
    const y = m.y / d;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (m.action === 3 || m.pointerCount > 1) {
      this.down = null;
      return;
    }
    if (m.action === 0) {
      void this.remeasure(); // layout may have scrolled since the last measure
      this.down = {id: null, x, y, moved: false};
      // Resolve the target on the first move/up, after the fresh measure has landed.
    } else if (m.action === 2 && this.down) {
      if (Math.hypot(x - this.down.x, y - this.down.y) > 12) this.down.moved = true;
    } else if (m.action === 1 && this.down) {
      const g = this.down;
      this.down = null;
      if (g.moved) return;
      let hit: string | null = null;
      const top = this.topLayer();
      for (const [id, t] of this.targets) {
        if (t.layer === top && t.bounds && inside(t.bounds, g.x, g.y) && inside(t.bounds, x, y)) hit = id;
      }
      if (hit) this.fire(hit, 'pen', m.eventTime);
    }
  }
}

export const inputRouter = new InputRouter();
