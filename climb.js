// 掼蛋(gd)、斗地主(ddz)、跑得快(pdk)、双扣(sk)、够级(gj)、保皇(bh)：
// 都是“比上家大才能出”的游戏，共用一套牌型和出牌流程
import { card, RN, without, note, nm, all, fill, shuffle, owns, newRoom, baseView } from './common.js';

export const GAMES = {
  gd: { name: '掼蛋', sizes: [4], opts: {} },
  ddz: { name: '斗地主', sizes: [3], opts: {} },
  pdk: { name: '跑得快', sizes: [3, 4], opts: { must: { label: '能压必须压', vals: [[true, '必须压'], [false, '可以不压']], def: true } } },
  sk: { name: '双扣', sizes: [4], opts: {} },
  gj: { name: '够级', sizes: [6], opts: { dui: { label: '够级牌谁能管', vals: [[true, '只有对头'], [false, '谁都行']], def: true }, bie3: { label: '3什么时候出', vals: [[false, '随便出'], [true, '憋三（留到最后）']], def: false } } },
  bh: { name: '保皇', sizes: [5], opts: {} },
};
const sets = g => g.kind === 'gj' || g.kind === 'bh'; // 只有“几张一样的”这一种牌型，可以挂王
export const newGame = kind => Object.assign(newRoom(kind, GAMES[kind].sizes[0], Object.fromEntries(Object.entries(GAMES[kind].opts).map(([k, o]) => [k, o.def]))), { lv: [2, 2] });

// ---------- 点数 ----------
// 比大小用的点数：斗地主、跑得快里 2 最大(王以外)；掼蛋里级牌介于 A 和小王之间
const val = (r, g) => (r > 14 ? r + 1 : g.kind === 'gd' ? (r === g.level ? 15 : r) : r === 2 ? 15 : r);
const isWild = (id, g) => { if (g.kind !== 'gd') return false; const c = card(id); return c.s === 1 && c.r === g.level; };
export const sortHand = (ids, g) => [...ids].sort((a, b) => val(card(b).r, g) - val(card(a).r, g) || isWild(b, g) - isWild(a, g) || card(a).s - card(b).s || a - b);
const count = ids => { const m = new Map(); for (const id of ids) { const r = card(id).r; m.set(r, (m.get(r) || 0) + 1); } return m; };
const TN = { 1: '单张', 2: '对子', 3: '三张', b: '炸弹', sf: '同花顺', kings: '四王炸', rocket: '王炸', tube: '三连对', plate: '钢板', full: '三带二', 42: '四带二', 44: '四带两对' };

