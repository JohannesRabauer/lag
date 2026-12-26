import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { GOALS } from '../public/js/goals.js';
import { GEARS, REGIONS, PARTS } from '../public/js/sim.js';
import { PART_ART } from '../public/js/parts.js';
import { STRINGS, translate, number } from '../public/js/strings.js';

const pub = new URL('../public/', import.meta.url);
const read = (f) => readFileSync(new URL(f, pub), 'utf8');
const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join();

test('German and English have the same keys and placeholders', () => {
  assert.deepEqual(Object.keys(STRINGS.de).sort(), Object.keys(STRINGS.en).sort());
  for (const k of Object.keys(STRINGS.en)) {
    assert.ok(STRINGS.de[k].trim() && STRINGS.en[k].trim(), k);
    assert.equal(holes(STRINGS.de[k]), holes(STRINGS.en[k]), k);
  }
});

test('German is informal and uses real umlauts', () => {
  const all = Object.values(STRINGS.de).join(' ');
  assert.doesNotMatch(all, /\b(Ihre?n?|Ihnen)\b/);
  assert.doesNotMatch(all, /\b(fuer|zurueck|koennen|naechste|Menue|Verzoegerung)\b/i);
});

test('every key the page asks for exists', () => {
  const html = read('index.html'), main = read('js/main.js');
  const keys = [...html.matchAll(/data-(?:t|aria)="(\w+)"/g), ...main.matchAll(/data-aria="(\w+)"/g),
    ...main.matchAll(/\bt\('(\w+)'[,)]/g), ...main.matchAll(/teach\('(\w+)'/g)].map((m) => m[1]);
  assert.ok(keys.length > 40);
  for (const q of GOALS) keys.push('goal_' + q.id);
  for (const k in GEARS) keys.push('gear_' + k, 'about_' + k);
  for (const q of REGIONS) keys.push('region_' + q.id, 'new_' + q.id);
  for (const k of [...PARTS, 'spare']) { keys.push('part_' + k, 'does_' + k); assert.ok(PART_ART[k], k); }
  for (const k of keys) assert.ok(k in STRINGS.en, k);
});

test('placeholders and number formats', () => {
  assert.equal(translate('de', 'bestLine', { n: 5 }), 'Rekord: 5');
  assert.equal(number('de', 1.5, 1), '1,5');
  assert.equal(number('en', 1.5, 1), '1.5');
});

test('the page asks no other server for anything and works from a subfolder', () => {
  const files = ['index.html', 'series.css', 'css/style.css', ...readdirSync(new URL('js/', pub)).map((f) => 'js/' + f)];
  for (const f of files) {
    const s = read(f).replaceAll('http://www.w3.org/2000/svg', '');
    assert.doesNotMatch(s, /https?:\/\/(?!rabauer\.dev\/)/, f);
    assert.doesNotMatch(s, /(?:src|href)="\/|from '\/|url\(\//, f);
  }
});
