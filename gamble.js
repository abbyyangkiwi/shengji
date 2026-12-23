// 炸金花(zjh)和斗牛(niu)。只有虚拟筹码和分数
import { card, note, nm, all, fill, shuffle, newRoom, baseView } from './common.js';
const N = [2, 3, 4, 5, 6, 7, 8];
export const GAMES = {
  zjh: { name: '炸金花', sizes: N, opts: {
    chips: { label: '每人起始筹码', vals: [[500, '500'], [1000, '1000'], [2000, '2000']], def: 1000 },
    ante: { label: '底注', vals: [[5, '5'], [10, '10'], [20, '20']], def: 5 },
    cap: { label: '最多几轮，到了就一起开牌', vals: [[10, '10轮'], [15, '15轮'], [20, '20轮']], def: 15 },
    b235: { label: '不同花的235赢豹子', vals: [[true, '算'], [false, '不算']], def: true } } },
  niu: { name: '斗牛', sizes: N, opts: {
    bank: { label: '庄家怎么定', vals: [['grab', '看四张抢庄'], ['turn', '轮流坐庄']], def: 'grab' },
    big: { label: '倍数', vals: [[false, '普通（牛牛3倍）'], [true, '大倍（牛牛10倍）']], def: false } } },
};
export const newGame = kind => newRoom(kind, 6, Object.fromEntries(Object.entries(GAMES[kind].opts).map(([k, o]) => [k, o.def])));

