// 五子棋(wzq)、中国象棋(xq)、国际象棋(chess)
import { note, nm, all, newRoom, baseView } from './common.js';
const undo = { undo: { label: '悔棋', vals: [[true, '对方同意就行'], [false, '不许悔棋']], def: true } };
export const GAMES = { wzq: { name: '五子棋', sizes: [2], opts: undo }, xq: { name: '象棋', sizes: [2], opts: undo }, chess: { name: '国际象棋', sizes: [2], opts: undo } };
export const newGame = kind => newRoom(kind, 2, { undo: true });

// ---------- 国际象棋：0-63，0 是 a8；大写白、小写黑 ----------
const up = p => p >= 'A' && p <= 'Z', col = p => (p ? (up(p) ? 0 : 1) : -1);
const KN = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]], DI = [[1, 1], [1, -1], [-1, 1], [-1, -1]], ST = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const chess = {
  start: () => ({ b: [...'rnbqkbnrpppppppp', ...Array(32).fill(''), ...'PPPPPPPPRNBQKBNR'], turn: 0, castle: 'KQkq', ep: -1, half: 0 }),
  hit(b, sq, by) { // by 方能不能打到 sq
    const r = sq >> 3, c = sq & 7, P = x => (by ? x.toLowerCase() : x), at = (y, x) => (y >= 0 && y < 8 && x >= 0 && x < 8 ? b[y * 8 + x] : null), f = by ? -1 : 1;
    if (at(r + f, c - 1) === P('P') || at(r + f, c + 1) === P('P')) return true;
    for (const [y, x] of KN) if (at(r + y, c + x) === P('N')) return true;
    for (const [y, x] of [...DI, ...ST]) if (at(r + y, c + x) === P('K')) return true;
    for (const [L, q] of [[DI, 'B'], [ST, 'R']]) for (const [y, x] of L) for (let k = 1; k < 8; k++) { const p = at(r + y * k, c + x * k); if (p === null) break; if (p) { if (p === P(q) || p === P('Q')) return true; break; } }
    return false;
  },
  pseudo(s) {
    const { b, turn } = s, out = [];
    for (let i = 0; i < 64; i++) { const p = b[i]; if (col(p) !== turn) continue; const r = i >> 3, c = i & 7, t = p.toUpperCase();
      const go = (y, x) => { if (y < 0 || y > 7 || x < 0 || x > 7) return false; const j = y * 8 + x; if (col(b[j]) === turn) return false; out.push({ f: i, t: j }); return !b[j]; };
      if (t === 'P') { const d = turn ? 1 : -1, last = turn ? 7 : 0, add = j => { if (j >> 3 === last) for (const q of 'QRBN') out.push({ f: i, t: j, p: q }); else out.push({ f: i, t: j }); };
        if (!b[i + 8 * d]) { add(i + 8 * d); if (r === (turn ? 1 : 6) && !b[i + 16 * d]) out.push({ f: i, t: i + 16 * d }); }
        for (const x of [c - 1, c + 1]) if (x >= 0 && x < 8) { const j = (r + d) * 8 + x; if (col(b[j]) === 1 - turn || j === s.ep) add(j); } }
      else if (t === 'N') for (const [y, x] of KN) go(r + y, c + x);
      else if (t === 'K') { for (const [y, x] of [...DI, ...ST]) go(r + y, c + x); const h = turn ? 0 : 56, o = 1 - turn;
        if (i === h + 4) { const has = q => s.castle.includes(turn ? q.toLowerCase() : q);
          if (has('K') && !b[h + 5] && !b[h + 6] && !chess.hit(b, h + 4, o) && !chess.hit(b, h + 5, o)) out.push({ f: i, t: h + 6 });
          if (has('Q') && !b[h + 3] && !b[h + 2] && !b[h + 1] && !chess.hit(b, h + 4, o) && !chess.hit(b, h + 3, o)) out.push({ f: i, t: h + 2 }); } }
      else for (const [y, x] of [...(t !== 'R' ? DI : []), ...(t !== 'B' ? ST : [])]) for (let k = 1; go(r + y * k, c + x * k); k++);
    } return out;
  },
  apply(s, m) {
    const b = [...s.b], p = b[m.f], t = p.toUpperCase(), eat = b[m.t]; b[m.f] = ''; b[m.t] = m.p ? (s.turn ? m.p.toLowerCase() : m.p) : p; let ep = -1;
    if (t === 'P') { if (m.t === s.ep) b[m.t + (s.turn ? -8 : 8)] = ''; if (Math.abs(m.t - m.f) === 16) ep = (m.f + m.t) / 2; }
    if (t === 'K' && Math.abs(m.t - m.f) === 2) { const a = m.t > m.f ? m.f + 3 : m.f - 4, z = (m.f + m.t) / 2; b[z] = b[a]; b[a] = ''; }
    let castle = s.castle; for (const [q, x] of [[60, 'KQ'], [63, 'K'], [56, 'Q'], [4, 'kq'], [7, 'k'], [0, 'q']]) if (m.f === q || m.t === q) for (const y of x) castle = castle.replace(y, '');
    return { b, turn: 1 - s.turn, castle, ep, half: t === 'P' || eat ? 0 : s.half + 1 };
  },
  check: (s, side = s.turn) => chess.hit(s.b, s.b.indexOf(side ? 'k' : 'K'), 1 - side),
  legal: s => chess.pseudo(s).filter(m => !chess.check(chess.apply(s, m), s.turn)),
  key: s => s.b.map(x => x || '.').join('') + s.turn + s.castle + s.ep,
  over(s, L) {
    if (!L.length) return chess.check(s) ? { win: 1 - s.turn, why: '将杀' } : { win: null, why: '无子可动，和棋' };
    if (s.half >= 100) return { win: null, why: '50回合没吃子没动兵，和棋' };
    const r = s.b.filter(x => x && !'Kk'.includes(x)); if (!r.length || (r.length === 1 && 'BNbn'.includes(r[0]))) return { win: null, why: '子力不够将杀，和棋' };
  },
  VAL: { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 20000 },
  pos: (t, i) => { const r = i >> 3, c = i & 7, m = 3.5 - Math.max(Math.abs(r - 3.5), Math.abs(c - 3.5)); return t === 'K' ? -m * 8 : t === 'P' ? m * 6 : m * 7; },
};

