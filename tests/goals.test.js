import test from 'node:test';
import assert from 'node:assert/strict';
import { GOALS, UNLOCKS, keyOf, openGoals, cleanDone, isOpen, newGears, dayKey } from '../public/js/goals.js';
import { GEARS, createGame } from '../public/js/sim.js';

test('three goals are open at a time and nothing is reached at the start', () => {
  const g = createGame({ seed: 1 });
  assert.equal(new Set(GOALS.map(keyOf)).size, GOALS.length);
  for (const q of GOALS) assert.equal(q.done(g), false, keyOf(q));
  assert.equal(openGoals([]).length, 3);
  assert.equal(openGoals(GOALS.map(keyOf)).length, 0);
});

test('probes unlock in steps, all of them reachable', () => {
  assert.deepEqual(Object.keys(UNLOCKS), Object.keys(GEARS));
  assert.ok(isOpen('classic', []) && !isOpen('echo', ['a', 'b']) && isOpen('echo', ['a', 'b', 'c']));
  assert.deepEqual(newGears(2, 3), ['echo']);
  assert.ok(Math.max(...Object.values(UNLOCKS)) <= GOALS.length);
});

test('broken or foreign saved data does no harm', () => {
  for (const junk of [null, 5, {}, 'x']) assert.deepEqual(cleanDone(junk), []);
  assert.deepEqual(cleanDone(['nope', 'relay', 'relay', 3]), ['relay']);
});

test('the flight of the day changes with the date', () => {
  assert.equal(dayKey(new Date(2026, 11, 24)), 20261224);
});