// ---------- 炸金花 ----------
export function rank3(ids) {
  const c = ids.map(card), r = c.map(x => x.r).sort((a, b) => b - a), flush = c.every(x => x.s === c[0].s);
  const st = r.join() === '14,3,2' ? 3 : r[0] === r[1] + 1 && r[1] === r[2] + 1 ? r[0] : 0;
  const cat = r[0] === r[2] ? 5 : st && flush ? 4 : flush ? 3 : st ? 2 : r[0] === r[1] || r[1] === r[2] ? 1 : 0;
  const key = st && cat !== 5 ? [st, 0, 0] : cat === 1 ? [r[1], r[0] === r[1] ? r[2] : r[0], 0] : r;
  return { cat, v: key.reduce((t, x) => t * 15 + x, cat), name: ['单张', '对子', '顺子', '金花', '顺金', '豹子'][cat], is235: cat === 0 && r.join() === '5,3,2' };
}
export function cmp3(a, b, b235) { const x = rank3(a), y = rank3(b); if (b235) { if (x.is235 && y.cat === 5) return 1; if (y.is235 && x.cat === 5) return -1; } return Math.sign(x.v - y.v); }
const live = g => all(g).filter(s => g.inn[s] && !g.fold[s]);
const nextLive = (g, s) => { for (let i = 1; i <= g.n; i++) { const x = (s + i) % g.n; if (g.inn[x] && !g.fold[x]) return x; } };
const pay = (g, s, x) => { x = Math.min(x, g.chips[s]); g.chips[s] -= x; g.tot[s] += x; };
const rebuy = (g, s) => { g.chips[s] += g.set.chips; g.buy[s] += g.set.chips; };
const levels = g => [1, 2, 4, 8].map(x => x * g.set.ante);
const cost = (g, s, unit = g.unit) => unit * (g.seen[s] ? 2 : 1);
function dealZ(g, rng) {
  for (const s of all(g)) if (g.chips[s] < g.set.ante && g.seats[s].bot) rebuy(g, s);
  const inn = all(g).map(s => g.chips[s] >= g.set.ante); if (inn.filter(Boolean).length < 2) return '至少要两个人有筹码，先补码';
  const d = shuffle(Array.from({ length: 52 }, (_, i) => i), rng);
  Object.assign(g, { inn, fold: fill(g, false), seen: fill(g, false), tot: fill(g, 0), said: {}, open: fill(g, false), pairs: [], unit: g.set.ante, result: null, lap: 1, phase: 'bet', hands: all(g).map(s => (inn[s] ? [d.pop(), d.pop(), d.pop()] : [])) });
  g.btn = g.btn === null ? rng(g.n) : g.btn; g.btn = nextLive(g, g.btn);
  for (const s of live(g)) pay(g, s, g.set.ante); g.start = nextLive(g, g.btn); g.turn = g.start; g.moved = fill(g, 0); return null;
}
function endZ(g, win) {
  const pot = g.tot.reduce((a, b) => a + b, 0), share = Math.floor(pot / win.length); win.forEach((s, i) => { g.chips[s] += share + (i < pot - share * win.length ? 1 : 0); });
  const L = live(g); if (L.length > 1) for (const s of L) g.open[s] = true;
  g.result = { title: `${win.map(s => nm(g, s)).join('、')} 赢了 ${pot}`, win, lines: [L.length > 1 ? '到轮数了，一起开牌' : g.pairs.length ? '' : '其他人都弃牌了', ...all(g).filter(s => g.open[s]).map(s => `${nm(g, s)}：${rank3(g.hands[s]).name}`)].filter(Boolean) };
  g.phase = 'end'; g.turn = null;
}
function after(g, s) {
  if (live(g).length === 1) return endZ(g, live(g));
  g.moved[s]++; g.turn = nextLive(g, s); g.lap = Math.min(...live(g).map(x => g.moved[x])) + 1;
  if (g.lap > g.set.cap) { const L = live(g); let top = [L[0]]; for (const x of L.slice(1)) { const c = cmp3(g.hands[x], g.hands[top[0]], g.set.b235); if (c > 0) top = [x]; else if (!c) top.push(x); } endZ(g, top); }
}
function actZ(g, seat, m) {
  if (g.phase !== 'bet' || !g.inn[seat] || g.fold[seat]) return '现在不能操作';
  if (m.t === 'look') { if (g.seen[seat]) return '已经看过了'; g.seen[seat] = true; note(g, `${nm(g, seat)} 看牌了`); return null; }
  if (g.turn !== seat) return '还没轮到你';
  if (m.t === 'fold') { g.fold[seat] = true; g.said[seat] = '弃牌'; after(g, seat); return null; }
  if (m.t === 'call' || m.t === 'raise') {
    if (m.t === 'raise' && (!levels(g).includes(m.to) || m.to <= g.unit)) return '加注数不对';
    const u = m.t === 'raise' ? m.to : g.unit, c = cost(g, seat, u); if (g.chips[seat] < c) return '筹码不够，可以孤注一掷';
    g.unit = u; pay(g, seat, c); g.said[seat] = `${m.t === 'raise' ? '加注' : g.seen[seat] ? '跟' : '闷'} ${c}`; after(g, seat); return null;
  }
  if (m.t === 'cmp') { // 比牌，要付双份；一样大算主动比的人输
    const o = m.o, c = cost(g, seat) * 2; if (o === seat || !g.inn[o] || g.fold[o]) return '选一个还在的人';
    if (g.moved[seat] < 1) return '第一轮不能比牌'; if (g.chips[seat] < c) return '筹码不够比牌，可以孤注一掷';
    pay(g, seat, c); const w = cmp3(g.hands[seat], g.hands[o], g.set.b235) > 0, lose = w ? o : seat; g.pairs.push([seat, o]); g.fold[lose] = true; g.said[lose] = '比输了'; if (!w) g.said[o] = '比赢了'; else g.said[seat] = '比赢了';
    note(g, `${nm(g, seat)} 和 ${nm(g, o)} 比牌，${nm(g, w ? seat : o)} 赢`); if (live(g).length === 1) { g.open[seat] = g.open[o] = true; } after(g, seat); return null;
  }
  if (m.t === 'allin') { // 孤注一掷：筹码不够跟时，全押，和所有人比，全赢才算赢
    if (g.chips[seat] >= cost(g, seat) * 2) return '筹码还够，不用孤注一掷';
    pay(g, seat, g.chips[seat]); const L = live(g).filter(s => s !== seat), w = L.every(s => cmp3(g.hands[seat], g.hands[s], g.set.b235) > 0);
    note(g, `${nm(g, seat)} 孤注一掷，${w ? '全赢了！' : '没赢'}`); g.open[seat] = true;
    if (w) { for (const s of L) { g.fold[s] = true; g.open[s] = true; } endZ(g, [seat]); } else { g.fold[seat] = true; g.said[seat] = '输了'; after(g, seat); } return null;
  }
  return '不认识的操作';
}
function botZ(g, s, rng) {
  const k = rank3(g.hands[s]), p = k.cat >= 2 ? 0.95 : k.cat === 1 ? 0.7 : card(g.hands[s][0]).r / 40;
  if (!g.seen[s] && (g.moved[s] > 1 || rng(3) === 0)) return { t: 'look' };
  if (g.chips[s] < cost(g, s) * 2) return { t: g.seen[s] && p < 0.5 ? 'fold' : 'allin' };
  if (!g.seen[s]) return { t: 'call' }; if (p < 0.5 && rng(4)) return { t: 'fold' };
  const L = live(g).filter(x => x !== s); if (g.moved[s] >= 2 && (p < 0.8 || g.moved[s] > 6) && rng(2)) return { t: 'cmp', o: L[rng(L.length)] };
  const up = levels(g).find(x => x > g.unit); if (p > 0.9 && up && g.chips[s] > cost(g, s, up) * 2 && !rng(3)) return { t: 'raise', to: up };
  return { t: 'call' };
}

