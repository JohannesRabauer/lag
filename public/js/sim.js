// Rules of Lag. No DOM, no clock, no Math.random: same seed + same inputs = same game.
// The field is W x H. x is "depth": player 1's dish sits at the small-x end, player 2's
// at the other. The view may rotate the field; the rules never know.

export const STEP = 1 / 120;
export const W = 1000;
export const H = 600;
export const SIGNAL_SPEED = 560;          // units per second: 280 units = 0.5 s of delay
export const RELAY_BOOST = 2;             // signals leave a relay this much faster
export const RELAY_LIFE = 22;
export const ZONE = 280;                  // width of one value zone = half a second
export const ZONE_VALUES = [10, 25, 60, 120];
export const EDGE = 12;
export const PROBE_R = 11;
export const GEM_R = 28;                  // generous pick-up distance
export const HOME_R = 52;
export const BATTERY = 40;
export const LIVES = 3;
export const DUEL_TIME = 90;
export const STEAL_R = 20;
export const STEAL_POINTS = 15;
export const HAUL_BONUS = 0.2;
const COOLDOWN = 0.12;
const TURN_RATE = 8;
const DISHES = [{ x: 70, y: H / 2 }, { x: W - 70, y: H / 2 }];

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function segDist(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l = dx * dx + dy * dy;
  const k = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;
  return Math.hypot(p.x - a.x - k * dx, p.y - a.y - k * dy);
}

export function zoneOf(dish, p) {
  return Math.min(ZONE_VALUES.length - 1, Math.floor(dist(dish, p) / ZONE));
}
export const valueFor = (player, p) => ZONE_VALUES[zoneOf(player.dish, p)];
export const haulValue = (cargo) =>
  Math.round(cargo.reduce((s, v) => s + v, 0) * (1 + HAUL_BONUS * Math.max(0, cargo.length - 1)));

export function createGame({ mode = 'solo', seed = 1 } = {}) {
  const g = {
    mode, seed, rand: rng(seed), t: 0, started: false, over: false, result: null,
    players: [], rocks: [], gems: [], relays: [], pulses: [], events: [],
    nextId: 1, rockTimer: 0, gemTimers: [], relayTimers: [],
  };
  const n = mode === 'duel' ? 2 : 1;
  for (let i = 0; i < n; i++) {
    g.players.push({
      id: i, dish: { ...DISHES[i] }, x: DISHES[i].x, y: DISHES[i].y,
      ang: i ? Math.PI : 0, goal: null, want: null, state: 'docked', wait: 0,
      lives: LIVES, cargo: [], score: 0, battery: BATTERY,
      cooldown: 0, queued: null, seq: 0, obeyed: 0, relay: null, lastCause: null,
      stats: { sent: 0, lost: 0, stolen: 0, maxDelay: 0, bestHaul: 0, crashes: 0 },
    });
  }
  if (mode === 'duel') {
    for (let i = 0; i < 2; i++) spawnRockPair(g, true);
    for (let i = 0; i < 3; i++) {
      const p = freeSpot(g, () => ({ x: 170 + g.rand() * 300, y: 60 + g.rand() * (H - 120) }));
      addGem(g, p, 0);
      addGem(g, { x: W - p.x, y: H - p.y }, 0);
    }
    g.relays.push({ id: g.nextId++, x: W / 2, y: H / 2, owner: -1, life: 0 });
  } else {
    addGem(g, { x: 230, y: H / 2 - 70 }, 0);           // the first one is close and easy
    for (const z of [1, 1, 2, 2, 3]) addGem(g, zoneSpot(g, z), z);
    addRelay(g);
    spawnRock(g, true);
    spawnRock(g, true);
  }
  return g;
}

function addGem(g, p, slot) { g.gems.push({ id: g.nextId++, x: p.x, y: p.y, slot }); }

function freeSpot(g, make) {
  let p;
  for (let k = 0; k < 30; k++) {
    p = make();
    if (g.players.every((q) => dist(q.dish, p) > 110) &&
      g.gems.every((o) => dist(o, p) > 80) && g.relays.every((o) => dist(o, p) > 70) &&
      g.rocks.every((o) => dist(o, p) > o.r + 40)) break;
  }
  return p;
}

function zoneSpot(g, z) {
  const d = g.players[0].dish;
  return freeSpot(g, () => {
    for (;;) {
      const p = { x: 60 + g.rand() * (W - 120), y: 60 + g.rand() * (H - 120) };
      if (zoneOf(d, p) === z && dist(d, p) > 120) return p;
    }
  });
}

function addRelay(g) {
  const p = freeSpot(g, () => ({ x: 330 + g.rand() * 330, y: 80 + g.rand() * (H - 160) }));
  g.relays.push({ id: g.nextId++, x: p.x, y: p.y, owner: -1, life: 0 });
}

