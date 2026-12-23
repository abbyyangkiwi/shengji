// 各个游戏共用的小工具
export const card = id => { const i = id % 54; return i >= 52 ? { s: 4, r: i - 37 } : { s: (i / 13) | 0, r: (i % 13) + 2 }; };
export const RN = r => ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '小王', 16: '大王' }[r] || String(r));
export const without = (a, b) => { const s = new Set(b); return a.filter(x => !s.has(x)); };
export const note = (g, text) => { g.note = { n: g.note.n + 1, text }; };
export const nm = (g, s) => g.seats[s]?.name || '空位';
export const all = g => Array.from({ length: g.n }, (_, i) => i);
export const fill = (g, v) => all(g).map(() => (typeof v === 'function' ? v() : v));
export function shuffle(list, rng) {
  const d = [...list];
  for (let i = d.length - 1; i > 0; i--) { const j = rng(i + 1); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}
export const owns = (hand, cards) => cards.length > 0 && new Set(cards).size === cards.length && cards.every(c => hand.includes(c));
export const newRoom = (kind, n, set) => ({ v: 2, kind, phase: 'lobby', n, seats: Array(n).fill(null), set: { ...set }, note: { n: 0, text: '' }, score: Array(n).fill(0), round: 0 });
export const baseView = (g, seat, online, count) => ({
  kind: g.kind, phase: g.phase, n: g.n, me: seat, set: g.set, note: g.note, score: g.score, round: g.round,
  seats: g.seats.map((s, i) => s && { name: s.name, bot: !!s.bot, on: !!s.bot || !!online[i], n: g.phase === 'lobby' ? 0 : count(i) }),
});
// 换人数：尽量留在原位，被挤掉的人补到空位或电脑的位子上；坐不下返回 null
export function reseat(seats, n) {
  if (seats.filter(s => s && !s.bot).length > n) return null;
  const out = Array.from({ length: n }, (_, i) => seats[i] || null);
  for (const p of seats.slice(n)) if (p && !p.bot) {
    let i = out.indexOf(null); if (i < 0) i = out.findIndex(s => s.bot);
    out[i] = p;
  }
  return out;
}