// ---------- 斗牛 ----------
const pip = id => { const r = card(id).r; return r === 14 ? 1 : Math.min(10, r); }, face = id => { const r = card(id).r; return r === 14 ? 1 : r; };
export function niu(ids) { // 返回大小 v、倍数、名字、排好的牌(前三张凑十)
  const r = ids.map(face), p = ids.map(pip), sum = p.reduce((a, b) => a + b, 0), top = Math.max(...ids.map(id => face(id) * 4 + (3 - card(id).s))), sorted = [...ids].sort((a, b) => face(b) - face(a));
  const m = {}; for (const x of r) m[x] = (m[x] || 0) + 1;
  if (r.every(x => x < 5) && sum <= 10) return { lv: 13, top, name: '五小牛', ids: sorted };
  if (Object.values(m).includes(4)) return { lv: 12, top: +Object.keys(m).find(k => m[k] === 4) * 4, name: '炸弹', ids: sorted };
  if (r.every(x => x > 10)) return { lv: 11, top, name: '五花牛', ids: sorted };
  for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) for (let k = j + 1; k < 5; k++) if ((p[i] + p[j] + p[k]) % 10 === 0) { const x = sum % 10 || 10; return { lv: x, top, name: x === 10 ? '牛牛' : '牛' + ' 一二三四五六七八九'[x], ids: [ids[i], ids[j], ids[k], ...ids.filter((_, y) => ![i, j, k].includes(y))], split: true }; }
  return { lv: 0, top, name: '没牛', ids: sorted };
}
const multN = (lv, big) => (big ? Math.max(1, lv) : lv >= 13 ? 8 : lv === 12 ? 6 : lv === 11 ? 5 : lv === 10 ? 3 : lv >= 7 ? 2 : 1);
function dealN(g, rng) {
  const d = shuffle(Array.from({ length: 52 }, (_, i) => i), rng);
  Object.assign(g, { hands: fill(g, () => d.splice(0, 5)), grab: fill(g, null), bet: fill(g, null), shown: fill(g, false), result: null });
  if (g.set.bank === 'turn') { g.bank = g.bank === null ? rng(g.n) : (g.bank + 1) % g.n; g.grab = fill(g, 1); g.phase = 'nbet'; } else { g.bank = null; g.phase = 'grab'; }
}
function actN(g, seat, m, rng) {
  if (g.phase === 'grab') {
    if (m.t !== 'grab' || ![0, 1, 2, 3].includes(m.v) || g.grab[seat] !== null) return '现在是抢庄'; g.grab[seat] = m.v;
    if (g.grab.every(x => x !== null)) { const top = Math.max(...g.grab), c = all(g).filter(s => g.grab[s] === top); g.bank = c[rng(c.length)]; g.phase = 'nbet'; note(g, `${nm(g, g.bank)} 坐庄${top ? `，${top}倍` : ''}`); } return null;
  }
  if (g.phase === 'nbet') {
    if (m.t !== 'bet' || seat === g.bank || ![1, 2, 3].includes(m.v) || g.bet[seat] !== null) return '现在是闲家下注'; g.bet[seat] = m.v;
    if (all(g).every(s => s === g.bank || g.bet[s] !== null)) g.phase = 'open'; return null;
  }
  if (g.phase === 'open') {
    if (m.t !== 'show' || g.shown[seat]) return '点亮牌'; g.shown[seat] = true;
    if (g.shown.every(Boolean)) {
      const R = g.hands.map(niu), B = g.bank, x = Math.max(1, g.grab[B]), d = fill(g, 0), v = r => r.lv * 100 + r.top;
      for (const s of all(g)) if (s !== B) { const w = v(R[s]) > v(R[B]), y = g.bet[s] * x * multN((w ? R[s] : R[B]).lv, g.set.big); d[s] += w ? y : -y; d[B] += w ? -y : y; }
      d.forEach((y, s) => { g.score[s] += y; });
      g.result = { title: `庄家 ${nm(g, B)} ${d[B] > 0 ? '赢' : d[B] < 0 ? '输' : '平'}${d[B] ? Math.abs(d[B]) + '分' : ''}`, d, names: R.map(r => r.name), lines: [`抢庄 ×${x}，再乘下注和牌型倍数`] }; g.phase = 'end';
    } return null;
  }
  return '等下一局';
}

