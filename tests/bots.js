// Bots of different skill. They only use what a player can see.
import { createGame, choose, solids, step, send, link, dist, wrap, steer, probeSpeed, batteryDrain, valueFor, gemValue, eta, segDist, rng, haulValue, STEP, W, H, EDGE, HOME_R, DUEL_TIME } from '../public/js/sim.js';

export const SKILLS = {
  // knowsLag: aims from where the probe will be. margin: how far it stays off rocks and edges.
  beginner: { every: 0.75, noise: 0.22, knowsLag: 0, look: 1.0, margin: 6, haul: 2, maxZone: 2, skip: 0.25 },
  casual: { every: 0.45, noise: 0.12, knowsLag: 0.6, look: 1.5, margin: 12, haul: 3, maxZone: 2, skip: 0.1 },
  expert: { every: 0.2, noise: 0.02, knowsLag: 1, look: 2.2, margin: 9, haul: 4, maxZone: 3, skip: 0, plans: true },
  // Like an expert, but also reads the radio shadows before flying anywhere.
  ace: { every: 0.15, noise: 0, knowsLag: 1, look: 2.8, margin: 14, haul: 5, maxZone: 3, skip: 0, plans: true, shadows: true },
  // Dull: never leaves the first ring, banks every single sample.
  hugger: { every: 0.2, noise: 0.02, knowsLag: 1, look: 2.2, margin: 9, haul: 1, maxZone: 0, skip: 0, plans: true },
};

// Everything solid at a moment to come, remembered while one decision is made.
let ahead = new Map();
const later = (g, t) => {
  const k = Math.round(t / 0.08);
  if (!ahead.has(k)) ahead.set(k, solids(g, k * 0.08));
  return ahead.get(k);
};

// How risky is flying on `ang` from (x,y), starting `delay` seconds from now?
function danger(g, x, y, ang, delay, v, s) {
  let bad = 0;
  for (let t = 0; t <= s.look; t += 0.12) {
    const px = x + Math.cos(ang) * v * t, py = y + Math.sin(ang) * v * t;
    const w = 1 + (s.look - t) * 2;
    if (px < EDGE + s.margin || py < EDGE + s.margin || px > W - EDGE - s.margin || py > H - EDGE - s.margin) return bad + w * 8;
    for (const r of later(g, t + delay * s.knowsLag)) if (Math.hypot(r.x - px, r.y - py) < r.r + 11 + s.margin) return bad + w * 8;
  }
  return bad;
}

// Fly the probe forward in the head: orders under way land first, then `cmd` after `delay`.
function foresee(g, p, orders, target, v, s, home, end) {
  let { x, y, ang: a, goal, want } = p;
  const queue = [...orders];
  const dt = 0.08, taken = new Set();
  let gain = 0, near = Infinity, banked = false;
  for (let t = 0; t < end; t += dt) {
    while (queue.length && queue[0].at <= t) {
      const c = queue.shift().cmd;
      goal = c.type === 'goto' ? c : null;
      want = c.type === 'head' ? c.ang : c.type === 'turn' ? a + c.by : null;
    }
    if (goal) want = Math.atan2(goal.y - y, goal.x - x);
    if (want !== null) {
      const d = wrap(want - a);
      if (Math.abs(d) < p.gear.turn * dt) { a = want; want = goal = null; } else a += Math.sign(d) * p.gear.turn * dt;
    }
    x += Math.cos(a) * v * dt; y += Math.sin(a) * v * dt;
    const m = s.margin;
    let hit = x < EDGE + m || y < EDGE + m || x > W - EDGE - m || y > H - EDGE - m;
    for (const r of later(g, t)) if (Math.hypot(r.x - x, r.y - y) < r.r + 10 + m) hit = true;
    if (hit) {
      // Only what no later order could still prevent counts as a real crash.
      if (t < end - s.look + 0.9) return gain - 400 - p.cargo.length * 50 - (end - t) * 150;
      gain -= 30;
      break;
    }
    for (const gem of g.gems) {
      if (!taken.has(gem) && Math.hypot(gem.x + (gem.vx || 0) * t - x, gem.y + (gem.vy || 0) * t - y) < 24) { taken.add(gem); gain += (gem === target ? 150 : 8) * (1 - t * 0.1); }
    }
    if (home && !banked && Math.hypot(p.dish.x - x, p.dish.y - y) < HOME_R - 8) { banked = true; gain += 300 * (1 - t * 0.1); }
    if (target) near = Math.min(near, Math.hypot(target.x - x, target.y - y) + t * 25);
  }
  return gain - (target && !taken.has(target) && !(home && banked) ? near * 0.4 : 0);
}

