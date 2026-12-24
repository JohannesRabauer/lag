// Draws the field like a mid-century poster: flat mustard sky, ink rocks, paper-white signals.
import { W, H, ZONE, HOME_R, RELAY_LIFE, WRECK_LIFE, WARN, link, valueFor, gemValue, haulValue, doomed, dist, segDist, rng } from './sim.js';

export const INK = '#2a1733', PAPER = '#fff7e2', SIDES = ['#d13a1e', '#0b6a72'];
const SPY = '#7b3f86';
const BANDS = ['#f3cc62', '#efbc4a', '#eaa938', '#e4942c'];
const FONT = '"Avenir Next", Futura, "Century Gothic", "Trebuchet MS", system-ui, sans-serif';

export function createView(canvas) {
  const c = canvas.getContext('2d');
  const v = { c, s: 1, ox: 0, oy: 0, tall: false, w: 0, h: 0 };
  let dpr = 1, fx = [], trails = [[], []], sendFlash = [9, 9], aim = [null, null], shake = 0, clock = 0, gust = 0;
  const shapes = new Map();
  const specks = (() => { const q = rng(7); return Array.from({ length: 90 }, () => [q() * W, q() * H, 1.2 + q() * 2.2]); })();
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
  v.toScreen = (p) => (v.tall ? { x: v.ox + p.y * v.s, y: v.oy + (W - p.x) * v.s } : { x: v.ox + p.x * v.s, y: v.oy + p.y * v.s });
  v.toWorld = (p) => (v.tall ? { x: W - (p.y - v.oy) / v.s, y: (p.x - v.ox) / v.s } : { x: (p.x - v.ox) / v.s, y: (p.y - v.oy) / v.s });
  v.toWorldAngle = (a) => (v.tall ? a + Math.PI / 2 : a);
  v.reset = () => { fx = []; trails = [[], []]; sendFlash = [9, 9]; aim = [null, null]; shake = 0; };

  v.event = (e, g, text) => {
    const calm = still.matches;
    if (e.type === 'sent') {
      sendFlash[e.player] = 0;
      const d = g.players[e.player].dish;
      aim[e.player] = e.cmd.type === 'head' ? e.cmd.ang : Math.atan2(e.cmd.y - d.y, e.cmd.x - d.x);
    }
    const puff = (n, color, speed, size) => {
      if (calm) n = Math.ceil(n / 4);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 7, q = speed * (0.3 + Math.random());
        fx.push({ x: e.x, y: e.y, vx: Math.cos(a) * q, vy: Math.sin(a) * q, t: 0, life: 0.4 + Math.random() * 0.5, size, color });
      }
    };
    if (e.type === 'crash') { puff(26, INK, 130, 6); puff(12, SIDES[e.player], 90, 8); if (!calm) shake = 0.35; }
    const say = (life, color) => fx.push({ x: e.x, y: e.y, vx: 0, vy: 0, t: 0, life, text, big: true, player: e.player, color });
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
  function label(text, x, y, size, color, { side = 0, bold = true, align = 'center', halo = null } = {}, duel) {
    c.save();
    c.translate(x, y);
    if (v.tall) c.rotate(Math.PI / 2 + (duel && side === 1 ? Math.PI : 0));
    c.font = `${bold ? 700 : 500} ${size}px ${FONT}`;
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
    for (const r of g.rocks) {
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

  function dish(p, g) {
    const { x, y } = p.dish, f = sendFlash[p.id], col = SIDES[p.id];
    c.setLineDash([5, 9]); c.lineWidth = 2.5; c.strokeStyle = col;
    c.beginPath(); c.arc(x, y, HOME_R, 0, 7); c.stroke(); c.setLineDash([]);
    if (p.cargo.length && p.state === 'fly') { c.globalAlpha = 0.25; disc(x, y, HOME_R, PAPER, null); c.globalAlpha = 1; }
    if (f < 0.3) { c.globalAlpha = 1 - f / 0.3; c.lineWidth = 6; c.strokeStyle = PAPER; c.beginPath(); c.arc(x, y, 26 + f * 130, 0, 7); c.stroke(); c.globalAlpha = 1; }
    const a = aim[p.id] ?? (p.id ? Math.PI : 0);
    c.save(); c.translate(x, y);
    c.fillStyle = INK;
    c.beginPath(); c.moveTo(-16, 26); c.lineTo(16, 26); c.lineTo(5, 0); c.lineTo(-5, 0); c.closePath(); if (!v.tall) c.fill();
    c.rotate(a);
    c.beginPath(); c.arc(16, 0, 27, Math.PI / 2 + 0.25, Math.PI * 1.5 - 0.25); c.closePath();
    c.fillStyle = col; c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.lineJoin = 'round'; c.stroke();
    c.beginPath(); c.moveTo(8, 0); c.lineTo(28, 0); c.stroke();
    disc(30, 0, f < 0.15 ? 9 : 6, f < 0.15 ? PAPER : col);
    c.restore();
  }

  function gem(o, g) {
    const duel = g.players.length > 1;
    const r = Math.max(21, px(12)), value = valueFor(g.players[0], o);
    if (o.comet) {
      const l = Math.hypot(o.vx, o.vy), ux = o.vx / l, uy = o.vy / l;
      for (const [w, len, col] of [[r * 0.95, 150, INK], [r * 0.8, 140, SIDES[0]], [r * 0.42, 95, PAPER]]) {
        c.beginPath(); c.moveTo(o.x - uy * w, o.y + ux * w); c.lineTo(o.x + uy * w, o.y - ux * w); c.lineTo(o.x - ux * len, o.y - uy * len); c.closePath(); c.fillStyle = col; c.fill();
      }
    }
    const n = o.comet ? 14 : duel ? 6 : { 10: 4, 25: 6, 60: 8, 120: 12 }[value], deep = o.comet ? 6 : duel ? 5 : { 10: 4, 25: 5, 60: 7, 120: 10 }[value];
    c.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = i / n * Math.PI + clock * 0.3, q = r + (i % 2 ? 0 : deep);
      c.lineTo(o.x + Math.cos(a) * q, o.y + Math.sin(a) * q);
    }
    c.closePath(); c.lineJoin = 'round';
    c.fillStyle = PAPER; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
    const size = Math.max(17, px(11));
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
    c.beginPath(); c.rect(-23, -17, 46, 34); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(-23, -10); c.lineTo(-15, -17); c.moveTo(23, 10); c.lineTo(15, 17); c.stroke();
    c.restore();
    label(String(haulValue(o.cargo, g.players[0].gear.haul)), o.x, o.y + 1, Math.max(17, px(11)), INK);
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
    c.closePath(); c.fillStyle = col; c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke();
    c.lineWidth = 4;
    for (const q of [-1, 1]) { c.beginPath(); c.arc(o.x, o.y, 25, q > 0 ? -0.6 : Math.PI - 0.6, q > 0 ? 0.6 : Math.PI + 0.6); c.stroke(); }
    disc(o.x, o.y, 5, on ? PAPER : INK, null);
    if (on) { c.lineWidth = 5; c.strokeStyle = col; c.beginPath(); c.arc(o.x, o.y, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * o.life / RELAY_LIFE); c.stroke(); }
  }

  function probe(p, g, text) {
    const trail = trails[p.id], col = SIDES[p.id];
    trail.forEach((q, i) => { if (i % 5 === 0 && i > 6) { c.globalAlpha = 0.55 * Math.max(0, 1 - i / 90); disc(q.x, q.y, 4 * Math.max(0, 1 - i / 120), col, null); } });
    c.globalAlpha = 1;
    p.cargo.forEach((val, i) => {
      const q = trail[Math.min(trail.length - 1, 12 + i * 10)];
      if (q) disc(q.x, q.y, 7 + Math.min(5, val / 25), PAPER, INK, 2.5);
    });
    c.save(); c.translate(p.x, p.y); c.rotate(p.ang);
    const k = Math.max(1, px(0.72)), [kx, ky] = { hauler: [1.1, 1.45], express: [1.2, 0.85] }[g.gear] ?? [1, 1]; c.scale(k * kx, k * ky);
    c.lineJoin = 'round'; c.lineWidth = 3; c.strokeStyle = INK;
    if (p.state === 'fly') { c.beginPath(); c.moveTo(-12, -5); c.lineTo(-22 - Math.sin(clock * 30) * 4, 0); c.lineTo(-12, 5); c.closePath(); c.fillStyle = PAPER; c.fill(); c.stroke(); }
    c.beginPath(); c.moveTo(-4, 0); c.lineTo(-15, -14); c.lineTo(-15, 14); c.closePath(); c.fillStyle = INK; c.fill(); c.stroke();
    c.beginPath(); c.moveTo(21, 0); c.quadraticCurveTo(8, -12, -12, -7); c.lineTo(-12, 7); c.quadraticCurveTo(8, 12, 21, 0); c.closePath();
    c.fillStyle = col; c.fill(); c.stroke();
    // Player 1 carries a dot, player 2 a stripe: never colour alone.
    if (p.id) { c.lineWidth = 4; c.strokeStyle = PAPER; c.beginPath(); c.moveTo(1, -6); c.lineTo(1, 6); c.stroke(); } else disc(3, 0, 3.6, PAPER, null);
    c.restore();
    if (p.state !== 'fly') return;
    // About to hit something: will the order still make it?
    if (doomed(g, p, 1.1)) {
      const beat = still.matches ? 0 : (Math.sin(clock * 16) + 1) * 3;
      for (const [w, col] of [[9, PAPER], [5, SIDES[p.id]]]) { c.lineWidth = w; c.strokeStyle = col; c.setLineDash([14, 9]); c.beginPath(); c.arc(p.x, p.y, Math.max(32, px(20)) + beat, 0, 7); c.stroke(); }
      c.setLineDash([]);
    }
    const size = Math.max(19, px(13)), off = Math.max(36, px(23));
    let lx = p.x, ly = p.y;
    if (v.tall) ly += (p.y > H - 90 ? -1 : 1) * (off + size * 0.6); else ly += (p.y > H - 70 ? -1 : 1) * off;
    label(text, lx, ly, size, INK, { side: p.id, halo: PAPER }, g.players.length > 1);
  }

  v.draw = (g, dt, words) => {
    clock += dt;
    const duel = g.players.length > 1;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#d99a2b';
    c.fillRect(0, 0, v.w, v.h);
    shake = Math.max(0, shake - dt);
    const jolt = shake * 16;
    c.translate(v.ox + Math.sin(clock * 70) * jolt, v.oy + Math.cos(clock * 57) * jolt);
    c.scale(v.s, v.s);
    if (v.tall) { c.translate(0, W); c.rotate(-Math.PI / 2); }
    c.save();
    c.beginPath(); c.rect(0, 0, W, H); c.clip();
    c.fillStyle = BANDS[duel ? 0 : 3]; c.fillRect(0, 0, W, H);
    if (!duel) for (let z = 2; z >= 0; z--) disc(g.players[0].dish.x, g.players[0].dish.y, ZONE * (z + 1), BANDS[z], 'rgba(42,23,51,.35)', 2);
    else {
      disc(g.players[0].dish.x, H / 2, ZONE, BANDS[1], null); disc(g.players[1].dish.x, H / 2, ZONE, BANDS[1], null);
      c.setLineDash([10, 14]); c.lineWidth = 2; c.strokeStyle = 'rgba(42,23,51,.35)';
      c.beginPath(); c.moveTo(W / 2, 0); c.lineTo(W / 2, H); c.stroke(); c.setLineDash([]);
    }
    gust += (((g.storm > 0) ? 1 : 0) - gust) * Math.min(1, dt * 4);
    if (gust > 0.01) { c.globalAlpha = gust * 0.3; c.fillStyle = SIDES[0]; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
    c.fillStyle = 'rgba(42,23,51,.16)';
    for (const [x, y, q] of specks) { c.beginPath(); c.arc(x, y, q, 0, 7); c.fill(); }
    storm();
    if (g.coming?.type === 'comet') {
      const { from, to } = g.coming;
      c.setLineDash([4, 18]); c.lineDashOffset = still.matches ? 0 : -clock * 60; c.lineCap = 'round'; c.lineWidth = 6; c.strokeStyle = PAPER;
      c.beginPath(); c.moveTo(from.x, from.y); c.lineTo(to.x, to.y); c.stroke(); c.setLineDash([]); c.lineDashOffset = 0;
    }
    for (const p of g.players) for (const r of g.rocks) shadow(p.dish, r, duel ? 'rgba(70,20,40,.10)' : 'rgba(70,20,40,.20)');
    if (!duel) {
      const d = g.players[0].dish, size = Math.max(17, px(11));
      for (let z = 1; z <= 3; z++) label(words.rings[z - 1], d.x + ZONE * z - size, H - (v.tall ? 48 : 34), size, 'rgba(42,23,51,.8)', { halo: BANDS[z - 1] });
    }
    for (const p of g.players) dish(p, g);
    for (const p of g.players) {
      if (p.state !== 'fly') continue;
      const l = link(g, p), col = duel ? SIDES[p.id] : PAPER;
      if (l.relay) { leg(g, p.dish, l.relay, col); leg(g, l.relay, p, col); } else leg(g, p.dish, p, col);
    }
    for (const o of g.relays) relay(o);
    for (const o of g.gems) gem(o, g);
    for (const o of g.wrecks) wreck(o, g);
    for (const r of g.rocks) {
      const s = rockShape(r), a = r.rot;
      c.beginPath();
      for (const [t, k] of s.pts) c.lineTo(r.x + Math.cos(t + a) * r.r * k, r.y + Math.sin(t + a) * r.r * k);
      c.closePath(); c.fillStyle = INK; c.fill(); c.lineJoin = 'round'; c.lineWidth = 2; c.strokeStyle = INK; c.stroke();
      for (const [hx, hy, hr] of s.holes) disc(r.x + (hx * Math.cos(a) - hy * Math.sin(a)) * r.r, r.y + (hx * Math.sin(a) + hy * Math.cos(a)) * r.r, hr * r.r, '#5b3a63', null);
    }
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
    for (const q of g.pulses) {
      const p = g.players[q.owner], r = Math.max(13, px(9)) * (q.echo ? 0.75 : 1);
      disc(q.x, q.y, r, PAPER, INK, 3);
      arrow(q.x, q.y, q.cmd.type === 'head' ? q.cmd.ang : Math.atan2(q.cmd.y - p.y, q.cmd.x - p.x), r * 0.72, SIDES[q.owner]);
    }
    fx = fx.filter((f) => {
      f.t += dt;
      if (f.t >= f.life) return false;
      const k = f.t / f.life;
      f.x += f.vx * dt; f.y += f.vy * dt;
      c.globalAlpha = Math.min(1, 2 * (1 - k));
      if (f.text) {
        const size = f.big ? Math.max(40, px(26)) : Math.max(22, px(15)), up = 24 + k * 34, side = duel && f.player ? -1 : 1;
        // Keep the whole word on the field; it runs along x lying down, along y standing up.
        c.font = `700 ${size}px ${FONT}`;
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
    c.setLineDash([16, 16]); c.lineWidth = 5; c.strokeStyle = BANDS[0]; c.strokeRect(6, 6, W - 12, H - 12); c.setLineDash([]);
  };
  return v;
}

