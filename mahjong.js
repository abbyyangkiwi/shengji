// 麻将。一套引擎，规则全是开关；“玩法”只是一键把开关设成某个地方的打法
import { without, note, nm, all, fill, shuffle, newRoom, baseView } from './common.js';

const yes = (a, b) => [[true, a], [false, b]];
export const STYLES = {
  dz: { zi: true, chi: true, zimo: false, pay: 3, gui: 'no', que: false, xz: false, gen: false, ma: 0, kai: false, yao: false, san: false, ke: false, seven: true },
  sc: { zi: false, chi: false, zimo: false, pay: 1, gui: 'no', que: true, xz: true, gen: true, ma: 0, kai: false, yao: false, san: false, ke: false, seven: true },
  gd: { zi: true, chi: false, zimo: true, pay: 3, gui: 'flip', que: false, xz: false, gen: false, ma: 4, kai: false, yao: false, san: false, ke: false, seven: true },
  db: { zi: true, chi: true, zimo: false, pay: 2, gui: 'no', que: false, xz: false, gen: false, ma: 0, kai: true, yao: true, san: true, ke: true, seven: false },
};
export const GAMES = { mj: { name: '麻将', sizes: [4], opts: {
  style: { label: '玩法（点一下，下面的规则会一起变；也可以自己再改）', vals: [['dz', '大众'], ['sc', '四川血战'], ['gd', '广东'], ['db', '东北']], def: 'dz' },
  zi: { label: '字牌（东南西北中发白）', vals: yes('有', '没有') },
  chi: { label: '能不能吃', vals: yes('能吃', '不能吃') },
  zimo: { label: '怎么胡', vals: [[false, '可以点炮'], [true, '只能自摸']] },
  pay: { label: '点炮怎么付', vals: [[1, '付一份'], [2, '三家付，点炮的付双份'], [3, '一人包三份']] },
  gui: { label: '鬼牌（当任何牌用）', vals: [['no', '没有'], ['zhong', '红中当鬼'], ['flip', '翻一张定鬼']] },
  ma: { label: '胡了以后抓马', vals: [[0, '不抓'], [2, '2张'], [4, '4张'], [6, '6张']] },
  que: { label: '定缺（开局选一门不要，打光才能胡）', vals: yes('要', '不要') },
  xz: { label: '血战到底（一家胡了，其他人接着打）', vals: yes('要', '不要') },
  gen: { label: '根和杠上炮（每四张一样的翻倍）', vals: yes('算', '不算') },
  kai: { label: '要开门（吃、碰或明杠过才能胡）', vals: yes('要', '不要') },
  yao: { label: '要有幺九或字牌才能胡', vals: yes('要', '不要') },
  san: { label: '要万筒条三门都有才能胡', vals: yes('要', '不要') },
  ke: { label: '要有刻子，或中发白做将，才能胡', vals: yes('要', '不要') },
  seven: { label: '七对', vals: yes('能胡', '不能胡') } } } };
export const newGame = () => newRoom('mj', 4, { style: 'dz', ...STYLES.dz });
export const onSet = (g, key) => { if (key === 'style') Object.assign(g.set, STYLES[g.set.style]); };

export const kind = id => id >> 2; // 0-8万 9-17筒 18-26条 27-30东南西北 31中 32发 33白
export const TILE = k => (k < 27 ? '一二三四五六七八九'[k % 9] + '万筒条'[(k / 9) | 0] : ['东风', '南风', '西风', '北风', '红中', '发财', '白板'][k - 27]);
const suit = k => (k < 27 ? (k / 9) | 0 : 3);
const cnt = ks => { const c = Array(34).fill(0); for (const k of ks) c[k]++; return c; };

