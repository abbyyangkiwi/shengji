// 80分(升级)规则引擎，4-6人。纯逻辑，不依赖网络，方便单独测试。
// 牌的编号：id % 54 相同的牌一模一样，每 54 张是一副。
// 花色 0黑桃 1红桃 2梅花 3方块 4王；点数 2-14(A)，15小王，16大王。

export const SUITS = ['黑桃', '红桃', '梅花', '方块'];
const RN = r => ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }[r] || String(r));

export function card(id) {
  const i = id % 54;
  return i >= 52 ? { s: 4, r: i - 37 } : { s: (i / 13) | 0, r: (i % 13) + 2 };
}
export function points(ids) {
  return ids.reduce((t, id) => { const r = card(id).r; return t + (r === 5 ? 5 : r === 10 || r === 13 ? 10 : 0); }, 0);
}

// T = { suit: 0-3 或 -1(无主), level: 级牌点数 }
export function grp(id, T) {
  const c = card(id);
  return c.s === 4 || c.r === T.level || c.s === T.suit ? 4 : c.s;
}
export function ord(id, T) {
  const c = card(id), nt = T.suit < 0;
  if (c.s === 4) return nt ? c.r - 2 : c.r - 1;
  if (c.r === T.level) return nt ? 12 : c.s === T.suit ? 13 : 12;
  return c.r - 2 - (c.r > T.level ? 1 : 0);
}
export function sortHand(ids, T) {
  const place = [1, 2, 3, 4, 0]; // 主牌在最前，其余黑红相间
  return [...ids].sort((a, b) =>
    place[grp(a, T)] - place[grp(b, T)] || ord(b, T) - ord(a, T) || card(a).s - card(b).s || a % 54 - b % 54 || a - b);
}

// ---------- 牌型 ----------
// 一个部分 = m 张相同 × k 个相连：单张(1,1) 对子(2,1) 三张(3,1) 拖拉机(2,k) 三张的拖拉机(3,k)
const without = (a, b) => { const s = new Set(b); return a.filter(x => !s.has(x)); };
function kinds(ids) {
  const m = new Map();
  for (const id of ids) { const k = id % 54; if (m.has(k)) m.get(k).push(id); else m.set(k, [id]); }
  return [...m.values()];
}
// 所有够 m 张的牌，各取 m 张；正好 m 张的排前面，尽量不拆更大的
function tuples(ids, m, T) {
  return kinds(ids).filter(c => c.length >= m).sort((a, b) => a.length - b.length).map(c => ({ cards: c.slice(0, m), o: ord(c[0], T) }));
}
// 找 k 个相连的。优先从够用的最短一段里、从小的开始拿
function takeRun(ps, k, minTop = -1) {
  const have = new Set(ps.map(p => p.o));
  let best = null;
  for (const o of [...have].sort((a, b) => a - b)) {
    if (have.has(o - 1)) continue;
    let len = 1; while (have.has(o + len)) len++;
    for (let st = o; st + k <= o + len; st++) {
      if (st + k - 1 > minTop) { if (!best || len < best.len) best = { st, len }; break; }
    }
  }
  if (!best) return null;
  return Array.from({ length: k }, (_, i) => ps.find(p => p.o === best.st + i));
}
const bySize = (a, b) => b.m * b.k - a.m * a.k || b.m - a.m || b.top - a.top;

