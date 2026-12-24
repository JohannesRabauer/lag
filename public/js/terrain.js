// The ground of each region, drawn once onto its own canvas. It is printed into the paper:
// pale, without the dark outline that everything solid or useful has.
const INK = 'rgba(43,27,51,.34)', SHADE = 'rgba(43,27,51,.10)', LIGHT = 'rgba(255,246,224,.42)';
const W = 1000, H = 600;

export function terrain(c, id, rand, tall, homes) {
  c.lineCap = c.lineJoin = 'round';
  const taken = homes.map((h) => ({ ...h, r: 95 }));
  // A free place of its own for every landmark.
  const spot = (r) => {
    for (let k = 0; k < 40; k++) {
      const p = { x: 50 + rand() * (W - 100), y: 50 + rand() * (H - 100), r };
      if (taken.every((o) => Math.hypot(o.x - p.x, o.y - p.y) > o.r + r)) { taken.push(p); return p; }
    }
    return null;
  };
  // Drawn upright however the phone is held; k is the size.
  const put = (r, fn, k = 1) => {
    const p = spot(r * k);
    if (!p) return;
    c.save(); c.translate(p.x, p.y); if (tall) c.rotate(Math.PI / 2); c.scale(k * (rand() < 0.5 ? -1 : 1), k);
    c.lineWidth = 2.6; c.strokeStyle = INK; c.fillStyle = SHADE;
    fn(); c.restore();
  };
  const line = (...p) => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 4) c.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3]); c.stroke(); };
  const oval = (x, y, a, b, fill) => { c.beginPath(); c.ellipse(x, y, a, b, 0, 0, 7); if (fill) { c.fillStyle = fill; c.fill(); } else c.stroke(); };

  const dune = () => {
    c.fillStyle = SHADE; c.beginPath(); c.moveTo(-85, 14); c.quadraticCurveTo(-30, -34, 10, -20); c.quadraticCurveTo(20, 2, 85, 14); c.quadraticCurveTo(20, 24, -85, 14); c.fill();
    c.fillStyle = LIGHT; c.beginPath(); c.moveTo(-85, 14); c.quadraticCurveTo(-30, -34, 10, -20); c.quadraticCurveTo(-24, -10, -85, 14); c.fill();
    line(-85, 14, -30, -34, 10, -20, 20, 2, 85, 14);
  };
  const cactus = () => {
    oval(8, 27, 22, 5, SHADE);
    c.lineWidth = 15; c.strokeStyle = INK; line(0, 26, 0, 0, 0, -20); c.lineWidth = 11; line(0, 6, -17, 8, -17, -8); line(0, 0, 16, 2, 16, -13);
    c.lineWidth = 9; c.strokeStyle = 'rgba(122,158,104,.75)'; line(0, 26, 0, 0, 0, -20); c.lineWidth = 6; line(0, 6, -17, 8, -17, -8); line(0, 0, 16, 2, 16, -13);
  };
  const bones = () => {
    line(-44, 8, 0, -6, 40, 4);
    for (let i = 0; i < 5; i++) line(-30 + i * 14, 2, -40 + i * 14, -20, -24 + i * 14, -26 + i * 2);
    c.beginPath(); c.ellipse(52, 4, 13, 10, 0.2, 0, 7); c.fillStyle = LIGHT; c.fill(); c.stroke(); oval(55, 1, 3, 3, INK);
  };
  const lostProbe = () => {
    oval(6, 17, 40, 8, SHADE);
    c.save(); c.rotate(-0.5); c.beginPath(); c.moveTo(34, 0); c.quadraticCurveTo(12, -20, -20, -11); c.lineTo(-20, 11); c.quadraticCurveTo(12, 20, 34, 0); c.closePath(); c.fillStyle = 'rgba(255,246,224,.35)'; c.fill(); c.stroke(); oval(8, 0, 6, 6); c.restore();
    line(-34, 18, 0, 6, 40, 20);
  };
  const cracks = () => { line(-40, -10, -16, -14, -6, 0, 10, 12, 34, 8); line(-6, 0, -12, 14, -4, 28); line(14, 9, 20, -10, 36, -20); };
  const pool = () => { oval(0, 0, 46, 24, 'rgba(191,220,234,.55)'); oval(0, 0, 46, 24); oval(-3, -1, 32, 15); oval(-5, -2, 17, 7, LIGHT); };
  const ripples = () => { for (let i = 0; i < 4; i++) line(-60 + i * 8, -18 + i * 12, -30 + i * 8, -26 + i * 12, i * 8, -18 + i * 12, 30 + i * 8, -10 + i * 12, 56 + i * 8, -18 + i * 12); };
  const bush = () => { oval(4, 14, 22, 5, SHADE); for (let i = -3; i <= 3; i++) line(0, 14, i * 5, -4, i * 8, -14 + Math.abs(i) * 3); };
  const tent = () => {
    oval(10, 24, 40, 6, SHADE);
    c.beginPath(); c.moveTo(-30, 24); c.lineTo(0, -20); c.lineTo(30, 24); c.closePath(); c.fillStyle = 'rgba(200,50,79,.34)'; c.fill(); c.stroke();
    c.beginPath(); c.moveTo(-9, 24); c.lineTo(0, -4); c.lineTo(9, 24); c.closePath(); c.fillStyle = LIGHT; c.fill(); c.stroke(); line(0, -20, 0, -26, 0, -31);
  };
  const oasis = () => {
    oval(0, 14, 48, 15, 'rgba(120,180,190,.6)'); oval(0, 14, 48, 15);
    line(-20, 10, -26, -14, -14, -32);
    for (const [x, y] of [[-40, -30], [-34, -46], [-8, -50], [10, -34]]) line(-14, -32, (x - 14) / 2, y - 8, x, y + 6);
  };
  const crater = () => { oval(0, 0, 44, 26, SHADE); oval(5, 4, 32, 17, SHADE); oval(0, 0, 44, 26); line(-34, 2, -26, -16, 0, -18); };
  const spire = () => { oval(12, 28, 30, 6, SHADE); c.beginPath(); c.moveTo(-22, 28); c.lineTo(-12, -12); c.lineTo(-18, -26); c.lineTo(12, -28); c.lineTo(8, -8); c.lineTo(20, 28); c.closePath(); c.fillStyle = LIGHT; c.fill(); c.stroke(); line(-13, -8, 0, -4, 8, -8); line(-17, 10, 0, 14, 14, 10); };

  // The caravan has worn a road into the ground: that is where the antenna rolls.
  if (id === 'caravan' || id === 'wild') {
    c.strokeStyle = 'rgba(43,27,51,.2)'; c.lineWidth = 5; c.setLineDash([9, 9]);
    if (id === 'caravan') for (const q of [-17, 17]) { c.beginPath(); c.moveTo(homes[0].x + q, 0); c.lineTo(homes[0].x + q, H); c.stroke(); }
    c.setLineDash([]);
  }
  const sets = {
    dunes: [[80, dune, 5], [55, bones, 1], [32, cactus, 4], [44, lostProbe, 1]],
    geysers: [[52, pool, 3], [42, cracks, 6], [80, dune, 2]],
    dust: [[66, ripples, 6], [22, bush, 6], [55, bones, 1]],
    caravan: [[80, dune, 3], [38, tent, 3], [52, oasis, 2], [32, cactus, 2]],
    wild: [[48, crater, 5], [36, spire, 4], [42, cracks, 3], [44, lostProbe, 1]],
    duel: [[80, dune, 4], [32, cactus, 4]],
  };
  for (const [r, fn, n] of sets[id]) for (let i = 0; i < n; i++) put(r, fn, 0.8 + rand() * 0.35);
  // Print grain: pebbles, and a few specks of light.
  for (let i = 0; i < 120; i++) {
    c.fillStyle = i % 3 ? 'rgba(43,27,51,.15)' : LIGHT;
    c.beginPath(); c.ellipse(rand() * W, rand() * H, 1 + rand() * 2.6, 1 + rand() * 1.6, rand() * 3, 0, 7); c.fill();
  }
}