// ---------- 胡牌判断。c 是各种牌的张数，w 是鬼牌张数 ----------
// triOnly：只许刻子；wantTri：至少要有一个刻子
function melded(c, w, triOnly, wantTri, i = 0) {
  while (i < 34 && !c[i]) i++;
  if (i === 34) return !wantTri || w >= 3;
  const x = Math.min(c[i], 3), gap = 3 - x;
  if (gap <= w) { c[i] -= x; const ok = melded(c, w - gap, triOnly, false, i); c[i] += x; if (ok) return true; }
  if (!triOnly && i < 27) for (let s = Math.max(i - 2, i - (i % 9)); s <= i; s++) {
    if (s % 9 > 6) continue;
    const use = [s, s + 1, s + 2].filter(k => c[k]), miss = 3 - use.length; if (miss > w) continue;
    for (const k of use) c[k]--; const ok = melded(c, w - miss, triOnly, wantTri, i); for (const k of use) c[k]++;
    if (ok) return true;
  }
  return false;
}
function standard(c, w, triOnly, wantTri, pairOk = () => true) {
  for (let k = 0; k < 34; k++) {
    const x = Math.min(2, c[k]); if (!x || 2 - x > w || !pairOk(k)) continue;
    c[k] -= x; const ok = melded(c, w - (2 - x), triOnly, wantTri); c[k] += x; if (ok) return true;
  }
  return w >= 2 && pairOk(-1) && melded(c, w - 2, triOnly, wantTri);
}
const ORPH = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
const seven = (c, w, n) => n === 14 && c.reduce((t, x) => t + (x % 2), 0) <= w;
const orphans = (c, w, n) => n === 14 && c.every((x, k) => !x || ORPH.includes(k)) && c.reduce((t, x) => t + Math.max(0, x - 1), 0) <= 1;
const split = (ks, gui) => ({ c: cnt(ks.filter(k => k !== gui)), w: ks.filter(k => k === gui).length });
// ks：手里的牌(含要胡的那张，不含吃碰杠出去的)；o：规则；que：定缺的花色
export function isWin(ks, melds = [], o = {}, gui = -1, que = null) {
  const { c, w } = split(ks, gui), n = ks.length;
  if (que !== null && que !== undefined && ks.some(k => k !== gui && suit(k) === que)) return false;
  if (o.zi !== false && orphans(c, w, n)) return true;
  if (o.seven !== false && seven(c, w, n)) return true;
  const ex = melds.flatMap(m => m.tiles.map(kind)), every = [...ks.filter(k => k !== gui), ...ex];
  if (o.kai && !melds.some(m => m.t !== 'angang')) return false;
  if (o.yao && !every.some(k => ORPH.includes(k)) && !w) return false;
  if (o.san && new Set(every.filter(k => k < 27).map(suit)).size < 3) return false;
  if (o.ke && !melds.some(m => m.t !== 'chi')) return standard(c, w, false, true) || standard(c, w, false, false, k => k > 30);
  return standard(c, w, false, false);
}
export function waits(ks, melds, o, gui = -1, que = null) {
  const c = cnt(ks), out = [], end = o?.zi === false ? 27 : 34;
  for (let k = 0; k < end; k++) if (c[k] < 4 && isWin([...ks, k], melds, o, gui, que)) out.push(k);
  return out;
}
export function fans(ks, melds, how, o = {}, gui = -1) {
  const { c, w } = split(ks, gui), f = [], ex = melds.flatMap(m => m.tiles.map(kind)), every = [...ks.filter(k => k !== gui), ...ex], n = ks.length;
  const suits = new Set(every.filter(k => k < 27).map(suit)), honor = every.some(k => k > 26), sc = o.gen;
  const std = standard(c, w, false, false), quad = c.filter(x => x === 4).length + melds.reduce((t, m) => t + (m.t === 'gang' || m.t === 'angang' || (m.t === 'peng' && c[kind(m.tiles[0])] === 1) ? 1 : 0), 0);
  let orph = false;
  if (o.zi !== false && orphans(c, w, n)) { orph = true; f.push(['十三幺', 8]); }
  else if (melds.every(m => m.t !== 'chi') && std && standard(c, w, true, false)) f.push(['碰碰胡', 2]);
  else if (o.seven !== false && seven(c, w, n)) f.push(!sc && c.includes(4) ? ['豪华七对', 4] : ['七对', sc ? 4 : 2]);
  if (!suits.size && !orph) f.push(['字一色', 8]); else if (suits.size === 1 && !orph) f.push(honor ? ['混一色', 2] : ['清一色', 4]);
  if (sc && quad) f.push([`${quad}根`, 2 ** quad]);
  if (sc && n === 2) f.push(['金钩钓', 2]);
  if (gui >= 0 && !w) f.push(['没有鬼牌', 2]);
  if (how.gang) f.push(['杠上开花', 2]); if (how.pao && sc) f.push(['杠上炮', 2]); if (how.last) f.push(['海底捞月', 2]); if (how.rob) f.push(['抢杠胡', 2]);
  return { list: f.length ? f : [['平胡', 1]], mult: f.reduce((t, x) => t * x[1], 1) };
}

