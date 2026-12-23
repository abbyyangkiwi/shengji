// 狼人杀(lrs)和一夜狼人(yy)。网页当法官，说话靠语音
import { note, nm, all, fill, shuffle, newRoom, baseView } from './common.js';
export const GAMES = {
  lrs: { name: '狼人杀', sizes: [6, 7, 8, 9, 10, 11, 12], opts: {
    end: { label: '狼人怎么赢', vals: [['side', '屠边（神或民死光）'], ['city', '屠城（好人死光）']], def: 'side' },
    self: { label: '女巫能不能自救', vals: [['first', '只有第一夜'], ['no', '不能'], ['yes', '能']], def: 'first' },
    show: { label: '死后翻身份', vals: [[false, '不翻'], [true, '翻']], def: false } } },
  yy: { name: '一夜狼人', sizes: [3, 4, 5, 6, 7, 8, 9, 10], opts: { lone: { label: '只有一只狼时，能看一张底牌', vals: [[true, '能'], [false, '不能']], def: true } } },
};
export const newGame = kind => newRoom(kind, kind === 'lrs' ? 9 : 5, Object.fromEntries(Object.entries(GAMES[kind].opts).map(([k, o]) => [k, o.def])));

// ==================== 狼人杀 ====================
const W = '狼人', GOD = ['预言家', '女巫', '猎人', '守卫'];
export const SETUP = { 6: [2, '预言家', '女巫'], 7: [2, '预言家', '女巫', '猎人'], 8: [2, '预言家', '女巫', '猎人'], 9: [3, '预言家', '女巫', '猎人'], 10: [3, '预言家', '女巫', '猎人', '守卫'], 11: [4, '预言家', '女巫', '猎人', '守卫'], 12: [4, '预言家', '女巫', '猎人', '守卫'] };
const rolesFor = n => { const [w, ...g] = SETUP[n]; return [...Array(w).fill(W), ...g, ...Array(n - w - g.length).fill('平民')]; };
const alive = g => all(g).filter(s => g.alive[s]), who = (g, r) => alive(g).filter(s => g.role[s] === r);
const no = s => `${s + 1}号`, nn = (g, s) => `${no(s)} ${nm(g, s)}`;
const say = (g, t) => { g.log.push(t); note(g, t); };
function startL(g, rng) { Object.assign(g, { role: shuffle(rolesFor(g.n), rng), alive: fill(g, true), day: 0, log: [], know: fill(g, () => []), heal: true, poison: true, guarded: null, result: null, hush: fill(g, false), votes: null, tally: null, pk: null }); night(g); }
function night(g) { g.day++; g.phase = 'night'; g.na = { done: fill(g, false), wolf: {}, seer: null, guard: null }; g.votes = null; g.order = null; g.hush = g.alive.map(x => !x); g.log.push(`—— 第${g.day}夜 ——`); note(g, '天黑了，每个人都点一下'); }
function checkNight(g, rng) {
  if (!alive(g).every(s => g.na.done[s])) return;
  const w = who(g, W); g.na.kill = w.length ? g.na.wolf[w[0]] : null; if (g.na.kill === -1) g.na.kill = null;
  if (g.role.includes('女巫') && (g.heal || g.poison)) { g.phase = 'witch'; g.na.fake = !who(g, '女巫').length; g.na.ms = 5000 + rng(6000); return; }
  dawn(g, rng);
}
function dawn(g, rng) {
  const a = g.na, dead = new Set(), k = a.kill, guard = a.guard;
  if (k !== null && k !== undefined) { const sv = a.save, gd = guard === k; if (sv === gd) dead.add(k); } // 又救又守也会死
  if (a.poisoned !== undefined && a.poisoned !== null) dead.add(a.poisoned);
  g.guarded = guard; const list = [...dead].sort((x, y) => x - y); for (const s of list) g.alive[s] = false;
  say(g, `第${g.day}天天亮了，${list.length ? `昨晚死的是 ${list.map(s => nn(g, s) + (g.set.show ? `（${g.role[s]}）` : '')).join('、')}` : '昨晚是平安夜'}`);
  if (over(g)) return; const h = list.find(s => g.role[s] === '猎人' && s !== a.poisoned); if (h !== undefined) return shoot(g, h, 'talk'); talk(g, rng);
}
function shoot(g, s, next) { g.phase = 'shoot'; g.hunter = s; g.after = next; g.turn = s; }
function talk(g, rng) { const L = alive(g); g.phase = 'talk'; const i = rng ? rng(L.length) : 0; g.order = [...L.slice(i), ...L.slice(0, i)]; g.turn = g.order[0]; g.pk = null; note(g, `从 ${nn(g, g.turn)} 开始发言`); }
function vote(g) { g.phase = 'vote'; g.votes = fill(g, null); g.turn = null; note(g, g.pk ? '平票的人再投一次' : '开始投票'); }
const voters = g => alive(g).filter(s => !g.pk || !g.pk.includes(s) || g.pk.length === alive(g).length);
function countVotes(g, rng) {
  if (!voters(g).every(s => g.votes[s] !== null)) return;
  const t = {}; for (const s of voters(g)) if (g.votes[s] >= 0) t[g.votes[s]] = (t[g.votes[s]] || 0) + 1;
  const top = Math.max(0, ...Object.values(t)), l = Object.keys(t).filter(k => t[k] === top).map(Number);
  g.tally = { by: [...g.votes], day: g.day }; g.log.push('投票：' + (voters(g).map(s => `${no(s)}→${g.votes[s] < 0 ? '弃票' : no(g.votes[s])}`).join('，')));
  if (!top || (l.length > 1 && g.pk)) { say(g, '没有人出局'); return night(g); }
  if (l.length > 1) { g.pk = l; g.phase = 'talk'; g.order = [...l]; g.turn = l[0]; say(g, `${l.map(s => nn(g, s)).join('、')} 平票，再各说一次，然后重新投`); return; }
  const s = l[0]; g.pk = null; g.alive[s] = false; say(g, `${nn(g, s)} 被投出局${g.set.show ? `，是${g.role[s]}` : ''}`);
  if (over(g)) return; if (g.role[s] === '猎人') return shoot(g, s, 'night'); night(g);
}
function over(g) {
  const w = who(g, W).length, gods = alive(g).filter(s => GOD.includes(g.role[s])).length, ppl = who(g, '平民').length;
  const wolf = g.set.end === 'side' ? !gods || !ppl : !gods && !ppl; if (w && !wolf) return false;
  g.result = { title: w ? '狼人赢了' : '好人赢了', win: all(g).filter(s => (g.role[s] === W) === !!w), lines: [w ? (gods && ppl ? '' : !gods && !ppl ? '好人都出局了' : gods ? '平民都出局了' : '神职都出局了') : '狼人都出局了'].filter(Boolean) };
  for (const s of g.result.win) g.score[s]++; g.phase = 'end'; g.turn = null; g.log.push(g.result.title); return true;
}
const target = (g, x) => Number.isInteger(x) && x >= 0 && x < g.n && g.alive[x];
function actL(g, s, m, rng) {
  if (g.phase === 'shoot') { if (s !== g.hunter) return '等猎人决定'; if (m.t !== 'shoot') return '开枪或者不开枪'; if (m.o !== -1 && !target(g, m.o)) return '选一个活着的人';
    if (m.o >= 0) { g.alive[m.o] = false; say(g, `猎人 ${nn(g, s)} 开枪带走了 ${nn(g, m.o)}${g.set.show ? `（${g.role[m.o]}）` : ''}`); } else g.log.push('有人没有开枪'); if (over(g)) return null; if (g.after === 'night') night(g); else talk(g, rng); return null; }
  if (!g.alive[s]) return '你已经出局了';
  if (g.phase === 'night') {
    const r = g.role[s], a = g.na; if (a.done[s]) return '你已经选好了'; if (m.t !== 'night') return '天黑了';
    if (r === W) { if (m.o !== -1 && !target(g, m.o)) return '选一个活着的人'; a.wolf[s] = m.o; const p = who(g, W); if (p.every(x => a.wolf[x] === m.o)) for (const x of p) a.done[x] = true; checkNight(g, rng); return null; }
    if (r === '预言家') { if (!target(g, m.o) || m.o === s) return '选一个要查验的人'; a.seer = m.o; g.know[s].push({ day: g.day, o: m.o, bad: g.role[m.o] === W }); }
    if (r === '守卫') { if (m.o !== -1 && !target(g, m.o)) return '选一个活着的人'; if (m.o >= 0 && m.o === g.guarded) return '不能连着两晚守同一个人'; a.guard = m.o < 0 ? null : m.o; }
    a.done[s] = true; checkNight(g, rng); return null;
  }
  if (g.phase === 'witch') {
    if (g.role[s] !== '女巫') return '等一下'; if (m.t !== 'witch') return '用药或者不用'; const a = g.na, k = a.kill;
    if (m.save) { if (!g.heal || k === null) return '现在不能救'; if (k === s && (g.set.self === 'no' || (g.set.self === 'first' && g.day > 1))) return '现在不能自救'; if (m.o >= 0) return '一晚只能用一瓶药'; a.save = true; g.heal = false; }
    else if (m.o >= 0) { if (!g.poison) return '毒药用过了'; if (!target(g, m.o) || m.o === s) return '选一个要毒的人'; a.poisoned = m.o; g.poison = false; }
    a.save = !!a.save; dawn(g, rng); return null;
  }
  if (g.phase === 'talk') { if (m.t !== 'done' || s !== g.turn) return '还没轮到你发言'; const i = g.order.indexOf(s) + 1; if (i < g.order.length) { g.turn = g.order[i]; note(g, `轮到 ${nn(g, g.turn)} 发言`); } else vote(g); return null; }
  if (g.phase === 'vote') { if (m.t !== 'vote' || !voters(g).includes(s) || g.votes[s] !== null) return '现在不用你投'; if (m.o !== -1 && (!target(g, m.o) || (g.pk && !g.pk.includes(m.o)))) return '选一个能投的人'; g.votes[s] = m.o; countVotes(g, rng); return null; }
  return '现在不能操作';
}
function needL(g, s) { const p = g.phase; if (p === 'shoot') return s === g.hunter; if (!g.alive[s]) return false; if (p === 'night') return !g.na.done[s]; if (p === 'witch') return g.role[s] === '女巫'; if (p === 'talk') return s === g.turn; if (p === 'vote') return voters(g).includes(s) && g.votes[s] === null; return false; }
function botL(g, s, rng) {
  const L = alive(g).filter(x => x !== s), any = L[rng(L.length)], r = g.role[s], good = L.filter(x => g.role[x] !== W);
  if (g.phase === 'night') { if (r === W) { const hum = who(g, W).filter(x => !g.seats[x].bot), pick = hum.map(x => g.na.wolf[x]).find(x => x !== undefined); const mate = Object.values(g.na.wolf)[0]; return { t: 'night', o: pick ?? mate ?? good[rng(good.length)] }; }
    return { t: 'night', o: r === '守卫' ? (any === g.guarded ? -1 : any) : any }; }
  if (g.phase === 'witch') return { t: 'witch', save: g.heal && g.na.kill !== null && g.na.kill !== s, o: -1 }; if (g.phase === 'shoot') return { t: 'shoot', o: any }; if (g.phase === 'talk') return { t: 'done' };
  const c = (g.pk || L).filter(x => x !== s && (r !== W || g.role[x] !== W)), bad = g.know[s].find(k => k.bad && g.alive[k.o] && (!g.pk || g.pk.includes(k.o))); return { t: 'vote', o: bad ? bad.o : c.length ? c[rng(c.length)] : -1 };
}