// ---------- 共用 ----------
export function act(g, seat, m, rng) {
  const z = g.kind === 'zjh';
  if (m.t === 'start') {
    if (g.phase !== 'lobby') return '已经开始了'; if (g.seats.some(s => !s)) return '还没坐满';
    Object.assign(g, { round: 1, btn: null, bank: null, score: fill(g, 0) }); if (z) { g.chips = fill(g, g.set.chips); g.buy = fill(g, g.set.chips); return dealZ(g, rng); } dealN(g, rng); return null;
  }
  if (m.t === 'nextRound') { if (g.phase !== 'end') return '这一局还没结束'; const e = z ? dealZ(g, rng) : dealN(g, rng); if (!e) g.round++; return e || null; }
  if (z && m.t === 'rebuy') { if (g.phase !== 'end') return '一局打完才能补码'; if (g.chips[seat] >= g.set.ante * 20) return '筹码还够，不用补'; rebuy(g, seat); note(g, `${nm(g, seat)} 补了 ${g.set.chips}`); return null; }
  return z ? actZ(g, seat, m) : actN(g, seat, m, rng);
}
const botWait = (g, s) => (g.phase === 'bet' ? g.turn === s : g.phase === 'grab' ? g.grab[s] === null : g.phase === 'nbet' ? s !== g.bank && g.bet[s] === null : g.phase === 'open' ? !g.shown[s] : false);
export const waitTime = g => (g.phase !== 'lobby' && all(g).some(s => g.seats[s]?.bot && botWait(g, s)) ? (g.kind === 'zjh' ? 1200 : 500) : null);
export function tick(g, rng) {
  for (const s of all(g)) if (g.seats[s]?.bot && botWait(g, s)) {
    const m = g.phase === 'bet' ? botZ(g, s, rng) : g.phase === 'grab' ? { t: 'grab', v: rng(4) } : g.phase === 'nbet' ? { t: 'bet', v: 1 + rng(3) } : { t: 'show' };
    if (act(g, s, m, rng)) act(g, s, { t: 'fold' }, rng); return;
  }
}
export function view(g, seat, online) {
  const v = baseView(g, seat, online, () => 0); if (g.phase === 'lobby') return v; const end = g.phase === 'end'; v.result = g.result;
  if (g.kind === 'zjh') {
    Object.assign(v, { chips: g.chips, buy: g.buy, fold: g.fold, inn: g.inn, seen: g.seen, said: g.said, pot: end ? 0 : g.tot.reduce((a, b) => a + b, 0), unit: g.unit, lap: g.lap, btn: g.btn, turn: g.turn, tot: g.tot });
    v.show = g.hands.map((h, s) => ((end && g.open[s]) || (s === seat && (g.seen[s] || end)) ? h : null));
    if (seat >= 0 && v.show[seat]?.length) v.mine = rank3(g.hands[seat]).name;
    if (seat >= 0 && g.phase === 'bet' && g.inn[seat] && !g.fold[seat]) { v.canLook = !g.seen[seat]; if (g.turn === seat) { const c = cost(g, seat); v.do = { call: c, ok: g.chips[seat] >= c, cmp: g.moved[seat] > 0 && g.chips[seat] >= 2 * c ? 2 * c : 0, all: g.chips[seat] < 2 * c, up: levels(g).filter(x => x > g.unit && g.chips[seat] >= cost(g, seat, x)).map(x => [x, cost(g, seat, x)]) }; } }
    return v;
  }
  Object.assign(v, { bank: g.bank, grab: g.phase === 'grab' ? g.grab.map((x, s) => (s === seat ? x : x === null ? null : -1)) : g.grab, bet: g.bet, shown: g.shown, bankMode: g.set.bank });
  v.show = g.hands.map((h, s) => { if (end || g.shown[s]) { const r = niu(h); return { ids: r.ids, split: !!r.split, name: r.name }; } if (s !== seat) return null; if (g.phase === 'open') { const r = niu(h); return { ids: r.ids, split: !!r.split, name: r.name }; } return g.set.bank === 'turn' ? null : { ids: h.slice(0, 4) }; });
  v.wait = all(g).filter(s => botWait(g, s)).length; v.need = seat >= 0 && botWait(g, seat);
  return v;
}