function makeRock(g, inside) {
  const big = g.mode === 'duel' ? 0.6 : Math.min(1, 0.45 + g.t / 90);
  for (let k = 0; k < 60; k++) {
    const r = 20 + g.rand() * 34 * big;
    const speed = (16 + g.rand() * 26) * (g.mode === 'duel' ? 1.1 : 1 + Math.min(1, g.t / 150));
    let x, y;
    if (inside) { x = 260 + g.rand() * (W - 330); y = 50 + g.rand() * (H - 100); }
    else if (g.rand() < 0.75) { x = 200 + g.rand() * (W - 200); y = g.rand() < 0.5 ? -r : H + r; }
    else { x = W + r; y = g.rand() * H; }
    if (inside && g.mode === 'duel' && Math.hypot(x - W / 2, y - H / 2) < r + 80) continue;
    if (!inside && g.mode === 'duel') x = 200 + g.rand() * (W - 400), y = g.rand() < 0.5 ? -r : H + r;
    const tx = 180 + g.rand() * (W - 300), ty = 80 + g.rand() * (H - 160);
    const a = Math.atan2(ty - y, tx - x);
    const rock = {
      id: g.nextId++, x, y, r, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
      rot: 0, spin: (g.rand() - 0.5) * 0.5, shape: Math.floor(g.rand() * 1e6), entered: inside,
    };
    const far = { x: x + rock.vx * 100, y: y + rock.vy * 100 };
    const back = { x: x - rock.vx * 100, y: y - rock.vy * 100 };
    // Dishes stay clear, and nothing pops up on top of a probe.
    if (DISHES.slice(0, g.players.length).every((d) => segDist(d, g.mode === 'duel' ? back : rock, far) > r + 115) &&
      g.players.every((p) => dist(p, rock) > r + 110) &&
      g.rocks.every((o) => dist(o, rock) > r + o.r + 30)) return rock;
  }
  return null;
}

function spawnRock(g, inside) { const r = makeRock(g, inside); if (r) g.rocks.push(r); }

// Duel rocks come in point-mirrored pairs, so neither side gets the worse sky.
function spawnRockPair(g, inside) {
  const r = makeRock(g, inside);
  if (!r) return;
  g.rocks.push(r, { ...r, id: g.nextId++, x: W - r.x, y: H - r.y, vx: -r.vx, vy: -r.vy });
}

export function lineClear(g, a, b) {
  for (const r of g.rocks) if (segDist(r, a, b) < r.r) return false;
  return true;
}

// Which way would a signal sent now travel, how long would it take, would it get through?
export function link(g, p) {
  const d = dist(p.dish, p);
  const direct = { relay: null, delay: d / SIGNAL_SPEED, clear: lineClear(g, p.dish, p) };
  const r = p.relay;
  if (!r) return direct;
  const via = {
    relay: r,
    delay: dist(p.dish, r) / SIGNAL_SPEED + dist(r, p) / (SIGNAL_SPEED * RELAY_BOOST),
    clear: lineClear(g, p.dish, r) && lineClear(g, r, p),
  };
  if (via.clear !== direct.clear) return via.clear ? via : direct;
  return via.delay < direct.delay ? via : direct;
}

export const probeSpeed = (g) => (g.mode === 'duel' ? 125 : 115 + Math.min(45, g.t * 0.3));
export const batteryDrain = (g) => 1 + g.t / 130;

// Keys only know eight directions and swipes are rough. If something worth flying to lies
// close to that direction, the order means that thing; otherwise it is just a heading.
export function steer(g, i, ang, width = 0.36) {
  const p = g.players[i];
  let best = null, low = Infinity;
  const look = (o, range) => {
    const d = dist(p, o), off = Math.abs(wrap(Math.atan2(o.y - p.y, o.x - p.x) - ang));
    if (d < 40 || d > range || off > width) return;
    const cost = off * 300 + d;
    if (cost < low) { low = cost; best = o; }
  };
  for (const o of g.gems) look(o, 380);
  if (p.cargo.length) look(p.dish, W);
  return best ? { type: 'goto', x: best.x, y: best.y } : { type: 'head', ang };
}

// cmd: {type:'head', ang} | {type:'goto', x, y} | {type:'turn', by}
export function send(g, i, cmd) {
  const p = g.players[i];
  if (!p || g.over || p.state === 'dead') return false;
  if (p.cooldown > 0) { p.queued = cmd; return true; }
  emit(g, p, cmd);
  return true;
}