// ==================== 一夜狼人 ====================
const DECK = ['狼人', '狼人', '预言家', '强盗', '捣蛋鬼', '村民', '失眠者', '酒鬼', '猎人', '爪牙', '皮匠'];
export const deckFor = n => (n <= 8 ? DECK.slice(0, n + 3) : n === 9 ? [...DECK, '村民'] : [...DECK, '守夜人', '守夜人']);
function startY(g, rng) { const d = shuffle(deckFor(g.n), rng); Object.assign(g, { role: d.slice(0, g.n), mid: d.slice(g.n), acts: fill(g, null), info: fill(g, () => []), result: null, votes: null, ready: fill(g, false), phase: 'night', log: [], day: 1 }); g.now = [...g.role]; g.center = [...g.mid];
  for (const s of all(g)) { const mates = r => all(g).filter(x => x !== s && g.role[x] === r), r = g.role[s], L = l => l.map(x => nn(g, x)).join('、');
    if (r === '狼人') g.info[s].push(mates('狼人').length ? `另一只狼是 ${L(mates('狼人'))}` : '你是唯一的狼'); if (r === '爪牙') g.info[s].push(mates('狼人').length ? `狼人是 ${L(mates('狼人'))}` : '场上没有狼人，狼都在底牌里'); if (r === '守夜人') g.info[s].push(mates('守夜人').length ? `另一个守夜人是 ${L(mates('守夜人'))}` : '另一个守夜人在底牌里'); } }