// ---------- 牌局 ----------
const ks = (g, s) => g.hands[s].map(kind);
const active = g => all(g).filter(s => !g.won.includes(s));
const nextOf = (g, s) => { for (let i = 1; i <= 4; i++) if (!g.won.includes((s + i) % 4)) return (s + i) % 4; };
const can = (g, s, list) => isWin(list, g.melds[s], g.set, g.gui, g.que ? g.que[s] : null);
const waitsOf = (g, s, list = ks(g, s)) => waits(list, g.melds[s], g.set, g.gui, g.que ? g.que[s] : null);
function deal(g, rng) {
  const w = shuffle(Array.from({ length: g.set.zi ? 136 : 108 }, (_, i) => i).filter(id => g.set.gui !== 'zhong' || g.set.zi || id < 108), rng);
  if (g.set.gui === 'zhong' && !g.set.zi) for (let id = 124; id < 128; id++) w.splice(rng(w.length + 1), 0, id); // 没有字牌也要放四张红中
  Object.assign(g, { wall: w, hands: fill(g, () => w.splice(0, 13)), melds: fill(g, () => []), river: fill(g, () => []), claim: null, result: null, last: null, drawn: null, afterGang: false, pao: false,
    won: [], wins: [], d: fill(g, 0), gangs: [], lines: [], que: null, gui: -1, flip: null, turn: g.dealer, ma: [] });
  if (g.set.gui === 'zhong') g.gui = 31;
  if (g.set.gui === 'flip') { g.flip = w.pop(); const k = kind(g.flip); g.gui = k < 27 ? k - (k % 9) + ((k % 9) + 1) % 9 : k < 31 ? 27 + ((k - 26) % 4) : 31 + ((k - 30) % 3); note(g, `翻出${TILE(k)}，鬼牌是${TILE(g.gui)}`); }
  if (g.set.que) { g.phase = 'que'; g.que = fill(g, null); g.turn = null; return; }
  draw(g, g.dealer);
}
function draw(g, s, gang = false) {
  if (!g.wall.length) return finish(g, true);
  g.turn = s; g.claim = null; g.afterGang = gang; g.phase = 'turn'; g.pao = false;
  g.drawn = gang ? g.wall.pop() : g.wall.shift(); g.hands[s].push(g.drawn);
}
function mine(g, s) { // 轮到自己时能做的
  if (g.phase !== 'turn' || g.turn !== s || g.drawn === null) return { hu: false, gang: [] };
  const c = cnt(ks(g, s)), gang = g.wall.length ? c.flatMap((x, k) => (k !== g.gui && !(g.que && suit(k) === g.que[s]) && (x === 4 || (x && g.melds[s].some(m => m.t === 'peng' && kind(m.tiles[0]) === k))) ? [k] : [])) : [];
  return { hu: can(g, s, ks(g, s)), gang };
}
function openClaim(g, tile, from, rob) {
  const k = kind(tile), opts = {};
  for (let i = 1; i < 4; i++) {
    const s = (from + i) % 4; if (g.won.includes(s)) continue;
    const c = cnt(ks(g, s)), o = {};
    if (!g.set.zimo && can(g, s, [...ks(g, s), k])) o.hu = true;
    if (!rob && k !== g.gui && !(g.que && suit(k) === g.que[s])) {
      if (c[k] >= 2) o.peng = true;
      if (c[k] === 3 && g.wall.length) o.gang = true;
      if (g.set.chi && s === nextOf(g, from) && k < 27) { const p = k % 9, l = [[-2, -1], [-1, 1], [1, 2]].filter(([a, b]) => p + a >= 0 && p + b < 9 && c[k + a] && c[k + b] && k + a !== g.gui && k + b !== g.gui).map(([a, b]) => [k + a, k + b]); if (l.length) o.chi = l; }
    }
    if (Object.keys(o).length) opts[s] = o;
  }
  if (!Object.keys(opts).length) return false;
  g.claim = { tile, from, rob, opts, ans: {} }; g.phase = 'claim'; g.turn = null; return true;
}
const PR = { hu: 3, gang: 2, peng: 2, chi: 1, no: 0 }, topOf = o => (o.hu ? 3 : o.peng || o.gang ? 2 : 1);
function settleClaim(g, rng) {
  const C = g.claim, open = Object.keys(C.opts).filter(s => !C.ans[s]), got = Object.entries(C.ans).filter(([, a]) => a.t !== 'no').sort((a, b) => PR[b[1].t] - PR[a[1].t]);
  const p = got.length ? PR[got[0][1].t] : 0;
  if (open.some(s => topOf(C.opts[s]) > p || (p === 3 && C.opts[s].hu))) return;
  if (!got.length && open.length) return;
  if (p === 3) return win(g, got.filter(x => x[1].t === 'hu').map(x => +x[0]), C.from, C.tile, C.rob, rng);
  if (!p) { if (C.rob) return addGang(g, C.from, C.tile); return draw(g, nextOf(g, C.from)); }
  const s = +got[0][0], a = got[0][1], take = (k, n) => g.hands[s].filter(id => kind(id) === k).slice(0, n), k = kind(C.tile);
  g.river[C.from].pop(); g.claim = null; g.pao = false;
  const use = a.t === 'chi' ? [...take(a.with[0], 1), ...take(a.with[1], 1)] : take(k, a.t === 'gang' ? 3 : 2);
  g.hands[s] = without(g.hands[s], use); g.melds[s].push({ t: a.t, tiles: [...use, C.tile].sort((x, y) => x - y), from: C.from });
  note(g, `${nm(g, s)} ${{ chi: '吃', peng: '碰', gang: '杠' }[a.t]} ${TILE(k)}`);
  if (a.t === 'gang') { g.gangs.push({ s, pay: [C.from], x: g.set.gen ? 2 : 3 }); return draw(g, s, true); }
  g.turn = s; g.phase = 'turn'; g.drawn = null; g.afterGang = false;
}
function addGang(g, s, tile) {
  const m = g.melds[s].find(m => m.t === 'peng' && kind(m.tiles[0]) === kind(tile)); m.t = 'gang'; m.tiles.push(tile); g.hands[s] = without(g.hands[s], [tile]);
  g.gangs.push({ s, pay: active(g).filter(o => o !== s), x: 1 }); draw(g, s, true);
}
function win(g, ws, from, tile, rob, rng) {
  const self = from === null, last = !g.wall.length, k = kind(tile);
  if (!self) { if (!rob) g.river[from].pop(); else g.hands[from] = without(g.hands[from], [tile]); }
  for (const s of ws) {
    const list = self ? ks(g, s) : [...ks(g, s), k], f = fans(list, g.melds[s], { gang: self && g.afterGang, pao: !self && g.pao, last, rob }, g.set, g.gui);
    let x = f.mult, hit = 0;
    if (g.set.ma) { const ma = g.wall.splice(0, g.set.ma); hit = ma.filter(id => { const t = kind(id); return t < 27 ? [0, 4, 8].includes(t % 9) : t === 27 || t === 31; }).length; g.ma.push(...ma); x *= 1 + hit; }
    const others = active(g).filter(o => o !== s && !ws.includes(o)), pay = {};
    if (self) for (const o of others) pay[o] = x; else if (g.set.pay === 2) for (const o of others) pay[o] = o === from ? 2 * x : x; else pay[from] = g.set.pay * x;
    for (const [o, y] of Object.entries(pay)) { g.d[o] -= y; g.d[s] += y; }
    g.lines.push(`${nm(g, s)} ${self ? '自摸' : rob ? '抢杠胡' : '胡'} ${TILE(k)}：${f.list.map(y => y[0]).join('、')}，${f.mult}倍${g.set.ma ? `，中${hit}个马` : ''}${self ? '' : `，${nm(g, from)} ${rob ? '被抢杠' : '点炮'}`}`);
    g.wins.push({ s, tile, self }); if (!self) g.hands[s].push(tile);
  }
  g.won.push(...ws); g.claim = null; g.drawn = null;
  if (g.set.xz && active(g).length > 1) { note(g, `${ws.map(s => nm(g, s)).join('、')} ${self ? '自摸' : '胡了'}，其他人接着打`); return draw(g, nextOf(g, ws[ws.length - 1])); }
  finish(g, false);
}
function finish(g, empty) {
  const left = active(g), ting = {}; let refund = [];
  if (empty && g.set.xz && left.length > 1) { // 查花猪、查大叫：没听牌的赔给听牌的
    for (const s of left) { const pig = g.que && ks(g, s).some(k => suit(k) === g.que[s]), w = pig ? [] : waitsOf(g, s); ting[s] = w.length ? Math.max(...w.map(k => fans([...ks(g, s), k], g.melds[s], {}, g.set, g.gui).mult)) : 0; }
    const bad = left.filter(s => !ting[s]); refund = bad;
    for (const b of bad) for (const s of left) if (ting[s]) { g.d[b] -= ting[s]; g.d[s] += ting[s]; }
    if (bad.length && bad.length < left.length) g.lines.push(`查叫：${bad.map(s => nm(g, s)).join('、')} 没听牌，赔给听牌的人`);
  }
  if (!empty || g.set.xz) { const list = g.gangs.filter(x => !refund.includes(x.s)); for (const x of list) for (const o of x.pay) { g.d[o] -= x.x; g.d[x.s] += x.x; } if (list.length) g.lines.push(`算上了 ${list.length} 个杠的分${refund.length ? '（没听牌的人杠分不算）' : ''}`); }
  if (!g.wins.length) g.lines.unshift(g.set.xz ? '没有人胡' : '庄家不换，杠也不算分');
  g.d.forEach((x, s) => { g.score[s] += x; });
  g.nextDealer = g.wins.length ? (g.wins[0].s === g.dealer ? g.dealer : g.set.xz ? g.wins[0].s : (g.dealer + 1) % 4) : g.dealer;
  g.result = { title: g.wins.length ? `${[...new Set(g.wins.map(w => nm(g, w.s)))].join('、')} ${g.wins.length === 1 && g.wins[0].self ? '自摸' : '胡了'}` : '流局，牌摸完了', lines: g.lines, d: g.d, win: g.won, tile: g.wins[0]?.tile };
  g.phase = 'end'; g.turn = null; g.claim = null;
}
export function act(g, seat, m, rng) {
  if (m.t === 'start') {
    if (g.phase !== 'lobby') return '已经开始了';
    if (g.seats.some(s => !s)) return '还没坐满';
    Object.assign(g, { score: fill(g, 0), dealer: rng(4), nextDealer: null, round: 1 }); deal(g, rng); return null;
  }
  if (m.t === 'nextRound') { if (g.phase !== 'end') return '这一局还没结束'; g.dealer = g.nextDealer ?? g.dealer; g.nextDealer = null; g.round++; deal(g, rng); return null; }
  if (g.phase === 'que') {
    if (m.t !== 'que' || ![0, 1, 2].includes(m.s) || g.que[seat] !== null) return '先选一门不要的';
    g.que[seat] = m.s; if (g.que.every(x => x !== null)) draw(g, g.dealer); return null;
  }
  if (g.phase === 'claim') {
    const C = g.claim, o = C.opts[seat];
    if (!o || C.ans[seat]) return '现在不用你决定';
    if (m.t === 'no') C.ans[seat] = { t: 'no' };
    else if (m.t === 'hu' && o.hu) C.ans[seat] = { t: 'hu' };
    else if ((m.t === 'peng' && o.peng) || (m.t === 'gang' && o.gang)) C.ans[seat] = { t: m.t };
    else if (m.t === 'chi' && o.chi?.[m.i]) C.ans[seat] = { t: 'chi', with: o.chi[m.i] };
    else return '不能这样';
    settleClaim(g, rng); return null;
  }
  if (g.phase !== 'turn' || g.turn !== seat) return '还没轮到你';
  const c = mine(g, seat);
  if (m.t === 'hu') { if (!c.hu) return '还不能胡'; win(g, [seat], null, g.drawn, false, rng); return null; }
  if (m.t === 'gang') {
    if (!c.gang.includes(m.k)) return '不能杠这张';
    const four = g.hands[seat].filter(id => kind(id) === m.k); note(g, `${nm(g, seat)} 杠`);
    if (four.length === 4) { g.hands[seat] = without(g.hands[seat], four); g.melds[seat].push({ t: 'angang', tiles: four, from: null }); g.gangs.push({ s: seat, pay: active(g).filter(o => o !== seat), x: 2 }); draw(g, seat, true); return null; }
    g.drawn = null; if (!openClaim(g, four[0], seat, true)) addGang(g, seat, four[0]); return null;
  }
  if (m.t === 'out') {
    const id = m.cards?.[0]; if (!g.hands[seat].includes(id)) return '先选一张牌';
    if (g.que && suit(kind(id)) !== g.que[seat] && g.hands[seat].some(x => suit(kind(x)) === g.que[seat])) return `先把${'万筒条'[g.que[seat]]}打完`;
    g.hands[seat] = without(g.hands[seat], [id]); g.river[seat].push(id); g.last = { seat, tile: id }; g.drawn = null; g.pao = g.afterGang; g.afterGang = false;
    if (!openClaim(g, id, seat, false)) draw(g, nextOf(g, seat)); return null;
  }
  return '不认识的操作';
}