// 一手牌可能的全部解释。t 牌型，k 大小，n 张数，p 炸弹威力(0 不是炸弹)
// 够级、保皇：vec 是从大到小每一位的点数，每一位都更大才算压过
function parseSets(ids, g) {
  const v = ids.map(id => val(card(id).r, g)), jk = v.filter(x => x > 15), nat = [...new Set(v.filter(x => x < 15))], two = v.filter(x => x === 15).length;
  if (nat.length > 1 || (g.kind === 'bh' && nat.length && two)) return [];
  const base = nat.length ? nat[0] : two ? 15 : 0, n = ids.length, vec = [...jk.sort((a, b) => b - a), ...Array(n - jk.length).fill(base)];
  const r = base ? RN(base === 15 ? 2 : base) : '王', name = `${n > 1 ? n + '张' : ''}${r}${jk.length && base ? '挂王' : ''}`;
  return [{ t: 'n' + n, k: base || 16, n, p: 0, vec, name, big: jk.includes(17), jk: jk.length }];
}
// 够级牌：5张10、4张J、3张Q、2张K、2张A起，或者有2单独出、挂了王的
const isGouji = c => c.jk > 0 || c.k >= 15 || c.n >= ({ 10: 5, 11: 4, 12: 3, 13: 2, 14: 2 }[c.k] || 99);
export function parse(ids, g, left = 99) {
  if (sets(g)) return ids.length ? parseSets(ids, g) : [];
  const n = ids.length, out = [];
  const add = (t, k, p = 0, name) => out.push({ t, k, n, p, name: name || TN[t] || t });
  if (!n) return out;
  if (g.kind === 'gd') {
    const wild = ids.filter(id => isWild(id, g)), rest = without(ids, wild), w = wild.length, m = count(rest), rs = [...m.keys()], joker = rs.some(r => r > 14), v = r => val(r, g);
    if (n === 4 && (m.get(15) || 0) === 2 && m.get(16) === 2) { add('kings', 0, 100); return out; }
    if (!rs.length) { add(String(n), 15); return out; } // 只有红心级牌
    if (rs.length === 1 && !(joker && w)) { if (n <= 3) add(String(n), v(rs[0])); else if (!joker) add('b', v(rs[0]), n, `${n}张炸弹`); }
    const fits = (starts, len, each) => starts.filter(s => {
      const need = Array.from({ length: len }, (_, i) => (s + i === 1 ? 14 : s + i));
      return rs.every(r => need.includes(r) && m.get(r) <= each);
    });
    if (n === 5 && !joker) {
      const flush = new Set(rest.map(id => card(id).s)).size === 1;
      for (const s of fits([10, 9, 8, 7, 6, 5, 4, 3, 2, 1], 5, 1)) flush ? add('sf', s, 5.5) : add('s', s, 0, '顺子');
    }
    if (n === 5) for (const a of rs) if (a <= 14) {
      const b = rs.find(r => r !== a);
      if (rs.length === 2 && m.get(a) <= 3 && m.get(b) <= 2 && !(b > 14 && m.get(b) < 2)) add('full', v(a));
    }
    if (n === 6 && !joker) {
      for (const s of fits([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1], 3, 2)) add('tube', s);
      for (const s of fits([13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1], 2, 3)) add('plate', s);
    }
    return out.sort((a, b) => b.p - a.p || b.k - a.k);
  }
  const ddz = g.kind === 'ddz', m = new Map([...count(ids)].map(([r, c]) => [val(r, g), c])), vs = [...m.keys()].sort((a, b) => a - b), top = vs[vs.length - 1];
  if (g.kind === 'sk') {
    if (n === 4 && m.get(16) === 2 && m.get(17) === 2) { add('kings', 0, 100); return out; }
    const eq = c => vs.every(v => m.get(v) === c), seq = vs.every((v, i) => !i || v === vs[i - 1] + 1) && top <= 14;
    if (vs.length === 1) { if (n < 4) add(String(n), top); else add('b', top, n, `${n}张炸弹`); return out; }
    if (seq && eq(1) && n >= 5) add('s' + n, top, 0, '顺子');
    if (seq && eq(2) && n >= 6) add('ss' + n, top, 0, '连对');
    if (seq && eq(3) && n >= 6) add('p' + n / 3, top, 0, '三连张');
    return out;
  }
  const each = c => vs.every(v => m.get(v) === c), line = vs.every((v, i) => !i || v === vs[i - 1] + 1) && top <= 14;
  if (n === 2 && m.get(16) && m.get(17)) { add('rocket', 0, 100); return out; }
  if (vs.length === 1) { if (n < 4) add(String(n), top); else add('b', top, 4); return out; }
  if (each(1) && line && n >= 5) add('s' + n, top, 0, '顺子');
  if (each(2) && line && n >= (ddz ? 6 : 4)) add('ss' + n, top, 0, '连对');
  const tr = vs.filter(v => m.get(v) >= 3 && v < 16);
  for (let k = Math.floor(n / 3); k >= 1; k--) for (const e of [...tr].reverse()) {
    let ok = true; for (let i = 0; i < k; i++) if (!tr.includes(e - i)) ok = false;
    if (!ok || (k > 1 && e > 14)) continue;
    const wing = n - 3 * k, left2 = new Map(m); for (let i = 0; i < k; i++) left2.set(e - i, left2.get(e - i) - 3);
    if (k > 1 && wing === 0) add('p' + k, e, 0, '飞机');
    if (ddz && wing === k) add('w' + k, e, 0, k > 1 ? '飞机带单' : '三带一');
    if (ddz && wing === 2 * k && [...left2.values()].every(c => c % 2 === 0)) add('x' + k, e, 0, k > 1 ? '飞机带对' : '三带二');
    if (!ddz && (wing === 2 * k || (wing < 2 * k && wing > 0 && left === n))) add('x' + k, e, 0, k > 1 ? '飞机带牌' : '三带二');
  }
  if (ddz) for (const q of vs.filter(v => m.get(v) === 4)) {
    const o = vs.filter(v => v !== q);
    if (n === 6) add('42', q); if (n === 8 && o.every(v => m.get(v) % 2 === 0)) add('44', q);
  }
  return out;
}
export function beats(a, b) {
  if (!b) return true;
  if (a.vec) return a.n === b.n && !b.big && a.vec.every((x, i) => x > b.vec[i]);
  if (a.p || b.p) return a.p !== b.p ? a.p > b.p : a.k > b.k;
  return a.t === b.t && a.k > b.k;
}

