// 80分(升级)规则引擎。纯逻辑，不依赖网络，方便单独测试。
// 牌的编号 0-107，两副牌；id % 54 相同的两张是一模一样的牌。
// 花色 0黑桃 1红桃 2梅花 3方块 4王；点数 2-14(A)，15小王，16大王。

export const SUITS = ['黑桃', '红桃', '梅花', '方块'];
export const partner = s => (s + 2) % 4;
const next = s => (s + 1) % 4;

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
    place[grp(a, T)] - place[grp(b, T)] || ord(b, T) - ord(a, T) || card(a).s - card(b).s || a - b);
}

// ---------- 牌型 ----------
function pairsOf(ids, T) {
  const m = new Map();
  for (const id of ids) { const k = id % 54; m.set(k, [...(m.get(k) || []), id]); }
  return [...m.values()].filter(p => p.length === 2).map(p => ({ cards: p, o: ord(p[0], T) }));
}
// 找 k 个相连的对子。优先从够用的最短一段里、从小的开始拿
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
const without = (a, b) => { const s = new Set(b); return a.filter(x => !s.has(x)); };

// 拆成若干部分：k=0 单张，k=1 对子，k>=2 拖拉机
export function decompose(ids, T) {
  let ps = pairsOf(ids, T), rest = ids; const out = [];
  for (let k = ps.length; k >= 1; k--) {
    let run;
    while ((run = takeRun(ps, k))) {
      const cs = run.flatMap(p => p.cards);
      out.push({ k, top: run[k - 1].o, cards: cs });
      ps = without(ps, run); rest = without(rest, cs);
    }
  }
  for (const id of rest) out.push({ k: 0, top: ord(id, T), cards: [id] });
  return out.sort((a, b) => b.k - a.k || b.top - a.top);
}
function canBeat(comp, ids, T) {
  if (comp.k === 0) return ids.some(id => ord(id, T) > comp.top);
  return !!takeRun(pairsOf(ids, T), comp.k, comp.top);
}
// cards 能否凑成 ks 描述的牌型；能就返回最大部分的点位，不能返回 -1
function cover(ids, ks, T) {
  if (!ks.length) return 0;
  const k = ks[0];
  if (k === 0) return Math.max(...ids.map(id => ord(id, T)));
  const ps = pairsOf(ids, T), have = new Set(ps.map(p => p.o));
  for (const t of [...have].sort((a, b) => b - a)) {
    let ok = true; for (let i = 0; i < k; i++) if (!have.has(t - i)) ok = false;
    if (!ok) continue;
    const cs = []; for (let i = 0; i < k; i++) cs.push(...ps.find(p => p.o === t - i).cards);
    if (cover(without(ids, cs), ks.slice(1), T) >= 0) return t;
  }
  return -1;
}
// 从手里按领出的牌型尽量跟：先拖拉机，再对子
function matchShape(ids, ks, T) {
  let ps = pairsOf(ids, T); const tr = []; let need = 0, n = 0;
  for (const k of ks) {
    need += k;
    if (k < 2) continue;
    const run = takeRun(ps, k);
    if (run) { n++; tr.push(...run); ps = without(ps, run); }
  }
  const more = [...ps].sort((a, b) => a.o - b.o).slice(0, Math.max(0, need - tr.length));
  return { tractors: n, pairs: tr.length + more.length, cards: [...tr, ...more].flatMap(p => p.cards) };
}
export function followError(hand, cards, lead, T) {
  const n = lead.cards.length;
  if (cards.length !== n) return `要出 ${n} 张`;
  const mine = hand.filter(id => grp(id, T) === lead.g), out = cards.filter(id => grp(id, T) === lead.g);
  const name = lead.g === 4 ? '主牌' : SUITS[lead.g];
  if (out.length < Math.min(n, mine.length)) return `还有${name}，要先跟${name}`;
  if (mine.length <= n) return null;
  const a = matchShape(mine, lead.ks, T), b = matchShape(out, lead.ks, T);
  if (b.tractors < a.tractors) return `你有${name}拖拉机，要跟拖拉机`;
  if (b.pairs < a.pairs) return `你有${name}对子，要跟对子`;
  return null;
}
export function autoFollow(hand, lead, T, feed) {
  const n = lead.cards.length;
  const val = id => (grp(id, T) === 4 ? 40 : 0) + ord(id, T) + points([id]) * (feed ? -3 : 3);
  const low = ids => [...ids].sort((a, b) => val(a) - val(b));
  const mine = hand.filter(id => grp(id, T) === lead.g);
  if (mine.length <= n) return [...mine, ...low(without(hand, mine)).slice(0, n - mine.length)];
  const got = matchShape(mine, lead.ks, T).cards, rest = low(without(mine, got));
  // 剩下的尽量不拆对子
  const kinds = new Set(pairsOf(rest, T).flatMap(p => p.cards));
  return [...got, ...[...rest.filter(x => !kinds.has(x)), ...rest.filter(x => kinds.has(x))].slice(0, n - got.length)];
}

