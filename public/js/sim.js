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
export const COMET_VALUE = { solo: 200, duel: 100 };
export const STORM_TIME = 12;
export const WRECK_LIFE = 22;             // how long the cargo of a lost probe stays out there
export const SPY_LIFE = 24;
export const SPY_POINTS = 100;
export const FINAL = 20;                  // last seconds of a duel: everything counts double
export const EXTRA_AT = [1000, 2500, 5000, 9000, 14000];
export const WARN = 3;                    // nothing arrives without this many seconds of notice
const COOLDOWN = 0.12;
const TURN_RATE = 8;
const SAVE_AHEAD = 0.75;                  // an order this close to a crash counts as a save
// Probes to choose from. Each one changes how you fly, none is simply better.
export const GEARS = {
  classic: { battery: BATTERY, signal: 1, pay: 1, haul: HAUL_BONUS, turn: TURN_RATE },
  echo: { battery: 34, signal: 1, pay: 1, haul: HAUL_BONUS, turn: TURN_RATE, echo: 0.45 },
  express: { battery: BATTERY, signal: 1.8, pay: 0.7, haul: HAUL_BONUS, turn: TURN_RATE },
  hauler: { battery: BATTERY, signal: 1, pay: 0.9, haul: 0.55, turn: 5 },
};
const DISHES = [{ x: 70, y: H / 2 }, { x: W - 70, y: H / 2 }];

// A solo flight is a journey. Enough points in one region and the antenna moves on.
export const REGIONS = [
  { id: 'dunes', rules: [] },
  { id: 'geysers', rules: ['geysers'] },
  { id: 'dust', rules: ['dust'] },
  { id: 'caravan', rules: ['rover'] },
  { id: 'wild', rules: null },            // from here on: two rules at once, picked anew each time
];
export const regionOf = (n) => REGIONS[Math.min(n, REGIONS.length) - 1];
// Points needed to leave region n: 500, 1400, 2700, 4400, 6500 ...
export const quota = (n) => n * 300 + n * n * 200;
export const PARTS = ['magnet', 'anchor', 'bumper', 'drill', 'relay', 'tailwind', 'thrill'];
export const DUST_SLOW = 0.4;
export const GEYSER = { period: 6, warn: 1.5, blow: 1.4, r: 38 };
export const HOLD = 1.3;
export const ROVER = { reach: 150, pace: 0.35 };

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
export const haulValue = (cargo, bonus = HAUL_BONUS) =>
  Math.round(cargo.reduce((s, v) => s + v, 0) * (1 + bonus * Math.max(0, cargo.length - 1)));
export const signalSpeed = (g, p) => SIGNAL_SPEED * p.gear.signal * (g.storm > 0 ? 0.5 : 1);
// What a disc brings this player right now.
export function gemValue(g, p, o) {
  const v = o.comet ? COMET_VALUE[g.mode] : valueFor(p, o);
  return Math.round(v * p.gear.pay * (g.storm > 0 ? 2 : 1));
}
export const isFinal = (g) => g.mode === 'duel' && g.t >= DUEL_TIME - FINAL;

