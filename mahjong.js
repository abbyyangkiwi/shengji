// 麻将(大众推倒胡)。136张：万筒条 + 东南西北中发白；可选去掉字牌
import { without, note, nm, all, fill, shuffle, newRoom, baseView } from './common.js';
export const GAMES = { mj: { name: '麻将', sizes: [4], opts: {
  zimo: { label: '怎么胡', vals: [[false, '可以点炮'], [true, '只能自摸']], def: false },
  chi: { label: '能不能吃', vals: [[true, '能吃'], [false, '不能吃']], def: true },
  zi: { label: '字牌（东南西北中发白）', vals: [[true, '有'], [false, '没有']], def: true } } } };
export const newGame = () => newRoom('mj', 4, { zimo: false, chi: true, zi: true });
export const kind = id => id >> 2; // 0-8万 9-17筒 18-26条 27-30东南西北 31中 32发 33白
export const TILE = k => (k < 27 ? '一二三四五六七八九'[k % 9] + '万筒条'[(k / 9) | 0] : ['东风', '南风', '西风', '北风', '红中', '发财', '白板'][k - 27]);
const cnt = ks => { const c = Array(34).fill(0); for (const k of ks) c[k]++; return c; };

function sets(c, i = 0) { // 剩下的能不能全拆成刻子和顺子
  while (i < 34 && !c[i]) i++;
  if (i === 34) return true;
  if (c[i] >= 3) { c[i] -= 3; const ok = sets(c, i); c[i] += 3; if (ok) return true; }
  if (i < 27 && i % 9 < 7 && c[i + 1] && c[i + 2]) { c[i]--; c[i + 1]--; c[i + 2]--; const ok = sets(c, i); c[i]++; c[i + 1]++; c[i + 2]++; if (ok) return true; }
  return false;
}
const ORPH = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
export function isWin(ks) { // ks：手里的牌(不含已经碰、杠、吃出去的)
  const c = cnt(ks);
  if (ks.length === 14) { if (c.every(x => x % 2 === 0)) return true; if (ORPH.every(k => c[k]) && ks.every(k => ORPH.includes(k))) return true; }
  for (let k = 0; k < 34; k++) if (c[k] >= 2) { c[k] -= 2; const ok = sets(c); c[k] += 2; if (ok) return true; }
  return false;
}
export function waits(ks) { const out = []; const c = cnt(ks); for (let k = 0; k < 34; k++) if (c[k] < 4 && isWin([...ks, k])) out.push(k); return out; }
export function fans(ks, melds, how) {
  const c = cnt(ks), f = [], ex = melds.map(m => kind(m.tiles[0])), every = [...ks, ...melds.flatMap(m => m.tiles.map(kind))];
  const suits = new Set(every.filter(k => k < 27).map(k => (k / 9) | 0)), honor = every.some(k => k > 26);
  if (ks.length === 14 && ORPH.every(k => c[k]) && ks.every(k => ORPH.includes(k))) f.push(['十三幺', 8]);
  else if (ks.length === 14 && c.every(x => x % 2 === 0)) f.push(c.includes(4) ? ['豪华七对', 4] : ['七对', 2]);
  else if (melds.every(m => m.t !== 'chi') && c.filter(x => x === 2).length === 1 && c.every(x => [0, 2, 3].includes(x)) && ex) f.push(['碰碰胡', 2]);
  if (!suits.size) f.push(['字一色', 8]); else if (suits.size === 1 && !f.some(x => x[0] === '十三幺')) f.push(honor ? ['混一色', 2] : ['清一色', 4]);
  if (how.gang) f.push(['杠上开花', 2]); if (how.last) f.push(['海底捞月', 2]); if (how.rob) f.push(['抢杠胡', 2]);
  return { list: f.length ? f : [['平胡', 1]], mult: f.reduce((t, x) => t * x[1], 1) };
}