// ---------- 电脑 ----------
function worst(g, s) { // 打掉最没用的那张
  const c = cnt(ks(g, s)), at = (k, d) => (k < 27 && (k % 9) + d >= 0 && (k % 9) + d < 9 ? c[k + d] : 0), q = g.que ? g.que[s] : null;
  const use = k => (k === g.gui ? 99 : 0) + (c[k] - 1) * 6 + (at(k, 1) + at(k, -1)) * 3 + (at(k, 2) + at(k, -2)) * 1.5 + (k < 27 ? 1 - Math.abs((k % 9) - 4) / 8 : 0);
  let list = [...new Map(g.hands[s].map(id => [kind(id), id])).values()]; const must = list.filter(id => suit(kind(id)) === q); if (must.length) list = must;
  let best = null, bw = -1, bu = 999;
  for (const id of list) { const w = must.length > 1 ? 0 : waitsOf(g, s, without(g.hands[s], [id]).map(kind)).length, u = use(kind(id)); if (w > bw || (w === bw && u < bu)) { best = id; bw = w; bu = u; } }
  return best;
}
function botMove(g, s) {
  if (g.phase === 'que') { if (g.que[s] !== null) return null; const n = [0, 0, 0]; for (const k of ks(g, s)) if (k < 27) n[suit(k)]++; return { t: 'que', s: n.indexOf(Math.min(...n)) }; }
  if (g.phase === 'claim') { const o = g.claim.opts[s]; if (!o || g.claim.ans[s]) return null; const k = kind(g.claim.tile); return o.hu ? { t: 'hu' } : o.gang ? { t: 'gang' } : o.peng && (k > 30 || g.melds[s].length || g.set.kai || g.set.que) ? { t: 'peng' } : { t: 'no' }; }
  if (g.phase !== 'turn' || g.turn !== s) return null;
  const c = mine(g, s); return c.hu ? { t: 'hu' } : c.gang.length ? { t: 'gang', k: c.gang[0] } : { t: 'out', cards: [worst(g, s)] };
}
const busy = (g, s) => (g.phase === 'turn' && g.turn === s) || (g.phase === 'que' && g.que[s] === null) || (g.phase === 'claim' && g.claim.opts[s] && !g.claim.ans[s]);
export const waitTime = g => (['turn', 'que', 'claim'].includes(g.phase) && all(g).some(s => g.seats[s]?.bot && busy(g, s)) ? 1000 : null);
export function tick(g, rng) { for (const s of all(g)) if (g.seats[s]?.bot && busy(g, s)) { act(g, s, botMove(g, s), rng); return; } }