// ---------- 牌局 ----------
export function newGame() {
  return {
    phase: 'lobby', seats: [null, null, null, null], set: { speed: 1000, ntCross: true },
    levels: [2, 2], dealer: null, round: 0, note: { n: 0, text: '' }, hands: [[], [], [], []],
  };
}
const note = (g, text) => { g.note = { n: g.note.n + 1, text }; };
const nm = (g, s) => g.seats[s]?.name || '空位';
const tempT = g => ({ suit: g.bid ? g.bid.suit : -1, level: g.level });
const curT = g => g.T || tempT(g);

function shuffle(rng) {
  const d = Array.from({ length: 108 }, (_, i) => i);
  for (let i = 107; i > 0; i--) { const j = rng(i + 1); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}
function deal(g, rng) {
  const d = shuffle(rng);
  Object.assign(g, {
    phase: 'deal', deck: d.slice(0, 100), kitty: d.slice(100), dealt: 0, hands: [[], [], [], []],
    level: g.dealer === null ? g.levels[0] : g.levels[g.dealer % 2],
    bid: null, passed: [false, false, false, false], T: null, cross: null, trick: null, last: null,
    turn: null, pts: 0, got: [], result: null, owner: g.dealer,
  });
}
export function bidOptions(g, seat) {
  if (g.phase !== 'deal' && g.phase !== 'bid') return [];
  const by = k => g.hands[seat].filter(id => id % 54 === k), cur = g.bid, out = [];
  for (let s = 0; s < 4; s++) {
    const c = by(s * 13 + g.level - 2);
    for (let n = 1; n <= c.length; n++) out.push({ st: n, suit: s, cards: c.slice(0, n) });
  }
  if (by(52).length === 2) out.push({ st: 3, suit: -1, cards: by(52) });
  if (by(53).length === 2) out.push({ st: 4, suit: -1, cards: by(53) });
  return out.filter(o => !cur || (o.st > cur.st && (cur.seat !== seat || cur.suit === o.suit)));
}
function finishBid(g, rng) {
  if (g.owner === null) {
    if (!g.bid) { note(g, '没人亮主，重新发牌'); return deal(g, rng); }
    g.dealer = g.bid.seat;
  }
  g.T = { suit: g.bid ? g.bid.suit : -1, level: g.level };
  if (!g.bid) note(g, '没人亮主，这局打无主');
  g.hands[g.dealer].push(...g.kitty); g.phase = 'bury';
}
export const trumpsOf = (g, s) => g.hands[s].filter(id => grp(id, g.T) === 4);
export function canCross(g, s) {
  return g.phase === 'cross' && !g.cross.done[s] && !g.cross.team[s % 2] &&
    (g.T.suit >= 0 || g.set.ntCross) && trumpsOf(g, s).length <= 5;
}
function checkCross(g) {
  if (g.cross.done.every(Boolean) && g.cross.ret.every(x => x === null)) {
    g.phase = 'play'; g.turn = g.dealer; g.trick = null;
  }
}
function finishRound(g) {
  const L = g.last, w = L.win, def = 1 - g.dealer % 2;
  let base = 0, mult = 0;
  if (w % 2 === def) {
    base = points(g.kitty);
    mult = 2 * Math.max(1, L.ks[0] * 2);
    g.pts += base * mult;
  }
  const p = g.pts, lv = g.levels; let up, side;
  if (p >= 80) { side = def; up = Math.min(3, Math.floor((p - 80) / 40)); }
  else { side = 1 - def; up = p === 0 ? 3 : p < 40 ? 2 : 1; }
  const before = [...lv];
  const over = side !== def && lv[side] === 14;
  if (!over) lv[side] = Math.min(14, lv[side] + up);
  const old = g.dealer;
  g.dealer = side === def ? next(g.dealer) : partner(g.dealer);
  g.result = { pts: p, side, up: lv[side] - before[side], flip: side === def, before, base, mult, dealer: old, over };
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
      if (g.seats.some(s => !s)) return '还没坐满四个人';
      g.levels = [2, 2]; g.dealer = null; g.round = 1; deal(g, rng); return null;
    case 'bid': {
      const o = bidOptions(g, seat).find(o => o.st === m.st && o.suit === m.suit);
      if (!o) return '现在不能这样亮';
      const verb = g.bid ? (g.bid.seat === seat ? '加固' : '反主') : '亮主';
      g.bid = { ...o, seat }; g.passed = [false, false, false, false]; g.passed[seat] = true;
      note(g, `${nm(g, seat)} ${verb}：${o.suit < 0 ? '无主' : SUITS[o.suit]}`); return null;
    }
    case 'pass':
      if (g.phase !== 'bid') return '还没到时候';
      g.passed[seat] = true; if (g.passed.every(Boolean)) finishBid(g, rng); return null;
    case 'bury':
      if (g.phase !== 'bury' || seat !== g.dealer) return '现在不是你扣底';
      if ((e = need(8))) return e;
      g.hands[seat] = without(hand, cards); g.kitty = [...cards];
      g.phase = 'cross';
      g.cross = { done: [false, false, false, false], team: [false, false], ret: [null, null, null, null], got: {} };
      return null;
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
      g.round++; deal(g, rng); return null;
    case 'again':
      if (g.phase === 'lobby') return null;
      Object.assign(g, { phase: 'lobby', dealer: null, levels: [2, 2], round: 0, hands: [[], [], [], []], bid: null, T: null, trick: null, last: null, result: null });
      return null;
  }
  return '不认识的操作';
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
      const bad = comps.filter(c => [0, 1, 2, 3].some(o => o !== seat && canBeat(c, g.hands[o].filter(id => grp(id, T) === gr), T)));
      if (bad.length) {
        const c = bad.sort((a, b) => a.k - b.k || a.top - b.top)[0];
        cards = c.cards; comps = [c];
        note(g, `${nm(g, seat)} 甩牌失败，只能出最小的`);
      }
    }
    g.trick = { seat, g: gr, cards, ks: comps.map(c => c.k), plays: [], win: seat, wg: gr, wt: comps[0].top };
  } else {
    const L = g.trick, err = followError(hand, cards, L, T);
    if (err) return err;
    const pg = grp(cards[0], T);
    if (cards.every(c => grp(c, T) === pg) && (pg === L.g ? L.ks.length === 1 : pg === 4)) {
      const top = cover(cards, L.ks, T);
      if (top >= 0 && ((pg === 4 && L.wg !== 4) || (pg === L.wg && top > L.wt))) Object.assign(L, { win: seat, wg: pg, wt: top });
    }
  }
  g.trick.plays.push({ seat, cards: sortHand(cards, T) });
  g.hands[seat] = without(hand, cards);
  if (g.trick.plays.length === 4) {
    g.phase = 'trick'; g.turn = null;
    const all = g.trick.plays.flatMap(p => p.cards);
    g.trick.pts = points(all);
    if (g.trick.win % 2 !== g.dealer % 2) { g.pts += g.trick.pts; g.got.push(...all.filter(id => points([id]))); }
  } else g.turn = next(seat);
  return null;
}

