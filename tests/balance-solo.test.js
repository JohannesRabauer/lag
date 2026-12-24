import test from 'node:test';
import assert from 'node:assert/strict';
import { play, median } from './bots.js';

const runs = (bot, n = 16) => Array.from({ length: n }, (_, i) => play({ seed: i + 1, bots: [bot], limit: 300 }));
const score = (r) => median(r.map((g) => g.players[0].score));
const mean = (r) => r.reduce((a, g) => a + g.players[0].score, 0) / r.length;

test('a beginner lasts 30 to 90 seconds, better pilots score clearly more, hugging the dish does not pay', () => {
  const beginner = runs('beginner'), casual = runs('casual'), expert = runs('expert'), hugger = runs('hugger');
  const life = median(beginner.map((g) => g.t));
  assert.ok(life >= 30 && life <= 90, `beginner lasts ${life}`);
  assert.ok(mean(casual) > mean(beginner) * 1.4, `casual ${mean(casual)}, beginner ${mean(beginner)}`);
  assert.ok(mean(expert) > mean(casual) * 1.4, `expert ${mean(expert)}, casual ${mean(casual)}`);
  assert.ok(score(hugger) < score(expert) / 3, `hugger ${score(hugger)}, expert ${score(expert)}`);
  for (const g of [...beginner, ...casual, ...expert, ...hugger]) assert.ok(g.over, 'every run ends');
});