function emit(g, p, cmd) {
  p.cooldown = COOLDOWN;
  p.queued = null;
  p.stats.sent++;
  g.started = true;
  const seq = ++p.seq;
  if (p.state === 'docked') {
    g.events.push({ type: 'sent', player: p.id, cmd });
    p.state = 'fly';
    p.obeyed = seq;
    obey(p, cmd);
    if (p.goal) p.ang = Math.atan2(p.goal.y - p.y, p.goal.x - p.x);
    if (p.want !== null) p.ang = p.want;
    g.events.push({ type: 'launch', player: p.id });
    return;
  }
  const l = link(g, p);
  g.pulses.push({
    id: g.nextId++, owner: p.id, cmd, seq, ox: p.dish.x, oy: p.dish.y,
    via: l.relay, r: 0, x: p.dish.x, y: p.dish.y, age: 0, fast: false,
  });
  g.events.push({ type: 'sent', player: p.id, cmd, delay: l.delay });
}

function obey(p, cmd) {
  p.goal = null;
  p.want = null;
  if (cmd.type === 'goto') p.goal = { x: cmd.x, y: cmd.y };
  else if (cmd.type === 'head') p.want = cmd.ang;
  else p.want = p.ang + cmd.by;
}

export function step(g) {
  if (g.over) return;
  const dt = STEP;
  if (!g.started) { stepPulses(g, dt); return; }        // the clock waits for the first command
  g.t += dt;
  for (const r of g.rocks) {
    r.x += r.vx * dt; r.y += r.vy * dt; r.rot += r.spin * dt;
    if (r.x > 0 && r.x < W && r.y > 0 && r.y < H) r.entered = true;
  }
  const inField = (r) => r.x > -r.r - 5 && r.x < W + r.r + 5 && r.y > -r.r - 5 && r.y < H + r.r + 5;
  g.rocks = g.rocks.filter((r) => inField(r));
  for (const p of g.players) stepProbe(g, p, dt);
  stepPulses(g, dt);
  stepSpawns(g, dt);
  if (g.mode === 'duel') {
    if (g.t >= DUEL_TIME && !g.over) finish(g, 'time');
  }
}

function stepProbe(g, p, dt) {
  p.cooldown = Math.max(0, p.cooldown - dt);
  if (p.queued && p.cooldown === 0 && p.state !== 'dead') emit(g, p, p.queued);
  if (p.relay) {
    p.relay.life -= dt;
    if (p.relay.life <= 0) dropRelay(g, p);
  }
  if (p.state === 'dead') {
    p.wait -= dt;
    if (p.wait <= 0) {
      if (g.mode === 'solo' && p.lives <= 0) return finish(g, p.lastCause);
      Object.assign(p, { state: 'docked', x: p.dish.x, y: p.dish.y, ang: p.id ? Math.PI : 0 });
      g.events.push({ type: 'docked', player: p.id });
    }
    return;
  }
  if (g.mode === 'solo') {
    p.battery -= dt * batteryDrain(g);
    if (p.battery <= 0) {
      p.battery = 0;
      p.lastCause = 'battery';
      g.events.push({ type: 'crash', player: p.id, cause: 'battery', x: p.x, y: p.y, pending: 0, cargo: p.cargo.length });
      return finish(g, 'battery');
    }
  }
  if (p.state === 'docked') return;

  if (p.goal) {
    p.want = Math.atan2(p.goal.y - p.y, p.goal.x - p.x);
    if (dist(p, p.goal) < 20) { p.goal = null; p.want = null; }
  }
  if (p.want !== null) {
    const d = wrap(p.want - p.ang);
    const m = TURN_RATE * dt;
    if (Math.abs(d) <= m) { p.ang = wrap(p.want); p.want = null; p.goal = null; }
    else p.ang = wrap(p.ang + Math.sign(d) * m);
  }
  const v = probeSpeed(g);
  p.x += Math.cos(p.ang) * v * dt;
  p.y += Math.sin(p.ang) * v * dt;
  p.stats.maxDelay = Math.max(p.stats.maxDelay, dist(p, p.dish) / SIGNAL_SPEED);

  for (let i = g.gems.length - 1; i >= 0; i--) {
    const gem = g.gems[i];
    if (dist(gem, p) < GEM_R) {
      const value = valueFor(p, gem);
      p.cargo.push(value);
      g.gems.splice(i, 1);
      g.gemTimers.push({ t: gem.slot === 0 && g.mode === 'solo' ? 5 : 2.5, slot: gem.slot });
      g.events.push({ type: 'gem', player: p.id, value, x: gem.x, y: gem.y, count: p.cargo.length });
    }
  }
  for (const r of g.relays) {
    if (r.owner !== p.id && dist(r, p) < GEM_R + 4) {
      if (p.relay) dropRelay(g, p);
      if (r.owner >= 0) g.players[r.owner].relay = null;
      r.owner = p.id;
      r.life = RELAY_LIFE;
      p.relay = r;
      g.events.push({ type: 'relay', player: p.id, x: r.x, y: r.y });
    }
  }
  if (p.cargo.length && dist(p, p.dish) < HOME_R) {
    const value = haulValue(p.cargo);
    p.score += value;
    p.stats.bestHaul = Math.max(p.stats.bestHaul, value);
    if (g.mode === 'solo') p.battery = Math.min(BATTERY, p.battery + 3 + value * 0.2);
    g.events.push({ type: 'bank', player: p.id, value, count: p.cargo.length });
    p.cargo = [];
  }
  const hit = g.rocks.some((r) => dist(r, p) < r.r + PROBE_R - 3);
  const out = p.x < EDGE || p.y < EDGE || p.x > W - EDGE || p.y > H - EDGE;
  if (hit || out) crash(g, p, hit ? 'rock' : 'edge');
}

