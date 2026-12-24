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

test('an order that arrives just before a rock counts as a save, once per rock', () => {
  const g = out('solo', 620, 300, 0);
  g.nextAct = 1e9;
  g.rocks = [rock(870, 300, 30)];
  S.send(g, 0, { type: 'head', ang: Math.PI / 2 });              // about a second on its way
  const seen = run(g, 2.2);
  const save = seen.find((e) => e.type === 'save');
  assert.ok(save && save.value >= 30, JSON.stringify(save));
  assert.equal(g.players[0].stats.saves, 1);
  assert.equal(g.players[0].score, save.value);
  const calm = out('solo', 400, 300, 0);
  calm.nextAct = 1e9;
  S.send(calm, 0, { type: 'head', ang: Math.PI / 2 });
  assert.ok(!run(calm, 1.5).some((e) => e.type === 'save'), 'no reward without danger');
});

test('lost cargo drifts on and the next probe can fetch it', () => {
  const g = out('solo', 700, 300, 0);
  g.nextAct = 1e9;
  g.players[0].cargo = [60, 25]; g.rocks = [rock(730, 300)];
  const crash = run(g, 1).find((e) => e.type === 'crash');
  assert.equal(crash.value, S.haulValue([60, 25]));
  assert.equal(g.wrecks.length, 1);
  g.rocks = [];
  run(g, 1);
  Object.assign(g.players[0], { state: 'fly', x: g.wrecks[0].x - 60, y: g.wrecks[0].y, ang: 0 });
  assert.ok(run(g, 1).some((e) => e.type === 'wreck'));
  assert.deepEqual(g.players[0].cargo, [60, 25]);
});

test('a crash in a duel costs all but the best disc', () => {
  const g = out('duel', 500, 300, 0);
  g.players[0].cargo = [60, 120, 25]; g.rocks = [rock(530, 300)];
  run(g, 0.2);
  assert.deepEqual(g.wrecks[0].cargo, [120]);
});

test('a crash says how late the order was', () => {
  const g = out('solo', 600, 300, 0);
  g.rocks = [rock(660, 300)];
  S.send(g, 0, { type: 'head', ang: 2 });
  const crash = run(g, 2).find((e) => e.type === 'crash');
  assert.ok(crash.eta > 0.3 && crash.eta < 0.95, String(crash.eta));
});

test('an eavesdropper obeys the order it takes, and can be sent into a rock', () => {
  const g = out('solo', 700, 300, 0);
  g.nextAct = 1e9;
  g.rocks = [rock(400, 480)];
  g.spies = [{ id: 7, x: 400, y: 300, ang: 0, life: 20, order: null, busy: 0 }];
  S.send(g, 0, { type: 'goto', x: 400, y: 480 });
  const seen = run(g, 2.2);
  assert.ok(seen.some((e) => e.type === 'tapped') && !seen.some((e) => e.type === 'obey'));
  assert.ok(seen.some((e) => e.type === 'spyDown'));
  assert.equal(g.spies.length, 0);
  assert.equal(g.players[0].score, S.SPY_POINTS);
});

test('a solar storm halves the signal and doubles the discs', () => {
  const g = out('solo', 630, 300, 0), p = g.players[0];
  const before = S.link(g, p).delay, value = S.gemValue(g, p, p);
  g.storm = 5;
  assert.equal(S.link(g, p).delay, before * 2);
  assert.equal(S.gemValue(g, p, p), value * 2);
});

test('nothing comes in unannounced: every rock shows itself for three seconds first', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const g = S.createGame({ mode: seed % 3 ? 'solo' : 'duel', seed });
    const since = new Map();
    g.started = true;
    for (let n = 0; n < 85 / S.STEP && !g.over; n++) {
      g.players.forEach((p) => { p.battery = 40; });
      S.step(g);
      for (const r of g.rocks) {
        if (!since.has(r.id)) since.set(r.id, r.entered ? -9 : g.t);
        if (r.entered && since.get(r.id) > 0) { assert.ok(g.t - since.get(r.id) >= 2, `seed ${seed}: ${g.t - since.get(r.id)}`); since.set(r.id, -9); }
      }
    }
  }
});

test('echo repeats a lost order, but never overrules a newer one', () => {
  const g = S.createGame({ seed: 1, gear: 'echo' });
  g.rocks = [rock(300, 300)]; g.gems = []; g.relays = []; g.rockTimer = 1e9; g.nextAct = 1e9; g.started = true;
  Object.assign(g.players[0], { state: 'fly', x: 500, y: 300, ang: 0 });
  S.send(g, 0, { type: 'head', ang: Math.PI / 2 });
  run(g, 0.42);
  assert.equal(g.players[0].stats.lost, 1);
  g.rocks = [];
  assert.equal(run(g, 1.5).filter((e) => e.type === 'obey').length, 1);
  assert.ok(Math.abs(g.players[0].ang - Math.PI / 2) < 1e-9);
});

test('a high score earns an extra probe', () => {
  const g = out('solo', 160, 300, Math.PI);
  g.players[0].cargo = [1100];
  run(g, 1);
  assert.equal(g.players[0].lives, S.LIVES + 1);
});

test('turning back at the rim counts as a save too, but not over and over', () => {
  const g = out('solo', 860, 300, 0);
  g.nextAct = 1e9;
  S.send(g, 0, { type: 'head', ang: Math.PI });
  Object.assign(g.players[0], { x: 760 });
  const seen = run(g, 3);
  assert.equal(seen.filter((e) => e.type === 'save').length, 1);
  assert.ok(g.players[0].rim.next > g.t);
});

