// node tests/balance.js [solo|duel] [runs] [control schemes]: how long bots live, what they
// score, and what ends their runs. Without arguments the parts run side by side.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { play, median, SKILLS } from './bots.js';

if (/^[0-9]+$/.test(process.argv[2])) process.argv.splice(2, 0, '');
const [part, runsArg, controls = 'goto'] = process.argv.slice(2);
const N = Number(runsArg || 40);
if (!part) {
  const me = fileURLToPath(import.meta.url);
  for (const a of [['solo', N, 'goto'], ['solo', N, 'head8'], ['duel', N]]) spawn(process.execPath, [me, ...a], { stdio: 'inherit' });
}
if (part === 'solo') for (const control of controls.split(',')) {
  for (const b of Object.keys(SKILLS)) {
    const runs = Array.from({ length: N }, (_, i) => play({ seed: i + 1, bots: [b], control }));
    const t = runs.map((g) => g.t), s = runs.map((g) => g.players[0].score);
    const ends = {}, lost = median(runs.map((g) => g.players[0].stats.lost / g.players[0].stats.sent * 100));
    for (const g of runs) { const k = g.result?.cause ?? 'alive'; ends[k] = (ends[k] || 0) + 1; }
    console.log(control.padEnd(6), b.padEnd(9), `time ${median(t).toFixed(0)}s (${Math.min(...t).toFixed(0)}-${Math.max(...t).toFixed(0)})`.padEnd(20),
      `score ${median(s)} (${Math.min(...s)}-${Math.max(...s)})`.padEnd(26), `lost ${lost.toFixed(0)}%`, JSON.stringify(ends));
  }
}
if (part === 'duel') for (const pair of [['casual', 'casual'], ['expert', 'casual'], ['casual', 'beginner'], ['expert', 'beginner']]) {
  const runs = Array.from({ length: N }, (_, i) => play({ mode: 'duel', seed: i + 1, bots: pair, control: 'goto' }));
  const w = [0, 0, 0];
  for (const g of runs) w[g.result.winner + 1]++;
  console.log('duel', pair.join(' v '), 'draw/1/2', w.join('/'), 'scores', median(runs.map((g) => g.players[0].score)), median(runs.map((g) => g.players[1].score)),
    'steals', runs.reduce((a, g) => a + g.players[0].stats.stolen + g.players[1].stats.stolen, 0) / N);
}
