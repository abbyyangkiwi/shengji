// 德州扑克。只有虚拟筹码
import { card, RN, note, nm, all, fill, shuffle, newRoom, baseView } from './common.js';
export const GAMES = { nlh: { name: '德州扑克', sizes: [2, 3, 4, 5, 6, 7, 8], opts: {
  chips: { label: '每人起始筹码', vals: [[500, '500'], [1000, '1000'], [2000, '2000']], def: 1000 },
  bb: { label: '小盲/大盲', vals: [[10, '5/10'], [20, '10/20'], [50, '25/50']], def: 10 } } } };
export const newGame = () => newRoom('nlh', 6, { chips: 1000, bb: 10 });

// ---------- 比牌 ----------
const CN = ['高牌', '一对', '两对', '三条', '顺子', '同花', '葫芦', '四条', '同花顺'];
function five(ids) {
  const rs = ids.map(id => card(id).r).sort((a, b) => b - a), flush = new Set(ids.map(id => card(id).s)).size === 1;
  const m = new Map(); for (const r of rs) m.set(r, (m.get(r) || 0) + 1);
  const g = [...m].sort((a, b) => b[1] - a[1] || b[0] - a[0]), c = g.map(x => x[1]).join('');
  const st = g.length === 5 ? (rs[0] - rs[4] === 4 ? rs[0] : rs.join() === '14,5,4,3,2' ? 5 : 0) : 0;
  const cat = st && flush ? 8 : c === '41' ? 7 : c === '32' ? 6 : flush ? 5 : st ? 4 : c === '311' ? 3 : c === '221' ? 2 : c === '2111' ? 1 : 0;
  return (st ? [st, 0, 0, 0, 0] : [...g.map(x => x[0]), 0, 0, 0, 0].slice(0, 5)).reduce((t, x) => t * 15 + x, cat);
}
export function best(ids) {
  let top = { v: -1 };
  const go = (i, pick) => { if (pick.length === 5) { const v = five(pick); if (v > top.v) top = { v, cards: pick }; return; } if (ids.length - i < 5 - pick.length) return; go(i + 1, [...pick, ids[i]]); go(i + 1, pick); };
  go(0, []); const cat = Math.floor(top.v / 15 ** 5);
  return { ...top, name: cat === 8 && Math.floor(top.v / 15 ** 4) % 15 === 14 ? '皇家同花顺' : CN[cat] };
}

