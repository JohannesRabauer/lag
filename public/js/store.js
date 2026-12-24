// localStorage, or plain memory when the browser blocks it.
const memory = {};
export function load(key, fallback) {
  try {
    const raw = localStorage.getItem('lag.' + key);
    return raw === null ? memory[key] ?? fallback : JSON.parse(raw);
  } catch { return memory[key] ?? fallback; }
}
export function save(key, value) {
  memory[key] = value;
  try { localStorage.setItem('lag.' + key, JSON.stringify(value)); } catch { /* memory only */ }
}
export function topScores() {
  const list = load('top', []);
  return Array.isArray(list) ? list.filter((n) => Number.isFinite(n) && n > 0).slice(0, 5) : [];
}
export function addScore(score) {
  const before = topScores();
  if (score <= 0) return { list: before, best: false };
  save('top', [...before, score].sort((a, b) => b - a).slice(0, 5));
  return { list: topScores(), best: score > (before[0] ?? 0) };
}
// The best flight of one day. Yesterday's simply makes room; nothing is lost by staying away.
export function dailyBest(day) {
  const d = load('daily', null);
  return d && d.day === day && Number.isFinite(d.score) ? d.score : 0;
}
export function addDaily(day, score) {
  const before = dailyBest(day);
  if (score > before) save('daily', { day, score });
  return { best: score > before, score: Math.max(before, score) };
}
