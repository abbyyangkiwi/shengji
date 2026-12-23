// 服务器：每个房间号对应一个 Durable Object，牌局存在它的存储里。
import { DurableObject } from 'cloudflare:workers';
import html from './index.html';
import { newGame, act, tick, view, waitTime } from './game.js';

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
    if (url.pathname !== '/') return new Response('没有这个页面', { status: 404 });
    return new Response(html, { headers: { 'content-type': 'text/html;charset=utf-8', 'cache-control': 'no-cache' } });
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => { this.g = (await ctx.storage.get('g')) || newGame(); });
  }
  async fetch(req) {
    const token = new URL(req.url).searchParams.get('k') || '';
    if (!/^[\w-]{16,64}$/.test(token)) return new Response('bad token', { status: 400 });
    if (this.ctx.getWebSockets().length > 20) return new Response('房间太挤了', { status: 429 });
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    pair[1].serializeAttachment({ token });
    this.push();
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  token(ws) { return ws.deserializeAttachment()?.token; }
  seatOf(token) { return this.g.seats.findIndex(s => s && !s.bot && s.token === token); }
  push(gone) {
    const live = this.ctx.getWebSockets().filter(w => w !== gone), on = new Set(live.map(w => this.token(w)));
    const online = this.g.seats.map(s => !!s && on.has(s.token));
    for (const w of live) try { w.send(JSON.stringify({ v: view(this.g, this.seatOf(this.token(w)), online) })); } catch {}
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
    const err = this.handle(ws, m);
    if (err) return ws.send(JSON.stringify({ err }));
    await this.save();
  }
  handle(ws, m) {
    const g = this.g, token = this.token(ws), me = this.seatOf(token), s = m.seat;
    const okSeat = Number.isInteger(s) && s >= 0 && s < 4;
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
      g.seats[s] = cur ? null : { name: '电脑' + '东南西北'[s], bot: true }; return null;
    }
    if (m.t === 'stand') { if (g.phase !== 'lobby') return '打牌途中不能离座'; g.seats[me] = null; return null; }
    if (m.t === 'set') {
      if (m.key === 'speed' && [500, 1000, 1800].includes(m.val)) g.set.speed = m.val;
      else if (m.key === 'ntCross' && typeof m.val === 'boolean') g.set.ntCross = m.val;
      return null;
    }
    return act(g, me, m, rng);
  }
  async alarm() {
    if (waitTime(this.g) === null) return;
    tick(this.g, rng);
    await this.save();
  }
  async webSocketClose(ws) { try { ws.close(); } catch {} this.push(ws); }
  async webSocketError(ws) { this.push(ws); }
}
