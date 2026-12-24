// Screens, clock, HUD and hints. The rules live in sim.js.
import { createGame, step, send, steer, link, STEP, W, BATTERY, LIVES, DUEL_TIME, haulValue } from './sim.js';
import { STRINGS, translate, pickLanguage, number } from './strings.js';
import { load, save, topScores, addScore } from './store.js';
import { createView } from './render.js';
import { listen } from './input.js';
import * as sound from './sound.js';

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const view = createView($('#field'));
const huds = [$('#hud0'), $('#hud1')], hints = [$('#hint0'), $('#hint1')];
let lang = pickLanguage(load('lang', null), navigator.language);
let muted = load('muted', false) === true;
let screen = 'menu', game, rest = 0, last = 0, lastCrash = null, lowTick = 0, outcome = null;
let hintUntil = [0, 0], hintKey = [null, null], shown = {};
const seen = load('hints', {}) || {};
let touch = matchMedia('(pointer: coarse)').matches;

const t = (key, vars) => translate(lang, key, vars);
const secs = (n) => t('seconds', { n: number(lang, n, 1) });
const clock = (n) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`;
const newSeed = () => (Math.random() * 2 ** 32) >>> 0;

// ---------- language and sound ----------
for (const row of $$('.settings')) {
  row.innerHTML = '<div role="group" class="row" style="margin:0" data-aria="language"><button class="chip" data-lang="de" data-aria="langDe" lang="de">DE</button><button class="chip" data-lang="en" data-aria="langEn" lang="en">EN</button></div><button class="chip mute"></button>';
}
function applyLanguage() {
  document.documentElement.lang = lang;
  document.title = t('title');
  $('meta[name=description]').content = t('description');
  for (const el of $$('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of $$('[data-aria]')) el.setAttribute('aria-label', t(el.dataset.aria));
  for (const el of $$('[data-lang]')) el.setAttribute('aria-pressed', el.dataset.lang === lang);
  for (const el of $$('.mute')) { el.textContent = t(muted ? 'soundOff' : 'soundOn'); el.setAttribute('aria-label', t(muted ? 'unmute' : 'mute')); }
  const best = topScores()[0];
  $('#best').textContent = best ? t('best', { n: number(lang, best) }) : '';
  $('#controls').textContent = t(touch ? 'controlsTouch' : 'controlsKeys');
  if (outcome) showResult();
}
document.addEventListener('click', (e) => {
  const l = e.target.closest('[data-lang]');
  if (l) { lang = l.dataset.lang; save('lang', lang); applyLanguage(); }
  if (e.target.closest('.mute')) toggleSound();
});
function toggleSound() {
  muted = !muted; save('muted', muted); sound.setMuted(muted); applyLanguage();
  if (!muted) { sound.unlock(); sound.play.sent(0); }
}

// ---------- screens ----------
function show(name) {
  screen = name;
  document.body.dataset.screen = name;
  for (const [id, s] of [['menu', 'menu'], ['paused', 'paused'], ['result', 'result']]) $('#' + id).hidden = s !== name;
  const first = { menu: '#solo', paused: '#resume', result: '#again', play: '#field' }[name];
  $(first).focus({ preventScroll: true });
  if (name !== 'play') hints.forEach((h) => { h.hidden = true; });
}
function begin(mode) {
  sound.unlock();
  game = createGame({ mode, seed: newSeed() });
  document.body.dataset.mode = mode;
  rest = 0; lastCrash = null; outcome = null; shown = {}; hintKey = [null, null]; hintUntil = [0, 0];
  view.reset();
  show('play');
  layout();
  startHints();
}
function toMenu() {
  outcome = null;
  game = createGame({ mode: 'solo', seed: newSeed() });
  document.body.dataset.mode = 'solo';
  view.reset();
  applyLanguage();
  show('menu');
  layout();
}
const pause = () => { if (screen === 'play') show('paused'); };
const resume = () => { if (screen === 'paused') { show('play'); if (!game.started) startHints(); } };

$('#solo').onclick = () => begin('solo');
$('#duel').onclick = () => begin('duel');
$('#pause').onclick = pause;
$('#resume').onclick = resume;
$('#restart').onclick = $('#again').onclick = () => begin(game.mode);
$('#toMenu').onclick = $('#toMenu2').onclick = toMenu;
$('#copy').onclick = async () => {
  let ok = false;
  try { await navigator.clipboard.writeText(shareText()); ok = true; } catch {
    const a = document.createElement('textarea');
    a.value = shareText(); document.body.append(a); a.select();
    try { ok = document.execCommand('copy'); } catch { /* stays false */ }
    a.remove();
  }
  $('#copy').textContent = t(ok ? 'copied' : 'copyFailed');
  setTimeout(() => { $('#copy').textContent = t('copy'); }, 1600);
};
window.addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'KeyM') toggleSound();
  else if (e.code === 'KeyP' || e.code === 'Escape') { if (screen === 'play') pause(); else resume(); }
  else if (e.code === 'KeyR' && (screen === 'play' || screen === 'result')) begin(game.mode);
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('blur', pause);
window.addEventListener('pointerdown', (e) => {
  sound.unlock();
  const now = e.pointerType !== 'mouse';
  if (now !== touch) { touch = now; $('#controls').textContent = t(touch ? 'controlsTouch' : 'controlsKeys'); }
}, true);
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => { if (e.target.id === 'field') e.preventDefault(); });

// ---------- orders ----------
listen($('#field'), {
  active: () => screen === 'play',
  isDuel: () => game.mode === 'duel',
  owner: (x, y) => (game.mode === 'duel' && view.toWorld({ x, y }).x > W / 2 ? 1 : 0),
  on: (player, o) => {
    sound.unlock();
    send(game, player, 'ang' in o ? steer(game, player, view.toWorldAngle(o.ang), o.rough ? undefined : 0.2) : { type: 'goto', ...view.toWorld(o) });
    handleEvents();                               // light and sound at the dish in the same frame
  },
});

// ---------- hints: each one appears when it matters, then never again ----------
function hint(i, key, time = 4.5, text = t(key)) {
  hintKey[i] = key; hintUntil[i] = performance.now() + time * 1000;
  hints[i].textContent = text; hints[i].hidden = false;
  placeHints();
  $('#live').textContent = text;
}
function teach(key, time) {
  if (seen[key] || game.mode !== 'solo') return;
  seen[key] = true; save('hints', seen);
  hint(0, key, time);
}
function startHints() {
  if (game.mode === 'solo') return hint(0, touch ? 'hintStartTouch' : 'hintStartKeys', 1e6);
  for (const i of [0, 1]) hint(i, 'start', 1e6, `${t(touch ? 'duelTouch' : 'duelKeys' + (i + 1))}. ${t('duelGoal')}`);
}
function placeHints() {
  const a = $('#arena').getBoundingClientRect(), duel = game.mode === 'duel', near = hintKey[0] === 'crash' || hintKey[1] === 'crash' ? 14 : 110;
  hints.forEach((h, i) => {
    h.style.top = h.style.bottom = h.style.left = h.style.maxWidth = '';
    const across = duel && !view.tall;
    if (across) { h.style.left = `${a.left + a.width * (i ? 0.74 : 0.26)}px`; h.style.maxWidth = `${a.width * 0.42}px`; } else h.style.left = `${a.left + a.width / 2}px`;
    if (duel && view.tall && i === 0) h.style.bottom = `${innerHeight - a.bottom + near}px`;
    else if (duel && view.tall) h.style.top = `${a.top + near}px`;
    else h.style.top = `${a.top + 18}px`;
  });
}

// ---------- events from the rules ----------
function handleEvents() {
  for (const e of game.events.splice(0)) {
    const solo = game.mode === 'solo';
    view.event(e, game, e.type === 'swallowed' ? t('lost') : e.type === 'stolen' ? t('stolenBy') : null);
    if (e.type === 'gem') sound.play.gem(e.value);
    else if (e.type === 'bank') sound.play.bank(e.count);
    else sound.play[e.type]?.(e.player);
    if (e.type === 'launch') {
      if (hintKey[e.player] && hintUntil[e.player] > performance.now() + 1e5) hintUntil[e.player] = 0;
      teach('hintCollect', 3);
    }
    if (e.type === 'sent' && e.delay) teach('hintSignal', 5);
    if (e.type === 'gem') teach('hintHome');
    if (e.type === 'bank') teach('hintBank', 5.5);
    if (e.type === 'swallowed') teach('hintSwallowed', 5.5);
    if (e.type === 'relay') teach('hintRelay');
    if (e.type === 'crash') {
      lastCrash = e;
      const parts = [t({ rock: 'crashRock', edge: 'crashEdge', battery: 'crashBattery' }[e.cause])];
      if (e.pending) parts.push(e.pending === 1 ? t('crashPending1') : t('crashPending', { n: e.pending }));
      if (e.cargo) parts.push(t('cargoLost'));
      hint(e.player, 'crash', solo ? 2.6 : 1.5, parts.join('. '));
    }
    if (e.type === 'over') { finish(); if (solo) $('#live').textContent = t('score') + ' ' + game.players[0].score; }
  }
}

function finish() {
  outcome = game.mode === 'solo' ? addScore(game.players[0].score) : {};
  showResult();
  show('result');
}
function showResult() {
  const [p, q] = game.players, cause = game.result.cause, n = (x) => number(lang, x);
  const dl = $('#stats');
  dl.className = q ? 'two' : '';
  if (q) {
    $('#resultTitle').textContent = t(['draw', 'winRed', 'winTeal'][game.result.winner + 1]);
    $('#why').textContent = '';
    $('#figure').innerHTML = `<div class="versus"><div class="p0">${t('red')}<b>${n(p.score)}</b></div><div class="p1">${t('teal')}<b>${n(q.score)}</b></div></div>`;
    dl.innerHTML = ['bestHaul', 'stolen', 'lost'].map((k, i) => `<dt>${t(['statHaul', 'statStolen', 'statLost'][i])}</dt><dd>${n(p.stats[k])}</dd><dd>${n(q.stats[k])}</dd>`).join('');
    $('#top').textContent = '';
    return;
  }
  $('#resultTitle').textContent = t({ rock: 'overRock', edge: 'overEdge', battery: 'overBattery' }[cause]);
  const pending = lastCrash?.pending ?? 0;
  $('#why').textContent = cause === 'battery' ? t('whyBattery')
    : pending === 1 ? t('crashPending1') + '.' : pending ? t('crashPending', { n: pending }) + '.' : t('whyRock');
  $('#figure').innerHTML = `<div class="points">${n(p.score)}</div><div>${t('score')}</div>${outcome.best ? `<div class="badge">${t('newBest')}</div>` : ''}`;
  dl.innerHTML = [['statTime', clock(game.t)], ['statDelay', secs(p.stats.maxDelay)], ['statHaul', n(p.stats.bestHaul)], ['statLost', n(p.stats.lost)]]
    .map(([k, v]) => `<dt>${t(k)}</dt><dd>${v}</dd>`).join('');
  $('#top').textContent = outcome.list.length > 1 ? `${t('topRuns')}: ${outcome.list.map(n).join(' · ')}` : '';
}
function shareText() {
  const [p, q] = game.players, n = (x) => number(lang, x), url = location.origin + location.pathname;
  return (q ? t('shareDuel', { a: n(p.score), b: n(q.score) })
    : t('shareSolo', { score: n(p.score), delay: secs(p.stats.maxDelay), time: clock(game.t) })) + '\n' + url;
}

// ---------- HUD ----------
const set = (el, key, value, write) => { if (shown[key] !== value) { shown[key] = value; write(el, value); } };
const text = (el, v) => { el.textContent = v; };
function drawHud() {
  game.players.forEach((p, i) => {
    const h = huds[i];
    set($('[data-v=score]', h), 's' + i, number(lang, p.score), text);
    set($('[data-v=cargo]', h), 'c' + i, number(lang, haulValue(p.cargo)), text);
    if (game.mode === 'duel') return set($('[data-v=time]', h), 't' + i, clock(Math.ceil(Math.max(0, DUEL_TIME - game.t))), text);
    const pct = Math.round(p.battery / BATTERY * 200) / 2;
    set($('.bar', h), 'b', pct, (el) => { el.firstElementChild.style.transform = `scaleX(${pct / 100})`; el.setAttribute('aria-valuenow', Math.round(pct)); });
    set(h, 'low', p.battery < 10, (el, v) => el.classList.toggle('low', v));
    set($('.lives', h), 'l', p.lives, (el, v) => { el.innerHTML = Array.from({ length: LIVES }, (_, k) => `<i class="${k < v ? 'on' : ''}"></i>`).join('') + `<span class="sr">${v}</span>`; });
    if (p.battery < 10 && game.started && screen === 'play') {
      teach('hintBattery');
      const s = Math.ceil(p.battery);
      if (s !== lowTick) { lowTick = s; sound.play.low(); }
    }
  });
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000 || 0);
  last = now;
  const running = screen === 'play';
  if (running) {
    rest += dt;
    while (rest >= STEP && screen === 'play') { rest -= STEP; step(game); handleEvents(); }
    hints.forEach((h, i) => { if (!h.hidden && now > hintUntil[i]) h.hidden = true; });
    drawHud();
  }
  view.draw(game, screen === 'paused' ? 0 : dt, {
    delays: game.players.map((p) => secs(p.state === 'fly' ? link(game, p).delay : 0)),
    rings: [0.5, 1, 1.5].map(secs),
  });
}

function layout() { view.layout($('#arena').getBoundingClientRect()); placeHints(); }
window.addEventListener('resize', layout);
sound.setMuted(muted);
toMenu();
last = performance.now();
requestAnimationFrame(frame);