// ---------- 牌局 ----------
function deal(g, rng) {
  const w = shuffle(Array.from({ length: g.set.zi ? 136 : 108 }, (_, i) => i), rng);
  Object.assign(g, { wall: w, hands: fill(g, () => w.splice(0, 13)), melds: fill(g, () => []), river: fill(g, () => []), gangs: [], claim: null, result: null, last: null, drawn: null, afterGang: false, turn: g.dealer });
  draw(g, g.dealer);
}
function draw(g, s, gang = false) {
  g.turn = s; g.claim = null; g.afterGang = gang; g.phase = 'turn';
  if (!g.wall.length) { g.phase = 'end'; g.turn = null; g.result = { title: '流局，牌摸完了', lines: ['庄家不换，杠也不算分'], d: fill(g, 0) }; return; }
  g.drawn = gang ? g.wall.pop() : g.wall.shift(); g.hands[s].push(g.drawn);
}
const ks = (g, s) => g.hands[s].map(kind);
function mine(g, s) { // 轮到自己时能做的
  if (g.phase !== 'turn' || g.turn !== s || g.drawn === null) return { hu: false, gang: [] };
  const c = cnt(ks(g, s)), gang = g.wall.length ? c.flatMap((x, k) => (x === 4 || (x && g.melds[s].some(m => m.t === 'peng' && kind(m.tiles[0]) === k)) ? [k] : [])) : [];
  return { hu: isWin(ks(g, s)), gang };
}
function openClaim(g, tile, from, rob) {
  const k = kind(tile), opts = {};
  for (let i = 1; i < 4; i++) {
    const s = (from + i) % 4, c = cnt(ks(g, s)), o = {};
    if (!g.set.zimo && isWin([...ks(g, s), k])) o.hu = true;
    if (!rob) {
      if (c[k] >= 2) o.peng = true;
      if (c[k] === 3 && g.wall.length) o.gang = true;
      if (g.set.chi && i === 1 && k < 27) { const p = k % 9, l = [[-2, -1], [-1, 1], [1, 2]].filter(([a, b]) => p + a >= 0 && p + b < 9 && c[k + a] && c[k + b]).map(([a, b]) => [k + a, k + b]); if (l.length) o.chi = l; }
    }
    if (Object.keys(o).length) opts[s] = o;
  }
  if (!Object.keys(opts).length) return false;
  g.claim = { tile, from, rob, opts, ans: {} }; g.phase = 'claim'; g.turn = null; return true;
}
const PR = { hu: 3, gang: 2, peng: 2, chi: 1, no: 0 }, topOf = o => (o.hu ? 3 : o.peng || o.gang ? 2 : 1);
function settleClaim(g) {
  const C = g.claim, open = Object.keys(C.opts).filter(s => !C.ans[s]), got = Object.entries(C.ans).filter(([, a]) => a.t !== 'no').sort((a, b) => PR[b[1].t] - PR[a[1].t]);
  const p = got.length ? PR[got[0][1].t] : 0;
  if (open.some(s => topOf(C.opts[s]) > p || (p === 3 && C.opts[s].hu))) return;
  if (!got.length && open.length) return;
  if (p === 3) return win(g, got.filter(x => x[1].t === 'hu').map(x => +x[0]), C.from, C.tile, C.rob);
  if (!p) { if (C.rob) return addGang(g, C.from, C.tile); return draw(g, (C.from + 1) % 4); }
  const s = +got[0][0], a = got[0][1], take = (k, n) => g.hands[s].filter(id => kind(id) === k).slice(0, n), k = kind(C.tile);
  g.river[C.from].pop(); g.claim = null;
  const use = a.t === 'chi' ? [...take(a.with[0], 1), ...take(a.with[1], 1)] : take(k, a.t === 'gang' ? 3 : 2);
  g.hands[s] = without(g.hands[s], use); g.melds[s].push({ t: a.t, tiles: [...use, C.tile].sort((x, y) => x - y), from: C.from });
  note(g, `${nm(g, s)} ${{ chi: '吃', peng: '碰', gang: '杠' }[a.t]} ${TILE(k)}`);
  if (a.t === 'gang') { g.gangs.push({ s, from: C.from, x: 3 }); return draw(g, s, true); }
  g.turn = s; g.phase = 'turn'; g.drawn = null; g.afterGang = false;
}
function addGang(g, s, tile) {
  const m = g.melds[s].find(m => m.t === 'peng' && kind(m.tiles[0]) === kind(tile)); m.t = 'gang'; m.tiles.push(tile); g.hands[s] = without(g.hands[s], [tile]);
  g.gangs.push({ s, from: null, x: 1 }); draw(g, s, true);
}
function win(g, ws, from, tile, rob) {
  const d = fill(g, 0), lines = [], self = from === null, last = !g.wall.length;
  for (const s of ws) {
    const f = fans(self ? ks(g, s) : [...ks(g, s), kind(tile)], g.melds[s], { gang: self && g.afterGang, last, rob });
    if (self) for (const o of all(g)) { if (o !== s) { d[o] -= f.mult; d[s] += f.mult; } } else { d[from] -= 3 * f.mult; d[s] += 3 * f.mult; }
    lines.push(`${nm(g, s)}：${f.list.map(x => x[0]).join('、')}，${f.mult}倍`);
  }
  for (const x of g.gangs) { if (x.from === null) { for (const o of all(g)) if (o !== x.s) { d[o] -= x.x; d[x.s] += x.x; } } else { d[x.from] -= x.x; d[x.s] += x.x; } }
  lines.push(self ? '自摸，三家各付一份' : `${nm(g, from)} ${rob ? '被抢杠' : '点炮'}，一个人付三份`); if (g.gangs.length) lines.push(`还算上了 ${g.gangs.length} 个杠的分`);
  if (!self && !rob) g.river[from].pop();
  if (!self) for (const s of ws) g.hands[s].push(tile); if (rob) g.hands[from] = without(g.hands[from], [tile]);
  d.forEach((x, s) => { g.score[s] += x; });
  g.result = { title: `${ws.map(s => nm(g, s)).join('、')} ${self ? '自摸' : '胡了'} ${TILE(kind(tile))}`, lines, d, win: ws, tile };
  if (!ws.includes(g.dealer)) g.nextDealer = (g.dealer + 1) % 4; g.phase = 'end'; g.turn = null; g.claim = null;
}
export function act(g, seat, m, rng) {
  if (m.t === 'start') {
    if (g.phase !== 'lobby') return '已经开始了';
    if (g.seats.some(s => !s)) return '还没坐满';
    Object.assign(g, { score: fill(g, 0), dealer: rng(4), nextDealer: null, round: 1 }); deal(g, rng); return null;
  }
  if (m.t === 'nextRound') { if (g.phase !== 'end') return '这一局还没结束'; g.dealer = g.nextDealer ?? g.dealer; g.nextDealer = null; g.round++; deal(g, rng); return null; }
  if (g.phase === 'claim') {
    const C = g.claim, o = C.opts[seat];
    if (!o || C.ans[seat]) return '现在不用你决定';
    if (m.t === 'no') C.ans[seat] = { t: 'no' };
    else if (m.t === 'hu' && o.hu) C.ans[seat] = { t: 'hu' };
    else if ((m.t === 'peng' && o.peng) || (m.t === 'gang' && o.gang)) C.ans[seat] = { t: m.t };
    else if (m.t === 'chi' && o.chi?.[m.i]) C.ans[seat] = { t: 'chi', with: o.chi[m.i] };
    else return '不能这样';
    settleClaim(g); return null;
  }
  if (g.phase !== 'turn' || g.turn !== seat) return '还没轮到你';
  const can = mine(g, seat);
  if (m.t === 'hu') { if (!can.hu) return '还不能胡'; win(g, [seat], null, g.drawn); return null; }
  if (m.t === 'gang') {
    if (!can.gang.includes(m.k)) return '不能杠这张';
    const four = g.hands[seat].filter(id => kind(id) === m.k); note(g, `${nm(g, seat)} 杠`);
    if (four.length === 4) { g.hands[seat] = without(g.hands[seat], four); g.melds[seat].push({ t: 'angang', tiles: four, from: null }); g.gangs.push({ s: seat, from: null, x: 2 }); draw(g, seat, true); return null; }
    g.drawn = null; if (!openClaim(g, four[0], seat, true)) addGang(g, seat, four[0]); return null;
  }
  if (m.t === 'out') {
    const id = m.cards?.[0]; if (!g.hands[seat].includes(id)) return '先选一张牌';
    g.hands[seat] = without(g.hands[seat], [id]); g.river[seat].push(id); g.last = { seat, tile: id }; g.drawn = null;
    if (!openClaim(g, id, seat, false)) draw(g, (seat + 1) % 4); return null;
  }
  return '不认识的操作';
}