// ---------- 象棋：0-89，9列10行，下面是红方；大写红、小写黑。K将 A士 E象 H马 R车 C炮 P兵 ----------
export const xq = {
  start: () => ({ b: [...'rheakaehr', ...Array(10).fill(''), 'c', '', '', '', '', '', 'c', '', 'p', '', 'p', '', 'p', '', 'p', '', 'p', ...Array(18).fill(''), 'P', '', 'P', '', 'P', '', 'P', '', 'P', '', 'C', '', '', '', '', '', 'C', ...Array(10).fill(''), ...'RHEAKAEHR'], turn: 0, half: 0 }),
  pseudo(s) {
    const { b, turn } = s, out = [], at = (y, x) => (y >= 0 && y < 10 && x >= 0 && x < 9 ? b[y * 9 + x] : null);
    for (let i = 0; i < 90; i++) { const p = b[i]; if (col(p) !== turn) continue; const r = (i / 9) | 0, c = i % 9, t = p.toUpperCase();
      const go = (y, x) => { const q = at(y, x); if (q === null || col(q) === turn) return; out.push({ f: i, t: y * 9 + x }); }, pal = (y, x) => x > 2 && x < 6 && (turn ? y < 3 : y > 6), home = y => (turn ? y < 5 : y > 4);
      if (t === 'K') { for (const [y, x] of ST) if (pal(r + y, c + x)) go(r + y, c + x); for (let y = r + (turn ? 1 : -1); y >= 0 && y < 10; y += turn ? 1 : -1) { const q = at(y, c); if (q) { if (q.toUpperCase() === 'K') go(y, c); break; } } }
      else if (t === 'A') { for (const [y, x] of DI) if (pal(r + y, c + x)) go(r + y, c + x); }
      else if (t === 'E') { for (const [y, x] of DI) if (at(r + y, c + x) === '' && home(r + 2 * y)) go(r + 2 * y, c + 2 * x); }
      else if (t === 'H') { for (const [y, x] of KN) if (at(r + (Math.abs(y) === 2 ? y / 2 : 0), c + (Math.abs(x) === 2 ? x / 2 : 0)) === '') go(r + y, c + x); }
      else if (t === 'P') { const d = turn ? 1 : -1; go(r + d, c); if (!home(r)) { go(r, c + 1); go(r, c - 1); } }
      else for (const [y, x] of ST) { let jump = false; for (let k = 1; k < 10; k++) { const q = at(r + y * k, c + x * k); if (q === null) break; if (!jump) { if (!q) go(r + y * k, c + x * k); else if (t === 'R') { go(r + y * k, c + x * k); break; } else jump = true; } else if (q) { go(r + y * k, c + x * k); break; } } }
    } return out;
  },
  apply(s, m) { const b = [...s.b], eat = b[m.t]; b[m.t] = b[m.f]; b[m.f] = ''; return { b, turn: 1 - s.turn, half: eat ? 0 : s.half + 1 }; },
  check(s, side = s.turn) { const k = s.b.indexOf(side ? 'k' : 'K'); return xq.pseudo({ b: s.b, turn: 1 - side }).some(m => m.t === k); },
  legal: s => xq.pseudo(s).filter(m => !xq.check(xq.apply(s, m), s.turn)),
  key: s => s.b.map(x => x || '.').join('') + s.turn,
  over(s, L) { if (!L.length) return { win: 1 - s.turn, why: xq.check(s) ? '将死' : '困毙，无子可动算输' }; if (s.half >= 120) return { win: null, why: '60回合没吃子，和棋' }; if (!s.b.some(x => x && 'RHCPrhcp'.includes(x))) return { win: null, why: '双方都没有能进攻的子，和棋' }; },
  VAL: { P: 100, A: 120, E: 120, H: 400, C: 450, R: 900, K: 20000 },
  pos: (t, i, side) => { const r = (i / 9) | 0, y = side ? r : 9 - r; return t === 'P' ? (y > 4 ? 80 : 0) : t === 'H' || t === 'C' || t === 'R' ? 12 - Math.abs((i % 9) - 4) * 3 + Math.min(y, 6) * 2 : 0; },
};

