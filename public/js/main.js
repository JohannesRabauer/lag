// Screens, clock, HUD and hints. The rules live in sim.js.
import { createGame, step, send, choose, steer, link, signalSpeed, doomed, regionOf, quota, STEP, W, ZONE, FINAL, LIVES, DUEL_TIME, haulValue } from './sim.js';
import { translate, number } from './strings.js';
import { getLang, setLang, getMuted, setMuted, openMoreGames, ICONS } from './series.js';
import { PART_ART } from './parts.js';
import { load, save, topScores, addScore, dailyBest, addDaily } from './store.js';
import { GOALS, UNLOCKS, keyOf, openGoals, cleanDone, isOpen, newGears, dayKey } from './goals.js';
import { createView } from './render.js';
import { listen } from './input.js';
import * as sound from './sound.js';

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const view = createView($('#field'));
const huds = [$('#hud0'), $('#hud1')], hints = [$('#hint0'), $('#hint1')];
let lang = getLang(load('lang', null));              // own old settings still count
let muted = getMuted(load('muted', false) === true);
let screen = 'menu', game, rest = 0, last = 0, lastCrash = null, lowTick = 0, alarm = [0, 0], outcome = null;
let hintUntil = [0, 0], hintKey = [null, null], shown = {};
const seen = load('hints', {}) || {};
let done = cleanDone(load('goals', [])), gear = load('gear', 'classic');
if (!(gear in UNLOCKS) || !isOpen(gear, done)) gear = 'classic';
let daily = 0, aims = [], reached = [], freeze = 0, news = [], wins = [0, 0];
let touch = matchMedia('(pointer: coarse)').matches;