const seat = (g, s, x) => Number.isInteger(x) && x >= 0 && x < g.n && x !== s, mid = x => Number.isInteger(x) && x >= 0 && x < 3;
function actY(g, s, m, rng) {
  if (g.phase === 'night') { if (m.t !== 'night' || g.acts[s]) return '你已经选好了'; const r = g.role[s], p = Array.isArray(m.p) ? m.p : [], c = Array.isArray(m.c) ? m.c : [];
    if (new Set(p).size !== p.length || new Set(c).size !== c.length || !p.every(x => seat(g, s, x)) || !c.every(mid)) return '选得不对';
    if (r === '预言家' && !((p.length === 1 && !c.length) || (!p.length && c.length === 2))) return '看一个人，或者看两张底牌'; if (r === '强盗' && (p.length > 1 || c.length)) return '选一个人，或者不换'; if (r === '捣蛋鬼' && ((p.length && p.length !== 2) || c.length)) return '选两个人，或者不换'; if (r === '酒鬼' && (c.length !== 1 || p.length)) return '选一张底牌';
    if (r === '狼人' && (p.length || c.length > (g.set.lone && all(g).filter(x => g.role[x] === '狼人').length === 1 ? 1 : 0))) return '狼人不用选';
    g.acts[s] = { p, c }; if (g.acts.every(Boolean)) resolve(g); return null; }
  if (g.phase === 'day') { if (m.t !== 'ready') return '聊完了点投票'; g.ready[s] = true; if (g.ready.every(Boolean)) { g.phase = 'vote'; g.votes = fill(g, null); note(g, '一起投票'); } return null; }
  if (g.phase === 'vote') { if (m.t !== 'vote' || g.votes[s] !== null) return '你投过了'; if (!seat(g, s, m.o)) return '投一个别人'; g.votes[s] = m.o; if (g.votes.every(x => x !== null)) endY(g); return null; }
  return '现在不能操作';
}
function resolve(g) { // 按固定顺序：狼、预言家、强盗、捣蛋鬼、酒鬼、失眠者
  const by = r => all(g).filter(s => g.role[s] === r), N = x => nn(g, x);
  for (const s of by('狼人')) for (const c of g.acts[s].c) g.info[s].push(`第${c + 1}张底牌是 ${g.mid[c]}`);
  for (const s of by('预言家')) { for (const x of g.acts[s].p) g.info[s].push(`${N(x)} 是 ${g.now[x]}`); for (const c of g.acts[s].c) g.info[s].push(`第${c + 1}张底牌是 ${g.center[c]}`); }
  for (const s of by('强盗')) { const x = g.acts[s].p[0]; if (x !== undefined) { [g.now[s], g.now[x]] = [g.now[x], g.now[s]]; g.info[s].push(`你抢了 ${N(x)}，你现在是 ${g.now[s]}`); } }
  for (const s of by('捣蛋鬼')) { const [x, y] = g.acts[s].p; if (y !== undefined) { [g.now[x], g.now[y]] = [g.now[y], g.now[x]]; g.info[s].push(`你把 ${N(x)} 和 ${N(y)} 换了`); } }
  for (const s of by('酒鬼')) { const c = g.acts[s].c[0]; [g.now[s], g.center[c]] = [g.center[c], g.now[s]]; g.info[s].push(`你换了第${c + 1}张底牌，不知道自己变成了什么`); }
  for (const s of by('失眠者')) g.info[s].push(`天亮前你看了自己的牌：${g.now[s]}`);
  g.phase = 'day'; note(g, '天亮了，开始聊');
}
function endY(g) {
  const t = fill(g, 0); for (const v of g.votes) t[v]++; const top = Math.max(...t), dead = new Set(top > 1 ? all(g).filter(s => t[s] === top) : []);
  for (const s of [...dead]) if (g.now[s] === '猎人') dead.add(g.votes[s]);
  const is = r => all(g).filter(s => g.now[s] === r), wolves = is('狼人'), hang = r => is(r).some(s => dead.has(s)), D = [...dead], tan = hang('皮匠'), win = new Set(is('皮匠').filter(s => dead.has(s)));
  const village = all(g).filter(s => !['狼人', '爪牙', '皮匠'].includes(g.now[s])), bad = [...wolves, ...is('爪牙')];
  let title; if (hang('狼人')) { village.forEach(s => win.add(s)); title = '村民赢了'; } else if (wolves.length) { if (!tan) { bad.forEach(s => win.add(s)); title = '狼人赢了'; } } else if (!D.length) { village.forEach(s => win.add(s)); title = '场上没有狼，也没人死，村民赢了'; } else if (!tan && is('爪牙').length && !hang('爪牙')) { bad.forEach(s => win.add(s)); title = '爪牙赢了'; } else if (is('爪牙').length && hang('爪牙')) { village.forEach(s => win.add(s)); title = '投死了爪牙，村民赢了'; }
  if (tan) title = (title ? title + '，' : '') + '皮匠也赢了'.replace('也', title ? '也' : ''); if (!title) title = '没有狼却投死了好人，没人赢';
  g.dead = D; g.result = { title, win: [...win], lines: [D.length ? `死的是 ${D.map(s => nn(g, s)).join('、')}` : '没有人死', '投票：' + g.votes.map((v, s) => `${no(s)}→${no(v)}`).join('，')] }; for (const s of win) g.score[s]++; g.phase = 'end';
}
const needY = (g, s) => (g.phase === 'night' ? !g.acts[s] : g.phase === 'day' ? !g.ready[s] : g.phase === 'vote' ? g.votes[s] === null : false);
function botY(g, s, rng) { const o = shuffle(all(g).filter(x => x !== s), rng), r = g.role[s]; if (g.phase === 'night') return { t: 'night', p: r === '预言家' || r === '强盗' ? [o[0]] : r === '捣蛋鬼' ? o.slice(0, 2) : [], c: r === '酒鬼' ? [rng(3)] : [] }; if (g.phase === 'day') return { t: 'ready' }; return { t: 'vote', o: o[0] }; }