// ---------- 五子棋：15×15 ----------
const L4 = [[0, 1], [1, 0], [1, 1], [1, -1]];
export const wzq = {
  start: () => ({ b: Array(225).fill(''), turn: 0 }), legal: s => s.b.flatMap((x, i) => (x ? [] : [{ t: i }])), check: () => false, key: null,
  apply: (s, m) => { const b = [...s.b]; b[m.t] = 'xo'[s.turn]; return { b, turn: 1 - s.turn, last: m.t }; },
  five(b, i) { const r = (i / 15) | 0, c = i % 15, p = b[i]; for (const [y, x] of L4) { const l = [i]; for (const d of [1, -1]) for (let k = 1; k < 15; k++) { const a = r + y * k * d, e = c + x * k * d; if (a < 0 || a > 14 || e < 0 || e > 14 || b[a * 15 + e] !== p) break; l.push(a * 15 + e); } if (l.length >= 5) return l; } return null; },
  over(s) { if (s.last !== undefined) { const l = wzq.five(s.b, s.last); if (l) return { win: 1 - s.turn, why: '五子连珠', line: l }; } if (s.b.every(Boolean)) return { win: null, why: '棋盘下满了，和棋' }; },
};
function wzqBot(s, rng) { // 给每个空位打分：自己能连多长、能挡对方多长
  const me = 'xo'[s.turn]; let best = [], top = -1; if (s.b.every(x => !x)) return { t: 112 };
  for (let i = 0; i < 225; i++) if (!s.b[i]) { const r = (i / 15) | 0, c = i % 15; let v = 0;
    for (const p of 'xo') for (const [y, x] of L4) { let n = 1, open = 0; for (const d of [1, -1]) for (let k = 1; k < 6; k++) { const a = r + y * k * d, e = c + x * k * d, q = a < 0 || a > 14 || e < 0 || e > 14 ? null : s.b[a * 15 + e]; if (q === p) { n++; continue; } if (q === '') open++; break; }
      if (n > 1 || open) v += (n >= 5 ? 1e6 : open ? [0, 1, 12, 130, 6000][n] * (open === 2 ? 3 : 1) : 0) * (p === me ? 1.6 : 1); }
    if (v > top) { top = v; best = [i]; } else if (v === top) best.push(i); }
  return { t: best[rng(best.length)] };
}
function search(R, s, depth, a, z) { // 简单的几步搜索，够陪练
  const ms = R.pseudo(s); if (!ms.length) return -15000; const val = m => (s.b[m.t] ? R.VAL[s.b[m.t].toUpperCase()] * 10 - R.VAL[s.b[m.f].toUpperCase()] / 10 : m.p === 'Q' ? 5000 : 0);
  ms.sort((x, y) => val(y) - val(x));
  for (const m of ms) { const e = s.b[m.t]; if (e && e.toUpperCase() === 'K') return 20000 + depth; const n = R.apply(s, m), v = depth > 1 ? -search(R, n, depth - 1, -z, -a) : -evalB(R, n); if (v >= z) return v; if (v > a) a = v; }
  return a;
}
function evalB(R, s) { let t = 0; s.b.forEach((p, i) => { if (p) { const c = col(p), k = p.toUpperCase(); t += (R.VAL[k] + R.pos(k, i, c)) * (c === s.turn ? 1 : -1); } }); return t; }
export function think(R, s, rng, depth = 2) { let best = [], top = -1e9; for (const m of R.legal(s)) { const v = -search(R, R.apply(s, m), depth, -1e9, 1e9) ; if (v > top + 5) { top = v; best = [m]; } else if (v > top - 5) best.push(m); } return best[rng(best.length)]; }

