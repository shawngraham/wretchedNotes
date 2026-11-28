// The "Jenga tower": a pool of d6. A pull rolls every die still in the pool and removes
// those showing failOn or lower, where failOn depends on how full the pool is.
import type {GameDefinition, TowerBand} from './types.ts';
import type {Rng} from './rng.ts';

export function bandFor(game: GameDefinition, pool: number): TowerBand {
  const t = game.tower.thresholds; // sorted ascending by maxPool, non-empty
  for (const b of t) {
    if (pool <= b.maxPool) return b;
  }
  return t[t.length - 1];
}

export interface PullResult {
  before: number;
  after: number;
  removed: number;
  failOn: number;
  band: string; // band the pull was made in
  bandAfter: string;
  faces: number[]; // faces[0] = number of dice that showed 1, ... faces[5] = showed 6
  message: string;
}

export function pullBlock(game: GameDefinition, pool: number, rng: Rng): PullResult {
  const before = Math.max(0, pool);
  const band = bandFor(game, before);
  const faces = [0, 0, 0, 0, 0, 0];
  let removed = 0;
  for (let i = 0; i < before; i++) {
    const d = rng.die(6);
    faces[d - 1]++;
    if (d <= band.failOn) removed++;
  }
  const after = before - removed;
  const bandAfter = bandFor(game, after);
  let message = '';
  if (after <= 0) {
    message = game.tower.collapseText;
  } else {
    const list = game.tower.messages[bandAfter.band];
    if (list && list.length) message = rng.pick(list);
  }
  return {before, after, removed, failOn: band.failOn, band: band.band, bandAfter: bandAfter.band, faces, message};
}
