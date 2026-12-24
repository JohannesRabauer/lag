import test from 'node:test';
import assert from 'node:assert/strict';
import { play } from './bots.js';

const N = 14;
const wins = (a, b) => {
  let w = 0, steals = 0;
  for (let i = 0; i < N; i++) {
    // Swap ends every other match.
    const g = play({ mode: 'duel', seed: i + 1, bots: i % 2 ? [b, a] : [a, b] });
    if (g.result.winner === i % 2) w++;
    steals += g.players[0].stats.stolen + g.players[1].stats.stolen;
  }
  return { w, steals: steals / N };
};

test('the better pilot wins most duels, and stealing really happens', () => {
  const r = wins('expert', 'beginner');
  assert.ok(r.w >= N * 0.7, `expert won ${r.w} of ${N}`);
  assert.ok(r.steals > 1, `steals per match: ${r.steals}`);
});