// ---------- 对局 ----------
const RULE = { wzq, xq, chess }, SIDE = { wzq: ['黑', '白'], xq: ['红', '黑'], chess: ['白', '黑'] };
const seatOf = (g, side) => (side === 0 ? g.first : 1 - g.first), sideOf = (g, seat) => (seat === g.first ? 0 : 1);
function begin(g) { Object.assign(g, { phase: 'play', st: RULE[g.kind].start(), hist: [], seen: {}, last: null, ask: null, result: null }); g.turn = g.first; }
function done(g, win, why, line) { if (win !== null) { const s = seatOf(g, win); g.score[s]++; g.result = { title: `${nm(g, s)}（${SIDE[g.kind][win]}）赢了`, lines: [why], win: s, line }; } else g.result = { title: '和棋', lines: [why], win: null }; g.phase = 'end'; g.turn = null; g.ask = null; }
export function act(g, seat, m, rng) {
  if (m.t === 'start') { if (g.phase !== 'lobby') return '已经开始了'; if (g.seats.some(s => !s)) return '还没坐满'; g.first = rng(2); g.round = 1; g.score = [0, 0]; begin(g); return null; }
  if (m.t === 'nextRound') { if (g.phase !== 'end') return '这一局还没结束'; g.first = 1 - g.first; g.round++; begin(g); return null; }
  if (g.phase !== 'play') return '这一局结束了';
  const R = RULE[g.kind], bot = !!g.seats[1 - seat].bot;
  if (m.t === 'resign') { done(g, 1 - sideOf(g, seat), `${nm(g, seat)} 认输`); return null; }
  if (m.t === 'ask') { // 悔棋、求和要对方同意
    if (!['undo', 'draw'].includes(m.k)) return '不认识的操作'; if (g.ask) return '等对方回答';
    if (m.k === 'undo' && !g.set.undo) return '这一盘说好了不悔棋'; if (m.k === 'undo' && !g.hist.some(h => h.by === seat)) return '你还没走过棋';
    g.ask = { k: m.k, from: seat }; if (bot) { if (m.k === 'undo') return act(g, 1 - seat, { t: 'yes' }, rng); g.ask = null; note(g, '电脑不同意和棋'); } return null;
  }
  if (m.t === 'yes' || m.t === 'no') {
    const a = g.ask; if (!a || (a.from === seat)) return '没有要回答的'; g.ask = null; const w = a.k === 'undo' ? '悔棋' : '求和';
    if (m.t === 'no') { note(g, `${nm(g, seat)} 不同意${w}`); return null; } if (a.k === 'draw') { done(g, null, '双方同意和棋'); return null; }
    let h; do { h = g.hist.pop(); if (R.key) g.seen[R.key(g.st)]--; g.st = h.st; g.last = h.last; } while (h.by !== a.from); g.turn = a.from; note(g, `${nm(g, a.from)} 悔了一步`); return null;
  }
  if (m.t !== 'move') return '不认识的操作'; if (g.turn !== seat) return '还没轮到你'; if (g.ask) return '先回答对方的请求';
  const L = R.legal(g.st), mv = L.find(x => x.t === m.to && (x.f === undefined || x.f === m.f) && (x.p || undefined) === (m.p || undefined));
  if (!mv) return R.pseudo?.(g.st).some(x => x.t === m.to && x.f === m.f) ? '这样走会被将军' : '不能走这里';
  g.hist.push({ st: g.st, last: g.last, by: seat }); g.st = R.apply(g.st, mv); g.last = mv; g.turn = 1 - seat;
  const n = R.legal(g.st), o = R.over(g.st, n); if (o) { done(g, o.win, o.why, o.line); return null; }
  if (R.key) { const k = R.key(g.st); g.seen[k] = (g.seen[k] || 0) + 1; if (g.seen[k] >= 3) { done(g, null, '同样的局面出现了三次，和棋'); return null; } }
  if (R.check(g.st)) note(g, '将军！'); return null;
}
export const waitTime = g => (g.phase === 'play' && g.seats[g.turn]?.bot && !g.ask ? 700 : null);
export function tick(g, rng) { if (g.phase !== 'play' || !g.seats[g.turn]?.bot || g.ask) return; const m = g.kind === 'wzq' ? wzqBot(g.st, rng) : think(RULE[g.kind], g.st, rng); act(g, g.turn, { t: 'move', f: m.f, to: m.t, p: m.p }, rng); }
export function view(g, seat, online) {
  const v = baseView(g, seat, online, () => 0); if (g.phase === 'lobby') return v; const R = RULE[g.kind];
  Object.assign(v, { b: g.st.b, turn: g.turn, first: g.first, sides: SIDE[g.kind], last: g.last, ask: g.ask, result: g.result, moves: g.hist.length, check: g.phase === 'play' && R.check(g.st) ? g.st.b.indexOf(g.st.turn ? 'k' : 'K') : -1 });
  if (seat >= 0 && g.turn === seat && g.kind !== 'wzq') v.legal = R.legal(g.st).map(m => [m.f, m.t, m.p || '']);
  return v;
}