// ---------- 牌局 ----------
const live = g => all(g).filter(s => g.inn[s] && !g.fold[s]);
const nextOf = (g, s, ok) => { for (let i = 1; i <= g.n; i++) { const x = (s + i) % g.n; if (ok(x)) return x; } return null; };
const put = (g, s, x) => { x = Math.min(x, g.chips[s]); g.chips[s] -= x; g.bet[s] += x; g.tot[s] += x; };
function deal(g, rng) {
  for (const s of all(g)) if (!g.chips[s] && g.seats[s].bot) rebuy(g, s);
  const inn = all(g).map(s => g.chips[s] > 0); if (inn.filter(Boolean).length < 2) return '至少要两个人有筹码，先补码';
  const d = shuffle(Array.from({ length: 52 }, (_, i) => i), rng);
  Object.assign(g, { inn, fold: fill(g, false), bet: fill(g, 0), tot: fill(g, 0), acted: fill(g, false), said: {}, board: [], result: null, show: false, deck: d });
  g.hands = all(g).map(s => (inn[s] ? [d.pop(), d.pop()] : [])); const has = s => inn[s];
  g.btn = g.btn === null ? rng(g.n) : g.btn; g.btn = nextOf(g, g.btn, has);
  const two = inn.filter(Boolean).length === 2; g.sb = two ? g.btn : nextOf(g, g.btn, has); g.bbs = nextOf(g, g.sb, has);
  put(g, g.sb, g.set.bb / 2); put(g, g.bbs, g.set.bb); g.said[g.sb] = '小盲'; g.said[g.bbs] = '大盲';
  g.cur = g.set.bb; g.step = g.set.bb; g.phase = 'bet'; go(g, g.bbs); return null;
}
const rebuy = (g, s) => { g.chips[s] += g.set.chips; g.buy[s] += g.set.chips; };
const can = (g, s) => g.inn[s] && !g.fold[s] && g.chips[s] > 0;
function go(g, from) { // 找下一个要表态的人；没有就进下一条街
  if (live(g).length === 1) return finish(g);
  const others = live(g).filter(s => can(g, s));
  const t = nextOf(g, from, s => can(g, s) && (g.bet[s] < g.cur || (!g.acted[s] && others.length > 1)));
  if (t !== null) { g.turn = t; return; }
  g.turn = null;
  if (others.length <= 1) { g.show = true; g.phase = 'run'; return; } // 都全下了，自动发完
  if (g.board.length === 5) { g.show = true; return finish(g); }
  street(g); go(g, g.btn);
}
function street(g) {
  g.bet = fill(g, 0); g.acted = fill(g, false); g.cur = 0; g.step = g.set.bb; g.said = {};
  for (let i = g.board.length ? 1 : 3; i > 0; i--) g.board.push(g.deck.pop());
}
function finish(g) {
  const L = live(g), pots = []; let prev = 0;
  const rank = g.board.length === 5 && L.length > 1 ? Object.fromEntries(L.map(s => [s, best([...g.hands[s], ...g.board])])) : null;
  const tiers = [...new Set(L.map(s => g.tot[s]))].sort((a, b) => a - b), won = fill(g, 0);
  tiers.forEach((t, i) => {
    const amt = g.tot.reduce((x, c) => x + Math.max(0, (i === tiers.length - 1 ? c : Math.min(c, t)) - prev), 0), el = L.filter(s => g.tot[s] >= t); prev = t;
    if (!amt) return;
    const top = rank ? Math.max(...el.map(s => rank[s].v)) : 0, win = el.filter(s => !rank || rank[s].v === top), share = Math.floor(amt / win.length); let odd = amt - share * win.length;
    for (let j = 1; j <= g.n; j++) { const s = (g.btn + j) % g.n; if (win.includes(s)) { won[s] += share + (odd > 0 ? 1 : 0); if (odd > 0) odd--; } }
    pots.push({ amt, win, solo: el.length === 1 && L.length > 1 });
  });
  won.forEach((x, s) => { g.chips[s] += x; });
  const real = pots.filter(p => !p.solo), top = [...new Set(real.flatMap(p => p.win))];
  g.result = { title: `${top.map(s => nm(g, s)).join('、')} 赢了${rank ? '，' + rank[top[0]].name : ''}`, win: top, names: rank ? Object.fromEntries(L.map(s => [s, rank[s].name])) : null,
    lines: [...real.map((p, i) => `${real.length > 1 ? (i ? `边池${i}` : '主池') : '底池'} ${p.amt}：${p.win.map(s => nm(g, s)).join('、')}${p.win.length > 1 ? ' 平分' : ''}`), ...(rank ? L.map(s => `${nm(g, s)}：${rank[s].name}`) : ['其他人都弃牌了'])] };
  g.phase = 'end'; g.turn = null;
}
export function act(g, seat, m, rng) {
  if (m.t === 'start') {
    if (g.phase !== 'lobby') return '已经开始了';
    if (g.seats.some(s => !s)) return '还没坐满';
    Object.assign(g, { chips: fill(g, g.set.chips), buy: fill(g, g.set.chips), btn: null, round: 1 }); return deal(g, rng);
  }
  if (m.t === 'rebuy') { if (g.phase !== 'end') return '一局打完才能补码'; if (g.chips[seat] >= g.set.bb * 10) return '筹码还够，不用补'; rebuy(g, seat); note(g, `${nm(g, seat)} 补了 ${g.set.chips}`); return null; }
  if (m.t === 'nextRound') { if (g.phase !== 'end') return '这一局还没结束'; const e = deal(g, rng); if (!e) g.round++; return e; }
  if (g.phase !== 'bet' || g.turn !== seat) return '还没轮到你';
  const need = g.cur - g.bet[seat], max = g.bet[seat] + g.chips[seat];
  if (m.t === 'fold') { g.fold[seat] = true; g.said[seat] = '弃牌'; }
  else if (m.t === 'call') { put(g, seat, need); g.acted[seat] = true; g.said[seat] = !g.chips[seat] ? '全下' : need ? '跟注' : '过牌'; }
  else if (m.t === 'raise') {
    if (g.acted[seat]) return '对方全下不够加注额，你只能跟注或弃牌';
    if (!Number.isInteger(m.to) || m.to <= g.cur || m.to > max) return '下注数不对';
    if (m.to < g.cur + g.step && m.to !== max) return `至少加到 ${Math.min(max, g.cur + g.step)}`;
    const up = m.to - g.cur, open = !g.cur; put(g, seat, m.to - g.bet[seat]);
    if (up >= g.step) { g.step = up; g.acted = fill(g, false); }
    g.cur = m.to; g.acted[seat] = true; g.said[seat] = !g.chips[seat] ? '全下' : open ? '下注' : '加注';
  } else return '不认识的操作';
  go(g, seat); return null;
}
function botMove(g, s, rng) {
  const need = g.cur - g.bet[s], pot = g.tot.reduce((a, b) => a + b, 0), h = g.hands[s].map(card), hi = Math.max(h[0].r, h[1].r), lo = Math.min(h[0].r, h[1].r);
  let p = hi === lo ? 0.5 + hi / 32 : (hi + lo) / 40 + (h[0].s === h[1].s ? 0.06 : 0) + (hi - lo === 1 ? 0.04 : 0);
  if (g.board.length) { const mine = best([...g.hands[s], ...g.board]).v / 15 ** 5, base = g.board.length === 5 ? best(g.board).v / 15 ** 5 : 0; p = mine >= 3 ? 0.9 : mine >= 2 ? 0.75 : mine >= 1 ? 0.45 + (hi / 60) : 0.15 + hi / 90; if (base && Math.floor(base) === Math.floor(mine)) p = Math.min(p, 0.35); }
  p += (rng(21) - 10) / 100;
  const max = g.bet[s] + g.chips[s], to = Math.min(max, g.cur + Math.max(g.step, Math.round(pot / 2 / g.set.bb) * g.set.bb));
  if (p > 0.72 && !g.acted[s] && to > g.cur && rng(3)) return { t: 'raise', to };
  if (!need || need / (pot + need) < p - 0.12) return { t: 'call' };
  return { t: 'fold' };
}
export const waitTime = g => (g.phase === 'run' ? 1500 : g.phase === 'bet' && g.seats[g.turn]?.bot ? 1200 : null);
export function tick(g, rng) {
  if (g.phase === 'run') { if (g.board.length === 5) finish(g); else street(g); return; }
  const s = g.turn; if (g.phase === 'bet' && g.seats[s]?.bot) if (act(g, s, botMove(g, s, rng), rng)) act(g, s, { t: 'call' }, rng);
}
export function view(g, seat, online) {
  const v = baseView(g, seat, online, () => 0);
  if (g.phase === 'lobby') return v;
  Object.assign(v, { chips: g.chips, buy: g.buy, bet: g.bet, fold: g.fold, inn: g.inn, said: g.said, board: g.board, pot: g.tot.reduce((a, b) => a + b, 0), btn: g.btn, turn: g.turn, result: g.result });
  if (g.phase === 'end') v.pot = 0;
  v.show = g.hands.map((h, s) => (g.show && g.inn[s] && !g.fold[s] ? h : null));
  if (seat >= 0 && g.inn[seat]) {
    v.hole = g.hands[seat]; if (g.board.length) v.mine = best([...g.hands[seat], ...g.board]).name;
    if (g.turn === seat) { const max = g.bet[seat] + g.chips[seat], need = Math.min(g.chips[seat], g.cur - g.bet[seat]); v.do = { need, all: need === g.chips[seat], open: !g.cur, min: g.acted[seat] || max <= g.cur ? 0 : Math.min(max, g.cur + g.step), max, step: g.set.bb / 2, cur: g.cur }; }
  }
  return v;
}
