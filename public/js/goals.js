// Goals for solo flights. Three are open at a time; each one shows a trick worth knowing.
// Reaching some of them unlocks other probes. No DOM here, so the tests can check them.
const own = (test) => (g) => test(g.players[0].stats, g.players[0], g);
export const GOALS = [
  { id: 'trip', n: 3, done: own((s) => s.bigTrip >= 3) },
  { id: 'points', n: 200, done: own((s, p) => p.score >= 200) },
  { id: 'relay', done: own((s) => s.relays >= 1) },
  { id: 'deep', n: 120, done: own((s) => s.deep >= 1) },
  { id: 'region', n: 2, done: own((s) => s.regions >= 2) },
  { id: 'save', done: own((s) => s.saves >= 1) },
  { id: 'wreck', done: own((s) => s.wrecks >= 1) },
  { id: 'comet', done: own((s) => s.comet >= 1) },
  { id: 'haul', n: 400, done: own((s) => s.bestHaul >= 400) },
  { id: 'spy', done: own((s) => s.spies >= 1) },
  { id: 'storm', done: own((s) => s.storm >= 1) },
  { id: 'points', n: 1000, done: own((s, p) => p.score >= 1000) },
  { id: 'region', n: 3, done: own((s) => s.regions >= 3) },
  { id: 'clean', n: 600, done: own((s, p) => p.score >= 600 && s.crashes === 0) },
  { id: 'trip', n: 6, done: own((s) => s.bigTrip >= 6) },
  { id: 'geysers', n: 3, done: own((s) => s.geyserTrips >= 3) },
  { id: 'saves', n: 3, done: own((s) => s.saves >= 3) },
  { id: 'time', n: 2, done: own((s, p, g) => g.t >= 120) },
  { id: 'haul', n: 1000, done: own((s) => s.bestHaul >= 1000) },
  { id: 'region', n: 5, done: own((s) => s.regions >= 5) },
  { id: 'spies', n: 2, done: own((s) => s.spies >= 2) },
  { id: 'points', n: 3000, done: own((s, p) => p.score >= 3000) },
  { id: 'region', n: 8, done: own((s) => s.regions >= 8) },
];
export const keyOf = (goal) => goal.id + (goal.n ?? '');
export const UNLOCKS = { classic: 0, echo: 3, express: 6, hauler: 9 };

export const cleanDone = (list) => (Array.isArray(list) ? GOALS.map(keyOf).filter((k) => list.includes(k)) : []);
export const openGoals = (done) => GOALS.filter((q) => !done.includes(keyOf(q))).slice(0, 3);
export const isOpen = (gear, done) => done.length >= UNLOCKS[gear];
export const newGears = (before, after) => Object.keys(UNLOCKS).filter((k) => UNLOCKS[k] > before && UNLOCKS[k] <= after);
// The flight of the day: the same sky for everybody, from the local date.
export const dayKey = (d) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