export function decompose(ids, T) {
  let rest = ids; const out = [], max = Math.max(...kinds(ids).map(c => c.length)), tries = [];
  for (let m = max; m >= 2; m--) for (let k = Math.floor(ids.length / m); k >= 1; k--) tries.push({ m, k });
  tries.sort((a, b) => b.m * b.k - a.m * a.k || b.m - a.m);
  for (const { m, k } of tries) {
    let run;
    while (rest.length >= m * k && (run = takeRun(tuples(rest, m, T), k))) {
      const cs = run.flatMap(p => p.cards);
      out.push({ m, k, top: run[k - 1].o, cards: cs }); rest = without(rest, cs);
    }
  }
  for (const id of rest) out.push({ m: 1, k: 1, top: ord(id, T), cards: [id] });
  return out.sort(bySize);
}
function canBeat(c, ids, T) {
  if (c.m === 1) return ids.some(id => ord(id, T) > c.top);
  return !!takeRun(tuples(ids, c.m, T), c.k, c.top);
}
// 这些牌能否凑成 sh 描述的牌型；能就返回最大部分的点位，不能返回 -1
function cover(ids, sh, T) {
  if (!sh.length) return 0;
  const [m, k] = sh[0];
  if (m === 1) return Math.max(...ids.map(id => ord(id, T)));
  const ps = tuples(ids, m, T), have = new Set(ps.map(p => p.o));
  for (const t of [...have].sort((a, b) => b - a)) {
    let ok = true; for (let i = 0; i < k; i++) if (!have.has(t - i)) ok = false;
    if (!ok) continue;
    const cs = []; for (let i = 0; i < k; i++) cs.push(...ps.find(p => p.o === t - i).cards);
    if (cover(without(ids, cs), sh.slice(1), T) >= 0) return t;
  }
  return -1;
}
// 从手里按领出的牌型尽量跟：先拖拉机，再三张，再对子
function matchShape(ids, sh, T) {
  let rest = ids, tractors = 0, triples = 0, pairs = 0, need3 = 0, need2 = 0; const cards = [];
  const use = cs => { cards.push(...cs); rest = without(rest, cs); };
  for (const [m, k] of sh) {
    if (m === 1) continue;
    const run = k > 1 && takeRun(tuples(rest, m, T), k);
    if (run) { tractors++; use(run.flatMap(p => p.cards)); }
    else if (m === 3) need3 += k; else need2 += k;
  }
  const low = m => tuples(rest, m, T).sort((a, b) => (kinds(rest).find(c => c.includes(a.cards[0])).length - kinds(rest).find(c => c.includes(b.cards[0])).length) || a.o - b.o);
  for (const p of low(3).slice(0, need3)) { triples++; use(p.cards); }
  need2 += need3 - triples;
  for (const p of low(2).slice(0, need2)) { pairs++; use(p.cards); }
  return { tractors, triples, pairs, cards };
}
export function followError(hand, cards, lead, T) {
  const n = lead.cards.length;
  if (cards.length !== n) return `要出 ${n} 张`;
  const mine = hand.filter(id => grp(id, T) === lead.g), out = cards.filter(id => grp(id, T) === lead.g);
  const name = lead.g === 4 ? '主牌' : SUITS[lead.g];
  if (out.length < Math.min(n, mine.length)) return `还有${name}，要先跟${name}`;
  if (mine.length <= n) return null;
  const a = matchShape(mine, lead.sh, T), b = matchShape(out, lead.sh, T);
  if (b.tractors < a.tractors) return `你有${name}拖拉机，要跟拖拉机`;
  if (b.tractors > a.tractors) return null;
  if (b.triples < a.triples) return `你有${name}三张一样的，要跟三张`;
  if (b.triples === a.triples && b.pairs < a.pairs) return `你有${name}对子，要跟对子`;
  return null;
}
export function autoFollow(hand, lead, T, feed) {
  const n = lead.cards.length;
  const val = id => (grp(id, T) === 4 ? 40 : 0) + ord(id, T) + points([id]) * (feed ? -3 : 3);
  const low = ids => [...ids].sort((a, b) => val(a) - val(b));
  const mine = hand.filter(id => grp(id, T) === lead.g);
  if (mine.length <= n) return [...mine, ...low(without(hand, mine)).slice(0, n - mine.length)];
  const got = matchShape(mine, lead.sh, T).cards, rest = low(without(mine, got));
  const multi = new Set(kinds(rest).filter(c => c.length > 1).flat()); // 剩下的尽量不拆对子
  return [...got, ...[...rest.filter(x => !multi.has(x)), ...rest.filter(x => multi.has(x))].slice(0, n - got.length)];
}