// ---------- 找能出的牌(电脑和“提示”按钮用) ----------
function setMoves(hand, cur, g) {
  const by = new Map(); for (const id of hand) { const v = val(card(id).r, g); by.set(v, [...(by.get(v) || []), id]); }
  const at = v => by.get(v) || [], vs = [...by.keys()].sort((a, b) => a - b), out = [], need = cur ? cur.vec : null;
  if (cur && (cur.big || cur.n > hand.length)) return [];
  const push = (ids, cost) => { const c = parseSets(ids, g)[0]; if (c && beats(c, cur)) out.push({ ids, c, cost }); };
  for (const v of vs) {
    const own = at(v), n = cur ? cur.n : own.length;
    if (!cur) { push(own, v - own.length); if (own.length > 2) push(own.slice(0, own.length - 1), v + 6); push(own.slice(0, 1), v + (own.length > 1 ? 6 : 0)); continue; }
    const need2 = need.filter(x => x > 15).length; // 对方挂了几张小王，就要几张大王
    for (let j = need2; j <= n; j++) { // 用 j 张王
      const twos = g.kind === 'gj' && v < 15 ? at(15) : [], left = n - j; if (v > 15 && j !== n) continue;
      const nat = v > 15 ? [] : own.slice(0, left), w = twos.slice(0, left - nat.length); if (nat.length + w.length < left) continue;
      const small = at(16), big = at(17), b = need2, s = Math.min(j - b, small.length), b2 = j - s; if (b2 > big.length) continue;
      push([...nat, ...w, ...small.slice(0, s), ...big.slice(0, b2)], v + (own.length - nat.length ? 5 : 0) + w.length * 14 + s * 18 + b2 * 26);
      if (j - need2 > 1) break;
    }
  }
  const seen = new Set(); return out.filter(x => { const k = [...x.ids].sort((a, b) => a - b).join(); if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => a.cost - b.cost);
}
export function moves(hand, cur, g, limit = 60) {
  if (sets(g)) { let l = setMoves(hand, cur, g); if (g.kind === 'gj' && g.set.bie3) l = l.filter(x => !x.ids.some(id => card(id).r === 3) || x.ids.length === hand.length); return l.slice(0, limit); }
  const wild = hand.filter(id => isWild(id, g)), pool = new Map();
  for (const id of without(hand, wild)) { const r = card(id).r; pool.set(r, [...(pool.get(r) || []), id]); }
  const V = r => val(r, g), ranks = [...pool.keys()].sort((a, b) => V(a) - V(b)), found = new Map(), gd = g.kind === 'gd';
  const make = (spec, wings = 0, pairWings = false) => { // spec: [点数, 张数, 花色?]
    let miss = 0; const ids = [];
    for (const [r, c, s] of spec) {
      const have = (pool.get(r) || []).filter(id => s === undefined || card(id).s === s).slice(0, c);
      if (have.length < c && r > 14) return; miss += c - have.length; ids.push(...have);
    }
    if (miss > wild.length || !ids.length) return;
    ids.push(...wild.slice(0, miss));
    if (wings) {
      const rest = ranks.filter(r => !spec.some(x => x[0] === r)).sort((a, b) => (pool.get(a).length > 3) - (pool.get(b).length > 3) || (pairWings ? (pool.get(a).length > 2) - (pool.get(b).length > 2) : pool.get(a).length - pool.get(b).length) || V(a) - V(b)), w = [];
      for (const r of rest) for (const id of (pairWings ? (pool.get(r).length >= 2 ? pool.get(r).slice(0, 2) : []) : pool.get(r))) if (w.length < wings) w.push(id);
      if (w.length < wings && !(g.kind === 'pdk' && ids.length + w.length === hand.length)) return;
      ids.push(...w);
    }
    const c = parse(ids, g, hand.length).find(x => beats(x, cur)); if (!c) return;
    const used = count(ids); let split = 0;
    for (const [r, k] of used) { const h = (pool.get(r) || []).length; if (h > k) split += h >= 4 ? 12 : 4; }
    const cost = (c.p ? 1000 + c.p * 50 : 0) + miss * 25 + split + c.k;
    const key = [...ids].sort((a, b) => a - b).join(); if (!found.has(key)) found.set(key, { ids, c, cost });
  };
  const t = cur && !cur.p ? cur.t : null, want = x => !cur || t === x, seqR = gd ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] : [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14], real = r => (r === 1 ? 14 : r);
  const runs = (len, c) => { for (const s of seqR) if (s + len - 1 <= 14) make(Array.from({ length: len }, (_, i) => [real(s + i), c])); };
  for (const r of ranks) for (const c of [1, 2, 3]) if (want(String(c))) make([[r, c]]);
  if (gd) {
    if (wild.length) { for (let c = 1; c <= wild.length; c++) if (want(String(c))) { const ids = wild.slice(0, c), x = parse(ids, g)[0]; if (beats(x, cur)) found.set('w' + c, { ids, c: x, cost: 60 * c }); } }
    if (want('full')) for (const a of ranks) if (a <= 14) for (const b of ranks) if (a !== b) make([[a, 3], [b, 2]]);
    if (want('s')) runs(5, 1); if (want('tube')) runs(3, 2); if (want('plate')) runs(2, 3);
    for (const r of ranks) if (r <= 14) for (let c = 4; c <= pool.get(r).length + wild.length; c++) make([[r, c]]);
    for (let s = 0; s < 4; s++) for (let a = 1; a <= 10; a++) make(Array.from({ length: 5 }, (_, i) => [real(a + i), 1, s]));
    make([[15, 2], [16, 2]]);
  } else {
    const len = (p, a, b, c, mul) => { if (cur) { if (t && t.startsWith(p) && /^\d+$/.test(t.slice(p.length))) runs(+t.slice(p.length) / mul, c); } else for (let l = b; l >= a; l--) runs(l, c); };
    len('s', 5, 12, 1, 1); len('ss', g.kind === 'pdk' ? 2 : 3, 12, 2, 2);
    for (const p of ['p', 'w', 'x']) for (let k = 1; k <= 8; k++) {
      if (g.kind === 'sk' && p !== 'p') continue;
      if (cur ? t !== p + k : p === 'p' && k === 1) continue; if (p === 'w' && g.kind === 'pdk') continue;
      for (const e of [...seqR, ...(k === 1 && g.kind === 'ddz' ? [2] : [])]) if (k === 1 || e - k + 1 >= 3) make(Array.from({ length: k }, (_, i) => [e - i, 3]), p === 'p' ? 0 : p === 'w' ? k : 2 * k, p === 'x' && g.kind === 'ddz');
    }
    for (const r of ranks) if (g.kind !== 'sk') make([[r, 4]]); else if (r <= 14) for (let c = 4; c <= pool.get(r).length; c++) make([[r, c]]);
    make(g.kind === 'sk' ? [[15, 2], [16, 2]] : [[15, 1], [16, 1]]);
  }
  return [...found.values()].sort((a, b) => a.cost - b.cost).slice(0, limit);
}