test('coming home lands the probe, unless the next order is already under way', () => {
  const g = out('solo', 200, 300, Math.PI), p = g.players[0];
  g.nextAct = 1e9;
  p.cargo = [60];
  assert.ok(run(g, 2).some((e) => e.type === 'landed'));
  assert.equal(p.state, 'docked');
  assert.ok(S.dist(p, p.dish) < 5 && p.score === 60 && p.lives === S.LIVES);
  S.send(g, 0, { type: 'head', ang: 0 });
  assert.equal(p.state, 'fly');
  run(g, 1);
  assert.equal(p.state, 'fly', 'launching does not land it again');
});

// ---------- the journey ----------
const toChoice = (g) => {
  g.players[0].score = S.quota(g.region) - 10;
  Object.assign(g.players[0], { state: 'fly', x: 180, y: g.players[0].dish.y, ang: Math.PI, away: true, cargo: [60] });
  g.rocks = []; g.spies = [];
  const seen = run(g, 4, (s) => s.some((e) => e.type === 'choice'));
  assert.ok(g.choice, 'a choice is offered');
  return seen;
};

test('enough points move the antenna on, with a choice, a full battery and one more probe', () => {
  const g = out();
  toChoice(g);
  assert.equal(g.choice.length, 2);
  assert.notEqual(g.choice[0], g.choice[1]);
  assert.equal(S.send(g, 0, { type: 'head', ang: 0 }), false, 'no orders while choosing');
  const [part] = g.choice, score = g.players[0].score;
  S.choose(g, 0);
  const p = g.players[0];
  assert.deepEqual([g.region, p.score, p.lives, p.battery, p.state], [2, score, S.LIVES + 1, S.BATTERY, 'docked']);
  assert.ok(p.parts.includes(part));
  assert.deepEqual(g.rules, ['geysers']);
});

test('an order given in the last moment before moving on does not block the next region', () => {
  const g = out();
  Object.assign(g.players[0], { cooldown: 0.1 });
  toChoice(g); g.players[0].cooldown = 0.1;
  S.choose(g, 1);
  assert.ok(S.send(g, 0, { type: 'head', ang: 0 }));
  run(g, 0.5);
  assert.equal(g.players[0].state, 'fly');
});

test('after all parts are fitted there is still a spare probe to take', () => {
  const g = out();
  g.players[0].parts = [...S.PARTS];
  toChoice(g);
  assert.deepEqual(g.choice, ['spare']);
  S.choose(g, 0);
  assert.equal(g.players[0].lives, S.LIVES + 2);
});

test('a geyser announces itself, then stops probes and orders, then rests', () => {
  const g = out('solo', 400, 300);
  g.geysers = [{ x: 500, y: 300, at: 0 }];
  const at = (t) => { g.since = t; return S.geyserState(g, g.geysers[0]); };
  assert.deepEqual([at(0), at(3.5), at(5), at(6.1)], [0, 1, 2, 0]);
  g.since = 4.65;
  const seen = run(g, 1.2);
  assert.equal(seen.find((e) => e.type === 'crash')?.cause, 'geyser');
});

test('dust slows an order down by as much as the display says', () => {
  const g = out('solo', 700, 300, 0);
  g.players[0].hold = 9;
  g.dust = [{ x: 400, y: 300, r: 90 }];
  const said = S.link(g, g.players[0]).delay;
  S.send(g, 0, { type: 'head', ang: 1 });
  const got = run(g, 5, (s) => s.some((e) => e.type === 'obey')).find((e) => e.type === 'obey').delay;
  assert.ok(said > (700 - g.players[0].dish.x) / S.SIGNAL_SPEED + 0.3);
  assert.ok(Math.abs(said - got) < 0.05, `${said} v ${got}`);
});

test('an order home finds the antenna even when it has rolled on', () => {
  const g = out('solo', 700, 300, 0);
  g.rules = ['rover']; g.nextAct = 1e9;
  S.send(g, 0, { type: 'goto', x: g.players[0].dish.x, y: g.players[0].dish.y });
  const seen = run(g, 9, (s) => s.some((e) => e.type === 'landed'));
  assert.ok(seen.some((e) => e.type === 'landed'));
  assert.ok(Math.abs(g.players[0].dish.y - 300) > 40);
});

test('parts do what they say', () => {
  const drill = out('solo', 570, 300, 1); drill.players[0].parts = ['drill']; drill.rocks = [rock(350, 300)];
  drill.players[0].hold = 9; S.send(drill, 0, { type: 'head', ang: 0 });
  assert.ok(run(drill, 1).some((e) => e.type === 'shatter')); assert.equal(drill.rocks.length, 0);

  const bumper = out('solo', 570, 300); Object.assign(bumper.players[0], { parts: ['bumper'], bumper: true }); bumper.rocks = [rock(680, 300)];
  const seen = run(bumper, 1.2);
  assert.ok(seen.some((e) => e.type === 'bump') && !seen.some((e) => e.type === 'crash'));

  const anchor = out('solo', 300, 300); Object.assign(anchor.players[0], { parts: ['anchor'] });
  S.send(anchor, 0, { type: 'goto', x: 420, y: 300 }); run(anchor, 1.5);
  assert.ok(Math.abs(anchor.players[0].x - 420) < 20, String(anchor.players[0].x));

  const magnet = out('solo', 300, 300); Object.assign(magnet.players[0], { parts: ['magnet'] }); magnet.gems = [{ id: 5, x: 400, y: 350, slot: 1 }];
  run(magnet, 1); assert.equal(magnet.players[0].cargo.length, 1);
});
