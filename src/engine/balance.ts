// Exact (not simulated) tower arithmetic, used to warn authors when a game's deck demands more
// tower pulls than the tower can plausibly survive.
import type {GameDefinition} from './types.ts';
import {bandFor} from './tower.ts';

function removalPmf(n: number, p: number): number[] {
  const pmf = new Array<number>(n + 1).fill(0);
  const q = 1 - p;
  pmf[0] = Math.pow(q, n);
  for (let j = 0; j < n; j++) pmf[j + 1] = (pmf[j] * (n - j) * p) / ((j + 1) * q);
  return pmf;
}

/** survival[k] = probability the tower still stands after k pulls (survival[0] = 1). */
export function towerSurvival(game: GameDefinition, maxPulls: number): number[] {
  const start = game.tower.startingPool;
  let dist = new Array<number>(start + 1).fill(0);
  dist[start] = 1;
  const out = [1];
  for (let k = 1; k <= maxPulls; k++) {
    const next = new Array<number>(start + 1).fill(0);
    next[0] = dist[0]; // an empty pool stays empty
    for (let pool = 1; pool <= start; pool++) {
      const mass = dist[pool];
      if (mass === 0) continue;
      const p = bandFor(game, pool).failOn / 6;
      const pmf = removalPmf(pool, p);
      for (let j = 0; j <= pool; j++) next[pool - j] += mass * pmf[j];
    }
    dist = next;
    let alive = 0;
    for (let pool = 1; pool <= start; pool++) alive += dist[pool];
    out.push(Math.min(1, Math.max(0, alive))); // clamp rounding drift
  }
  return out;
}

export interface BalanceReport {
  totalPulls: number; // pulls demanded by every card in the deck
  medianLife: number; // smallest k with P(tower gone after k pulls) >= 50%
  surviveAll: number; // P(tower stands after totalPulls)
}

export function balanceReport(game: GameDefinition): BalanceReport | null {
  if (!game.panels.tower) return null;
  let total = 0;
  for (const id of game.cardOrder) total += game.cards[id].blocks;
  const cap = Math.max(total, 40);
  const surv = towerSurvival(game, Math.min(cap, 400));
  let median = surv.length;
  for (let k = 0; k < surv.length; k++) {
    if (surv[k] < 0.5) {
      median = k;
      break;
    }
  }
  return {totalPulls: total, medianLife: median, surviveAll: surv[Math.min(total, surv.length - 1)]};
}

export function balanceWarning(game: GameDefinition): string | null {
  const r = balanceReport(game);
  if (!r || r.totalPulls === 0) return null;
  if (r.surviveAll >= 0.05) return null;
  const pct = r.surviveAll < 0.001 ? 'under 0.1%' : `about ${(r.surviveAll * 100).toFixed(1)}%`;
  return (
    `Balance: the deck asks for ${r.totalPulls} tower pulls in total, but the tower typically falls after ` +
    `${r.medianLife} pulls. The chance it survives the whole deck is ${pct}, so the win ending is practically unreachable. That is the nature of a Wretched & Alone style game. The question is: how will you meet your fate? But you can ` +
    `Reduce card "blocks" or raise tower.startingPool if you make your own game.`
  );
}