// ---------- 发牌 ----------
function deck(g) {
  if (g.kind === 'gd' || g.kind === 'sk') return Array.from({ length: 108 }, (_, i) => i);
  if (g.kind === 'gj') return Array.from({ length: 216 }, (_, i) => i);
  if (g.kind === 'bh') return Array.from({ length: 216 }, (_, i) => i).filter(id => ![3, 4, 5].includes(card(id).r)); // 去掉3、4、5，剩168张
  if (g.kind === 'ddz') return Array.from({ length: 54 }, (_, i) => i);
  const d = Array.from({ length: 52 }, (_, i) => i);
  return g.n === 4 ? d : d.filter(id => { const c = card(id); return !(c.r === 2 && c.s !== 0) && !(c.r === 14 && c.s === 0); }); // 三人：去掉三张2和黑桃A
}
const S3 = 1, HUANG = 53, BAO = 52; // 黑桃3；保皇里带记号的大王(皇帝)和小王(保子)
function deal(g, rng) {
  const d = shuffle(deck(g), rng), k = g.kind === 'ddz' ? 3 : 0, each = Math.ceil((d.length - k) / g.n);
  Object.assign(g, { hands: all(g).map(s => d.filter((_, i) => i < d.length - k && i % g.n === s)), bottom: d.slice(d.length - k), cur: null, plays: {}, out: [], result: null, bombs: 0, bombBy: fill(g, 0), acts: fill(g, 0), landlord: null, gong: null, turn: null, first: false, bao: null, known: false });
  if (g.kind === 'ddz') { g.phase = 'call'; g.turn = g.next ?? rng(3); g.call = { best: 0, who: null, left: 3, said: {} }; g.base = 0; }
  if (g.kind === 'pdk') { g.phase = 'play'; g.turn = g.hands.findIndex(h => h.includes(S3)); g.first = true; }
  if (g.kind === 'sk' || g.kind === 'gj') { g.phase = 'play'; g.turn = g.next ?? rng(g.n); }
  if (g.kind === 'bh') { g.phase = 'play'; g.landlord = g.turn = g.hands.findIndex(h => h.includes(HUANG)); g.bao = g.hands.findIndex(h => h.includes(BAO)); note(g, `${nm(g, g.landlord)} 是皇帝，先出`); }
  if (g.kind === 'gd') {
    g.phase = 'play'; g.turn = rng(4);
    if (g.last) tribute(g);
  }
}
// 掼蛋进贡：自动交最大的牌(红心级牌除外)，赢家自己挑一张还
function tribute(g) {
  const o = g.last, dbl = o[0] % 2 === o[1] % 2, givers = dbl ? [o[2], o[3]] : [o[3]];
  const bigs = givers.reduce((t, s) => t + g.hands[s].filter(id => id % 54 === 53).length, 0);
  if (bigs >= 2) { g.turn = o[0]; note(g, `${givers.map(s => nm(g, s)).join('、')} 有两张大王，抗贡`); return; }
  const best = s => sortHand(g.hands[s].filter(id => !isWild(id, g)), g)[0], list = givers.map(s => ({ from: s, card: best(s) }));
  if (dbl && val(card(list[1].card).r, g) > val(card(list[0].card).r, g)) list.reverse();
  list.forEach((x, i) => { x.to = o[i]; g.hands[x.from] = without(g.hands[x.from], [x.card]); g.hands[x.to].push(x.card); x.ret = null; });
  g.gong = list; g.phase = 'ret'; g.after = list[0].from; g.turn = null;
  note(g, list.map(x => `${nm(g, x.from)} 进贡${RN(card(x.card).r)}给 ${nm(g, x.to)}`).join('，'));
}
const retOk = (g, s) => { const low = g.hands[s].filter(id => card(id).r <= 10 && !isWild(id, g)); return low.length ? low : [sortHand(g.hands[s], g).at(-1)]; };