// ---------- 牌局 ----------
export const VERSION = 2;
export function newGame() {
  return {
    v: VERSION, phase: 'lobby', n: 4, seats: [null, null, null, null],
    set: { speed: 1000, ntCross: true, fry: true, decks: { 5: 2, 6: 3 }, friends: { 5: 2, 6: 2 } },
    lv: [2, 2, 2, 2], dealer: null, round: 0, note: { n: 0, text: '' }, hands: [[], [], [], []],
  };
}
const note = (g, text) => { g.note = { n: g.note.n + 1, text }; };
const nm = (g, s) => g.seats[s]?.name || '空位';
const all = g => Array.from({ length: g.n }, (_, i) => i);
const fill = (g, v) => all(g).map(() => (typeof v === 'function' ? v() : v));
const curT = g => g.T || { suit: g.bid ? g.bid.suit : -1, level: g.level };
export const partner = s => (s + 2) % 4;
export const decksOf = g => (g.n === 4 ? 2 : g.set.decks[g.n]);
// 底牌张数：总牌数减掉它，每人正好一样多
export const kittyOf = (n, d) => ({ 4: { 2: 8 }, 5: { 2: 8, 3: 7 }, 6: { 2: 6, 3: 6 } })[n][d];
// 是不是庄家这一边(5、6人局里只算已经亮明的朋友)
export const onDealer = (g, s) => (g.n === 4 ? s % 2 === g.dealer % 2 : s === g.dealer || g.mates.includes(s));
const defPts = g => all(g).filter(s => !onDealer(g, s)).reduce((t, s) => t + points(g.got[s]), 0);

