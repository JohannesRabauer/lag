// Turns taps, swipes, clicks and keys into orders. Knows nothing about the rules.
const SWIPE = 18;                     // px before a touch counts as a swipe
const KEYS = {
  KeyW: ['a', 0, -1], KeyA: ['a', -1, 0], KeyS: ['a', 0, 1], KeyD: ['a', 1, 0],
  ArrowUp: ['b', 0, -1], ArrowLeft: ['b', -1, 0], ArrowDown: ['b', 0, 1], ArrowRight: ['b', 1, 0],
};

// owner(x, y) says whose half a point is in; on(player, {ang} | {x, y}) gets screen values.
export function listen(canvas, { active, owner, isDuel, on }) {
  const fingers = new Map();
  canvas.addEventListener('pointerdown', (e) => {
    if (!active() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    const f = { x: e.clientX, y: e.clientY, player: owner(e.clientX, e.clientY), ang: null };
    if (e.pointerType === 'mouse') { on(f.player, { x: f.x, y: f.y }); return; }
    fingers.set(e.pointerId, f);
  });
  canvas.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId);
    if (!f || !active()) return;
    const dx = e.clientX - f.x, dy = e.clientY - f.y;
    if (Math.hypot(dx, dy) < SWIPE) return;
    const ang = Math.atan2(dy, dx);
    const turned = f.ang === null || Math.abs(Math.atan2(Math.sin(ang - f.ang), Math.cos(ang - f.ang))) > 0.5;
    if (turned) { f.ang = ang; on(f.player, { ang }); }
    f.x = e.clientX; f.y = e.clientY;
  });
  const lift = (e) => {
    const f = fingers.get(e.pointerId);
    fingers.delete(e.pointerId);
    if (f && f.ang === null && e.type === 'pointerup' && active()) on(f.player, { x: e.clientX, y: e.clientY });
  };
  window.addEventListener('pointerup', lift);
  window.addEventListener('pointercancel', lift);

  const held = new Set();
  window.addEventListener('keydown', (e) => {
    const k = KEYS[e.code];
    if (!k || e.ctrlKey || e.metaKey || e.altKey || !active()) return;
    e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    let x = 0, y = 0;
    for (const c of held) if (KEYS[c][0] === k[0]) { x += KEYS[c][1]; y += KEYS[c][2]; }
    if (!x && !y) [, x, y] = k;       // opposite keys: the newest wins
    on(isDuel() && k[0] === 'b' ? 1 : 0, { ang: Math.atan2(y, x), rough: true });
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => { held.clear(); fingers.clear(); });
}