// ---------- 动作 ----------
export function act(g, seat, m, rng) {
  const hand = g.hands?.[seat] || [], cards = Array.isArray(m.cards) ? m.cards : [];
  switch (m.t) {
    case 'start':
      if (g.phase !== 'lobby') return '已经开始了';
      if (g.seats.some(s => !s)) return '还没坐满';
      Object.assign(g, { score: fill(g, 0), lv: [2, 2], level: 2, last: null, next: null, round: 1 }); deal(g, rng); return null;
    case 'call': {
      if (g.phase !== 'call' || g.turn !== seat) return '还没轮到你叫分';
      const v = m.v, c = g.call;
      if (![0, 1, 2, 3].includes(v) || (v && v <= c.best)) return '要叫得比前面高';
      c.said[seat] = v; if (v) { c.best = v; c.who = seat; }
      if (--c.left && v !== 3) { g.turn = (seat + 1) % 3; return null; }
      if (c.who === null) { note(g, '都不叫，重新发牌'); g.next = (seat + 1) % 3; deal(g, rng); return null; }
      g.landlord = c.who; g.base = c.best; g.hands[c.who].push(...g.bottom); g.turn = c.who; g.phase = 'play';
      note(g, `${nm(g, c.who)} 是地主，${c.best}分`); return null;
    }
    case 'ret': {
      const x = g.phase === 'ret' && g.gong.find(x => x.to === seat && x.ret === null);
      if (!x) return '现在不用还牌';
      if (cards.length !== 1 || !retOk(g, seat).includes(cards[0])) return '还一张10或10以下的牌';
      x.ret = cards[0]; g.hands[seat] = without(hand, cards); g.hands[x.from].push(cards[0]);
      note(g, `${nm(g, seat)} 还${RN(card(cards[0]).r)}给 ${nm(g, x.from)}`);
      if (g.gong.every(x => x.ret !== null)) { g.phase = 'play'; g.turn = g.after; }
      return null;
    }
    case 'play': return play(g, seat, cards, m.as);
    case 'pass':
      if (g.phase !== 'play' || g.turn !== seat) return '还没轮到你';
      if (!g.cur) return '你先出，不能不要';
      if (g.kind === 'pdk' && g.set.must && moves(hand, g.cur.c, g, 1).length) return '你有能压的牌，必须出';
      g.plays[seat] = 'pass'; advance(g, seat); return null;
    case 'nextRound':
      if (g.phase !== 'end') return '这一局还没结束';
      g.round++; deal(g, rng); return null;
  }
  return '不认识的操作';
}
// 够级：对头还在时，够级牌只有对头能管
const allowed = (g, s) => { if (g.kind !== 'gj' || !g.set.dui || !g.cur || !isGouji(g.cur.c)) return true; const d = (g.cur.seat + 3) % 6; return !g.hands[d].length || s === d; };
function advance(g, seat) {
  for (let i = 1; i <= g.n; i++) {
    const s = (seat + i) % g.n;
    if (g.cur && s === g.cur.seat) { // 一圈没人要
      g.cur = null; g.turn = s; g.fresh = true;
      if (!g.hands[s].length) { // 双扣、掼蛋由对家接风，够级、保皇由下一个还有牌的人接
        const o = all(g).map(i => (s + 1 + i) % g.n).filter(x => g.hands[x].length);
        g.turn = (g.kind === 'gd' || g.kind === 'sk' ? o.find(x => x % 2 === s % 2) : null) ?? o[0]; note(g, `${nm(g, g.turn)} 接风`);
      }
      return;
    }
    if (g.hands[s].length && allowed(g, s)) { g.turn = s; return; }
  }
}
function play(g, seat, cards, as) {
  if (g.phase !== 'play') return '现在不能出牌';
  if (g.turn !== seat) return '还没轮到你';
  const hand = g.hands[seat];
  if (!owns(hand, cards)) return '先选牌';
  let ps = parse(cards, g, hand.length);
  if (!ps.length) return '这几张凑不成牌型';
  ps = ps.filter(c => beats(c, g.cur?.c)); if (!ps.length) return `压不过${g.cur.c.name}`;
  if (g.kind === 'gj' && g.set.bie3 && cards.length !== hand.length && cards.some(id => card(id).r === 3)) return '憋三：3要留到最后一手一起出';
  if (g.first && !cards.includes(S3)) return '第一手要带黑桃3';
  if (g.kind === 'pdk' && ps[0].t === '1' && g.hands[(seat + 1) % g.n].length === 1 && val(card(cards[0]).r, g) < Math.max(...hand.map(id => val(card(id).r, g)))) return '下家只剩一张，单张要出最大的';
  const types = [...new Map(ps.map(c => [c.t, c])).values()];
  let c = ps[0];
  if (!g.cur && types.length > 1 && !ps[0].p) { // 红心级牌配出来有两种解释，让出牌的人选
    c = types.find(x => x.t === as); if (!c) return { pick: types.map(x => ({ t: x.t, name: x.name })) };
    c = ps.find(x => x.t === c.t);
  }
  if (g.fresh || !g.cur) { g.plays = {}; g.fresh = false; }
  g.first = false; g.cur = { seat, c }; g.plays[seat] = sortHand(cards, g); g.hands[seat] = without(hand, cards); g.acts[seat]++;
  if (c.p) { g.bombs++; g.bombBy[seat]++; note(g, `${nm(g, seat)}：${c.name}！`); }
  if (g.kind === 'gj' && isGouji(c) && g.set.dui && g.hands[(seat + 3) % 6].length) note(g, `${nm(g, seat)} 够级：${c.name}，只有对头能管`);
  if (g.kind === 'bh' && !g.known && cards.includes(BAO)) { g.known = true; note(g, g.bao === g.landlord ? `${nm(g, seat)} 是独保，一个打四个` : `${nm(g, seat)} 是保子！`); }
  if (g.hands[seat].length) { advance(g, seat); return null; }
  g.out.push(seat);
  const o = g.out;
  if (sets(g)) { if (o.length >= g.n - 1) finishSets(g); else { note(g, `${nm(g, seat)} 出完了，第${o.length}名`); advance(g, seat); } return null; }
  if (g.kind !== 'gd' && g.kind !== 'sk') { finish(g, seat); return null; }
  if (o.length === 3 || (o.length === 2 && o[0] % 2 === o[1] % 2)) (g.kind === 'gd' ? finishGd : finishSk)(g); else { note(g, `${nm(g, seat)} 出完了，第${o.length}名`); advance(g, seat); }
  return null;
}
function finish(g, w) {
  const lines = [], d = fill(g, 0);
  if (g.kind === 'ddz') {
    const L = g.landlord, win = w === L, farm = all(g).filter(s => s !== L);
    const spring = win ? farm.every(s => !g.acts[s]) : g.acts[L] === 1, mult = 2 ** g.bombs * (spring ? 2 : 1), x = g.base * mult;
    for (const s of farm) { d[s] = win ? -x : x; d[L] += win ? x : -x; }
    lines.push(`叫分 ${g.base}${g.bombs ? `，${g.bombs}个炸弹` : ''}${spring ? '，春天' : ''}，一共 ×${mult}`);
    g.next = w; g.result = { title: win ? `地主 ${nm(g, L)} 赢了` : '农民赢了', lines, d };
  } else {
    const full = g.n === 3 ? 16 : 13;
    for (const s of all(g)) if (s !== w) { const k = g.hands[s].length, x = k === 1 ? 0 : k === full ? k * 2 : k; d[s] -= x; d[w] += x; }
    for (const s of all(g)) for (const o of all(g)) if (s !== o) { d[s] += 10 * g.bombBy[s]; d[o] -= 10 * g.bombBy[s]; }
    lines.push('剩几张输几分，剩一张不输，一张没出翻倍' + (g.bombs ? '；炸弹每家付10分' : ''));
    g.result = { title: `${nm(g, w)} 跑得最快`, lines, d };
  }
  d.forEach((x, s) => { g.score[s] += x; }); g.phase = 'end'; g.turn = null;
}
function order(g) { const o = [...g.out, ...all(g).filter(s => !g.out.includes(s))], k = g.out.length; o.splice(k, 9, ...o.slice(k).sort((a, b) => g.hands[a].length - g.hands[b].length)); return o; }
function settle(g, d, title, lines, o) { d.forEach((x, s) => { g.score[s] += x; }); g.result = { title, lines, d, order: o }; g.phase = 'end'; g.turn = null; }
function finishSk(g) {
  const o = order(g), t = o[0] % 2, i = o.indexOf((o[0] + 2) % 4), x = [0, 3, 2, 1][i];
  g.next = o[0]; settle(g, all(g).map(s => (s % 2 === t ? x : -x)), `${nm(g, o[0])}、${nm(g, (o[0] + 2) % 4)} ${['', '双扣', '单扣', '平扣'][i]}`, [`名次：${o.map(s => nm(g, s)).join(' > ')}`, `每人${x}分`], o);
}
function finishSets(g) {
  const o = order(g), names = l => l.map(s => nm(g, s)).join('、'), rank = `名次：${o.map(s => nm(g, s)).join(' > ')}`;
  if (g.kind === 'gj') {
    const p = [4, 2, 0, 0, -2, -4], t = o.reduce((a, s, i) => a + (s % 2 === 0 ? p[i] : 0), 0), sweep = new Set(o.slice(0, 3).map(s => s % 2)).size === 1, x = t * (sweep ? 2 : 1);
    g.next = o[0]; settle(g, all(g).map(s => (s % 2 === 0 ? x : -x)), x ? `${names(all(g).filter(s => s % 2 === (x > 0 ? 0 : 1)))} 赢了` : '打平了', [rank, `头科4分、二科2分、二落扣2分、大落扣4分${sweep ? '，前三名都是一边，翻倍' : ''}`], o); return;
  }
  const E = g.landlord, B = g.bao, d = fill(g, 0), at = s => o.indexOf(s); let title, line;
  if (E === B) { const k = at(E), x = k === 0 ? 3 : k === 1 ? 0 : -3; for (const s of all(g)) d[s] = s === E ? 4 * x : -x; title = `独保 ${nm(g, E)} ${x > 0 ? '赢了' : x ? '输了' : '打平'}`; line = '一个打四个：第一名赢12分，第二名打平，再往后输12分'; }
  else { const p = [2, 1, 0, -1, -2], x = p[at(E)] + p[at(B)]; for (const s of all(g)) d[s] = s === E ? 2 * x : s === B ? x : -x; title = x ? (x > 0 ? '皇帝和保子赢了' : '革命党赢了') : '打平了'; line = `皇帝 ${nm(g, E)}，保子 ${nm(g, B)}。皇帝输赢算两份`; }
  settle(g, d, title, [rank, line], o);
}
function finishGd(g) {
  const o = [...g.out, ...all(g).filter(s => !g.out.includes(s))]; if (g.out.length === 2) o.splice(2, 2, ...o.slice(2).sort((a, b) => g.hands[a].length - g.hands[b].length));
  const t = o[0] % 2, up = [0, 3, 2, 1][o.indexOf((o[0] + 2) % 4)], over = g.lv[t] === 14 && g.level === 14 && up > 1;
  const from = g.lv[t]; if (!over) g.lv[t] = Math.min(14, from + up);
  g.result = { title: `${nm(g, o[0])}、${nm(g, (o[0] + 2) % 4)} ${over ? '打过A，赢了' : '赢了'}`, order: o,
    lines: [`名次：${o.map(s => nm(g, s)).join(' > ')}`, over ? '' : g.lv[t] === from ? '打A要过，对家不能是最后一名，还是打A' : `${up === 3 ? '双下，' : ''}升 ${g.lv[t] - from} 级`, over ? '' : `下一局打 ${RN(g.lv[t])}`].filter(Boolean) };
  g.last = o; g.level = g.lv[t]; g.phase = over ? 'over' : 'end'; g.turn = null;
}