// 开局前改人数
export function resize(g, n) {
  if (g.phase !== 'lobby') return '开局以后不能改人数';
  if (![4, 5, 6].includes(n)) return '现在支持4到6人';
  const humans = g.seats.filter(s => s && !s.bot);
  if (humans.length > n) return `已经坐了${humans.length}个人，先让人站起来`;
  const seats = Array.from({ length: n }, (_, i) => g.seats[i] || null);
  for (const p of g.seats.slice(n)) if (p && !p.bot) {
    let i = seats.indexOf(null); if (i < 0) i = seats.findIndex(s => s.bot);
    seats[i] = p;
  }
  Object.assign(g, { n, seats, lv: seats.map(() => 2), hands: seats.map(() => []) });
  return null;
}
function deal(g, rng) {
  const D = decksOf(g), N = D * 54, d = Array.from({ length: N }, (_, i) => i);
  for (let i = N - 1; i > 0; i--) { const j = rng(i + 1); [d[i], d[j]] = [d[j], d[i]]; }
  const k = kittyOf(g.n, D);
  Object.assign(g, {
    phase: 'deal', decks: D, nk: k, deck: d.slice(0, N - k), kitty: d.slice(N - k), dealt: 0, hands: fill(g, () => []),
    level: g.dealer === null ? 2 : g.lv[g.dealer], bid: null, passed: fill(g, false), T: null, cross: null, trick: null, last: null,
    turn: null, got: fill(g, () => []), result: null, owner: g.dealer, friends: [], mates: [], holder: null, fryLeft: 0,
  });
}
// 强弱：张数越多越大；同样张数，级牌 < 小王 < 大王。王至少要一对
export function bidOptions(g, seat) {
  if (g.phase !== 'deal' && g.phase !== 'bid') return [];
  const by = k => g.hands[seat].filter(id => id % 54 === k), cur = g.bid, out = [];
  const add = (c, suit, from, plus) => { for (let n = from; n <= c.length; n++) out.push({ st: n * 10 + plus, n, suit, cards: c.slice(0, n) }); };
  for (let s = 0; s < 4; s++) add(by(s * 13 + g.level - 2), s, 1, 0);
  add(by(52), -1, 2, 3); add(by(53), -1, 2, 6);
  return out.filter(o => !cur || (o.st > cur.st && (cur.seat !== seat || cur.suit === o.suit)));
}
function finishBid(g, rng) {
  if (g.owner === null) {
    if (!g.bid) { note(g, '没人亮主，重新发牌'); return deal(g, rng); }
    g.dealer = g.bid.seat;
  }
  g.T = { suit: g.bid ? g.bid.suit : -1, level: g.level };
  if (!g.bid) note(g, '没人亮主，这局打无主');
  takeKitty(g, g.dealer);
}
// ---------- 炒底 ----------
// 扣完底后轮流问，能亮出更大的牌就改主、拿底牌、重新扣；直到一圈没人炒
const takeKitty = (g, s) => { g.holder = s; g.hands[s].push(...g.kitty); g.phase = 'bury'; g.turn = null; };
export const holderOf = g => g.holder ?? g.dealer;
// 至少一对才能炒。先比张数，再比 方块 < 梅花 < 红桃 < 黑桃 < 小王 < 大王
export const fryRank = cards => { const c = card(cards[0]); return cards.length * 10 + (c.s === 4 ? c.r - 10 : [4, 3, 2, 1][c.s]); };
export function fryOptions(g, seat) {
  if (g.phase !== 'fry' || g.turn !== seat) return [];
  const cur = g.bid ? fryRank(g.bid.cards) : 0, out = [];
  for (const c of kinds(g.hands[seat])) {
    const x = card(c[0]);
    if (x.s !== 4 && x.r !== g.level) continue;
    for (let n = 2; n <= c.length; n++) { const cards = c.slice(0, n), st = fryRank(cards); if (st > cur) out.push({ st, n, suit: x.s === 4 ? -1 : x.s, cards }); }
  }
  return out.sort((a, b) => a.st - b.st);
}
function afterBury(g) {
  g.turn = null;
  if (g.n > 4) { g.phase = 'call'; return; }
  g.phase = 'cross';
  g.cross = { done: fill(g, false), team: [false, false], ret: fill(g, null), got: {} };
}
export const trumpsOf = (g, s) => g.hands[s].filter(id => grp(id, g.T) === 4);
export function canCross(g, s) {
  return g.phase === 'cross' && !g.cross.done[s] && !g.cross.team[s % 2] &&
    (g.T.suit >= 0 || g.set.ntCross) && trumpsOf(g, s).length <= 5;
}
function startPlay(g) { g.phase = 'play'; g.turn = g.dealer; g.trick = null; }
function checkCross(g) { if (g.cross.done.every(Boolean) && g.cross.ret.every(x => x === null)) startPlay(g); }
export const friendText = f => `第${f.nth}个出${SUITS[f.s]}${RN(f.r)}`;

function finishRound(g) {
  const L = g.last, line = 40 * g.decks, step = 20 * g.decks;
  let p = defPts(g), base = 0, mult = 0;
  if (!onDealer(g, L.win)) { base = points(g.kitty); mult = 2 * L.sh[0][0] * L.sh[0][1]; p += base * mult; }
  const flip = p >= line, up = flip ? Math.min(3, Math.floor((p - line) / step)) : p === 0 ? 3 : p < line / 2 ? 2 : 1;
  const win = all(g).filter(s => onDealer(g, s) !== flip), over = !flip && g.lv[g.dealer] === 14, old = g.dealer;
  const before = [...g.lv];
  if (!over) for (const s of win) g.lv[s] = Math.min(14, g.lv[s] + up);
  // 下一局庄家：赢的一边里，从上一个庄家往下数第一个人
  for (let i = 1; i <= g.n; i++) { const s = (old + i) % g.n; if (win.includes(s) && (s !== old || i === g.n)) { g.nextDealer = s; break; } }
  g.result = { pts: p, line, win, up, flip, base, mult, dealer: old, next: g.nextDealer, over, before, after: [...g.lv], mates: [...g.mates], friends: g.friends };
  g.phase = over ? 'over' : 'end';
}