// ==================== 共用 ====================
export function act(g, s, m, rng) {
  const L = g.kind === 'lrs';
  if (m.t === 'start' || m.t === 'nextRound') { if (g.phase !== (m.t === 'start' ? 'lobby' : 'end')) return '现在不行'; if (g.seats.some(x => !x)) return '还没坐满'; if (m.t === 'start') { g.score = fill(g, 0); g.round = 0; } g.round++; (L ? startL : startY)(g, rng); return null; }
  return (L ? actL : actY)(g, s, m, rng);
}
const need = (g, s) => (g.kind === 'lrs' ? needL : needY)(g, s);
// 电脑狼跟着真人狼选；真人还没选，或自己已经跟上了，就等着
const wolfWait = (g, s) => { if (g.kind !== 'lrs' || g.phase !== 'night' || g.role[s] !== W) return false; const h = who(g, W).filter(x => !g.seats[x].bot).map(x => g.na.wolf[x]); return h.length ? h.includes(undefined) || g.na.wolf[s] === h[0] : g.na.wolf[s] !== undefined; };
export function waitTime(g) {
  if (g.phase === 'lobby' || g.phase === 'end') return null;
  if (g.kind === 'lrs' && g.phase === 'witch' && g.na.fake) return g.na.ms; // 女巫已经出局也照样停几秒，不暴露
  return all(g).some(s => g.seats[s]?.bot && need(g, s) && !wolfWait(g, s) && !(g.kind === 'yy' && g.phase === 'day' && !all(g).every(x => g.seats[x].bot || g.ready[x]))) ? 900 : null;
}
export function tick(g, rng) {
  if (g.kind === 'lrs' && g.phase === 'witch' && g.na.fake) { g.na.save = false; dawn(g, rng); return; }
  for (const s of all(g)) if (g.seats[s]?.bot && need(g, s) && !wolfWait(g, s)) { const m = (g.kind === 'lrs' ? botL : botY)(g, s, rng); if (!m) continue; if (act(g, s, m, rng)) act(g, s, { ...m, o: -1 }, rng); return; }
}
export function view(g, s, online) {
  const v = baseView(g, s, online, () => 0); if (g.phase === 'lobby') { v.deck = g.kind === 'lrs' ? rolesFor(g.n) : deckFor(g.n); return v; } const end = g.phase === 'end', L = g.kind === 'lrs';
  Object.assign(v, { deck: L ? rolesFor(g.n) : deckFor(g.n), day: g.day, result: g.result, log: g.log.slice(-40), left: all(g).filter(x => need(g, x)).length, need: s >= 0 && need(g, s) });
  if (L) {
    const hide = ['night', 'witch'].includes(g.phase); if (hide) { v.left = g.phase === 'night' ? alive(g).filter(x => !g.na.done[x]).length : 1; if (g.phase === 'witch') v.need = v.need && true; }
    Object.assign(v, { alive: g.alive, turn: g.phase === 'talk' ? g.turn : null, pk: g.pk, voted: g.votes && g.votes.map(x => x !== null), hunter: g.phase === 'shoot' && g.set.show ? g.hunter : null, quiet: s >= 0 && !end && (hide || g.hush[s]), tally: g.tally });
    if (end) v.roles = g.role;
    if (s >= 0) { v.role = g.role[s]; v.know = g.know[s]; if (g.role[s] === W) { v.mates = all(g).filter(x => g.role[x] === W); if (g.phase === 'night' && g.alive[s]) v.wolf = g.na.wolf; } if (g.role[s] === '守卫') v.guarded = g.guarded;
      if (g.role[s] === '女巫') { v.heal = g.heal; v.poison = g.poison; if (g.phase === 'witch' && g.alive[s]) v.kill = g.heal ? g.na.kill : -2; } v.canVote = g.phase === 'vote' && voters(g).includes(s); }
    return v;
  }
  v.voted = g.votes && g.votes.map(x => x !== null); v.ready = g.ready; v.quiet = s >= 0 && g.phase === 'night';
  if (s >= 0) { v.role = g.role[s]; v.info = g.info[s]; if (g.role[s] === '狼人') v.lone = g.set.lone && all(g).filter(x => g.role[x] === '狼人').length === 1; }
  if (end) Object.assign(v, { roles: g.role, now: g.now, center: g.center, mid: g.mid, dead: g.dead, votes: g.votes, infos: g.info });
  return v;
}
