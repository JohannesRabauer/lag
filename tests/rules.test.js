import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../public/js/sim.js';

// An empty sky with the probe already out at (x, y).
function out(mode = 'solo', x = 570, y = 300, ang = 0) {
  const g = S.createGame({ mode, seed: 1 });
  g.rocks = []; g.gems = []; g.relays = []; g.rockTimer = 1e9; g.started = true;
  Object.assign(g.players[0], { state: 'fly', x, y, ang });
  return g;
}
const run = (g, seconds, until = () => false) => {
  const seen = [];
  for (let n = 0; n < seconds / S.STEP && !g.over; n++) { S.step(g); seen.push(...g.events.splice(0)); if (until(seen)) break; }
  return seen;
};
const rock = (x, y, r = 30) => ({ id: 99, x, y, r, vx: 0, vy: 0, rot: 0, spin: 0, shape: 1 });

test('the clock and the battery wait for the first order, which acts at once', () => {
  const g = S.createGame({ seed: 4 });
  run(g, 5);
  assert.equal(g.t, 0);
  assert.equal(g.players[0].battery, S.BATTERY);
  S.send(g, 0, { type: 'head', ang: 0.5 });
  assert.equal(g.players[0].state, 'fly');
  assert.equal(g.players[0].ang, 0.5);
});

test('an order takes effect only on arrival, and the delay is the distance', () => {
  const delays = [170, 350, 650].map((x) => {
    const g = out('solo', x);
    S.send(g, 0, { type: 'head', ang: Math.PI / 2 });
    const before = g.players[0].ang;
    S.step(g);
    assert.equal(g.players[0].ang, before);
    const e = run(g, 4, (s) => s.some((q) => q.type === 'obey')).find((q) => q.type === 'obey');
    assert.ok(Math.abs(e.delay - (S.dist(g.players[0], g.players[0].dish) - 11) / S.SIGNAL_SPEED) < 0.03);
    return e.delay;
  });
  assert.ok(delays[0] < 0.25 && delays[0] < delays[1] && delays[1] < delays[2] && delays[2] > 1);
});

test('a rock swallows the order and the probe keeps its course', () => {
  const g = out();
  g.rocks = [rock(300, 300)];
  assert.equal(S.link(g, g.players[0]).clear, false);
  S.send(g, 0, { type: 'head', ang: 2 });
  const seen = run(g, 1.5);
  assert.ok(seen.some((e) => e.type === 'swallowed'));
  assert.ok(!seen.some((e) => e.type === 'obey'));
  assert.equal(g.players[0].ang, 0);
  assert.equal(g.players[0].stats.lost, 1);
});

test('a relay carries the order around the rock, and is quicker', () => {
  const g = out();
  g.rocks = [rock(300, 300)];
  const relay = { id: 5, x: 350, y: 120, owner: 0, life: 20 };
  g.relays = [relay]; g.players[0].relay = relay;
  const l = S.link(g, g.players[0]);
  assert.equal(l.relay, relay);
  assert.ok(l.clear);
  S.send(g, 0, { type: 'head', ang: 1 });
  assert.ok(run(g, 1.5).some((e) => e.type === 'obey'));
  g.rocks = [];
  const far = out('solo', 900); far.players[0].relay = { x: 480, y: 300, life: 20 };
  assert.ok(S.link(far, far.players[0]).delay < S.dist(far.players[0], far.players[0].dish) / S.SIGNAL_SPEED);
});

test('an old order never overrules a newer one that arrived first', () => {
  const g = out('solo', 800, 300, Math.PI);
  S.send(g, 0, { type: 'head', ang: 1 });
  run(g, 0.2);
  const relay = { id: 5, x: 300, y: 300, owner: 0, life: 20 };
  g.relays = [relay]; g.players[0].relay = relay;
  S.send(g, 0, { type: 'head', ang: -2 });
  run(g, 1.6);
  assert.equal(g.pulses.length, 0);
  assert.ok(Math.abs(g.players[0].ang + 2) < 1e-6);
});

test('a rival in the line steals the order, obeys it and scores', () => {
  const g = out('duel', 700);
  Object.assign(g.players[1], { state: 'fly', x: 400, y: 374, ang: -Math.PI / 2 });
  S.send(g, 0, { type: 'head', ang: 0.7 });
  const seen = run(g, 1);
  assert.ok(seen.some((e) => e.type === 'stolen' && e.player === 0 && e.thief === 1));
  assert.ok(Math.abs(g.players[1].ang - 0.7) < 1e-6);
  assert.equal(g.players[0].ang, 0);
  assert.equal(g.players[1].score, S.STEAL_POINTS);
});

