// Screens, clock, HUD and hints. The rules live in sim.js.
import { createGame, step, send, steer, link, signalSpeed, doomed, STEP, W, ZONE, FINAL, LIVES, DUEL_TIME, haulValue } from './sim.js';
import { STRINGS, translate, pickLanguage, number } from './strings.js';
import { load, save, topScores, addScore, dailyBest, addDaily } from './store.js';
import { GOALS, UNLOCKS, keyOf, openGoals, cleanDone, isOpen, newGears, dayKey } from './goals.js';
import { createView } from './render.js';
import { listen } from './input.js';
import * as sound from './sound.js';

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const view = createView($('#field'));
const huds = [$('#hud0'), $('#hud1')], hints = [$('#hint0'), $('#hint1')];
let lang = pickLanguage(load('lang', null), navigator.language);
let muted = load('muted', false) === true;
let screen = 'menu', game, rest = 0, last = 0, lastCrash = null, lowTick = 0, alarm = [0, 0], outcome = null;
let hintUntil = [0, 0], hintKey = [null, null], shown = {};
const seen = load('hints', {}) || {};
let done = cleanDone(load('goals', [])), gear = load('gear', 'classic'), peek = null;
if (!(gear in UNLOCKS) || !isOpen(gear, done)) gear = 'classic';
let daily = 0, aims = [], reached = [], freeze = 0, toastUntil = 0, wins = [0, 0];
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
  const today = dailyBest(dayKey(new Date()));
  $('#daily').setAttribute('aria-label', `${t('daily')}. ${t('dailyNone')}`);
  if (today) $('#best').textContent += ` · ${t('dailyBest', { n: number(lang, today) })}`;
  drawChoices();
  $('#controls').textContent = t(touch ? 'controlsTouch' : 'controlsKeys');
  if (outcome) showResult();
}
const goalText = (q) => t('goal_' + q.id, { n: number(lang, q.n ?? 0) });
function drawChoices() {
  const shown = peek ?? gear;
  $('#gears').innerHTML = Object.keys(UNLOCKS).map((k) => {
    const open = isOpen(k, done);
    return `<button class="chip ${open ? '' : 'locked'}" data-gear="${k}" aria-pressed="${k === gear}"${open ? '' : ` aria-label="${t('locked', { gear: t('gear_' + k), n: UNLOCKS[k] })}"`}>${open ? t('gear_' + k) : t('lockedShort', { n: UNLOCKS[k] })}</button>`;
  }).join('');
  $('#about').textContent = isOpen(shown, done) ? t('about_' + shown) : `${t('locked', { gear: t('gear_' + shown), n: UNLOCKS[shown] })}. ${t('about_' + shown)}`;
  $('#goals').innerHTML = `<b>${t('goalsDone', { n: done.length, all: GOALS.length })}</b>` + (openGoals(done).map((q) => `<span>${goalText(q)}</span>`).join('') || t('goalsAll'));
}
document.addEventListener('click', (e) => {
  const g = e.target.closest('[data-gear]')?.dataset.gear;
  if (g) {
    if (isOpen(g, done)) { gear = g; peek = null; save('gear', g); } else peek = g;
    drawChoices();
    $(`[data-gear=${g}]`).focus({ preventScroll: true });
  }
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
function begin(mode, day = 0) {
  sound.unlock();
  daily = day;
  game = createGame({ mode, seed: day || newSeed(), gear: mode === 'duel' || day ? 'classic' : gear });
  aims = mode === 'duel' ? [] : openGoals(done);
  reached = []; freeze = 0; $('#toast').hidden = true;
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
$('#daily').onclick = () => begin('solo', dayKey(new Date()));
$('#duel').onclick = () => { wins = [0, 0]; begin('duel'); };
$('#pause').onclick = pause;
$('#resume').onclick = resume;
const again = () => begin(game.mode, daily);
$('#restart').onclick = $('#again').onclick = again;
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
  else if (e.code === 'KeyR' && screen !== 'menu') again();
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
  hintKey[i] = key; hintUntil[i] = last + time * 1000;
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
  const a = $('#arena').getBoundingClientRect(), duel = game.mode === 'duel', near = hintKey.includes('start') ? 110 : 14;
  hints.forEach((h, i) => {
    h.style.top = h.style.bottom = h.style.left = h.style.maxWidth = '';
    const across = duel && !view.tall;
    if (across) { h.style.left = `${a.left + a.width * (i ? 0.74 : 0.26)}px`; h.style.maxWidth = `${a.width * 0.42}px`; } else h.style.left = `${a.left + a.width / 2}px`;
    if (duel && view.tall && i === 0) h.style.bottom = `${innerHeight - a.bottom + near}px`;
    else if (duel && view.tall) h.style.top = `${a.top + near}px`;
    else h.style.top = `${a.top + (duel ? 18 : view.tall ? 12 : 46)}px`;   // below the markers at the rim
  });
}

// ---------- events from the rules ----------
const WORDS = { swallowed: 'lost', stolen: 'stolenBy', tapped: 'tapped', save: 'saved', spyDown: 'spyDown', wreck: 'wreckBack' };
const SOON = { comet: 'soonComet', spy: 'soonSpy', storm: 'soonStorm', swarm: 'soonSwarm' };
const both = (key, time, vars) => game.players.forEach((_, i) => hint(i, key, time, t(key, vars)));
function toast(text, time = 3) { $('#toast').textContent = text; $('#toast').hidden = false; toastUntil = last + time * 1000; }
function checkGoals() {
  for (const q of aims) {
    if (done.includes(keyOf(q)) || !q.done(game)) continue;
    const before = done.length;
    done = [...done, keyOf(q)];
    save('goals', done);
    reached.push(q);
    const fresh = newGears(before, done.length);
    toast([t('goalDone', { goal: goalText(q) }), ...fresh.map((k) => t('newGear', { gear: t('gear_' + k) }))].join('. '), fresh.length ? 5 : 3);
    sound.play.goal();
  }
}
function handleEvents() {
  for (const e of game.events.splice(0)) {
    const solo = game.mode === 'solo';
    view.event(e, game, WORDS[e.type] ? t(WORDS[e.type], { n: number(lang, e.value ?? 0) }) : null);
    if (e.type === 'soon') both(SOON[e.what], e.what === 'spy' || e.what === 'storm' ? 4.5 : 3);
    if (e.type === 'now' && e.what === 'storm') { both('nowStorm', 3); sound.play.storm(); }
    if (e.type === 'stormOver') both('stormOver', 2);
    if (e.type === 'final') both('final', 3, { n: FINAL });
    if (e.type === 'extra') toast(t('extraProbe'));
    if (e.type === 'tapped') teach('hintSpy');
    if (e.type === 'spyDown' && hintKey[0] === 'hintSpy') hintUntil[0] = 0;
    if (e.type === 'docked' && solo && game.wrecks.length) teach('hintWreck');
    // A blink of stillness gives the big moments weight. Orders still go out during it.
    freeze = Math.max(freeze, { save: 0.14, spyDown: 0.1, crash: 0.09 }[e.type] ?? (e.type === 'gem' && e.comet ? 0.09 : 0));
    if (e.type === 'crash' || e.type === 'save') navigator.vibrate?.(e.type === 'crash' ? 45 : 20);
    if (e.type === 'gem') sound.play.gem(e.count);
    else if (e.type === 'bank') sound.play.bank(e.count);
    else sound.play[e.type]?.(e.player);
    if (e.type === 'launch') {
      if (hintKey[e.player] && hintUntil[e.player] > last + 1e5) hintUntil[e.player] = 0;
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
      if (e.pending) parts.push(late(e));
      if (e.cargo && e.cause === 'battery') parts.push(t('cargoLost'));
      hint(e.player, 'crash', solo ? 2.6 : 1.5, parts.join('. '));
    }
    if (e.type === 'over') { finish(); if (solo) $('#live').textContent = t('score') + ' ' + game.players[0].score; }
  }
  checkGoals();
}
// "Your order was 0.3 s too late": the most honest thing this game can say about a crash.
const late = (e) => t('crashLate', { n: secs(Math.max(0.1, e.eta)) });

function finish() {
  const score = game.players[0].score;
  checkGoals();
  if (game.mode === 'duel') { outcome = {}; if (game.result.winner >= 0) wins[game.result.winner]++; } else {
    const before = topScores()[0] ?? 0;
    outcome = { ...addScore(score), before };
    if (daily) outcome.day = addDaily(daily, score);
  }
  showResult();
  show('result');
  // Whoever is still tapping away at the field must not hit a button by accident.
  $('#result').classList.add('fresh');
  setTimeout(() => $('#result').classList.remove('fresh'), 400);
}
function showResult() {
  const [p, q] = game.players, cause = game.result.cause, n = (x) => number(lang, x);
  const dl = $('#stats');
  dl.className = q ? 'two' : '';
  if (q) {
    $('#resultTitle').textContent = t(['draw', 'winRed', 'winTeal'][game.result.winner + 1]);
    $('#why').textContent = wins[0] + wins[1] > 1 ? t('wins', { a: wins[0], b: wins[1] }) : '';
    $('#near').textContent = ''; $('#goals2').innerHTML = '';
    $('#figure').innerHTML = `<div class="versus"><div class="p0">${t('red')}<b>${n(p.score)}</b></div><div class="p1">${t('teal')}<b>${n(q.score)}</b></div></div>`;
    dl.innerHTML = ['bestHaul', 'stolen', 'lost'].map((k, i) => `<dt>${t(['statHaul', 'statStolen', 'statLost'][i])}</dt><dd>${n(p.stats[k])}</dd><dd>${n(q.stats[k])}</dd>`).join('');
    $('#top').textContent = '';
    return;
  }
  $('#resultTitle').textContent = t({ rock: 'overRock', edge: 'overEdge', battery: 'overBattery' }[cause]);
  $('#why').textContent = cause === 'battery' ? t('whyBattery') : lastCrash?.pending ? late(lastCrash) + '.' : t('whyEdge');
  // What was nearly there: the cargo still aboard, or the few points to the record.
  const short = outcome.before - p.score, near = [];
  if (lastCrash?.value) near.push(t('nearCargo', { n: n(lastCrash.value), s: secs(lastCrash.home) }));
  if (short > 0 && short < outcome.before * 0.25) near.push(t('nearBest', { n: n(short) }));
  $('#near').textContent = near.join('. ');
  const next = openGoals(done).slice(0, Math.max(1, 3 - reached.length));
  $('#goals2').innerHTML = [...reached.map((q) => `<span class="done">${goalText(q)}</span>`), ...next.map((q) => `<span>${goalText(q)}</span>`)].join('');
  $('#figure').innerHTML = `<div class="points">${n(p.score)}</div><div>${t('score')}</div>${outcome.best ? `<div class="badge">${t('newBest')}</div>` : ''}${daily ? `<div>${t('dailyBest', { n: n(outcome.day.score) })}</div>` : ''}`;
  dl.innerHTML = [['statTime', clock(game.t)], ['statDelay', secs(p.stats.maxDelay)], ['statHaul', n(p.stats.bestHaul)], ['statSaves', n(p.stats.saves)]]
    .map(([k, v]) => `<dt>${t(k)}</dt><dd>${v}</dd>`).join('');
  $('#top').textContent = outcome.list.length > 1 ? `${t('topRuns')}: ${outcome.list.map(n).join(' · ')}` : '';
}
function shareText() {
  const [p, q] = game.players, n = (x) => number(lang, x), url = location.origin + location.pathname;
  return (q ? t('shareDuel', { a: n(p.score), b: n(q.score) })
    : t(daily ? 'shareDaily' : 'shareSolo', { score: n(p.score), delay: secs(p.stats.maxDelay), time: clock(game.t) })) + '\n' + url;
}

// ---------- HUD ----------
const set = (el, key, value, write) => { if (shown[key] !== value) { shown[key] = value; write(el, value); } };
const text = (el, v) => { el.textContent = v; };
function drawHud() {
  game.players.forEach((p, i) => {
    if (p.state === 'fly' && last > alarm[i] && doomed(game, p, 1.1)) { sound.play.alarm(i); alarm[i] = last + 260; }
    const h = huds[i];
    set($('[data-v=score]', h), 's' + i, number(lang, p.score), text);
    set($('[data-v=cargo]', h), 'c' + i, number(lang, haulValue(p.cargo, p.gear.haul)), text);
    if (game.mode === 'duel') return set($('[data-v=time]', h), 't' + i, clock(Math.ceil(Math.max(0, DUEL_TIME - game.t))), text);
    const pct = Math.round(p.battery / p.gear.battery * 200) / 2;
    set($('.bar', h), 'b', pct, (el) => { el.firstElementChild.style.transform = `scaleX(${pct / 100})`; el.setAttribute('aria-valuenow', Math.round(pct)); });
    set(h, 'low', p.battery < 10, (el, v) => el.classList.toggle('low', v));
    set($('.lives', h), 'l', p.lives, (el, v) => { el.innerHTML = Array.from({ length: Math.max(LIVES, v) }, (_, k) => `<i class="${k < v ? 'on' : ''}"></i>`).join('') + `<span class="sr">${v}</span>`; });
    if (p.battery < 10 && game.started && screen === 'play') {
      teach('hintBattery');
      const s = Math.ceil(p.battery);
      if (s !== lowTick) { lowTick = s; sound.play.low(); }
    }
  });
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000 || 0));
  last = now;
  const running = screen === 'play';
  if (running) {
    if (freeze > 0) freeze -= dt; else rest += dt;
    while (rest >= STEP && screen === 'play') { rest -= STEP; step(game); handleEvents(); }
    hints.forEach((h, i) => { if (!h.hidden && now > hintUntil[i]) h.hidden = true; });
    drawHud();
  }
  if (!$('#toast').hidden && now > toastUntil) $('#toast').hidden = true;
  view.draw(game, screen === 'paused' ? 0 : dt, {
    delays: game.players.map((p) => secs(p.state === 'fly' ? link(game, p).delay : 0)),
    rings: [1, 2, 3].map((z) => secs(z * ZONE / signalSpeed(game, game.players[0]))),
  });
}

function layout() { view.layout($('#arena').getBoundingClientRect()); placeHints(); }
window.addEventListener('resize', layout);
sound.setMuted(muted);
toMenu();
last = performance.now();
requestAnimationFrame(frame);