// 执行一个动作；返回错误文字，成功返回 null
export function act(g, seat, m, rng) {
  const hand = g.hands[seat], cards = Array.isArray(m.cards) ? m.cards : [];
  const need = n => (cards.length !== n || new Set(cards).size !== n || !cards.every(c => hand.includes(c))) ? `请选 ${n} 张牌` : null;
  let e;
  switch (m.t) {
    case 'start':
      if (g.phase !== 'lobby') return '已经开始了';
      if (g.seats.some(s => !s)) return '还没坐满';
      g.lv = fill(g, 2); g.dealer = null; g.round = 1; deal(g, rng); return null;
    case 'bid': {
      const o = bidOptions(g, seat).find(o => o.st === m.st && o.suit === m.suit);
      if (!o) return '现在不能这样亮';
      const verb = g.bid ? (g.bid.seat === seat ? '加固' : '反主') : '亮主';
      g.bid = { ...o, seat }; g.passed = all(g).map(s => s === seat);
      note(g, `${nm(g, seat)} ${verb}：${o.suit < 0 ? '无主' : SUITS[o.suit]}`); return null;
    }
    case 'pass':
      if (g.phase !== 'bid') return '还没到时候';
      g.passed[seat] = true; if (g.passed.every(Boolean)) finishBid(g, rng); return null;
    case 'bury':
      if (g.phase !== 'bury' || seat !== holderOf(g)) return '现在不是你扣底';
      if ((e = need(g.nk))) return e;
      g.hands[seat] = without(hand, cards); g.kitty = [...cards];
      if (g.set.fry === false) { afterBury(g); return null; }
      g.phase = 'fry'; g.turn = (seat + 1) % g.n; g.fryLeft = g.n - 1; return null;
    case 'fry': {
      const o = fryOptions(g, seat).find(o => o.st === m.st);
      if (!o) return '现在不能这样炒';
      g.bid = { ...o, seat }; g.T = { suit: o.suit, level: g.level };
      note(g, `${nm(g, seat)} 炒底：${o.n > 1 ? ['', '', '一对', '三张'][o.n] : ''}${o.suit < 0 ? (card(o.cards[0]).r === 16 ? '大王，无主' : '小王，无主') : SUITS[o.suit]}`);
      takeKitty(g, seat); return null;
    }
    case 'nofry':
      if (g.phase !== 'fry' || g.turn !== seat) return '还没轮到你';
      g.turn = (seat + 1) % g.n; if (--g.fryLeft <= 0) afterBury(g); return null;
    case 'call': { // 找朋友
      if (g.phase !== 'call' || seat !== g.dealer) return '现在不是你找朋友';
      const want = g.set.friends[g.n], fs = Array.isArray(m.friends) ? m.friends : [];
      if (fs.length !== want) return `要指定 ${want} 张牌`;
      for (const f of fs) {
        if (!f || ![0, 1, 2, 3].includes(f.s) || !Number.isInteger(f.r) || f.r < 2 || f.r > 14 || !Number.isInteger(f.nth) || f.nth < 1 || f.nth > g.decks) return '朋友牌不对';
        if (f.s === g.T.suit || f.r === g.T.level) return '朋友牌不能是主牌';
      }
      if (new Set(fs.map(f => [f.s, f.r, f.nth].join())).size !== want) return '两个条件不能一样';
      g.friends = fs.map(f => ({ s: f.s, r: f.r, nth: f.nth, seen: 0, seat: null }));
      note(g, '找朋友：' + g.friends.map(friendText).join('，')); startPlay(g); return null;
    }
    case 'nocross':
      if (g.phase !== 'cross' || g.cross.done[seat]) return '现在不用确认';
      g.cross.done[seat] = true; checkCross(g); return null;
    case 'cross': {
      if (!canCross(g, seat)) return '你现在不能过河';
      if ((e = need(5))) return e;
      if (trumpsOf(g, seat).some(id => !cards.includes(id))) return '过河必须带上手里所有的主';
      const p = partner(seat);
      g.hands[seat] = without(hand, cards); g.hands[p].push(...cards);
      g.cross.team[seat % 2] = true; g.cross.done[seat] = g.cross.done[p] = true;
      g.cross.ret[p] = seat; g.cross.got[p] = [...cards];
      note(g, `${nm(g, seat)} 过河，给了 ${nm(g, p)} 5张`); return null;
    }
    case 'giveback': {
      if (g.phase !== 'cross' || g.cross.ret[seat] === null) return '现在不用还牌';
      if ((e = need(5))) return e;
      const to = g.cross.ret[seat];
      g.hands[seat] = without(hand, cards); g.hands[to].push(...cards);
      g.cross.ret[seat] = null; delete g.cross.got[seat]; g.cross.got[to] = [...cards];
      note(g, `${nm(g, seat)} 还了 ${nm(g, to)} 5张`); checkCross(g); return null;
    }
    case 'play': return play(g, seat, cards);
    case 'next': {
      if (g.phase !== 'trick') return '这一轮还没打完';
      if (seat !== g.trick.win && !g.seats[g.trick.win].bot) return `等 ${nm(g, g.trick.win)} 收牌`;
      g.last = g.trick; g.trick = null; g.turn = g.last.win;
      if (g.hands[0].length === 0) finishRound(g); else g.phase = 'play';
      return null;
    }
    case 'nextRound':
      if (g.phase !== 'end') return '这一局还没结束';
      g.round++; g.dealer = g.nextDealer; deal(g, rng); return null;
    case 'again':
      if (g.phase === 'lobby') return null;
      Object.assign(g, { phase: 'lobby', dealer: null, lv: fill(g, 2), round: 0, hands: fill(g, () => []), bid: null, T: null, trick: null, last: null, result: null, cross: null, friends: [], mates: [] });
      return null;
  }
  return '不认识的操作';
}

