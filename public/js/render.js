// Draws the desert planet like a page of a printed picture book: flat colours, even ink
// outlines, light from the top left.
import { W, H, ZONE, HOME_R, WRECK_LIFE, WARN, GEYSER, geyserState, regionOf, solids, link, gemValue, valueFor, haulValue, doomed, dist, segDist, rng } from './sim.js';
import { terrain } from './terrain.js';

export const INK = '#2b1b33', PAPER = '#fff6e0', SIDES = ['#c8324f', '#1f6f96'];
const SPY = '#7b3f86', ROCK = '#6d4a63', ROCK_LIGHT = '#94708a';
// Four rings from near to far, then the ground beyond the edge.
const LANDS = {
  dunes: ['#f6d06a', '#f0be4f', '#e9ab3e', '#e19a33', '#d99a2b'],
  geysers: ['#f3bd8b', '#eba873', '#e1945f', '#d6824f', '#c9794a'],
  dust: ['#ecdcae', '#e0cb97', '#d4ba83', '#c8a972', '#bd9f6b'],
  caravan: ['#f8c27a', '#f3ab6e', '#ec9569', '#e18067', '#d17a5e'],
  wild: ['#d9c3cf', '#cbaebf', '#bd9ab0', '#ae88a1', '#a58099'],
};
const NUMBERS = 'Rockwell, "Rockwell Nova", "Roboto Slab", "Noto Serif", Cambria,Georgia, serif';
const WORDS = '"Gill Sans", "Gill Sans MT", "Gill Sans Nova", "Trebuchet MS", "Noto Sans", system-ui, sans-serif';