// ---------- 电脑 ----------
const side = (g, s, o) => (g.kind === 'bh' ? s === o || (s === g.bao || o === s ? (s === g.landlord || s === g.bao) === (o === g.landlord || o === g.bao) : g.known ? (s === g.landlord || s === g.bao) === (o === g.landlord || o === g.bao) : false) : ['gd', 'sk', 'gj'].includes(g.kind) ? s % 2 === o % 2 : g.kind === 'ddz' ? (s === g.landlord) === (o === g.landlord) : s === o);
function botMove(g, s) {
  const hand = g.hands[s];
  if (g.phase === 'ret') { const x = g.gong.find(x => x.to === s && x.ret === null); return x ? { t: 'ret', cards: [sortHand(retOk(g, s), g).at(-1)] } : null; }
  if (g.turn !== s) return null;
  if (g.phase === 'call') { const big = hand.filter(id => val(card(id).r, g) >= 15).length, v = big >= 5 ? 3 : big >= 4 ? 2 : big >= 3 ? 1 : 0; return { t: 'call', v: v > g.call.best ? v : 0 }; }
  if (g.phase !== 'play') return null;
  let ms = moves(hand, g.cur?.c, g);
  if (g.first) ms = ms.filter(x => x.ids.includes(S3));
  if (g.kind === 'pdk' && g.hands[(s + 1) % g.n].length === 1) { const top = Math.max(...hand.map(id => val(card(id).r, g))); ms = ms.filter(x => x.c.t !== '1' || x.c.k === top); }
  if (!g.cur) {
    const all = ms.find(x => x.ids.length === hand.length); if (all) return mv(g, all);
    const pick = ms.filter(x => !x.c.p).sort((a, b) => (a.cost - a.ids.length * 3) - (b.cost - b.ids.length * 3))[0] || ms[0];
    return mv(g, pick);
  }
  if (!ms.length) return { t: 'pass' };
  const must = g.kind === 'pdk' && g.set.must, x = ms[0], mate = side(g, s, g.cur.seat), danger = Math.min(...g.hands.map((h, o) => (side(g, s, o) || !h.length ? 99 : h.length))) <= 6;
  if (ms.some(y => y.ids.length === hand.length)) return mv(g, ms.find(y => y.ids.length === hand.length));
  if (must) return mv(g, x);
  if (sets(g) && x.cost > (danger ? 60 : 24)) return { t: 'pass' };
  if (mate && (x.cost > 12 || x.c.p)) return { t: 'pass' };
  if (x.c.p && !danger) return { t: 'pass' };
  return mv(g, x);
}
const mv = (g, x) => ({ t: 'play', cards: x.ids, as: x.c.t });
export function waitTime(g) {
  if (g.phase === 'lobby' || g.phase === 'end' || g.phase === 'over') return null;
  return all(g).some(s => g.seats[s]?.bot && botMove(g, s)) ? 1200 : null;
}
export function tick(g, rng) {
  for (const s of all(g)) if (g.seats[s]?.bot) { const m = botMove(g, s); if (m) { act(g, s, m, rng); return; } }
}