export function view(g, seat, online) {
  const v = baseView(g, seat, online, i => g.hands[i].length);
  if (g.phase === 'lobby') return v;
  const end = g.phase === 'end', q = g.que ? g.que[seat] : null, order = (a, b) => (kind(b) === g.gui) - (kind(a) === g.gui) || (suit(kind(a)) === q) - (suit(kind(b)) === q) || a - b;
  Object.assign(v, { dealer: g.dealer, turn: g.turn, wall: g.wall.length, river: g.river, last: g.last, result: g.result, gui: g.gui, flip: g.flip, won: g.won, ma: g.ma, wins: g.wins,
    que: g.que && (g.phase === 'que' ? g.que.map((x, i) => (i === seat ? x : null)) : g.que), queLeft: g.phase === 'que' ? g.que.filter(x => x === null).length : 0,
    melds: g.melds.map((l, i) => l.map(m => ({ t: m.t, tiles: m.t === 'angang' && i !== seat && !end ? null : m.tiles }))) });
  if (g.phase === 'claim') v.pend = { tile: g.claim.tile, from: g.claim.from };
  if (end) v.left = g.hands.map(h => [...h].sort(order));
  if (seat >= 0) {
    const d = g.turn === seat ? g.drawn : null, inn = !g.won.includes(seat) && g.phase !== 'que' && !end;
    v.tiles = without(g.hands[seat], d === null ? [] : [d]).sort(order); v.drawn = d;
    if (g.turn === seat) v.can = mine(g, seat);
    if (g.phase === 'claim' && g.claim.opts[seat] && !g.claim.ans[seat]) v.opts = g.claim.opts[seat];
    if (inn && g.hands[seat].length % 3 === 1) v.ting = waitsOf(g, seat);
    if (inn && g.turn === seat && g.phase === 'turn') { v.tingBy = {}; for (const id of new Map(g.hands[seat].map(id => [kind(id), id])).values()) { const w = waitsOf(g, seat, without(g.hands[seat], [id]).map(kind)); if (w.length) v.tingBy[kind(id)] = w; } }
  }
  return v;
}