export function createView(canvas) {
  const c = canvas.getContext('2d');
  const v = { c, s: 1, ox: 0, oy: 0, tall: false, w: 0, h: 0 };
  let dpr = 1, fx = [], trails = [[], []], sendFlash = [9, 9], aim = [null, null], shake = 0, clock = 0, gust = 0;
  const shapes = new Map();
  let bands = LANDS.dunes, land = null, landKey = '', slide = 0, mood = [{}, {}];
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  v.layout = (box) => {
    dpr = Math.min(3, window.devicePixelRatio || 1);
    v.w = window.innerWidth; v.h = window.innerHeight;
    canvas.width = Math.round(v.w * dpr); canvas.height = Math.round(v.h * dpr);
    v.tall = box.height > box.width;
    const [fw, fh] = v.tall ? [H, W] : [W, H];
    v.s = Math.min(box.width / fw, box.height / fh);
    v.ox = box.left + (box.width - fw * v.s) / 2;
    v.oy = box.top + (box.height - fh * v.s) / 2;
  };
  // Takes on the colours of the current region and says which one the page should have.
  v.scene = (g) => {
    const id = g.players.length > 1 ? 'dunes' : regionOf(g.region).id;
    bands = LANDS[id];
    if (g.region > 1 && !still.matches) slide = 1;
    return bands[4];
  };
  function ground(g) {
    const id = g.players.length > 1 ? 'duel' : regionOf(g.region).id, key = [id, g.region, g.seed, v.s, dpr, v.tall].join();
    if (key !== landKey) {
      landKey = key;
      land = document.createElement('canvas');
      const k = Math.min(2.5, v.s * dpr);
      land.width = Math.round(W * k); land.height = Math.round(H * k);
      const q = land.getContext('2d');
      q.scale(k, k);
      terrain(q, id, rng((g.seed + g.region * 977) >>> 0), v.tall, g.players.map((p) => ({ x: p.dish.x, y: H / 2 })));
    }
    c.drawImage(land, 0, 0, W, H);
  }
  // Drawn upright however the phone is held.
  const upright = (x, y, k, fn) => { c.save(); c.translate(x, y); if (v.tall) c.rotate(Math.PI / 2); c.scale(k, k); fn(); c.restore(); };
  // Two eyes that look along (lx, ly), given in field directions.
  function eyes(gap, r, lx, ly, { shut = false, wide = 1, dizzy = false } = {}) {
    const l = Math.hypot(lx, ly) || 1, [ux, uy] = v.tall ? [ly / l, -lx / l] : [lx / l, ly / l];
    for (const q of [-1, 1]) {
      if (shut) { c.lineWidth = r * 0.5; c.strokeStyle = INK; c.lineCap = 'round'; c.beginPath(); c.moveTo(q * gap - r * 0.7, 0); c.lineTo(q * gap + r * 0.7, 0); c.stroke(); continue; }
      disc(q * gap, 0, r * wide, PAPER, INK, r * 0.4);
      if (dizzy) { c.lineWidth = r * 0.32; c.strokeStyle = INK; c.beginPath(); for (let a = 0; a < 9; a += 0.5) c.lineTo(q * gap + Math.cos(a + clock * 9) * a * r * 0.075, Math.sin(a + clock * 9) * a * r * 0.075); c.stroke(); } else disc(q * gap + ux * r * 0.4, uy * r * 0.4, r * 0.48, INK, null);
    }
  }
  const blink = (n) => (clock + n * 1.7) % 3.9 < 0.12;

  v.toScreen = (p) => (v.tall ? { x: v.ox + p.y * v.s, y: v.oy + (W - p.x) * v.s } : { x: v.ox + p.x * v.s, y: v.oy + p.y * v.s });
  v.toWorld = (p) => (v.tall ? { x: W - (p.y - v.oy) / v.s, y: (p.x - v.ox) / v.s } : { x: (p.x - v.ox) / v.s, y: (p.y - v.oy) / v.s });
  v.toWorldAngle = (a) => (v.tall ? a + Math.PI / 2 : a);
  v.reset = () => { fx = []; trails = [[], []]; sendFlash = [9, 9]; aim = [null, null]; shake = 0; slide = 0; mood = [{}, {}]; };

  v.event = (e, g, text) => {
    const calm = still.matches, m = mood[e.player ?? 0] ?? {};
    if (['gem', 'wreck', 'bank', 'save', 'spyDown'].includes(e.type)) m.glad = clock;
    if (e.type === 'gem' || e.type === 'relay' || e.type === 'bump' || e.type === 'launch') m.pop = clock;
    if (e.type === 'swallowed' || e.type === 'stolen' || e.type === 'tapped') m.sulk = clock;
    if (e.type === 'bump') m.dizzy = clock;
    if (e.type === 'bank') m.cheer = clock;
    if (e.type === 'sent') {
      sendFlash[e.player] = 0;
      const d = g.players[e.player].dish;
      if (!e.cmd.home) aim[e.player] = e.cmd.type === 'head' ? e.cmd.ang : Math.atan2(e.cmd.y - d.y, e.cmd.x - d.x);
    }
    const puff = (n, color, speed, size) => {
      if (calm) n = Math.ceil(n / 4);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 7, q = speed * (0.3 + Math.random());
        fx.push({ x: e.x, y: e.y, vx: Math.cos(a) * q, vy: Math.sin(a) * q, t: 0, life: 0.4 + Math.random() * 0.5, size, color });
      }
    };
    const say = (life, color) => fx.push({ x: e.x, y: e.y, vx: 0, vy: 0, t: 0, life, text, big: true, player: e.player, color });
    if (e.type === 'shatter') { puff(20, ROCK, 150, 7); puff(8, INK, 120, 5); say(1.1, INK); if (!calm) shake = 0.15; }
    if (e.type === 'bump') { puff(12, PAPER, 130, 5); say(1.2, SIDES[e.player]); if (!calm) shake = 0.25; }
    if (e.type === 'crash') { puff(26, INK, 130, 6); puff(12, SIDES[e.player], 90, 8); if (!calm) shake = 0.35; }
    if (e.type === 'save') {
      puff(14, PAPER, 150, 5); say(1.4, SIDES[e.player]);
      fx.push({ x: e.x, y: e.y, vx: 0, vy: 0, t: 0, life: 0.5, ring: 90, color: PAPER });
      if (!calm) shake = 0.15;
    }
    if (e.type === 'spyDown') { fx = fx.filter((q) => !q.tap); puff(22, SPY, 140, 6); puff(10, PAPER, 100, 5); say(1.4, SIDES[0]); if (!calm) shake = 0.25; }
    if (e.type === 'wreck') { puff(10, PAPER, 110, 5); say(1.2, SIDES[e.player]); }
    if (e.type === 'tapped') { fx.push({ x: e.x, y: e.y, vx: 0, vy: 0, t: 0, life: 0.45, ring: 40, color: SPY }); fx.push({ x: e.x, y: e.y, vx: 0, vy: 0, t: 0, life: 1.1, text, player: 0, tap: true }); }
    if (e.type === 'gem') { puff(e.comet ? 22 : 7, PAPER, e.comet ? 160 : 90, 4); fx.push({ x: e.x, y: e.y, vx: 0, vy: 0, t: 0, life: 0.9, text: '+' + e.value, player: e.player }); }
    if (e.type === 'bank') { const d = g.players[e.player].dish; fx.push({ x: d.x + (e.player ? -70 : 70), y: d.y, vx: 0, vy: 0, t: 0, life: 1.3, text: '+' + e.value, big: true, player: e.player }); }
    if (e.type === 'swallowed' || e.type === 'stolen') {
      fx.push({ x: e.x, y: e.y, vx: 0, vy: 0, t: 0, life: 0.6, cross: true, color: SIDES[e.player] });
      if (text && !fx.some((f) => f.text === text && f.player === e.player)) fx.push({ x: e.x, y: e.y, vx: 0, vy: 0, t: 0, life: 1, text, player: e.player });
    }
    if (e.type === 'obey') fx.push({ x: e.x, y: e.y, vx: 0, vy: 0, t: 0, life: 0.35, ring: 30, color: PAPER });
    if (e.type === 'relay') fx.push({ x: e.x, y: e.y, vx: 0, vy: 0, t: 0, life: 0.6, ring: 60, color: SIDES[e.player] });
  };

  const px = (n) => n / v.s;                    // a size in screen pixels, in field units
  // Text always reads upright for the player it belongs to.
  function label(text, x, y, size, color, { side = 0, align = 'center', halo = null } = {}, duel) {
    c.save();
    c.translate(x, y);
    if (v.tall) c.rotate(Math.PI / 2 + (duel && side === 1 ? Math.PI : 0));
    c.font = /^[+\d]/.test(text) && !/s$/.test(text) ? `900 ${size}px ${NUMBERS}` : `700 ${size}px ${WORDS}`;
    c.textAlign = align;
    c.textBaseline = 'middle';
    if (halo) { c.lineJoin = 'round'; c.lineWidth = size * 0.32; c.strokeStyle = halo; c.strokeText(text, 0, 0); }
    c.fillStyle = color;
    c.fillText(text, 0, 0);
    c.restore();
  }

  function rockShape(r) {
    let s = shapes.get(r.shape);
    if (!s) {
      const q = rng(r.shape), n = 11;
      s = {
        pts: Array.from({ length: n }, (_, i) => [i / n * Math.PI * 2, 0.86 + q() * 0.22]),
        holes: Array.from({ length: 3 }, () => { const a = q() * 7, d = q() * 0.55; return [Math.cos(a) * d, Math.sin(a) * d, 0.1 + q() * 0.13]; }),
      };
      if (shapes.size > 200) shapes.clear();
      shapes.set(r.shape, s);
    }
    return s;
  }

  function shadow(dish, r, color) {
    const d = dist(dish, r);
    if (d <= r.r) return;
    const a = Math.atan2(r.y - dish.y, r.x - dish.x), w = Math.asin(r.r / d), t = Math.sqrt(d * d - r.r * r.r);
    c.beginPath();
    c.moveTo(dish.x + Math.cos(a - w) * t, dish.y + Math.sin(a - w) * t);
    c.lineTo(dish.x + Math.cos(a - w) * 1700, dish.y + Math.sin(a - w) * 1700);
    c.lineTo(dish.x + Math.cos(a + w) * 1700, dish.y + Math.sin(a + w) * 1700);
    c.lineTo(dish.x + Math.cos(a + w) * t, dish.y + Math.sin(a + w) * t);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }

  // One leg of the radio link: solid while it gets through, dotted behind the rock that blocks it.
  function leg(g, a, b, color) {
    let stop = 1, len = dist(a, b);
    for (const r of solids(g)) {
      if (segDist(r, a, b) >= r.r) continue;
      for (let k = 0; k <= 1; k += 0.01) {
        if (dist(r, { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }) < r.r) { stop = Math.min(stop, k); break; }
      }
    }
    const m = { x: a.x + (b.x - a.x) * stop, y: a.y + (b.y - a.y) * stop };
    const line = (p, q, dash, w, col) => { c.setLineDash(dash); c.lineWidth = w; c.strokeStyle = col; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke(); };
    c.lineCap = 'round';
    line(a, m, [], 3, color);
    if (stop < 1 && len > 20) {
      line(m, b, [1, 13], 4, color);
      c.setLineDash([]);
      cross(m.x, m.y, Math.max(8, px(6)), INK);
    }
    c.setLineDash([]);
  }

  function cross(x, y, r, color) {
    for (const [w, col] of [[r * 0.95, PAPER], [r * 0.45, color]]) {
      c.lineWidth = w; c.strokeStyle = col; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x - r, y - r); c.lineTo(x + r, y + r); c.moveTo(x + r, y - r); c.lineTo(x - r, y + r); c.stroke();
    }
  }

  function disc(x, y, r, fill, line = INK, w = 3) {
    c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = fill; c.fill();
    if (line) { c.lineWidth = w; c.strokeStyle = line; c.stroke(); }
  }

  function arrow(x, y, a, r, color) {
    c.save(); c.translate(x, y); c.rotate(a); c.beginPath();
    c.moveTo(r, 0); c.lineTo(-r * 0.15, -r * 0.85); c.lineTo(-r * 0.15, -r * 0.3); c.lineTo(-r * 0.9, -r * 0.3);
    c.lineTo(-r * 0.9, r * 0.3); c.lineTo(-r * 0.15, r * 0.3); c.lineTo(-r * 0.15, r * 0.85); c.closePath();
    c.fillStyle = color; c.fill(); c.restore();
  }

  // The antenna: a bowl with a face on a mast. It looks where the last order went, and
  // opens its mouth for the probe. On the caravan trail it rides on wheels.
  function dish(p, g) {
    const { x, y } = p.dish, f = sendFlash[p.id], col = SIDES[p.id], m = mood[p.id];
    c.setLineDash([5, 9]); c.lineWidth = 3; c.strokeStyle = col;
    c.beginPath(); c.arc(x, y, HOME_R, 0, 7); c.stroke(); c.setLineDash([]);
    if (p.cargo.length && p.state === 'fly') { c.globalAlpha = 0.4; disc(x, y, HOME_R, PAPER, null); c.globalAlpha = 1; }
    if (f < 0.3) { c.globalAlpha = 1 - f / 0.3; c.lineWidth = 6; c.strokeStyle = PAPER; c.beginPath(); c.arc(x, y, 26 + f * 130, 0, 7); c.stroke(); c.globalAlpha = 1; }
    const cheer = still.matches ? 0 : Math.max(0, 1 - (clock - (m.cheer ?? -9)) / 0.7);
    upright(x, y, v.tall ? 1.05 : 1, () => {
      c.translate(0, -Math.abs(Math.sin(cheer * 9)) * 12 * cheer);
      c.lineJoin = 'round'; c.lineCap = 'round'; c.lineWidth = 3.5; c.strokeStyle = INK;
      c.fillStyle = 'rgba(43,27,51,.18)'; c.beginPath(); c.ellipse(8, 33, 30, 7, 0, 0, 7); c.fill();
      if (g.rules.includes('rover')) {
        c.fillStyle = PAPER; c.beginPath(); c.rect(-24, 18, 48, 11); c.fill(); c.stroke();
        for (const q of [-17, 0, 17]) { disc(q, 30, 7.5, INK, null); disc(q, 30, 2.6, PAPER, null); }
      } else { c.fillStyle = '#8fa9b3'; c.beginPath(); c.moveTo(-17, 31); c.lineTo(17, 31); c.lineTo(6, 6); c.lineTo(-6, 6); c.closePath(); c.fill(); c.stroke(); }
    });
    const a = aim[p.id] ?? (p.id ? Math.PI : 0), kick = still.matches ? 0 : Math.max(0, 1 - f / 0.18) * 7;
    c.save(); c.translate(x, y); c.rotate(a); c.translate(-kick, 0);
    c.lineWidth = 3.5; c.strokeStyle = INK; c.lineJoin = 'round';
    c.beginPath(); c.arc(14, 0, 29, Math.PI / 2 + 0.2, Math.PI * 1.5 - 0.2); c.closePath(); c.fillStyle = col; c.fill(); c.stroke();
    c.beginPath(); c.ellipse(9, 0, 8, 28, 0, 0, 7); c.fillStyle = PAPER; c.fill(); c.stroke();
    c.beginPath(); c.moveTo(9, 0); c.lineTo(30, 0); c.stroke();
    disc(32, 0, f < 0.15 ? 9 : 6, f < 0.15 ? PAPER : col, INK, 3);
    c.restore();
    const sad = clock - (m.sulk ?? -9) < 0.8;
    upright(x - Math.cos(a) * 5, y - Math.sin(a) * 5, 1, () => { eyes(7, 6, Math.cos(a), Math.sin(a), { shut: blink(p.id) || cheer > 0, wide: sad ? 1.2 : 1 }); });
  }

  function gem(o, g) {
    const duel = g.players.length > 1;
    const r = Math.max(21, px(15)), value = valueFor(g.players[0], o);
    if (o.comet) {
      const l = Math.hypot(o.vx, o.vy), ux = o.vx / l, uy = o.vy / l;
      for (const [w, len, col] of [[r * 0.95, 150, INK], [r * 0.8, 140, SIDES[0]], [r * 0.42, 95, PAPER]]) {
        c.beginPath(); c.moveTo(o.x - uy * w, o.y + ux * w); c.lineTo(o.x + uy * w, o.y - ux * w); c.lineTo(o.x - ux * len, o.y - uy * len); c.closePath(); c.fillStyle = col; c.fill();
      }
    }
    const n = o.comet ? 14 : duel ? 6 : { 10: 4, 25: 6, 60: 8, 120: 12 }[value], deep = o.comet ? 6 : duel ? 5 : { 10: 4, 25: 5, 60: 7, 120: 10 }[value];
    const outline = (dx, dy) => {
      c.beginPath();
      for (let i = 0; i < n * 2; i++) {
        const a = i / n * Math.PI + (still.matches ? 0 : clock * 0.3), q = r + (i % 2 ? 0 : deep);
        c.lineTo(o.x + dx + Math.cos(a) * q, o.y + dy + Math.sin(a) * q);
      }
      c.closePath(); c.lineJoin = 'round';
    };
    const [sx, sy] = v.tall ? [-6, 4] : [4, 6];
    outline(sx, sy); c.fillStyle = 'rgba(43,27,51,.2)'; c.fill();
    outline(0, 0); c.fillStyle = PAPER; c.fill();
    // One shaded side, and a glint now and then.
    c.save(); c.clip(); c.fillStyle = o.comet ? '#f5c13d' : { 10: '#f1dfb8', 25: '#cfe3d6', 60: '#bfdcea', 120: '#f3c3cf' }[value];
    c.beginPath(); c.arc(o.x - sx * 1.4, o.y - sy * 1.4, r + deep, 0, 7); c.rect(o.x + 80, o.y - 80, -160, 160); c.fill('evenodd'); c.restore();
    outline(0, 0); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
    const size = Math.max(19, px(14));
    if (!duel) return label(String(gemValue(g, g.players[0], o)), o.x, o.y + (v.tall ? 0 : 1), size, INK);
    // Each player reads the number facing their own dish.
    label(String(gemValue(g, g.players[0], o)), o.x - (v.tall ? 11 : 0), o.y - (v.tall ? 0 : 9), size * 0.88, SIDES[0], {}, true);
    label(String(gemValue(g, g.players[1], o)), o.x + (v.tall ? 11 : 0), o.y + (v.tall ? 0 : 10), size * 0.88, SIDES[1], { side: 1 }, true);
  }

  // The cargo of a lost probe: a crate on a slowly emptying ring.
  function wreck(o, g) {
    const bob = still.matches ? 0 : Math.sin(clock * 3) * 0.12;
    if (o.life < 5 && Math.floor(clock * 3) % 2 && !still.matches) c.globalAlpha = 0.5;
    c.lineWidth = 5; c.strokeStyle = g.players.length > 1 ? INK : SIDES[0];
    c.beginPath(); c.arc(o.x, o.y, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * o.life / WRECK_LIFE); c.stroke();
    c.save(); c.translate(o.x, o.y); c.rotate(bob + 0.1);
    c.fillStyle = PAPER; c.strokeStyle = INK; c.lineWidth = 4; c.lineJoin = 'round';
    c.beginPath(); c.rect(-25, -18, 50, 36); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(-25, -10); c.lineTo(-16, -18); c.moveTo(25, 10); c.lineTo(16, 18); c.stroke();
    c.restore();
    label(String(haulValue(o.cargo, g.players[0].gear.haul)), o.x, o.y + 1, Math.max(18, px(14)), INK);
    c.globalAlpha = 1;
  }

  function spy(o) {
    c.save(); c.translate(o.x, o.y);
    if (v.tall) c.rotate(Math.PI / 2);
    c.lineWidth = 4; c.strokeStyle = INK; c.lineCap = 'round';
    for (const q of [-1, 1]) {
      c.beginPath(); c.moveTo(q * 9, -12); c.lineTo(q * 17, -27); c.stroke();
      c.beginPath(); c.arc(q * 17, -28, 5, 0, 7); c.fillStyle = o.busy > 0 ? SIDES[0] : PAPER; c.fill(); c.stroke();
    }
    disc(0, 0, 18, SPY, INK, 4);
    disc(0, 0, 10, PAPER, null);
    c.restore();
    disc(o.x + Math.cos(o.ang) * 4, o.y + Math.sin(o.ang) * 4, 5, INK, null);
    if (o.busy > 0) arrow(o.x + Math.cos(o.ang) * 34, o.y + Math.sin(o.ang) * 34, o.ang, 11, SIDES[0]);
  }

  // A wedge at the rim shows where a rock is about to come in, and how soon.
  function warning(o) {
    const k = 1 - o.wait / WARN, a = Math.atan2(o.vy, o.vx), size = (15 + o.r * 0.35) * (0.7 + 0.4 * k);
    const pop = still.matches ? 0 : Math.max(0, Math.sin(clock * (6 + k * 8))) * 5;
    c.save(); c.translate(o.gate.x + Math.cos(a) * (14 + pop), o.gate.y + Math.sin(a) * (14 + pop)); c.rotate(a);
    c.beginPath(); c.moveTo(size, 0); c.lineTo(-size * 0.7, -size); c.lineTo(-size * 0.3, 0); c.lineTo(-size * 0.7, size); c.closePath();
    c.lineJoin = 'round'; c.lineWidth = 7; c.strokeStyle = PAPER; c.stroke(); c.fillStyle = INK; c.fill();
    c.restore();
  }

  function storm() {
    if (gust <= 0.01) return;
    c.globalAlpha = 0.35 * gust; c.strokeStyle = PAPER; c.lineWidth = 5; c.lineCap = 'round';
    const run = still.matches ? 0 : clock * 260;
    for (let i = 0; i < 26; i++) {
      const y = (i * 137.5) % H, l = 60 + (i * 53) % 90, x = W + 100 - ((run * (0.7 + (i % 4) * 0.15) + i * 211) % (W + 260));
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l / 2, y + (i % 2 ? 9 : -9), x + l, y); c.stroke();
    }
    c.globalAlpha = 1;
  }

  function relay(o) {
    const on = o.owner >= 0, col = on ? SIDES[o.owner] : PAPER;
    c.beginPath();
    for (let i = 0; i < 6; i++) c.lineTo(o.x + Math.cos(i * Math.PI / 3) * 17, o.y + Math.sin(i * Math.PI / 3) * 17);
    c.closePath(); c.fillStyle = col; c.fill(); c.lineJoin = 'round'; c.lineWidth = 3.5; c.strokeStyle = INK; c.stroke();
    if (on && !still.matches) { const k = (clock * 1.4) % 1; c.globalAlpha = 1 - k; c.lineWidth = 3; c.beginPath(); c.arc(o.x, o.y, 26 + k * 24, 0, 7); c.stroke(); c.globalAlpha = 1; }
    c.lineWidth = 3.5;
    for (const q of [-1, 1]) { c.beginPath(); c.arc(o.x, o.y, 25, q > 0 ? -0.6 : Math.PI - 0.6, q > 0 ? 0.6 : Math.PI + 0.6); c.stroke(); }
    disc(o.x, o.y, 5, on ? PAPER : INK, null);
    if (on) { c.lineWidth = 5; c.strokeStyle = col; c.beginPath(); c.arc(o.x, o.y, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * o.life / o.full); c.stroke(); }
  }

  // Boulders with a temper: they gape when an order comes near, and chew when they got one.
  function rock(r, g) {
    const s = rockShape(r), a = r.rot, [sx, sy] = v.tall ? [-9, 6] : [6, 9];
    const path = (dx, dy, k2) => { c.beginPath(); for (const [t, k] of s.pts) c.lineTo(r.x + dx + Math.cos(t + a) * r.r * k * k2, r.y + dy + Math.sin(t + a) * r.r * k * k2); c.closePath(); };
    path(sx, sy, 1); c.fillStyle = 'rgba(43,27,51,.22)'; c.fill();
    path(0, 0, 1); c.fillStyle = ROCK; c.fill();
    c.save(); c.clip(); disc(r.x - sx * r.r * 0.05, r.y - sy * r.r * 0.05, r.r * 0.78, ROCK_LIGHT, null);
    for (const [hx, hy, hr] of s.holes) disc(r.x + (hx * Math.cos(a) - hy * Math.sin(a)) * r.r, r.y + (hx * Math.sin(a) + hy * Math.cos(a)) * r.r, hr * r.r * 0.8, ROCK, null);
    c.restore();
    path(0, 0, 1); c.lineJoin = 'round'; c.lineWidth = 3.5; c.strokeStyle = INK; c.stroke();
    if (r.r < 17) return;
    const prey = g.pulses.find((q) => dist(q, r) < r.r + 70), fed = r.fed !== undefined && g.t - r.fed < 0.9;
    const look = prey ?? g.players[0];
    upright(r.x, r.y, r.r / 30, () => {
      c.translate(0, -5); eyes(8, 6, look.x - r.x, look.y - r.y, { shut: fed || blink(r.id) });
      c.lineWidth = 2.6; c.strokeStyle = INK; c.lineCap = 'round';
      for (const q of [-1, 1]) { c.beginPath(); c.moveTo(q * 15, -11); c.lineTo(q * 4, -7); c.stroke(); }
      if (prey && !fed) { c.beginPath(); c.ellipse(0, 13, 7, 6, 0, 0, 7); c.fillStyle = INK; c.fill(); } else {
        const w = fed ? 4 + Math.abs(Math.sin(clock * 14)) * 4 : 6;
        c.beginPath(); c.moveTo(-w, 13); c.quadraticCurveTo(0, fed ? 17 : 10, w, 13); c.stroke();
      }
    });
  }

  function geyser(o, g) {
    const now = geyserState(g, o), t = (g.since + o.at) % GEYSER.period, near = now === 1 ? (t - (GEYSER.period - GEYSER.blow - GEYSER.warn)) / GEYSER.warn : 0;
    c.setLineDash([4, 9]); c.lineCap = 'round'; c.lineWidth = 3; c.strokeStyle = 'rgba(43,27,51,.45)';
    c.beginPath(); c.arc(o.x, o.y, GEYSER.r, 0, 7); c.stroke(); c.setLineDash([]);
    if (now === 1) { c.globalAlpha = 0.55; disc(o.x, o.y, GEYSER.r * near, '#bfdcea', null); c.globalAlpha = 1; }
    const jig = now === 1 && !still.matches ? Math.sin(clock * 40) * 2 * near : 0;
    upright(o.x + jig, o.y, 1, () => {
      c.lineJoin = 'round'; c.lineWidth = 3; c.strokeStyle = INK;
      c.fillStyle = '#b5654a'; c.beginPath(); c.moveTo(-23, 15); c.quadraticCurveTo(-11, 9, -10, -5); c.lineTo(10, -5); c.quadraticCurveTo(11, 9, 23, 15); c.quadraticCurveTo(0, 23, -23, 15); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.ellipse(0, -5, 10, 4.5, 0, 0, 7); c.fillStyle = INK; c.fill();
      if (now === 1) for (let i = 0; i < 3; i++) { const k = ((still.matches ? 0.5 : clock * 1.8) + i / 3) % 1; disc((i - 1) * 7, -8 - k * 15, 3 + near * 3, PAPER, INK, 2); }
    });
    if (now !== 2) return;
    // Everything the plume covers is solid, so it fills the whole ring.
    c.beginPath();
    for (let i = 0; i <= 20; i++) { const a = i / 20 * Math.PI * 2, q = GEYSER.r * (i % 2 ? 0.88 : 1.06) + (still.matches ? 0 : Math.sin(clock * 22 + i * 2) * 2); c.lineTo(o.x + Math.cos(a) * q, o.y + Math.sin(a) * q); }
    c.closePath(); c.lineJoin = 'round'; c.fillStyle = '#bfdcea'; c.fill(); c.lineWidth = 3.5; c.strokeStyle = INK; c.stroke();
    for (let i = 0; i < 6; i++) { const k = ((still.matches ? 0.4 : clock * 1.6) + i / 6) % 1, a = i * 2.4; disc(o.x + Math.cos(a) * k * 26, o.y + Math.sin(a) * k * 26, 9 - k * 4, PAPER, null); }
  }

  function dustCloud(d) {
    const drift = still.matches ? 0 : Math.sin(clock * 0.8 + d.x) * 4;
    const blob = (k) => { c.beginPath(); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; c.moveTo(d.x + Math.cos(a) * d.r * 0.66 * k + d.r * 0.36 * k, d.y + Math.sin(a) * d.r * 0.66 * k); c.arc(d.x + Math.cos(a) * d.r * 0.66 * k, d.y + Math.sin(a) * d.r * 0.66 * k, d.r * 0.36 * k, 0, 7); } c.moveTo(d.x + d.r * 0.7 * k, d.y); c.arc(d.x, d.y, d.r * 0.7 * k, 0, 7); };
    blob(1); c.lineWidth = 6; c.strokeStyle = 'rgba(43,27,51,.55)'; c.stroke();
    c.fillStyle = '#c2a06e'; c.fill();
    c.lineWidth = 3; c.lineCap = 'round'; c.strokeStyle = 'rgba(255,246,224,.6)';
    for (const [dx, dy, l] of [[-0.35, -0.3, 0.5], [0.05, 0.05, 0.6], [-0.45, 0.38, 0.45]]) { const x = d.x + dx * d.r + drift, y = d.y + dy * d.r; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l * d.r * 0.5, y - 9, x + l * d.r, y); c.stroke(); }
  }

  // An order is a little letter with wings. Its arrow says what it will tell the probe.
  function letter(q, p, g) {
    const r = Math.max(14, px(10)) * (q.echo ? 0.75 : 1), to = q.via ?? p, a = Math.atan2(to.y - q.y, to.x - q.x);
    const slow = g.dust.some((d) => dist(d, q) < d.r), flap = still.matches ? 0.5 : Math.sin(clock * (slow ? 12 : 32) + q.id);
    c.save(); c.translate(q.x, q.y); c.rotate(a); c.scale(r / 14, r / 14);
    c.lineJoin = 'round'; c.lineWidth = 2.6; c.strokeStyle = INK;
    for (const k of [-1, 1]) {
      c.beginPath(); c.moveTo(3, k * 9); c.quadraticCurveTo(-2, k * (22 + flap * 6), -15, k * (23 + flap * 7)); c.quadraticCurveTo(-13, k * 14, -8, k * 9); c.closePath(); c.fillStyle = PAPER; c.fill(); c.stroke();
    }
    c.restore();
    disc(q.x, q.y, r, PAPER, INK, 3);
    arrow(q.x, q.y, q.cmd.type === 'head' ? q.cmd.ang : Math.atan2(q.cmd.y - p.y, q.cmd.x - p.x), r * 0.72, SIDES[q.owner]);
  }

  function probe(p, g, text) {
    const trail = trails[p.id], col = SIDES[p.id], m = mood[p.id], flying = p.state === 'fly';
    trail.forEach((q, i) => { if (i % 5 === 0 && i > 6) { c.globalAlpha = 0.55 * Math.max(0, 1 - i / 90); disc(q.x, q.y, 4 * Math.max(0, 1 - i / 120), col, null); } });
    c.globalAlpha = 1;
    p.cargo.forEach((val, i) => {
      const q = trail[Math.min(trail.length - 1, 14 + i * 10)];
      if (q) disc(q.x, q.y, 7 + Math.min(5, val / 25), PAPER, INK, 2.5);
    });
    const threat = flying && doomed(g, p, 1.1);
    const since = clock - (m.pop ?? -9), pop = still.matches || since > 0.35 ? 0 : Math.sin(since / 0.35 * Math.PI * 2) * (1 - since / 0.35) * 0.28;
    const k = Math.max(1.15, px(0.85)), [kx, ky] = { hauler: [1.05, 1.4], express: [1.2, 0.88] }[g.gear] ?? [1, 1];
    const ghost = p.safe > 0 && !still.matches && Math.floor(clock * 14) % 2;
    if (flying) { const [sx, sy] = v.tall ? [-14, 10] : [10, 14]; c.save(); c.translate(p.x + sx, p.y + sy); c.rotate(p.ang); c.scale(k * kx, k * ky); c.beginPath(); c.ellipse(1, 0, 19, 8, 0, 0, 7); c.fillStyle = 'rgba(43,27,51,.2)'; c.fill(); c.restore(); }
    if (p.parts.includes('magnet') && flying) { c.setLineDash([2, 12]); c.lineCap = 'round'; c.lineWidth = 3; c.strokeStyle = SIDES[0]; c.beginPath(); c.arc(p.x, p.y, 62, 0, 7); c.stroke(); c.setLineDash([]); }
    c.globalAlpha = ghost ? 0.5 : 1;
    c.save(); c.translate(p.x, p.y);
    if (p.hold > 0 && !still.matches) c.translate(0, Math.sin(clock * 10) * 2);
    c.rotate(p.ang); c.scale(k * kx * (1 + pop), k * ky * (1 - pop));
    c.lineJoin = 'round'; c.lineWidth = 3; c.strokeStyle = INK;
    if (flying && p.hold <= 0) {
      const l = (p.homing && p.parts.includes('tailwind') ? 16 : 0) + Math.sin(clock * 30) * 4;
      c.beginPath(); c.moveTo(-13, -6); c.lineTo(-25 - l, 0); c.lineTo(-13, 6); c.closePath(); c.fillStyle = '#f5c13d'; c.fill(); c.stroke();
    }
    c.beginPath(); c.moveTo(-3, 0); c.lineTo(-17, -16); c.lineTo(-15, 0); c.lineTo(-17, 16); c.closePath(); c.fillStyle = PAPER; c.fill(); c.stroke();
    c.beginPath(); c.moveTo(24, 0); c.quadraticCurveTo(10, -15, -13, -8); c.lineTo(-13, 8); c.quadraticCurveTo(10, 15, 24, 0); c.closePath();
    c.fillStyle = col; c.fill();
    c.save(); c.clip(); c.fillStyle = 'rgba(43,27,51,.2)'; c.fillRect(-20, 3, 50, 14); c.restore();
    c.stroke();
    if (p.bumper) { c.lineWidth = 5; c.strokeStyle = '#f5c13d'; c.beginPath(); c.arc(4, 0, 23, -0.9, 0.9); c.stroke(); c.lineWidth = 1.5; c.strokeStyle = INK; c.beginPath(); c.arc(4, 0, 26.5, -0.9, 0.9); c.stroke(); }
    c.restore();
    // The pilot looks where the current order leads, and gets big eyes when that ends badly.
    const face = { x: p.x + Math.cos(p.ang) * 3 * k, y: p.y + Math.sin(p.ang) * 3 * k };
    const heading = p.goal ? Math.atan2(p.goal.y - p.y, p.goal.x - p.x) : p.ang;
    upright(face.x, face.y, k, () => eyes(5, 5, Math.cos(heading), Math.sin(heading), {
      shut: !threat && (blink(5 + p.id) || clock - (m.glad ?? -9) < 0.45), wide: threat ? 1.35 : 1, dizzy: clock - (m.dizzy ?? -9) < 0.9,
    }));
    // Round mark for player 1, diamond for player 2: never colour alone.
    if (g.players.length > 1) {
      const tx = p.x - Math.cos(p.ang) * 13 * k, ty = p.y - Math.sin(p.ang) * 13 * k;
      c.lineWidth = 2.5; c.strokeStyle = INK; c.fillStyle = col; c.beginPath();
      if (p.id) { c.moveTo(tx, ty - 9); c.lineTo(tx + 9, ty); c.lineTo(tx, ty + 9); c.lineTo(tx - 9, ty); c.closePath(); } else c.arc(tx, ty, 7, 0, 7);
      c.fill(); c.stroke();
    }
    c.globalAlpha = 1;
    if (!flying || dist(p, p.dish) < HOME_R + 12) return;
    // About to hit something: will the order still make it?
    if (threat) {
      const beat = still.matches ? 0 : (Math.sin(clock * 16) + 1) * 3;
      for (const [w, line] of [[9, PAPER], [5, SIDES[p.id]]]) { c.lineWidth = w; c.strokeStyle = line; c.setLineDash([14, 9]); c.beginPath(); c.arc(p.x, p.y, Math.max(36, px(22)) + beat, 0, 7); c.stroke(); }
      c.setLineDash([]);
    }
    const size = Math.max(20, px(15)), off = Math.max(42, px(26));
    let lx = p.x, ly = p.y;
    if (v.tall) ly += (p.y > H - 100 ? -1 : 1) * (off + size * 0.7); else ly += (p.y > H - 76 ? -1 : 1) * off;
    label(text, lx, ly, size, INK, { side: p.id, halo: PAPER }, g.players.length > 1);
  }

  v.draw = (g, dt, words) => {
    clock += dt;
    const duel = g.players.length > 1;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = bands[4];
    c.fillRect(0, 0, v.w, v.h);
    shake = Math.max(0, shake - dt);
    slide = Math.max(0, slide - dt / 0.55);
    const jolt = shake * 16;
    c.translate(v.ox + Math.sin(clock * 70) * jolt, v.oy + Math.cos(clock * 57) * jolt);
    c.scale(v.s, v.s);
    if (v.tall) { c.translate(0, W); c.rotate(-Math.PI / 2); }
    c.save();
    c.beginPath(); c.rect(0, 0, W, H); c.clip();
    if (slide > 0) { c.fillStyle = bands[4]; c.fillRect(0, 0, W, H); c.translate(slide * slide * slide * W, 0); }   // the new region rolls in
    c.fillStyle = bands[duel ? 0 : 3]; c.fillRect(0, 0, W, H);
    if (!duel) for (let z = 2; z >= 0; z--) disc(g.players[0].dish.x, g.players[0].dish.y, ZONE * (z + 1), bands[z], 'rgba(43,27,51,.35)', 2);
    else {
      disc(g.players[0].dish.x, H / 2, ZONE, bands[1], null); disc(g.players[1].dish.x, H / 2, ZONE, bands[1], null);
      c.setLineDash([10, 14]); c.lineWidth = 2; c.strokeStyle = 'rgba(43,27,51,.35)';
      c.beginPath(); c.moveTo(W / 2, 0); c.lineTo(W / 2, H); c.stroke(); c.setLineDash([]);
    }
    gust += (((g.storm > 0) ? 1 : 0) - gust) * Math.min(1, dt * 4);
    if (gust > 0.01) { c.globalAlpha = gust * 0.3; c.fillStyle = SIDES[0]; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
    ground(g);
    for (const d of g.dust) dustCloud(d);
    storm();
    if (g.coming?.type === 'comet') {
      const { from, to } = g.coming;
      c.setLineDash([4, 18]); c.lineDashOffset = still.matches ? 0 : -clock * 60; c.lineCap = 'round'; c.lineWidth = 6; c.strokeStyle = PAPER;
      c.beginPath(); c.moveTo(from.x, from.y); c.lineTo(to.x, to.y); c.stroke(); c.setLineDash([]); c.lineDashOffset = 0;
    }
    for (const p of g.players) for (const r of g.rocks) shadow(p.dish, r, duel ? 'rgba(70,20,40,.10)' : 'rgba(70,20,40,.20)');
    if (!duel) {
      const d = g.players[0].dish, size = Math.max(18, px(14));
      for (let z = 1; z <= 3; z++) {       // right on its ring, wherever the antenna stands
        const R = ZONE * z, dy = Math.min(R * 0.62, H - (v.tall ? 48 : 34) - d.y);
        label(words.rings[z - 1], d.x + Math.sqrt(R * R - dy * dy), d.y + dy, size, 'rgba(43,27,51,.8)', { halo: bands[z - 1] });
      }
    }
    for (const p of g.players) dish(p, g);
    for (const p of g.players) {
      if (p.state !== 'fly') continue;
      const l = link(g, p), col = duel ? SIDES[p.id] : PAPER;
      if (l.relay) { leg(g, p.dish, l.relay, col); leg(g, l.relay, p, col); } else leg(g, p.dish, p, col);
    }
    for (const o of g.geysers) geyser(o, g);
    for (const o of g.relays) relay(o);
    for (const o of g.gems) gem(o, g);
    for (const o of g.wrecks) wreck(o, g);
    for (const r of g.rocks) rock(r, g);
    for (const o of g.rocks) if (o.wait > 0 && o.gate) warning(o);
    for (const o of g.spies) spy(o);
    // Where tapped orders point to: only the spot, never the path.
    for (const q of g.pulses) {
      if (q.cmd.type !== 'goto') continue;
      c.lineWidth = 3; c.strokeStyle = SIDES[q.owner];
      c.beginPath(); c.arc(q.cmd.x, q.cmd.y, 12, 0, 7); c.moveTo(q.cmd.x - 18, q.cmd.y); c.lineTo(q.cmd.x + 18, q.cmd.y); c.moveTo(q.cmd.x, q.cmd.y - 18); c.lineTo(q.cmd.x, q.cmd.y + 18); c.stroke();
    }
    for (const p of g.players) {
      const t = trails[p.id];
      if (p.state !== 'fly') t.length = 0;
      else if (!t.length || dist(t[0], p) > 2) { t.unshift({ x: p.x, y: p.y }); if (t.length > 160) t.pop(); }
      if (p.state !== 'dead') probe(p, g, words.delays[p.id]);
      sendFlash[p.id] += dt;
    }
    for (const q of g.pulses) letter(q, g.players[q.owner], g);
    fx = fx.filter((f) => {
      f.t += dt;
      if (f.t >= f.life) return false;
      const k = f.t / f.life;
      f.x += f.vx * dt; f.y += f.vy * dt;
      c.globalAlpha = Math.min(1, 2 * (1 - k));
      if (f.text) {
        const size = f.big ? Math.max(40, px(26)) : Math.max(22, px(15)), up = 24 + k * 34, side = duel && f.player ? -1 : 1;
        // Keep the whole word on the field; it runs along x lying down, along y standing up.
        c.font = `700 ${size}px ${WORDS}`;
        const half = c.measureText(f.text).width / 2 + 24, m = v.tall ? 70 : half, my = v.tall ? half : 70;
        label(f.text, Math.max(m, Math.min(W - m, f.x + (v.tall ? up * side : 0))), Math.max(my, Math.min(H - my, f.y - (v.tall ? 0 : up))), size, f.color ?? (f.big ? SIDES[f.player] : INK), { side: f.player, halo: PAPER }, duel);
      } else if (f.cross) cross(f.x, f.y, 12 + k * 8, f.color);
      else if (f.ring) { c.lineWidth = 5; c.strokeStyle = f.color; c.beginPath(); c.arc(f.x, f.y, 10 + f.ring * k, 0, 7); c.stroke(); }
      else disc(f.x, f.y, f.size * (1 - k * 0.6), f.color, null);
      c.globalAlpha = 1;
      return true;
    });
    c.restore();
    // The edge is deadly, so it looks like a warning tape.
    c.lineWidth = 12; c.strokeStyle = INK; c.strokeRect(6, 6, W - 12, H - 12);
    c.setLineDash([16, 16]); c.lineWidth = 5; c.strokeStyle = bands[0]; c.strokeRect(6, 6, W - 12, H - 12); c.setLineDash([]);
  };
  return v;
}