// ---------- 发牌节拍和电脑玩家 ----------
function botMove(g, s) {
  const T = g.T, hand = g.hands[s];
  const cheap = ids => [...ids].sort((a, b) => (grp(a, T) === 4 ? 50 : 0) + ord(a, T) + points([a]) * 2 - ((grp(b, T) === 4 ? 50 : 0) + ord(b, T) + points([b]) * 2));
  if (g.phase === 'bid') return g.passed[s] ? null : { t: 'pass' };
  if (g.phase === 'bury') return s === g.dealer ? { t: 'bury', cards: cheap(hand).slice(0, 8) } : null;
  if (g.phase === 'cross') {
    if (g.cross.ret[s] !== null) return { t: 'giveback', cards: cheap(hand).slice(0, 5) };
    if (g.cross.done[s]) return null;
    const tr = trumpsOf(g, s);
    if (T.suit >= 0 && canCross(g, s) && tr.length <= 3) return { t: 'cross', cards: [...tr, ...cheap(without(hand, tr)).slice(0, 5 - tr.length)] };
    return { t: 'nocross' };
  }
  if (g.phase !== 'play' || g.turn !== s) return null;
  if (!g.trick) {
    const side = hand.filter(id => grp(id, T) !== 4);
    const comps = [0, 1, 2, 3].flatMap(x => decompose(side.filter(id => grp(id, T) === x), T));
    const pick = comps.find(c => c.k >= 2) || comps.find(c => c.k === 0 && c.top === 11) || comps.filter(c => c.k === 1).sort((a, b) => b.top - a.top)[0];
    return { t: 'play', cards: pick ? pick.cards : [cheap(side.length ? side : hand)[0]] };
  }
  const L = g.trick, mate = L.win === partner(s);
  if (!mate && L.ks.length === 1) { // 能赢就用最小的赢
    const own = hand.filter(id => grp(id, T) === L.g), gr = own.length ? L.g : 4;
    const pool = own.length ? own : hand.filter(id => grp(id, T) === 4), min = L.wg === gr ? L.wt : -1;
    if (gr === L.wg || L.wg !== 4) {
      const k = L.ks[0];
      const c = k === 0 ? [...pool].sort((a, b) => ord(a, T) - ord(b, T)).filter(id => ord(id, T) > min).slice(0, 1)
        : (takeRun(pairsOf(pool, T), k, min) || []).flatMap(p => p.cards);
      if (c.length && !followError(hand, c, L, T)) return { t: 'play', cards: c };
    }
  }
  return { t: 'play', cards: autoFollow(hand, L, T, mate) };
}
// 需要服务器自己推进时返回等待毫秒数，否则 null
export function waitTime(g) {
  if (g.phase === 'deal') return g.set.speed;
  for (let s = 0; s < 4; s++) if (g.seats[s]?.bot && g.phase !== 'lobby' && botMove(g, s)) return 1200;
  return null;
}
export function tick(g, rng) {
  if (g.phase === 'deal') {
    for (let s = 0; s < 4; s++) g.hands[s].push(g.deck[g.dealt++]);
    for (let s = 0; s < 4; s++) if (g.seats[s]?.bot && !g.bid) {
      const o = bidOptions(g, s).find(o => o.suit >= 0 && g.hands[s].filter(id => card(id).s === o.suit).length >= 4);
      if (o) act(g, s, { t: 'bid', st: o.st, suit: o.suit }, rng);
    }
    if (g.dealt >= 100) { g.phase = 'bid'; g.passed = [0, 1, 2, 3].map(s => g.bid?.seat === s); }
    return;
  }
  for (let s = 0; s < 4; s++) if (g.seats[s]?.bot) {
    const m = botMove(g, s);
    if (m) { act(g, s, m, rng); return; }
  }
}