function crash(g, p, cause) {
  const mine = g.pulses.filter((q) => q.owner === p.id);
  g.events.push({ type: 'crash', player: p.id, cause, x: p.x, y: p.y, pending: mine.length, cargo: p.cargo.length });
  p.state = 'dead';
  p.lastCause = cause;
  p.wait = 1.4;
  p.lives--;
  p.stats.crashes++;
  p.cargo = [];
  p.goal = p.want = p.queued = null;
  g.pulses = g.pulses.filter((q) => q.owner !== p.id);
}

function dropRelay(g, p) {
  const r = p.relay;
  p.relay = null;
  g.relays = g.relays.filter((o) => o !== r);
  g.relayTimers.push(4);
  g.events.push({ type: 'relayGone', player: p.id, x: r.x, y: r.y });
}

function stepPulses(g, dt) {
  g.pulses = g.pulses.filter((q) => {
    const p = g.players[q.owner];
    q.age += dt;
    if (q.seq < p.obeyed) return false;                 // a newer order has already arrived
    q.r += SIGNAL_SPEED * (q.fast ? RELAY_BOOST : 1) * dt;
    const to = q.via || p;
    const o = { x: q.ox, y: q.oy };
    const d = dist(o, to);
    const k = d > 0 ? Math.min(1, q.r / d) : 1;
    q.x = o.x + (to.x - o.x) * k;
    q.y = o.y + (to.y - o.y) * k;
    if (g.rocks.some((r) => dist(r, q) < r.r)) {
      p.stats.lost++;
      g.events.push({ type: 'swallowed', player: p.id, x: q.x, y: q.y });
      return false;
    }
    for (const thief of g.players) {
      if (thief.id === q.owner || thief.state !== 'fly') continue;
      if (dist(thief, q) < STEAL_R) {
        obey(thief, q.cmd);
        thief.score += STEAL_POINTS;
        thief.stats.stolen++;
        p.stats.lost++;
        g.events.push({ type: 'stolen', player: p.id, thief: thief.id, x: q.x, y: q.y });
        return false;
      }
    }
    if (q.via && q.r >= d) {
      Object.assign(q, { ox: q.via.x, oy: q.via.y, via: null, r: 0, fast: true });
      return true;
    }
    if (!q.via && q.r >= d - PROBE_R) {
      p.obeyed = q.seq;
      obey(p, q.cmd);
      g.events.push({ type: 'obey', player: p.id, x: p.x, y: p.y, delay: q.age });
      return false;
    }
    return true;
  });
}

export function rockTarget(g) {
  return g.mode === 'duel' ? Math.min(7, 4 + g.t / 20) : Math.min(12, 2 + g.t / 11);
}

function stepSpawns(g, dt) {
  g.rockTimer -= dt;
  if (g.rockTimer <= 0 && g.rocks.length < Math.floor(rockTarget(g))) {
    g.rockTimer = 0.8;
    if (g.mode === 'duel') spawnRockPair(g, false); else spawnRock(g, false);
  }
  g.gemTimers = g.gemTimers.filter((q) => {
    q.t -= dt;
    if (q.t > 0) return true;
    if (g.mode === 'duel') {
      const left = g.gems.filter((o) => o.x < W / 2).length * 2 < g.gems.length;
      addGem(g, freeSpot(g, () => ({
        x: (left ? 0 : W / 2) + (left ? 150 : 0) + g.rand() * (W / 2 - 150), y: 60 + g.rand() * (H - 120),
      })), 0);
    } else addGem(g, zoneSpot(g, q.slot), q.slot);
    return false;
  });
  g.relayTimers = g.relayTimers.map((t) => t - dt).filter((t) => {
    if (t > 0) return true;
    if (g.mode === 'duel') g.relays.push({ id: g.nextId++, x: W / 2, y: 90 + g.rand() * (H - 180), owner: -1, life: 0 });
    else addRelay(g);
    return false;
  });
}

function finish(g, cause) {
  g.over = true;
  const [a, b] = g.players;
  g.result = { cause, winner: b ? (a.score === b.score ? -1 : a.score > b.score ? 0 : 1) : 0 };
  g.events.push({ type: 'over', cause });
}