export function createGame({ mode = 'solo', seed = 1, gear = 'classic' } = {}) {
  const g = {
    mode, seed, gear, rand: rng(seed), t: 0, started: false, over: false, result: null,
    players: [], rocks: [], gems: [], relays: [], pulses: [], events: [],
    nextId: 1, rockTimer: 0, gemTimers: [], relayTimers: [],
    region: 1, rules: [], since: 0, choice: null, moving: 0, geysers: [], dust: [],
    spies: [], wrecks: [], storm: 0, coming: null, act: 0, nextAct: mode === 'duel' ? 19 : 13, finalCall: false,
  };
  const n = mode === 'duel' ? 2 : 1;
  for (let i = 0; i < n; i++) {
    g.players.push({
      id: i, dish: { ...DISHES[i] }, x: DISHES[i].x, y: DISHES[i].y,
      ang: i ? Math.PI : 0, goal: null, want: null, state: 'docked', wait: 0,
      gear: GEARS[gear] ?? GEARS.classic, echoes: [], save: null, rim: { next: 0 }, tags: {}, extra: 0,
      lives: LIVES, cargo: [], parts: [], hold: 0, spot: null, homing: false, bumper: false, safe: 0,
      score: 0, away: false, battery: (GEARS[gear] ?? GEARS.classic).battery,
      cooldown: 0, queued: null, seq: 0, obeyed: 0, relay: null, lastCause: null,
      stats: {
        sent: 0, lost: 0, stolen: 0, maxDelay: 0, bestHaul: 0, crashes: 0, bigTrip: 0,
        relays: 0, saves: 0, regions: 1, parts: 0, geyserTrips: 0, spies: 0, wrecks: 0, deep: 0, comet: 0, storm: 0,
      },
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
  } else furnish(g);
  return g;
}

// Fills a solo region. The first disc is close and easy.
function furnish(g) {
  if (g.rules.includes('geysers')) {
    for (const [x, y] of [[330, 130], [350, 470], [560, 300], [720, 120], [740, 480]]) {
      g.geysers.push({ x: x + (g.rand() - 0.5) * 70, y: y + (g.rand() - 0.5) * 60, at: g.rand() * GEYSER.period });
    }
  }
  if (g.rules.includes('dust')) {
    for (const [x, y] of [[380, 170], [430, 440], [660, 300]]) {
      g.dust.push({ x: x + (g.rand() - 0.5) * 90, y: y + (g.rand() - 0.5) * 70, r: 82 + g.rand() * 26 });
    }
  }
  addGem(g, { x: 230, y: H / 2 - 70 }, 0);
  for (const z of [1, 1, 2, 2, 3]) addGem(g, zoneSpot(g, z), z);
  addRelay(g);
  for (let i = 0; i < Math.min(4, 1 + g.region); i++) spawnRock(g, true);
}

// The player picked a part (or a spare probe): on to the next region with a full battery.
export function choose(g, i) {
  if (!g.choice) return false;
  const p = g.players[0], part = g.choice[i];
  if (part === 'spare') p.lives++; else p.parts.push(part);
  p.stats.parts++;
  p.lives++;                                            // each region won brings a fresh probe
  g.choice = null;
  g.region++;
  g.since = 0;
  p.stats.regions = g.region;
  g.rules = regionOf(g.region).rules ?? shuffle(g, ['geysers', 'dust', 'rover']).slice(0, 2);
  Object.assign(g, { rocks: [], gems: [], relays: [], pulses: [], spies: [], wrecks: [], geysers: [], dust: [], gemTimers: [], relayTimers: [], storm: 0, coming: null, rockTimer: 1, started: false });
  g.nextAct = g.t + 9;
  p.dish.y = H / 2;
  Object.assign(p, { state: 'docked', x: p.dish.x, y: p.dish.y, ang: 0, relay: null, goal: null, want: null, spot: null, hold: 0, queued: null, cooldown: 0, wait: 0, away: false, save: null, echoes: [], cargo: [], tags: {}, battery: p.gear.battery, bumper: p.parts.includes('bumper'), safe: 0 });
  furnish(g);
  g.events.push({ type: 'region', region: g.region, id: regionOf(g.region).id });
  return true;
}
function shuffle(g, list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(g.rand() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; }
  return a;
}
const has = (p, part) => p.parts.includes(part);

// 0 quiet, 1 about to blow, 2 blowing. A blowing geyser is as solid as a rock.
export function geyserState(g, q, ahead = 0) {
  const t = (g.since + ahead + q.at) % GEYSER.period;
  return t > GEYSER.period - GEYSER.blow ? 2 : t > GEYSER.period - GEYSER.blow - GEYSER.warn ? 1 : 0;
}
// Everything solid, as it will be `ahead` seconds from now.
export function solids(g, ahead = 0) {
  const list = ahead ? g.rocks.map((o) => ({ x: o.x + o.vx * ahead, y: o.y + o.vy * ahead, r: o.r, rock: o })) : g.rocks.map((o) => ({ x: o.x, y: o.y, r: o.r, rock: o }));
  for (const q of g.geysers) if (geyserState(g, q, ahead) === 2) list.push({ x: q.x, y: q.y, r: GEYSER.r, geyser: q });
  return list;
}
const inDust = (g, p) => g.dust.some((d) => dist(d, p) < d.r);
// Seconds a signal needs from a to b, slower through dust.
function travel(g, a, b, speed) {
  const l = dist(a, b);
  let time = l / speed;
  for (const d of g.dust) {
    const off = segLineDist(d, a, b);
    if (off.d >= d.r || !l) continue;
    const half = Math.sqrt(d.r * d.r - off.d * off.d);
    const inside = Math.max(0, Math.min(l, off.at + half) - Math.max(0, off.at - half));
    time += inside / speed * (1 / DUST_SLOW - 1);
  }
  return time;
}
function segLineDist(p, a, b) {
  const l = dist(a, b) || 1, ux = (b.x - a.x) / l, uy = (b.y - a.y) / l;
  const at = (p.x - a.x) * ux + (p.y - a.y) * uy;
  return { at, d: Math.abs((p.x - a.x) * uy - (p.y - a.y) * ux) };
}

function addGem(g, p, slot) { g.gems.push({ id: g.nextId++, x: p.x, y: p.y, slot }); }

function freeSpot(g, make) {
  let p;
  for (let k = 0; k < 30; k++) {
    p = make();
    if (g.players.every((q) => dist(q.dish, p) > 110) &&
      g.gems.every((o) => dist(o, p) > 80) && g.relays.every((o) => dist(o, p) > 70) &&
      g.geysers.every((o) => dist(o, p) > GEYSER.r + 34) &&
      g.rocks.every((o) => dist(o, p) > o.r + 40)) break;
  }
  return p;
}

function zoneSpot(g, z) {
  const d = g.players[0].dish;
  return freeSpot(g, () => {
    for (;;) {
      const p = { x: 90 + g.rand() * (W - 165), y: 90 + g.rand() * (H - 180) };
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
      rot: 0, spin: (g.rand() - 0.5) * 0.5, shape: Math.floor(g.rand() * 1e6), entered: inside, wait: 0,
    };
    const far = { x: x + rock.vx * 100, y: y + rock.vy * 100 };
    const back = { x: x - rock.vx * 100, y: y - rock.vy * 100 };
    // Dishes stay clear, and nothing pops up on top of a probe.
    const homes = g.rules.includes('rover') ? [-1, 0, 1].map((k) => ({ x: DISHES[0].x, y: H / 2 + k * ROVER.reach })) : DISHES.slice(0, g.players.length);
    if (homes.every((d) => segDist(d, g.mode === 'duel' ? back : rock, far) > r + 115) &&
      g.players.every((p) => dist(p, rock) > r + 110) &&
      g.rocks.every((o) => dist(o, rock) > r + o.r + 30)) {
      if (!inside) announceRock(rock);
      return rock;
    }
  }
  return null;
}

// Start further out, so that the marker at the edge shows it coming.
function announceRock(rock) {
  rock.wait = WARN;
  rock.gate = { x: Math.max(20, Math.min(W - 20, rock.x)), y: Math.max(20, Math.min(H - 20, rock.y)) };
  rock.x -= rock.vx * WARN; rock.y -= rock.vy * WARN;
}

function spawnRock(g, inside) { const r = makeRock(g, inside); if (r) g.rocks.push(r); }

// Duel rocks come in point-mirrored pairs, so neither side gets the worse sky.
function spawnRockPair(g, inside) {
  const r = makeRock(g, inside);
  if (!r) return;
  g.rocks.push(r, {
    ...r, id: g.nextId++, x: W - r.x, y: H - r.y, vx: -r.vx, vy: -r.vy,
    gate: r.gate && { x: W - r.gate.x, y: H - r.gate.y },
  });
}

// ---------- what comes along during a flight ----------
// Solo: a fixed order for the first round, so every run gets further into it than the last;
// afterwards a mix that comes faster and faster. A duel gets two comets.
const FIRST_ACTS = ['comet', 'spy', 'storm', 'swarm'];
function stepActs(g, dt) {
  if (g.coming) {
    g.coming.t -= dt;
    if (g.coming.t <= 0) { const a = g.coming; g.coming = null; begin(g, a); }
  } else if (g.t >= g.nextAct) {
    if (g.mode === 'duel') { announce(g, 'comet'); g.nextAct = g.act < 2 ? 47 : Infinity; } else {
      const again = g.act >= FIRST_ACTS.length;
      announce(g, again ? FIRST_ACTS[Math.floor(g.rand() * FIRST_ACTS.length)] : FIRST_ACTS[g.act]);
      g.nextAct = g.t + (again ? Math.max(11, 19 - (g.act - FIRST_ACTS.length)) : 21);
    }
  }
  if (g.storm > 0) {
    g.storm = Math.max(0, g.storm - dt);
    if (g.storm === 0) g.events.push({ type: 'stormOver' });
  }
  if (!g.finalCall && isFinal(g)) { g.finalCall = true; g.events.push({ type: 'final' }); }
}
function announce(g, what) {
  g.act++;
  const a = { type: what, t: WARN };
  if (what === 'comet') {
    const down = g.rand() < 0.5;
    const x = g.mode === 'duel' ? W / 2 : 520 + g.rand() * 300, x2 = g.mode === 'duel' ? W / 2 : 480 + g.rand() * 320;
    a.from = { x, y: down ? -30 : H + 30 }; a.to = { x: x2, y: down ? H + 30 : -30 };
  }
  g.coming = a;
  g.events.push({ type: 'soon', what });
}
function begin(g, a) {
  if (a.type === 'comet') {
    const l = dist(a.from, a.to), v = 95;
    g.gems.push({ id: g.nextId++, x: a.from.x, y: a.from.y, vx: (a.to.x - a.from.x) / l * v, vy: (a.to.y - a.from.y) / l * v, comet: true, slot: -1 });
  } else if (a.type === 'storm') {
    g.storm = STORM_TIME;
  } else if (a.type === 'spy') {
    g.spies.push({ id: g.nextId++, x: W + 20, y: 120 + g.rand() * (H - 240), ang: Math.PI, life: SPY_LIFE, order: null, busy: 0 });
  } else {
    // A gap-toothed row of fast stones from one long side.
    const down = g.rand() < 0.5, x0 = 330 + g.rand() * 120, v = 80 + Math.min(40, g.t * 0.2), slant = (g.rand() - 0.5) * 30;
    for (let i = 0; i < 5; i++) {
      const rock = {
        id: g.nextId++, r: 17 + g.rand() * 8, x: x0 + i * 115, y: down ? -25 - i * 30 : H + 25 + i * 30,
        vx: slant, vy: down ? v : -v, rot: 0, spin: g.rand() - 0.5, shape: Math.floor(g.rand() * 1e6), entered: false, wait: 0,
      };
      announceRock(rock);
      g.rocks.push(rock);
    }
  }
  g.events.push({ type: 'now', what: a.type });
}

// The eavesdropper drifts into the radio line. Whatever order touches it, it obeys: a trap
// for careless pilots, and a remote control for clever ones.
function stepSpies(g, dt) {
  const p = g.players[0];
  g.spies = g.spies.filter((s) => {
    s.life -= dt;
    if (s.busy > 0) {
      s.busy -= dt;
      const c = s.order;
      if (c.type === 'goto' && dist(s, c) > 8) s.ang = Math.atan2(c.y - s.y, c.x - s.x);
      else if (c.type === 'head') s.ang = c.ang;
      s.x += Math.cos(s.ang) * 170 * dt; s.y += Math.sin(s.ang) * 170 * dt;
      const boom = solids(g).some((r) => dist(r, s) < r.r + 10) || s.x < EDGE || s.y < EDGE || s.x > W - EDGE || s.y > H - EDGE;
      if (boom) {
        const value = Math.round(SPY_POINTS * p.gear.pay);
        p.stats.spies++;
        g.events.push({ type: 'spyDown', player: 0, value, x: s.x, y: s.y });
        award(g, p, value);
        return false;
      }
      return true;
    }
    if (s.life <= 0) { s.x += 160 * dt; return s.x < W + 40; }
    const mid = p.state === 'fly' && dist(p, p.dish) > 160
      ? { x: p.dish.x + (p.x - p.dish.x) * 0.55, y: p.dish.y + (p.y - p.dish.y) * 0.55 }
      : { x: 420, y: H / 2 };
    let dx = mid.x - s.x, dy = mid.y - s.y;
    const l = Math.hypot(dx, dy) || 1, k = Math.min(1, l / 30);
    dx = dx / l * k; dy = dy / l * k;
    for (const r of g.rocks) {
      const d = dist(r, s), room = r.r + 60;
      if (d < room && d > 0) { const push = 2.2 * (1 - d / room) + 0.4; dx += (s.x - r.x) / d * push; dy += (s.y - r.y) / d * push; }
    }
    const v = s.x > W - 60 ? 130 : 62;
    s.x = Math.min(W + 20, s.x + dx * v * dt);
    s.y = Math.max(30, Math.min(H - 30, s.y + dy * v * dt));
    s.ang = Math.atan2(dy, dx);
    return true;
  });
}

function award(g, p, value) {
  p.score += value;
  if (g.mode !== 'solo') return;
  while (p.extra < EXTRA_AT.length && p.score >= EXTRA_AT[p.extra]) {
    p.extra++;
    p.lives++;
    g.events.push({ type: 'extra', player: p.id });
  }
}

export function lineClear(g, a, b) {
  for (const r of solids(g)) if (segDist(r, a, b) < r.r) return false;
  return true;
}

// Which way would a signal sent now travel, how long would it take, would it get through?
export function link(g, p) {
  const speed = signalSpeed(g, p);
  const direct = { relay: null, delay: travel(g, p.dish, p, speed), clear: lineClear(g, p.dish, p) };
  const r = p.relay;
  if (!r) return direct;
  const via = {
    relay: r,
    delay: travel(g, p.dish, r, speed) + travel(g, r, p, speed * RELAY_BOOST),
    clear: lineClear(g, p.dish, r) && lineClear(g, r, p),
  };
  if (via.clear !== direct.clear) return via.clear ? via : direct;
  return via.delay < direct.delay ? via : direct;
}

export const probeSpeed = (g, p) => (g.mode === 'duel' ? 140 : 130 + Math.min(45, g.t * 0.25)) * (p?.homing && has(p, 'tailwind') ? 1.4 : 1);
// Each region starts calmer than the last one ended, but never as calm as the one before.
export const batteryDrain = (g) => 1 + g.since / 200 + (g.region - 1) * 0.08;
// Seconds until an order reaches its probe, as things stand.
export function eta(g, q) {
  const p = g.players[q.owner], speed = signalSpeed(g, p) * (q.fast ? RELAY_BOOST : 1);
  return travel(g, q, q.via || p, speed) + (q.via ? travel(g, q.via, p, speed * RELAY_BOOST) : 0);
}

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
  for (const o of g.gems) {
    if (!o.comet) { look(o, 380); continue; }
    const t = link(g, p).delay + dist(p, o) / probeSpeed(g);          // aim where it will be
    look({ x: o.x + o.vx * t, y: Math.max(40, Math.min(H - 40, o.y + o.vy * t)) }, 380);
  }
  for (const o of g.wrecks) look(o, 380);
  if (p.cargo.length) look(p.dish, W);
  if (best === p.dish) return { type: 'goto', x: best.x, y: best.y, home: true };
  return best ? { type: 'goto', x: best.x, y: best.y } : { type: 'head', ang };
}

// cmd: {type:'head', ang} | {type:'goto', x, y} | {type:'turn', by}
export function send(g, i, cmd) {
  const p = g.players[i];
  if (!p || g.over || g.choice || g.moving > 0) return false;
  // An order to the antenna means "come home", wherever it may have rolled by then.
  if (cmd.type === 'goto' && dist(cmd, p.dish) < HOME_R) cmd = { ...cmd, home: true };
  if (p.state === 'dead') {                             // tap a little early and the next probe goes at once
    if (p.wait > 0.5 || (g.mode === 'solo' && p.lives <= 0)) return false;
    p.queued = cmd;
    return true;
  }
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
  const delay = transmit(g, p, cmd, seq, false);
  if (p.gear.echo) p.echoes.push({ t: p.gear.echo, cmd, seq });
  g.events.push({ type: 'sent', player: p.id, cmd, delay });
}

function transmit(g, p, cmd, seq, echo) {
  const l = link(g, p);
  g.pulses.push({
    id: g.nextId++, owner: p.id, cmd, seq, ox: p.dish.x, oy: p.dish.y, echo,
    via: l.relay, r: 0, x: p.dish.x, y: p.dish.y, age: 0, fast: false,
  });
  return l.delay;
}

// What would this probe hit within `ahead` seconds if nobody told it anything new?
// A rock, the rim of its own dish's chart, or nothing.
export function doomed(g, p, ahead) {
  let { x, y, ang } = p;
  if (p.hold > ahead || p.safe > ahead) return null;
  const v = probeSpeed(g, p), dt = 1 / 30;
  for (let t = dt; t <= ahead; t += dt) {
    if (p.goal && dist({ x, y }, p.goal) > 20) ang = Math.atan2(p.goal.y - y, p.goal.x - x);
    else if (p.want !== null && !p.goal) ang = p.want;
    x += Math.cos(ang) * v * dt; y += Math.sin(ang) * v * dt;
    if (p.spot && has(p, 'anchor') && Math.hypot(p.spot.x - x, p.spot.y - y) < 14) return null;
    const r = solids(g, t).find((o) => Math.hypot(o.x - x, o.y - y) < o.r + PROBE_R - 3);
    if (r) return r.rock ?? r.geyser;
    if (x < EDGE || y < EDGE || x > W - EDGE || y > H - EDGE) return p.rim;
  }
  return null;
}

function obey(p, cmd) {
  p.goal = null;
  p.want = null;
  p.spot = null;
  p.hold = 0;
  p.homing = !!cmd.home;
  if (cmd.home) p.goal = p.dish;
  else if (cmd.type === 'goto') { p.goal = { x: cmd.x, y: cmd.y }; p.spot = p.goal; }
  else if (cmd.type === 'head') p.want = cmd.ang;
  else p.want = p.ang + cmd.by;
}

export function step(g) {
  if (g.over || g.choice) return;
  const dt = STEP;
  if (g.moving > 0) {                                   // a breath to enjoy it, then the choice
    g.moving -= dt;
    if (g.moving <= 0) {
      const p = g.players[0], left = shuffle(g, PARTS.filter((k) => !has(p, k)));
      g.choice = [...left, 'spare', 'spare'].slice(0, 2);
      if (g.choice[1] === 'spare' && g.choice[0] === 'spare') g.choice.pop();
      g.events.push({ type: 'choice' });
    }
    return;
  }
  if (!g.started) { stepPulses(g, dt); return; }        // the clock waits for the first command
  g.t += dt;
  g.since += dt;
  if (g.rules.includes('rover')) g.players[0].dish.y = H / 2 + Math.sin(g.since * ROVER.pace) * ROVER.reach;
  for (const r of g.rocks) {
    r.x += r.vx * dt; r.y += r.vy * dt; r.rot += r.spin * dt; r.wait = Math.max(0, r.wait - dt);
    if (r.x > 0 && r.x < W && r.y > 0 && r.y < H) r.entered = true;
  }
  const inField = (r) => r.x > -r.r - 5 && r.x < W + r.r + 5 && r.y > -r.r - 5 && r.y < H + r.r + 5;
  for (const r of g.rocks) if (!r.entered) r.late = (r.late || 0) + dt;
  g.rocks = g.rocks.filter((r) => (r.entered ? inField(r) : r.late < 12));
  for (const o of g.gems) if (o.comet) { o.x += o.vx * dt; o.y += o.vy * dt; }
  g.gems = g.gems.filter((o) => !o.comet || (o.y > -40 && o.y < H + 40));
  g.wrecks = g.wrecks.filter((w) => (w.life -= dt) > 0);
  stepActs(g, dt);
  if (g.mode === 'solo') stepSpies(g, dt);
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
  if (p.state === 'docked') {                           // settle into the dish and wait for an order
    const k = Math.min(1, 9 * dt);
    p.x += (p.dish.x - p.x) * k; p.y += (p.dish.y - p.y) * k;
    return;
  }
  p.echoes = p.echoes.filter((e) => {
    e.t -= dt;
    if (e.t > 0) return true;
    if (e.seq > p.obeyed) transmit(g, p, e.cmd, e.seq, true);
    return false;
  });
  if (p.save) {
    p.save.t -= dt;
    if (p.save.t <= 0) {
      const { delay } = p.save, value = Math.max(10, Math.round(delay * 10) * 5) * (has(p, 'thrill') ? 3 : 1);
      p.save = null;
      p.stats.saves++;
      if (g.mode === 'solo') p.battery = Math.min(p.gear.battery, p.battery + (has(p, 'thrill') ? 6 : 2));
      g.events.push({ type: 'save', player: p.id, value, delay, x: p.x, y: p.y });
      award(g, p, value);
    }
  }

  if (p.goal) {
    p.want = Math.atan2(p.goal.y - p.y, p.goal.x - p.x);
    if (dist(p, p.goal) < 20) { p.goal = null; p.want = null; }
  }
  if (p.want !== null) {
    const d = wrap(p.want - p.ang);
    const m = p.gear.turn * dt;
    if (Math.abs(d) <= m) { p.ang = wrap(p.want); p.want = null; if (p.goal !== p.dish) p.goal = null; }
    else p.ang = wrap(p.ang + Math.sign(d) * m);
  }
  p.safe = Math.max(0, p.safe - dt);
  if (p.spot && has(p, 'anchor') && dist(p, p.spot) < 14) { p.hold = HOLD; p.spot = null; g.events.push({ type: 'hold', player: p.id }); }
  p.hold = Math.max(0, p.hold - dt);
  const v = p.hold > 0 ? 0 : probeSpeed(g, p);
  p.x += Math.cos(p.ang) * v * dt;
  p.y += Math.sin(p.ang) * v * dt;
  p.stats.maxDelay = Math.max(p.stats.maxDelay, dist(p, p.dish) / signalSpeed(g, p));
  const reach = has(p, 'magnet') ? 62 : GEM_R;

  for (let i = g.gems.length - 1; i >= 0; i--) {
    const gem = g.gems[i];
    if (dist(gem, p) < reach) {
      const value = gemValue(g, p, gem);
      p.cargo.push(value);
      const tag = (k) => { p.tags[k] = (p.tags[k] || 0) + 1; };
      if (gem.comet) tag('comet'); else if (zoneOf(p.dish, gem) === 3) tag('deep');
      if (g.storm > 0) tag('storm');
      g.gems.splice(i, 1);
      if (!gem.comet) g.gemTimers.push({ t: gem.slot === 0 && g.mode === 'solo' ? 5 : 2.5, slot: gem.slot });
      g.events.push({ type: 'gem', player: p.id, value, x: gem.x, y: gem.y, count: p.cargo.length, comet: !!gem.comet });
    }
  }
  g.wrecks = g.wrecks.filter((w) => {
    if (dist(w, p) >= reach + 6) return true;
    p.cargo.push(...w.cargo);
    for (const k in w.tags) p.tags[k] = (p.tags[k] || 0) + w.tags[k];
    p.stats.wrecks++;
    g.events.push({ type: 'wreck', player: p.id, value: haulValue(w.cargo, p.gear.haul), x: w.x, y: w.y, count: p.cargo.length });
    return false;
  });
  for (const r of g.relays) {
    if (r.owner !== p.id && dist(r, p) < GEM_R + 4) {
      if (p.relay) dropRelay(g, p);
      if (r.owner >= 0) g.players[r.owner].relay = null;
      r.owner = p.id;
      r.life = r.full = RELAY_LIFE * (has(p, 'relay') ? 2.5 : 1);
      p.relay = r;
      p.stats.relays++;
      g.events.push({ type: 'relay', player: p.id, x: r.x, y: r.y });
    }
  }
  if (p.cargo.length && dist(p, p.dish) < HOME_R) {
    const value = haulValue(p.cargo, p.gear.haul) * (isFinal(g) ? 2 : 1);
    p.stats.bestHaul = Math.max(p.stats.bestHaul, value);
    p.stats.bigTrip = Math.max(p.stats.bigTrip, p.cargo.length);
    for (const k in p.tags) p.stats[k] += p.tags[k];
    if (g.mode === 'solo') p.battery = Math.min(p.gear.battery, p.battery + 3 + value * 0.2);
    g.events.push({ type: 'bank', player: p.id, value, count: p.cargo.length });
    award(g, p, value);
    if (g.rules.includes('geysers')) p.stats.geyserTrips++;
    if (g.mode === 'solo' && p.score >= quota(g.region)) g.moving = 1.1;
    p.cargo = [];
    p.tags = {};
  }
  // Home: land, unless the next order is already on its way.
  if (dist(p, p.dish) > HOME_R + 15) p.away = true;
  else if (p.away && dist(p, p.dish) < HOME_R && (g.moving > 0 || !g.pulses.some((q) => q.owner === p.id && q.seq > p.obeyed))) {
    Object.assign(p, { state: 'docked', ang: p.id ? Math.PI : 0, away: false, goal: null, want: null, save: null, echoes: [] });
    g.events.push({ type: 'landed', player: p.id });
    return;
  }
  const hit = p.safe > 0 ? null : solids(g).find((r) => dist(r, p) < r.r + PROBE_R - 3);
  const out = p.x < EDGE || p.y < EDGE || p.x > W - EDGE || p.y > H - EDGE;
  if (!hit && !out) return;
  if (p.bumper) {                                       // once per region: bounce off, towards home
    p.bumper = false;
    p.safe = 0.9;
    p.x = Math.max(EDGE + 4, Math.min(W - EDGE - 4, p.x)); p.y = Math.max(EDGE + 4, Math.min(H - EDGE - 4, p.y));
    p.ang = Math.atan2(p.dish.y - p.y, p.dish.x - p.x);
    p.goal = p.want = p.spot = p.save = null;
    p.hold = 0;
    g.events.push({ type: 'bump', player: p.id, x: p.x, y: p.y });
    return;
  }
  crash(g, p, out && !hit ? 'edge' : hit.geyser ? 'geyser' : 'rock');
}

function crash(g, p, cause) {
  const mine = g.pulses.filter((q) => q.owner === p.id);
  g.events.push({
    type: 'crash', player: p.id, cause, x: p.x, y: p.y, pending: mine.length, cargo: p.cargo.length,
    value: haulValue(p.cargo, p.gear.haul), eta: mine.length ? Math.min(...mine.map((q) => eta(g, q))) : null,
    home: dist(p, p.dish) / probeSpeed(g),
  });
  if (p.cargo.length && (g.mode === 'duel' || p.lives > 1)) {
    const m = 75;
    g.wrecks.push({
      id: g.nextId++, x: Math.max(m, Math.min(W - m, p.x)), y: Math.max(m, Math.min(H - m, p.y)),
      // With endless probes a crash has to hurt: in a duel only the best disc survives it.
      cargo: g.mode === 'duel' ? [Math.max(...p.cargo)] : p.cargo, tags: p.tags, life: WRECK_LIFE,
    });
  }
  p.state = 'dead';
  p.away = false;
  p.lastCause = cause;
  p.wait = g.mode === 'duel' ? 1.6 : 1;
  p.tags = {};
  p.echoes = [];
  p.save = null;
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
    if (q.seq < p.obeyed || (q.echo && q.seq === p.obeyed)) return false;   // already arrived, or overtaken
    q.r += signalSpeed(g, p) * (g.dust.length && inDust(g, q) ? DUST_SLOW : 1) * (q.fast ? RELAY_BOOST : 1) * dt;
    const to = q.via || p;
    const o = { x: q.ox, y: q.oy };
    const d = dist(o, to);
    const k = d > 0 ? Math.min(1, q.r / d) : 1;
    q.x = o.x + (to.x - o.x) * k;
    q.y = o.y + (to.y - o.y) * k;
    const wall = solids(g).find((r) => dist(r, q) < r.r);
    if (wall) {
      if (!q.echo) p.stats.lost++;
      if (wall.rock && has(p, 'drill')) {
        g.rocks = g.rocks.filter((o) => o !== wall.rock);
        g.rockTimer = Math.max(g.rockTimer, 3);
        g.events.push({ type: 'shatter', player: p.id, x: wall.x, y: wall.y, r: wall.r });
      } else {
        if (wall.rock) wall.rock.fed = g.t;
        g.events.push({ type: 'swallowed', player: p.id, x: q.x, y: q.y });
      }
      return false;
    }
    const spy = g.spies.find((s) => s.busy <= 0 && dist(s, q) < STEAL_R + 4);
    if (spy) {
      spy.order = q.cmd;
      spy.busy = 2.6;
      if (!q.echo) p.stats.lost++;
      g.events.push({ type: 'tapped', player: p.id, x: q.x, y: q.y });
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
      const threat = p.save ? null : doomed(g, p, SAVE_AHEAD);
      obey(p, q.cmd);
      // Each rock pays once, the rim only now and then and only far out.
      const fresh = threat === p.rim ? q.age > 0.7 && g.t > p.rim.next : threat && !threat.saved;
      if (fresh && !doomed(g, p, SAVE_AHEAD)) {
        if (threat === p.rim) p.rim.next = g.t + 9; else threat.saved = true;
        p.save = { t: SAVE_AHEAD, delay: q.age };
      }
      g.events.push({ type: 'obey', player: p.id, x: p.x, y: p.y, delay: q.age });
      return false;
    }
    return true;
  });
}

export function rockTarget(g) {
  return g.mode === 'duel' ? Math.min(7, 4 + g.t / 20) : Math.min(11, 1 + g.region * 1.2 + g.since / 16);
}

function stepSpawns(g, dt) {
  g.rockTimer -= dt;
  if (g.rockTimer <= 0 && g.rocks.length < Math.floor(rockTarget(g)) && g.coming?.type !== 'swarm') {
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