function checkFriends(g, seat, cards) {
  for (const f of g.friends) {
    if (f.seat !== null) continue;
    f.seen += cards.filter(id => id % 54 === f.s * 13 + f.r - 2).length;
    if (f.seen < f.nth) continue;
    f.seat = seat;
    if (seat === g.dealer) note(g, `${friendText(f)}的是庄家自己，少一个朋友`);
    else if (g.mates.includes(seat)) note(g, `又是 ${nm(g, seat)}，庄家只有这一个朋友`);
    else { g.mates.push(seat); note(g, `${nm(g, seat)} 是庄家的朋友！`); }
  }
}
function play(g, seat, cards) {
  if (g.phase !== 'play') return '现在不能出牌';
  if (g.turn !== seat) return '还没轮到你';
  const hand = g.hands[seat], T = g.T;
  if (!cards.length) return '先选牌';
  if (new Set(cards).size !== cards.length || !cards.every(c => hand.includes(c))) return '牌不对，请重选';
  if (!g.trick) {
    const gr = grp(cards[0], T);
    if (cards.some(c => grp(c, T) !== gr)) return '领出的牌必须是同一门花色';
    let comps = decompose(cards, T);
    if (comps.length > 1) { // 甩牌：每一部分都得是全场最大
      const bad = comps.filter(c => all(g).some(o => o !== seat && canBeat(c, g.hands[o].filter(id => grp(id, T) === gr), T)));
      if (bad.length) {
        const c = bad.sort((a, b) => a.m * a.k - b.m * b.k || a.top - b.top)[0];
        cards = c.cards; comps = [c];
        note(g, `${nm(g, seat)} 甩牌失败，只能出最小的`);
      }
    }
    g.trick = { seat, g: gr, cards, sh: comps.map(c => [c.m, c.k]), plays: [], win: seat, wg: gr, wt: comps[0].top };
  } else {
    const L = g.trick, err = followError(hand, cards, L, T);
    if (err) return err;
    const pg = grp(cards[0], T);
    if (cards.every(c => grp(c, T) === pg) && (pg === L.g ? L.sh.length === 1 : pg === 4)) {
      const top = cover(cards, L.sh, T);
      if (top >= 0 && ((pg === 4 && L.wg !== 4) || (pg === L.wg && top > L.wt))) Object.assign(L, { win: seat, wg: pg, wt: top });
    }
  }
  g.trick.plays.push({ seat, cards: sortHand(cards, T) });
  g.hands[seat] = without(hand, cards);
  checkFriends(g, seat, cards);
  if (g.trick.plays.length === g.n) {
    g.phase = 'trick'; g.turn = null;
    const cs = g.trick.plays.flatMap(p => p.cards);
    g.trick.pts = points(cs); g.got[g.trick.win].push(...cs.filter(id => points([id])));
  } else g.turn = (seat + 1) % g.n;
  return null;
}