// ---------- 各人看到的 ----------
export function view(g, seat, online) {
  const v = baseView(g, seat, online, i => g.hands[i].length);
  v.lv = g.lv;
  if (g.phase === 'lobby') return v;
  const done = g.phase === 'end' || g.phase === 'over';
  if (g.kind === 'gd' && !done) v.seats.forEach((s, i) => { if (s && i !== seat && s.n > 10) s.n = null; }); // 10张以内才报牌
  Object.assign(v, { level: g.level, turn: g.turn, cur: g.cur && { seat: g.cur.seat, name: g.cur.c.name, n: g.cur.c.n }, plays: g.plays, out: g.out, result: g.result, base: g.base, bombs: g.bombs, landlord: g.landlord });
  if (g.kind === 'gj' && g.cur && g.set.dui && isGouji(g.cur.c) && g.hands[(g.cur.seat + 3) % 6].length) v.duel = (g.cur.seat + 3) % 6;
  if (g.kind === 'bh') { v.known = g.known || done; v.bao = v.known || seat === g.bao ? g.bao : null; v.marks = { [HUANG]: '皇', [BAO]: '保' }; }
  if (g.kind === 'ddz') { v.call = g.phase === 'call' ? { best: g.call.best, said: g.call.said } : null; if (g.landlord !== null) v.bottom = g.bottom; }
  if (g.gong && !Object.keys(g.plays).length) v.gong = g.gong;
  if (done) v.left = g.hands.map(h => sortHand(h, g));
  if (seat >= 0) {
    v.hand = sortHand(g.hands[seat], g); v.groups = v.hand.map(id => (isWild(id, g) ? 4 : 0));
    if (g.phase === 'ret') { v.mustRet = g.gong.some(x => x.to === seat && x.ret === null); if (v.mustRet) v.retOk = retOk(g, seat); }
    if (g.gong && !g.acts[seat]) v.fresh = g.gong.flatMap(x => (x.to === seat ? [x.card] : x.from === seat && x.ret !== null ? [x.ret] : []));
    if (g.phase === 'play' && g.turn === seat) { v.hints = moves(g.hands[seat], g.cur?.c, g, 12).filter(x => !g.first || x.ids.includes(S3)).map(x => x.ids); v.mustPlay = !g.cur || (g.kind === 'pdk' && g.set.must && v.hints.length > 0); }
  }
  return v;
}