// ---------- 电脑 ----------
function worst(g, s) { // 留着最没用的那张
  const c = cnt(ks(g, s)), at = (k, d) => (k < 27 && (k % 9) + d >= 0 && (k % 9) + d < 9 ? c[k + d] : 0);
  const use = k => (c[k] - 1) * 6 + (at(k, 1) + at(k, -1)) * 3 + (at(k, 2) + at(k, -2)) * 1.5 + (k < 27 ? 1 - Math.abs((k % 9) - 4) / 8 : 0);
  let best = null, bw = -1, bu = 99;
  for (const id of new Map(g.hands[s].map(id => [kind(id), id])).values()) { const w = waits(without(g.hands[s], [id]).map(kind)).length, u = use(kind(id)); if (w > bw || (w === bw && u < bu)) { best = id; bw = w; bu = u; } }
  return best;
}
function botMove(g, s) {
  if (g.phase === 'claim') { const o = g.claim.opts[s]; if (!o || g.claim.ans[s]) return null; const k = kind(g.claim.tile); return o.hu ? { t: 'hu' } : o.gang ? { t: 'gang' } : o.peng && (k > 30 || g.melds[s].length) ? { t: 'peng' } : { t: 'no' }; }
  if (g.phase !== 'turn' || g.turn !== s) return null;
  const c = mine(g, s); return c.hu ? { t: 'hu' } : c.gang.length ? { t: 'gang', k: c.gang[0] } : { t: 'out', cards: [worst(g, s)] };
}
export const waitTime = g => ((g.phase === 'turn' && g.seats[g.turn]?.bot) || (g.phase === 'claim' && Object.keys(g.claim.opts).some(s => g.seats[s]?.bot && !g.claim.ans[s])) ? 1000 : null);
export function tick(g, rng) { for (const s of all(g)) if (g.seats[s]?.bot) { const m = botMove(g, s); if (m) { act(g, s, m, rng); return; } } }