test('further out is worth more, and bigger hauls earn a bonus', () => {
  const p = S.createGame({ seed: 1 }).players[0];
  assert.deepEqual([200, 450, 750, 960].map((x) => S.valueFor(p, { x, y: 300 })), S.ZONE_VALUES);
  assert.equal(S.haulValue([10]), 10);
  assert.ok(S.haulValue([25, 25]) > 50);
  assert.equal(S.haulValue([]), 0);
});

test('cargo only counts at home, and charges the battery', () => {
  const g = out('solo', 200, 300, Math.PI);
  const p = g.players[0];
  p.cargo = [60, 60]; p.battery = 10;
  run(g, 0.3);
  assert.equal(p.score, 0);
  run(g, 1);
  assert.equal(p.score, 144);
  assert.ok(p.battery > 30);
});

test('rock, edge and empty battery each say what happened', () => {
  let g = out('solo', 500); g.rocks = [rock(600, 300)];
  assert.equal(run(g, 2).find((e) => e.type === 'crash').cause, 'rock');
  g = out('solo', 900); S.send(g, 0, { type: 'head', ang: 3 });
  const e = run(g, 2).find((q) => q.type === 'crash');
  assert.equal(e.cause, 'edge'); assert.equal(e.pending, 1);
  g = out('solo', 300); g.players[0].battery = 0.1;
  run(g, 1);
  assert.equal(g.result.cause, 'battery');
});

test('three lost probes end a solo run, a duel ends on time', () => {
  const g = out('solo', 940);
  for (let i = 0; i < 3; i++) { run(g, 14, () => g.players[0].state === 'docked'); S.send(g, 0, { type: 'head', ang: Math.PI }); }
  assert.ok(g.over); assert.equal(g.players[0].lives, 0); assert.equal(g.result.cause, 'edge');
  const d = S.createGame({ mode: 'duel', seed: 2 });
  S.send(d, 0, { type: 'head', ang: 0 });
  run(d, S.DUEL_TIME + 1);
  assert.ok(d.over); assert.equal(d.result.winner, -1);
});

test('same seed and same orders give the same game', () => {
  const go = () => {
    const g = S.createGame({ seed: 77 });
    for (let n = 0; n < 40 / S.STEP; n++) { if (n % 90 === 0) S.send(g, 0, { type: 'goto', x: 200 + (n % 700), y: 300 }); S.step(g); }
    return JSON.stringify([g.t, g.players, g.rocks, g.gems]);
  };
  assert.equal(go(), go());
});

test('a duel starts perfectly fair: the field is its own mirror image', () => {
  for (let seed = 1; seed < 30; seed++) {
    const g = S.createGame({ mode: 'duel', seed });
    for (const list of [g.rocks, g.gems]) for (const o of list) {
      assert.ok(list.some((q) => Math.abs(q.x - (S.W - o.x)) < 1e-6 && Math.abs(q.y - (S.H - o.y)) < 1e-6));
    }
  }
});

test('dishes stay clear of rocks', () => {
  for (const mode of ['solo', 'duel']) for (let seed = 1; seed < 12; seed++) {
    const g = S.createGame({ mode, seed });
    g.started = true;
    for (let n = 0; n < 60 / S.STEP; n++) {
      g.players.forEach((p) => { p.battery = 40; });
      S.step(g);
      for (const r of g.rocks) for (const p of g.players) assert.ok(S.dist(r, p.dish) > r.r + 60);
    }
  }
});

test('rough directions snap to a disc or home nearby, and only then', () => {
  const g = out('solo', 500);
  assert.deepEqual(S.steer(g, 0, 0), { type: 'head', ang: 0 });
  g.gems = [{ x: 700, y: 340 }];
  assert.deepEqual(S.steer(g, 0, 0), { type: 'goto', x: 700, y: 340 });
  assert.equal(S.steer(g, 0, Math.PI / 2).type, 'head');
  assert.equal(S.steer(g, 0, Math.PI).type, 'head');
  g.players[0].cargo = [25];
  assert.equal(S.steer(g, 0, Math.PI).type, 'goto');
});