const t = (key, vars) => translate(lang, key, vars);
const secs = (n) => t('seconds', { n: number(lang, n, 1) });
const clock = (n) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`;
const newSeed = () => (Math.random() * 2 ** 32) >>> 0;

// ---------- language and sound ----------
for (const el of $$('[data-icon]')) el.innerHTML = ICONS[el.dataset.icon];
function applyLanguage() {
  document.documentElement.lang = lang;
  document.title = t('title');
  $('meta[name=description]').content = t('description');
  for (const el of $$('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of $$('[data-aria]')) el.setAttribute('aria-label', t(el.dataset.aria));
  for (const el of $$('[data-lang]')) el.setAttribute('aria-pressed', el.dataset.lang === lang);
  for (const el of $$('.mute')) { el.innerHTML = ICONS[muted ? 'soundOff' : 'soundOn']; el.setAttribute('aria-label', t(muted ? 'unmute' : 'mute')); }
  const best = topScores()[0], far = load('far', 1), today = dailyBest(dayKey(new Date()));
  $('#best').textContent = [
    best ? (far > 1 ? t('bestFar', { n: number(lang, best), place: place(far) }) : t('bestLine', { n: number(lang, best) })) : '',
    today ? t('dailyLine', { n: number(lang, today) }) : '',
  ].filter(Boolean).join(' · ');
  $('#daily').setAttribute('aria-label', `${t('daily')}. ${t('dailyNote')}`);
  $('#daily').title = t('dailyNote');
  drawChoices();
  controlTexts();
  if (screen === 'paused') pausedParts();
  shown = {};
  if (outcome) showResult();
}
function controlTexts() {
  $('#help1').textContent = t(touch ? 'help1Touch' : 'help1Keys');
  $('#helpKeys').hidden = touch;
}
const place = (n) => t('region_' + regionOf(n).id) + (n > 5 ? ' ' + (n - 4) : '');
const partNames = () => game.players[0].parts.map((k) => t('part_' + k));
const pausedParts = () => { $('#pausedParts').textContent = game.mode === 'solo' && partNames().length ? t('installed', { list: partNames().join(', ') }) : ''; };
const goalText = (q) => t('goal_' + q.id, { n: number(lang, q.n ?? 0) });
// Newcomers see no choice of probes at all; it appears with the first one they unlock.
function drawChoices() {
  const open = Object.keys(UNLOCKS).filter((k) => isOpen(k, done));
  $('#gears').innerHTML = open.length < 2 ? '' : open.map((k) => `<button class="gs-btn gear" type="button" data-gear="${k}" aria-pressed="${k === gear}">${t('gear_' + k)}</button>`).join('');
  $('#about').textContent = open.length < 2 ? '' : t('about_' + gear);
  $('#goalsCount').textContent = t('goalsDone', { n: done.length, all: GOALS.length });
  $('#goalList').innerHTML = openGoals(done).map((q) => `<li><span>${goalText(q)}</span></li>`).join('') || `<li class="done"><span>${t('goalsAll')}</span></li>`;
  const next = Object.keys(UNLOCKS).find((k) => !isOpen(k, done));
  $('#lockedGears').textContent = next ? `${t('locked', { gear: t('gear_' + next), n: UNLOCKS[next] })}. ${t('about_' + next)}` : '';
}
document.addEventListener('click', (e) => {
  const g = e.target.closest('[data-gear]')?.dataset.gear;
  if (g) {
    gear = g; save('gear', g);
    drawChoices();
    $(`[data-gear=${g}]`).focus({ preventScroll: true });
  }
  const l = e.target.closest('[data-lang]');
  if (l) { lang = l.dataset.lang; setLang(lang); applyLanguage(); }
  if (e.target.closest('.mute')) toggleSound();
});
function toggleSound() {
  muted = !muted; setMuted(muted); sound.setMuted(muted); applyLanguage();
  if (!muted) { sound.unlock(); sound.play.sent(0); }
}

// ---------- screens ----------
function show(name) {
  screen = name;
  document.body.dataset.screen = name;
  for (const id of ['menu', 'goals', 'help', 'paused', 'choice', 'result']) $('#' + id).hidden = id !== name;
  const first = { menu: '#solo', goals: '#goals .back', help: '#help .back', paused: '#resume', choice: '#offers button', result: '#again', play: '#field' }[name];
  $(first).focus({ preventScroll: true });
  if (name !== 'play') hints.forEach((h) => { h.hidden = true; });
}
function begin(mode, day = 0) {
  sound.unlock();
  daily = day;
  game = createGame({ mode, seed: day || newSeed(), gear: mode === 'duel' || day ? 'classic' : gear });
  aims = mode === 'duel' ? [] : openGoals(done);
  reached = []; freeze = 0; news = [];
  document.body.dataset.mode = mode;
  rest = 0; lastCrash = null; outcome = null; shown = {}; hintKey = [null, null]; hintUntil = [0, 0];
  view.reset();
  paint();
  show('play');
  layout();
  startHints();
}
// Page and field share the colours of the region.
function paint() {
  const rim = view.scene(game);
  document.documentElement.style.setProperty('--rim', rim);
  $('meta[name=theme-color]').content = rim;
}
function toMenu() {
  outcome = null;
  game = createGame({ mode: 'solo', seed: newSeed() });
  document.body.dataset.mode = 'solo';
  view.reset();
  paint();
  applyLanguage();
  show('menu');
  layout();
}
const pause = () => { if (screen === 'play') { pausedParts(); show('paused'); } };
const resume = () => { if (screen === 'paused') { show('play'); if (!game.started) startHints(); } };

$('#solo').onclick = () => begin('solo');
$('#daily').onclick = () => begin('solo', dayKey(new Date()));
$('#duel').onclick = () => { wins = [0, 0]; begin('duel'); };
$('#openGoals').onclick = () => { drawChoices(); show('goals'); };
$('#openHelp').onclick = () => show('help');
const back = (id) => { show('menu'); $(id).focus({ preventScroll: true }); };
$('#goals .back').onclick = () => back('#openGoals');
$('#help .back').onclick = () => back('#openHelp');
$('#more').onclick = () => openMoreGames('lag', lang);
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
  else if (e.code === 'KeyP' || e.code === 'Escape') { if (screen === 'play') pause(); else if (screen === 'goals') back('#openGoals'); else if (screen === 'help') back('#openHelp'); else resume(); }
  else if (e.code === 'KeyR' && ['play', 'paused', 'result', 'choice'].includes(screen)) again();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('blur', pause);
window.addEventListener('pointerdown', (e) => {
  sound.unlock();
  const now = e.pointerType !== 'mouse';
  if (now !== touch) { touch = now; controlTexts(); }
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
  if (hintKey[i] === 'good' && last < hintUntil[i] && !['good', 'crash'].includes(key)) { news.push([text, time, key]); return; }
  hintKey[i] = key; hintUntil[i] = last + time * 1000;
  hints[i].classList.toggle('good', key === 'good');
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
  const a = $('#arena').getBoundingClientRect(), duel = game.mode === 'duel', start = hintKey.includes('start');
  hints.forEach((h, i) => {
    h.style.top = h.style.bottom = h.style.left = h.style.maxWidth = '';
    if (!duel) { // the strip below the field; two lines may grow upwards into the frame, never over the dish
      const room = innerHeight - a.bottom;
      h.style.bottom = `${Math.max(3, (room - h.offsetHeight) / 2)}px`;
      return;
    }
    if (view.tall) h.style[i ? 'top' : 'bottom'] = `${(i ? a.top : innerHeight - a.bottom) + (start ? 110 : 14)}px`;
    else {
      h.style.left = `${a.left + a.width * (i ? 0.74 : 0.26)}px`; h.style.maxWidth = `${a.width * 0.42}px`;
      h.style.bottom = `${innerHeight - a.bottom + 14}px`;
    }
  });
}

// ---------- events from the rules ----------
const WORDS = { swallowed: 'lost', stolen: 'stolenBy', tapped: 'tapped', save: 'saved', spyDown: 'spyDown', wreck: 'wreckBack', shatter: 'shattered', bump: 'bumped' };
const SOON = { comet: 'soonComet', spy: 'soonSpy', storm: 'soonStorm', swarm: 'soonSwarm' };
const both = (key, time, vars) => game.players.forEach((_, i) => hint(i, key, time, t(key, vars)));
// Good news shares the hint strip: one message at a time, the next one waits its turn.
function toast(text, time = 2.6) { news.push([text, time]); }
function nextNews() {
  if (!news.length || (last < hintUntil[0] && ['good', 'crash'].includes(hintKey[0]))) return;
  const [text, time, key = 'good'] = news.shift();
  hint(0, key, time, text);
}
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
    if (e.type === 'choice') offer();
    if (e.type === 'region') {
      if (e.region > load('far', 1)) save('far', e.region);
      paint(); layout();
      hint(0, 'region', 6, `${place(e.region)}: ${t('new_' + e.id)}`);
    }
    // A blink of stillness gives the big moments weight. Orders still go out during it.
    freeze = Math.max(freeze, { save: 0.14, spyDown: 0.1, crash: 0.09, bump: 0.12, shatter: 0.05 }[e.type] ?? (e.type === 'gem' && e.comet ? 0.09 : 0));
    if (e.type === 'crash' || e.type === 'save') if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(e.type === 'crash' ? 45 : 20);
    if (e.type === 'gem') sound.play.gem(e.count);
    else if (e.type === 'bank') sound.play.bank(e.count);
    else sound.play[e.type]?.(e.player);
    if (e.type === 'launch') {
      if (hintKey[e.player] && hintUntil[e.player] > last + 1e5) hintUntil[e.player] = 0;
      teach('hintCollect', 3);
    }
    if (e.type === 'sent' && e.delay) teach('hintSignal', 5);
    if (e.type === 'gem') teach('hintHome');
    if (e.type === 'bank') { if (seen.hintBank && solo && game.region === 1 && game.moving <= 0 && !seen.hintQuota) { seen.hintQuota = true; save('hints', seen); hint(0, 'hintQuota', 5, t('hintQuota', { n: number(lang, quota(1)) })); } else teach('hintBank', 5.5); }
    if (e.type === 'swallowed') teach('hintSwallowed', 5.5);
    if (e.type === 'relay') teach('hintRelay');
    if (e.type === 'crash') {
      lastCrash = e;
      const parts = [t({ rock: 'crashRock', geyser: 'crashGeyser', edge: 'crashEdge', battery: 'crashBattery' }[e.cause])];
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

// Between two regions: pick one of two parts.
function offer() {
  const next = game.region + 1;
  $('#choiceNew').innerHTML = `<b>${place(next)}:</b> ${t('new_' + regionOf(next).id)}`;
  $('#offers').innerHTML = game.choice.map((k, i) => `<button class="gs-btn offer" type="button" data-offer="${i}">${PART_ART[k]}<b>${t('part_' + k)}</b><span>${t('does_' + k)}</span></button>`).join('');
  show('choice');
  calm('#choice', 600);
}
$('#offers').onclick = (e) => {
  const b = e.target.closest('[data-offer]');
  if (!b || screen !== 'choice') return;
  choose(game, Number(b.dataset.offer));
  sound.play.fit();
  show('play');
  handleEvents();
};
// Whoever is still tapping away at the field must not hit a button by accident.
function calm(id, ms) {
  $(id).classList.add('fresh');
  setTimeout(() => $(id).classList.remove('fresh'), ms);
}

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
  calm('#result', 400);
}
function showResult() {
  const [p, q] = game.players, cause = game.result.cause, n = (x) => number(lang, x);
  const dl = $('#stats'), put = (id, text) => { $(id).textContent = text; };
  if (q) {
    const w = game.result.winner;
    put('#resultTitle', w < 0 ? t('draw') : t('winner', { name: t('player' + (w + 1)) }));
    $('#figure').innerHTML = `<div class="versus"><div>${ICONS.player1} ${t('player1')}<b class="gs-result">${n(p.score)}</b></div><div>${ICONS.player2} ${t('player2')}<b class="gs-result">${n(q.score)}</b></div></div>`;
    put('#record', ''); put('#gap', wins[0] + wins[1] > 1 ? t('wins', { a: wins[0], b: wins[1] }) : ''); put('#near', ''); put('#flight', '');
    $('#goals2').innerHTML = '';
    dl.innerHTML = ['bestHaul', 'stolen', 'lost'].map((k, i) => `<dt>${t(['statHaul', 'statStolen', 'statLost'][i])}</dt><dd>${n(p.stats[k])}</dd><dd>${n(q.stats[k])}</dd>`).join('');
    return;
  }
  const why = cause === 'battery' ? t('whyBattery') : lastCrash?.pending ? late(lastCrash) + '.' : cause === 'edge' ? t('whyEdge') : '';
  put('#resultTitle', t({ rock: 'overRock', geyser: 'overGeyser', edge: 'overEdge', battery: 'overBattery' }[cause]));
  $('#figure').innerHTML = `<div class="gs-result">${n(p.score)}</div>`;
  const short = outcome.before - p.score, close = short > 0 && short < outcome.before * 0.25;
  put('#record', outcome.best ? t('newBest') : '');
  put('#gap', [outcome.best || short <= 0 || close ? '' : t('gap', { n: n(short) }), daily ? t('dailyLine', { n: n(outcome.day.score) }) : ''].filter(Boolean).join(' · '));
  // What was nearly there: the cargo still aboard, the record, or the next region.
  const missing = quota(game.region) - p.score, near = [];
  if (lastCrash?.value) near.push(t('nearCargo', { n: n(lastCrash.value), s: secs(lastCrash.home) }));
  if (close) near.push(t('nearBest', { n: n(short) }));
  else if (missing > 0 && missing <= 200 + game.region * 100) near.push(t('nearRegion', { n: n(missing), place: place(game.region + 1) }));
  put('#near', near.join('. ') || why);
  put('#flight', t('flightLine', { place: place(game.region), time: clock(game.t), delay: secs(p.stats.maxDelay) }));
  const next = openGoals(done).slice(0, Math.max(1, 3 - reached.length));
  $('#goals2').innerHTML = [...reached.map((g) => `<li class="done"><span>${goalText(g)}</span></li>`), ...next.map((g) => `<li><span>${goalText(g)}</span></li>`)].join('');
  dl.innerHTML = '';
}
function shareText() {
  const [p, q] = game.players, n = (x) => number(lang, x), url = location.origin + location.pathname;
  return (q ? t('shareDuel', { a: n(p.score), b: n(q.score) })
    : t(daily ? 'shareDaily' : 'shareSolo', { score: n(p.score), delay: secs(p.stats.maxDelay), place: place(game.region) })) + '\n' + url;
}

// ---------- HUD ----------
const set = (el, key, value, write) => { if (shown[key] !== value) { shown[key] = value; write(el, value); } };
const text = (el, v) => { el.textContent = v; };
function drawHud() {
  game.players.forEach((p, i) => {
    if (p.state === 'fly' && last > alarm[i] && doomed(game, p, 1.1)) { sound.play.alarm(i); alarm[i] = last + 260; }
    const h = huds[i];
    set($('[data-v=score]', h), 's' + i, number(lang, p.score), text);
    const load = number(lang, haulValue(p.cargo, p.gear.haul));
    if (game.mode === 'duel') {
      set($('[data-v=cargo2]', h), 'c' + i, load, text);
      return set($('[data-v=time]', h), 't' + i, clock(Math.ceil(Math.max(0, DUEL_TIME - game.t))), text);
    }
    set($('[data-v=cargo]', h), 'c', load, text);
    set($('[data-v=quota]', h), 'q', t('ofQuota', { n: number(lang, quota(game.region)) }), text);
    set($('#fitted'), 'p', p.parts.join(), (el) => { el.innerHTML = p.parts.map((k) => PART_ART[k]).join(''); });
    const pct = Math.round(p.battery / p.gear.battery * 200) / 2;
    set($('.bar', h), 'b', pct, (el) => { el.firstElementChild.style.transform = `scaleX(${pct / 100})`; el.setAttribute('aria-valuenow', Math.round(pct)); });
    set(h, 'low', p.battery < 10, (el, v) => el.classList.toggle('low', v));
    set($('.lives', h), 'l', p.lives, (el, v) => { el.innerHTML = (v > 4 ? `<i class="on"></i><b>×${v}</b>` : Array.from({ length: Math.max(LIVES, v) }, (_, k) => `<i class="${k < v ? 'on' : ''}"></i>`).join('')) + `<span class="sr">${t('probes', { n: v })}</span>`; });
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
    nextNews();
    drawHud();
  }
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