// ---------- 发牌节拍和电脑玩家 ----------
function botMove(g, s) {
  const T = g.T, hand = g.hands[s];
  const cost = a => (grp(a, T) === 4 ? 50 : 0) + ord(a, T) + points([a]) * 2, cheap = ids => [...ids].sort((a, b) => cost(a) - cost(b));
  if (g.phase === 'bid') return g.passed[s] ? null : { t: 'pass' };
  if (g.phase === 'bury') return s === holderOf(g) ? { t: 'bury', cards: cheap(hand).slice(0, g.nk) } : null;
  if (g.phase === 'fry') { // 电脑：这门牌够长、而且手里有一对以上才炒
    if (g.turn !== s) return null;
    const o = fryOptions(g, s).find(o => o.suit >= 0 && o.n > 1 && o.suit !== T.suit && hand.filter(id => card(id).s === o.suit).length >= hand.length * 0.32);
    return o ? { t: 'fry', st: o.st } : { t: 'nofry' };
  }
  if (g.phase === 'call') {
    if (s !== g.dealer) return null;
    const r = T.level === 14 ? 13 : 14, own = x => hand.filter(id => id % 54 === x * 13 + r - 2).length;
    const list = [0, 1, 2, 3].filter(x => x !== T.suit).flatMap(x => Array.from({ length: g.decks - own(x) }, (_, i) => ({ s: x, r, nth: own(x) + 1 + i })));
    list.sort((a, b) => a.nth - b.nth);
    for (const x of [0, 1, 2, 3]) if (x !== T.suit) list.push({ s: x, r: T.level === 13 ? 12 : 13 - (T.level === 14 ? 1 : 0), nth: 1 });
    return { t: 'call', friends: list.slice(0, g.set.friends[g.n]) };
  }
  if (g.phase === 'cross') {
    if (g.cross.ret[s] !== null) return { t: 'giveback', cards: cheap(hand).slice(0, 5) };
    if (g.cross.done[s]) return null;
    const tr = trumpsOf(g, s);
    if (T.suit >= 0 && canCross(g, s) && tr.length <= 3) return { t: 'cross', cards: [...tr, ...cheap(without(hand, tr)).slice(0, 5 - tr.length)] };
    return { t: 'nocross' };
  }
  if (g.phase !== 'play' || g.turn !== s) return null;
  if (!g.trick) {
    const side = hand.filter(id => grp(id, T) !== 4), comps = [];
    for (let x = 0; x < 4; x++) { const c = side.filter(id => grp(id, T) === x); if (c.length) comps.push(...decompose(c, T)); }
    const pick = comps.find(c => c.k >= 2) || comps.find(c => c.m === 1 && c.top === 11) || comps.filter(c => c.m > 1).sort((a, b) => b.top - a.top)[0];
    return { t: 'play', cards: pick ? pick.cards : [cheap(side.length ? side : hand)[0]] };
  }
  const L = g.trick, mate = L.win !== s && onDealer(g, L.win) === onDealer(g, s) && (g.n === 4 || g.mates.length > 0);
  if (!mate && L.sh.length === 1) { // 能赢就用最小的赢
    const own = hand.filter(id => grp(id, T) === L.g), gr = own.length ? L.g : 4;
    const pool = own.length ? own : hand.filter(id => grp(id, T) === 4), min = L.wg === gr ? L.wt : -1;
    if (gr === L.wg || L.wg !== 4) {
      const [m, k] = L.sh[0];
      const c = (takeRun(tuples(pool, m, T), k, min) || []).flatMap(p => p.cards);
      if (c.length && !followError(hand, c, L, T)) return { t: 'play', cards: c };
    }
  }
  return { t: 'play', cards: autoFollow(hand, L, T, mate) };
}
// 需要服务器自己推进时返回等待毫秒数，否则 null
export function waitTime(g) {
  if (g.phase === 'deal') return g.set.speed;
  if (g.phase === 'lobby') return null;
  for (const s of all(g)) if (g.seats[s]?.bot && botMove(g, s)) return 1200;
  return null;
}
export function tick(g, rng) {
  if (g.phase === 'deal') {
    for (const s of all(g)) g.hands[s].push(g.deck[g.dealt++]);
    for (const s of all(g)) if (g.seats[s]?.bot && !g.bid) {
      const o = bidOptions(g, s).find(o => o.suit >= 0 && g.hands[s].filter(id => card(id).s === o.suit).length >= 4);
      if (o) act(g, s, { t: 'bid', st: o.st, suit: o.suit }, rng);
    }
    if (g.dealt >= g.deck.length) { g.phase = 'bid'; g.passed = all(g).map(s => g.bid?.seat === s); }
    return;
  }
  for (const s of all(g)) if (g.seats[s]?.bot) {
    const m = botMove(g, s);
    if (m) { act(g, s, m, rng); return; }
  }
}