export function makeBot(name, seed, control = 'goto', i = 0) {
  const s = typeof name === 'string' ? SKILLS[name] : name;
  const rand = rng(seed * 7919 + 13 + i);
  let next = 0, planned = null, chosen = 0;
  return (g) => {
    if (g.choice) { choose(g, Math.floor(rand() * g.choice.length)); planned = null; chosen = 0; next = 0; return; }
    if (g.t < next && g.started) return;
    ahead = new Map();
    next = g.t + s.every * (0.7 + rand() * 0.6);
    const p = g.players[i];
    if (p.state === 'dead') { planned = null; return; }
    if (rand() < s.skip) return;
    const l = link(g, p), v = probeSpeed(g);
    const mine = g.pulses.filter((q) => q.owner === i);
    if (p.state === 'docked') planned = null;
    // Where will the probe be when a signal sent now arrives?
    let x = p.x, y = p.y, a = p.ang;
    if (p.state === 'fly' && s.knowsLag) {
      let left = l.delay * s.knowsLag, last = 0;
      for (const q of mine) {
        const due = eta(g, q), d = Math.max(0, Math.min(left, due - last));
        x += Math.cos(a) * v * d; y += Math.sin(a) * v * d; left -= d; last = due;
        a = q.aim ?? a;
      }
      x += Math.cos(a) * v * left; y += Math.sin(a) * v * left;
    } else if (mine.length) a = planned ?? a;
    const cargo = haulValue(p.cargo);
    const homeTime = dist(p, p.dish) / v;
    const drain = batteryDrain(g);
    const mustBank = g.mode === 'solo'
      ? p.cargo.length && p.battery / drain < homeTime * 1.35 + 4
      : p.cargo.length && DUEL_TIME - g.t < homeTime * 1.3 + 2;
    // An eavesdropper in the line: send it into the nearest rock instead of cursing it.
    const spy = g.spies.find((q) => q.busy <= 0 && segDist(q, p.dish, p) < 20);
    if (spy && s.plans && p.state === 'fly' && !mine.length) {
      const rock = g.rocks.filter((r) => r.entered).sort((a, b) => dist(a, spy) - dist(b, spy))[0];
      const at = rock ?? { x: spy.x, y: -40 };
      send(g, i, { type: 'goto', x: at.x + (at.vx || 0) * 1.5, y: at.y + (at.vy || 0) * 1.5 });
      return;
    }
    let target = null, best = -1;
    const goHome = mustBank || p.cargo.length >= s.haul;
    const errand = s.plans && g.gems.find((o) => o.id === chosen);
    if (goHome) target = p.dish;
    else if (errand && !g.rocks.some((r) => dist(r, errand) < r.r + 30)) target = errand;
    else {
      const wrecks = g.wrecks.map((w) => ({ ...w, value: haulValue(w.cargo) }));
      for (const seen of [...g.gems, ...wrecks]) {
        let gem = seen;
        if (gem.comet) {
          if (s.maxZone < 2) continue;
          const t = Math.hypot(gem.x - x, gem.y - y) / v;     // roughly where it will be by then
          gem = { ...gem, x: gem.x + gem.vx * t, y: gem.y + gem.vy * t };
          if (gem.y < 40 || gem.y > H - 40) continue;
        } else if (!gem.cargo && [10, 25, 60, 120].indexOf(valueFor(p, gem)) > s.maxZone) continue;
        // Shadows are plain to see: do not fly where no order will get through on arrival.
        if (s.shadows) {
          const t = Math.hypot(gem.x - x, gem.y - y) / v;
          const dark = [0, 0.8, 1.6].some((k) => g.rocks.some((r) => segDist({ x: r.x + r.vx * (t + k - l.delay), y: r.y + r.vy * (t + k - l.delay) }, p.dish, gem) < r.r + 6));
          if (dark) continue;
        }
        const val = gem.value ?? gemValue(g, p, gem);
        const d = Math.hypot(gem.x - x, gem.y - y) + 40;
        const score = val / d * (g.rocks.some((r) => dist(r, gem) < r.r + 40) ? 0.2 : 1);
        const sticky = gem.id === chosen ? score * 1.6 : score;   // do not dither between two samples
        if (sticky > best) { best = sticky; target = gem; }
      }
      if (!target) target = cargo ? p.dish : { x: p.dish.x + (i ? -140 : 140), y: H / 2 + (y > H / 2 ? -90 : 90) };
    }
    chosen = target.id ?? 0;
    const want = Math.atan2(target.y - y, target.x - x);
    if (s.plans) {
      let last = 0;
      const orders = mine.map((q) => {
        last = Math.max(last, eta(g, q));
        return { at: last, cmd: q.cmd };
      });
      const home = target === p.dish;
      const end = Math.max(last, l.delay) + s.look;
      const options = [{ type: 'goto', x: target.x, y: target.y }];
      for (let k = 0; k < 16; k++) {
        const c = want + k * Math.PI / 8;
        options.push({ type: 'goto', x: x + Math.cos(c) * 250, y: y + Math.sin(c) * 250 });
      }
      let cmd = null, top = p.state === 'fly' ? foresee(g, p, orders, target, v, s, home, end) + 12 : -Infinity;
      for (const o of options) {
        const c = control === 'goto' ? o : steer(g, i, Math.round(Math.atan2(o.y - y, o.x - x) / (Math.PI / 4)) * Math.PI / 4);
        const u = foresee(g, p, [...orders, { at: Math.max(last, l.delay), cmd: c }], target, v, s, home, end) - (l.clear ? 0 : 15);
        if (u > top) { top = u; cmd = c; }
      }
      if (cmd) send(g, i, cmd);
      return;
    }
    // Stick to the current course when it is fine, otherwise look for the best safe one.
    // Flying at the target only has to be safe until it is reached and the next order lands.
    const reach = Math.min(s.look, Math.hypot(target.x - x, target.y - y) / v + 0.15);
    const lookFor = (c) => (Math.abs(wrap(c - want)) < 0.12 ? { ...s, look: reach } : s);
    let bestAng = want, low = Infinity;
    for (let k = 0; k < 24; k++) {
      const c = want + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 12);
      const cost = danger(g, x, y, c, l.delay, v, lookFor(c)) + Math.abs(wrap(c - want)) * 2;
      if (cost < low) { low = cost; bestAng = c; }
    }
    const stay = danger(g, x, y, a, l.delay, v, lookFor(a)) + Math.abs(wrap(a - want)) * 2;
    const off = Math.abs(wrap(a - want));
    const miss = off > 1.5 ? 999 : Math.sin(off) * Math.hypot(target.x - x, target.y - y);
    const onCourse = s.knowsLag === 1 ? miss < (target === p.dish ? 35 : 16) : off < 0.17;
    if (p.state === 'fly' && stay < low + (onCourse ? 0.4 : 0.02)) return;
    // Someone who understands the delay lets an order land before giving the next one.
    if (s.knowsLag === 1 && mine.length && danger(g, x, y, a, l.delay, v, { ...s, look: 1.2 }) === 0) return;
    let ang = bestAng + (rand() - 0.5) * 2 * s.noise;
    if (control === 'head8') ang = Math.round(ang / (Math.PI / 4)) * (Math.PI / 4);
    let cmd;
    if (control === 'turn') {
      const by = wrap(ang - a);
      if (Math.abs(by) < 0.39 && p.state === 'fly') return;
      ang = a + Math.sign(by) * Math.PI / 4;
      cmd = { type: 'turn', by: Math.sign(by) * Math.PI / 4 };
    } else if (control === 'goto') {
      const far = bestAng === want ? Math.hypot(target.x - x, target.y - y) : 220;
      cmd = { type: 'goto', x: x + Math.cos(ang) * far, y: y + Math.sin(ang) * far };
    } else cmd = steer(g, i, ang, control === 'head8' ? undefined : 0.2);
    const n = g.pulses.length;
    send(g, i, cmd);
    planned = ang;
    if (g.pulses.length > n) g.pulses.at(-1).aim = ang;
  };
}

export function play({ mode = 'solo', seed = 1, bots = ['casual'], control = 'goto', limit = 600, gear = 'classic' }) {
  const g = createGame({ mode, seed, gear });
  const list = bots.map((b, i) => makeBot(b, seed, control, i));
  for (let n = 0; n < limit / STEP && !g.over; n++) {
    if (n % 6 === 0) for (const b of list) b(g);
    step(g);
    for (const e of g.events) g.seen = { ...g.seen, [e.type]: (g.seen?.[e.type] || 0) + 1 };
    g.events.length = 0;
  }
  return g;
}

export const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
