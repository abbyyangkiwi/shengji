// 服务器：每个房间号对应一个 Durable Object，牌局存在它的存储里。
import { DurableObject } from 'cloudflare:workers';
import html from './index.html';
import * as shengji from './game.js';
import * as climb from './climb.js';
import * as holdem from './holdem.js';
import * as mahjong from './mahjong.js';
import * as gamble from './gamble.js';
import * as board from './board.js';
import * as wolf from './wolf.js';
import { reseat } from './common.js';

// 所有游戏。想加新游戏：写一个导出 GAMES、newGame、act、tick、waitTime、view 的文件，放进 MODS
const MODS = [climb, holdem, mahjong, gamble, board, wolf];
const LIST = { sj: { name: '80分', sizes: [4, 5, 6], opts: {}, mod: shengji } };
for (const mod of MODS) for (const [k, x] of Object.entries(mod.GAMES)) LIST[k] = { ...x, mod };
const MENU = Object.entries(LIST).map(([k, x]) => ({ k, name: x.name, sizes: x.sizes, opts: x.opts }));
const def = g => LIST[g.kind || 'sj'], modOf = g => def(g).mod;
const act = (g, ...a) => modOf(g).act(g, ...a), tick = (g, r) => modOf(g).tick(g, r), waitTime = g => modOf(g).waitTime(g);
const newGame = () => shengji.newGame(), VERSION = shengji.VERSION;

function resize(g, n) {
  if (g.phase !== 'lobby') return '开局以后不能改人数';
  if (!def(g).sizes.includes(n)) return '这个游戏不支持这个人数';
  if (def(g).mod === shengji) return shengji.resize(g, n);
  const seats = reseat(g.seats, n);
  if (!seats) return `已经坐了${g.seats.filter(s => s && !s.bot).length}个人，先让人站起来`;
  Object.assign(g, { n, seats, score: seats.map(() => 0) }); return null;
}

// 放到手机主屏幕时用的图标和说明
const ICON = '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';
const MANIFEST = JSON.stringify({ name: '80分', short_name: '80分', start_url: '/', display: 'standalone', background_color: '#0a3641', theme_color: '#0a3641', icons: [{ src: '/icon.png', sizes: '180x180', type: 'image/png' }] });