export function view(g, seat, online) {
  const v = baseView(g, seat, online, i => g.hands[i].length);
  if (g.phase === 'lobby') return v;
  const end = g.phase === 'end', order = (a, b) => a - b;
  Object.assign(v, { dealer: g.dealer, turn: g.turn, wall: g.wall.length, river: g.river, last: g.last, result: g.result,
    melds: g.melds.map((l, i) => l.map(m => ({ t: m.t, tiles: m.t === 'angang' && i !== seat && !end ? null : m.tiles }))) });
  if (g.phase === 'claim') v.pend = { tile: g.claim.tile, from: g.claim.from };
  if (end) v.left = g.hands.map(h => [...h].sort(order));
  if (seat >= 0) {
    const d = g.turn === seat ? g.drawn : null;
    v.tiles = without(g.hands[seat], d === null ? [] : [d]).sort(order); v.drawn = d;
    if (g.turn === seat) v.can = mine(g, seat);
    if (g.phase === 'claim' && g.claim.opts[seat] && !g.claim.ans[seat]) v.opts = g.claim.opts[seat];
    if (!end && g.hands[seat].length % 3 === 1) v.ting = waits(ks(g, seat));
    if (g.turn === seat && g.phase === 'turn') { v.tingBy = {}; for (const id of new Map(g.hands[seat].map(id => [kind(id), id])).values()) { const w = waits(without(g.hands[seat], [id]).map(kind)); if (w.length) v.tingBy[kind(id)] = w; } }
  }
  return v;
}