// ---------- 每个人各自能看到的内容 ----------
export function view(g, seat, online) {
  const v = {
    phase: g.phase, me: seat, set: g.set, levels: g.levels, dealer: g.dealer, round: g.round, note: g.note,
    seats: g.seats.map((s, i) => s && { name: s.name, bot: !!s.bot, on: !!s.bot || online[i], n: g.hands[i].length }),
  };
  if (g.phase === 'lobby') return v;
  Object.assign(v, {
    level: g.level, T: g.T, bid: g.bid, pts: g.pts, got: g.got, turn: g.turn, trick: g.trick, last: g.last, result: g.result,
    passed: g.passed, nTrump: null,
  });
  if (g.phase === 'cross') { // 不公开谁够条件过河，只公开还差几个人确认
    v.crossLeft = g.cross.done.filter(x => !x).length;
    v.returning = g.cross.ret.findIndex(x => x !== null);
  }
  if (g.phase === 'end' || g.phase === 'over') v.kitty = g.kitty;
  if (seat >= 0) {
    const T = curT(g);
    v.hand = sortHand(g.hands[seat], T); v.groups = v.hand.map(id => grp(id, T));
    v.bids = bidOptions(g, seat).map(({ st, suit }) => ({ st, suit }));
    if (g.T) v.nTrump = trumpsOf(g, seat).length;
    if (g.T && seat === (g.result ? g.result.dealer : g.dealer) && g.phase !== 'bury') v.kitty = g.kitty;
    if (g.phase === 'bury' && seat === g.dealer) v.fresh = g.kitty;
    if (g.cross && g.phase === 'cross') {
      Object.assign(v, { canCross: canCross(g, seat), crossDone: g.cross.done[seat], mustReturn: g.cross.ret[seat] !== null, fresh: g.cross.got[seat], trumps: trumpsOf(g, seat) });
    } else if (g.cross && g.phase === 'play' && !g.last) v.fresh = g.cross.got[seat];
  }
  return v;
}