function rng(n) { // 均匀随机整数 [0, n)
  const a = new Uint32Array(1), max = Math.floor(2 ** 32 / n) * n;
  do crypto.getRandomValues(a); while (a[0] >= max);
  return a[0] % n;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), m = url.pathname.match(/^\/ws\/(\d{4,6})$/);
    if (m) {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('需要 WebSocket', { status: 426 });
      return env.ROOM.get(env.ROOM.idFromName(m[1])).fetch(req);
    }
    if (url.pathname === '/manifest.json') return new Response(MANIFEST, { headers: { 'content-type': 'application/manifest+json' } });
    if (url.pathname === '/icon.png') return new Response(Uint8Array.from(atob(ICON), c => c.charCodeAt(0)), { headers: { 'content-type': 'image/png', 'cache-control': 'max-age=86400' } });
    if (url.pathname !== '/') return new Response('没有这个页面', { status: 404 });
    return new Response(html, { headers: { 'content-type': 'text/html;charset=utf-8', 'cache-control': 'no-cache', 'permissions-policy': 'microphone=(self)' } });
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => { this.g = await ctx.storage.get('g'); if (this.g?.v !== VERSION) this.g = newGame(); this.repair(); });
  }
  async fetch(req) {
    const q = new URL(req.url).searchParams, token = q.get('k') || '', id = q.get('i') || '';
    if (!/^[\w-]{16,64}$/.test(token) || !/^[\w-]{8,40}$/.test(id)) return new Response('bad token', { status: 400 });
    if (this.ctx.getWebSockets().length > 30) return new Response('房间太挤了', { status: 429 });
    const old = this.ctx.getWebSockets().filter(w => this.info(w).id === id && this.token(w) === token); // 同一个页面重连，关掉旧连接
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    pair[1].serializeAttachment({ token, id, voice: false, mute: false });
    for (const w of old) try { w.close(4000, 'replaced'); } catch {}
    this.push(old);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  info(ws) { return ws.deserializeAttachment() || {}; }
  token(ws) { return this.info(ws).token; }
  seatOf(token) { return this.g.seats.findIndex(s => s && !s.bot && s.token === token); }
  push(gone = []) {
    const live = this.ctx.getWebSockets().filter(w => !gone.includes(w)), on = new Set(live.map(w => this.token(w)));
    const online = this.g.seats.map(s => !!s && on.has(s.token));
    const talk = live.map(w => this.info(w)).filter(x => x.voice).map(x => ({ id: x.id, seat: this.seatOf(x.token), mute: x.mute }));
    for (const w of live) try { w.send(JSON.stringify({ v: { ...modOf(this.g).view(this.g, this.seatOf(this.token(w)), online), kind: this.g.kind || 'sj', ...(this.g.phase === 'lobby' ? { menu: MENU } : {}), talk } })); } catch {}
  }
  async save() {
    await this.ctx.storage.put('g', this.g);
    const w = waitTime(this.g);
    if (w !== null && (await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + w);
    this.push();
  }
  async webSocketMessage(ws, raw) {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'voice' || m.t === 'rtc') return this.voice(ws, m);
    const err = this.handle(ws, m);
    if (err && err.pick) return ws.send(JSON.stringify(err));
    if (err) return ws.send(JSON.stringify({ err }));
    await this.save();
  }
  // 语音：声音在手机之间直接传，服务器只帮忙牵线
  async voice(ws, m) {
    const me = this.info(ws);
    if (m.t === 'voice') {
      if (m.on && this.seatOf(me.token) < 0) return ws.send(JSON.stringify({ err: '坐下以后才能语音' }));
      const first = m.on && !me.voice;
      if (first) ws.send(JSON.stringify({ ice: await this.ice() }));
      ws.serializeAttachment({ ...this.info(ws), voice: !!m.on, mute: !!m.mute });
      return this.push();
    }
    if (!me.voice || !m.d || JSON.stringify(m.d).length > 30000) return;
    const to = this.ctx.getWebSockets().find(w => { const x = this.info(w); return x.id === m.to && x.voice; });
    if (to) try { to.send(JSON.stringify({ rtc: { from: me.id, d: m.d } })); } catch {}
  }
  async ice() {
    const base = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }], e = this.env;
    if (!e.TURN_KEY_ID || !e.TURN_KEY_TOKEN) return base;
    try { // 可选：设置了 Cloudflare TURN 密钥才启用中转
      const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${e.TURN_KEY_ID}/credentials/generate-ice-servers`, {
        method: 'POST', headers: { authorization: `Bearer ${e.TURN_KEY_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ ttl: 43200 }),
      });
      if (!r.ok) return base;
      const list = [(await r.json()).iceServers].flat();
      return list.map(x => ({ ...x, urls: [x.urls].flat().filter(u => !/:53(\?|$)/.test(u)) }));
    } catch { return base; }
  }
  // 更新代码后，旧房间缺的设置补上默认值；规则大改过的牌局退回选座位
  repair() {
    const g = this.g, k = g.kind; if (!k || k === 'sj') return;
    if (!LIST[k]) { this.g = newGame(); return; }
    const f = LIST[k].mod.newGame(k); g.set = { ...f.set, ...g.set };
    if (k === 'mj' && g.phase !== 'lobby' && !g.won) this.g = Object.assign(f, { n: g.n, seats: g.seats, set: g.set, score: g.seats.map(() => 0) });
  }
  // 换游戏：人留在座位上，人数不合适就换成最接近的
  switchGame(kind) {
    const old = this.g, d = LIST[kind];
    if (old.phase !== 'lobby') return '先结束这一盘，回到选座位再换游戏';
    if (!d) return '没有这个游戏';
    const people = old.seats.filter(s => s && !s.bot).length, g = d.mod.newGame(kind);
    if (!d.sizes.includes(g.n) || g.n < people) g.n = d.sizes.find(n => n >= people);
    if (!g.n) return `${d.name}最多${Math.max(...d.sizes)}个人，现在坐了${people}个，先让人站起来`;
    const seats = reseat(old.seats.map(s => (s && s.bot ? null : s)), g.n), n = g.n;
    if (d.mod === shengji) { g.seats = [null, null, null, null]; g.n = 4; if (n !== 4) shengji.resize(g, n); g.seats = seats; } else { g.seats = seats; g.score = seats.map(() => 0); }
    g.note = { n: old.note.n + 1, text: '换成 ' + d.name }; this.g = g; return null;
  }
  handle(ws, m) {
    const g = this.g, token = this.token(ws), me = this.seatOf(token), s = m.seat;
    const okSeat = Number.isInteger(s) && s >= 0 && s < g.n;
    const name = String(m.name || '').trim().slice(0, 8) || '牌友';
    if (m.t === 'sit') { // 大厅里坐空位；打牌途中可以接手掉线的人
      if (!okSeat) return '座位不对';
      const cur = g.seats[s];
      if (g.phase === 'lobby') {
        if (cur && !cur.bot) return '这个位子有人了';
        if (me >= 0) g.seats[me] = null;
      } else {
        if (me >= 0) return '你已经在座位上了';
        const on = this.ctx.getWebSockets().some(w => this.token(w) === cur.token);
        if (!cur.bot && on) return '这个位子有人';
      }
      g.seats[s] = { name, token }; return null;
    }
    if (me < 0) return '先坐下才能操作';
    if (m.t === 'bot') {
      if (g.phase !== 'lobby' || !okSeat) return '只能在开局前加电脑';
      const cur = g.seats[s];
      if (cur && !cur.bot) return '这个位子有人了';
      g.seats[s] = cur ? null : { name: '电脑' + (s + 1), bot: true }; return null;
    }
    if (m.t === 'stand') { if (g.phase !== 'lobby') return '打牌途中不能离座'; g.seats[me] = null; return null; }
    if (m.t === 'again') { // 结束这一盘，人不动，回到选座位
      if (g.phase === 'lobby') return null;
      if (modOf(g) === shengji) return act(g, me, m, rng);
      const f = modOf(g).newGame(g.kind); Object.assign(f, { n: g.n, seats: g.seats, set: g.set, note: g.note, score: g.seats.map(() => 0) }); this.g = f; return null;
    }
    if (m.t === 'set' && m.key === 'game') return this.switchGame(m.val);
    if (m.t === 'set' && (g.kind || 'sj') !== 'sj') {
      if (g.phase !== 'lobby') return '开局以后不能改';
      if (m.key === 'n') return resize(g, m.val);
      const o = Object.hasOwn(def(g).opts, m.key) && def(g).opts[m.key];
      if (o && o.vals.some(x => x[0] === m.val)) { g.set[m.key] = m.val; def(g).mod.onSet?.(g, m.key); }
      return null;
    }
    if (m.t === 'set') {
      if (m.key === 'speed' && [500, 1000, 1800].includes(m.val)) g.set.speed = m.val;
      else if (m.key === 'ntCross' && typeof m.val === 'boolean') g.set.ntCross = m.val;
      else if (g.phase !== 'lobby') return '开局以后不能改';
      else if (m.key === 'fry' && typeof m.val === 'boolean') g.set.fry = m.val;
      else if (m.key === 'n') return resize(g, m.val);
      else if (m.key === 'decks' && g.n > 4 && [2, 3].includes(m.val)) g.set.decks[g.n] = m.val;
      else if (m.key === 'friends' && g.n > 4 && [1, 2].includes(m.val)) g.set.friends[g.n] = m.val;
      return null;
    }
    return act(g, me, m, rng);
  }
  async alarm() {
    if (waitTime(this.g) === null) return;
    tick(this.g, rng);
    await this.save();
  }
  async webSocketClose(ws) { try { ws.close(); } catch {} this.push([ws]); }
  async webSocketError(ws) { this.push([ws]); }
}