// ---------- 每个人各自能看到的内容 ----------
export function view(g, seat, online) {
  const v = {
    phase: g.phase, n: g.n, me: seat, set: { ...g.set, fry: g.set.fry !== false }, lv: g.lv, dealer: g.dealer, round: g.round, note: g.note,
    seats: g.seats.map((s, i) => s && { name: s.name, bot: !!s.bot, on: !!s.bot || !!online[i], n: g.hands[i].length }),
  };
  if (g.phase === 'lobby') return v;
  const showTeam = g.dealer !== null && g.T;
  Object.assign(v, {
    level: g.level, decks: g.decks, nk: g.nk, T: g.T, bid: g.bid, pts: showTeam ? defPts(g) : 0, line: 40 * g.decks,
    got: showTeam ? all(g).filter(s => !onDealer(g, s)).flatMap(s => g.got[s]) : [], each: g.got.map(points),
    turn: g.turn, trick: g.trick, last: g.last, result: g.result, passed: g.passed, friends: g.friends, mates: g.mates, holder: holderOf(g),
  });
  if (g.phase === 'cross') { // 不公开谁够条件过河，只公开还差几个人确认
    v.crossLeft = g.cross.done.filter(x => !x).length;
    v.returning = g.cross.ret.findIndex(x => x !== null);
  }
  if (g.phase === 'end' || g.phase === 'over') v.kitty = g.kitty;
  if (seat >= 0) {
    const T = curT(g);
    v.hand = sortHand(g.hands[seat], T); v.groups = v.hand.map(id => grp(id, T));
    v.bids = bidOptions(g, seat).map(({ st, suit, n }) => ({ st, suit, n }));
    v.fries = fryOptions(g, seat).map(({ st, suit, n, cards }) => ({ st, suit, n, big: card(cards[0]).r === 16 }));
    if (g.T) v.nTrump = trumpsOf(g, seat).length;
    if (g.T && seat === holderOf(g) && g.phase !== 'bury') v.kitty = g.kitty;
    if (g.phase === 'bury' && seat === holderOf(g)) v.fresh = g.kitty;
    if (g.cross && g.phase === 'cross') {
      Object.assign(v, { canCross: canCross(g, seat), crossDone: g.cross.done[seat], mustReturn: g.cross.ret[seat] !== null, fresh: g.cross.got[seat], trumps: trumpsOf(g, seat) });
    } else if (g.cross && g.phase === 'play' && !g.last) v.fresh = g.cross.got[seat];
  }
  return v;
}
