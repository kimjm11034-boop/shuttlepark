// The socket only signals that the public standings changed. Each viewer reads
// the board (including their own position) through the usual first-party API.
// 12-27 (stability): hibernate-safe ping auto-response, 2s broadcast coalescing to prevent D1 thundering herds when
// many tournament matches end together, broken-socket cleanup, and MAX_VIEWERS bound.
export const COALESCE_MS = 2000;
export const MAX_VIEWERS = 2000;

export function rankingFeed(env) {
  return env.RANKING_FEED.get(env.RANKING_FEED.idFromName('tournament'), {locationHint: 'apac'});
}

export async function notifyRankingChange(env) {
  if (!env.RANKING_FEED) return;
  try {
    await rankingFeed(env).fetch('https://ranking/changed', {method: 'POST'});
  } catch (error) {
    console.error('ranking notification:', error.message);
  }
}

export class RankingFeed {
  constructor(ctx) {
    this.ctx = ctx;
    this.lastSent = 0;
    this.pendingFlush = null;
    try { ctx.setWebSocketAutoResponse?.(new WebSocketRequestResponsePair('ping', 'pong')); } catch {}
  }

  emit() {
    this.lastSent = Date.now();
    for (const socket of this.ctx.getWebSockets()) {
      try { socket.send('changed'); }
      catch { try { socket.close(1011, 'dead'); } catch {} }
    }
  }

  notifyChanged(now = Date.now()) {
    const gap = now - this.lastSent;
    if (gap >= COALESCE_MS) {
      this.emit();
      return 'immediate';
    }
    if (!this.pendingFlush) {
      const delay = Math.max(20, COALESCE_MS - gap);
      const task = new Promise(resolve => setTimeout(() => {
        this.pendingFlush = null;
        this.emit();
        resolve();
      }, delay));
      this.pendingFlush = task;
      this.ctx.waitUntil?.(task);
    }
    return 'coalesced';
  }

  async fetch(request) {
    if (request.method === 'POST' && new URL(request.url).pathname === '/changed') {
      this.notifyChanged();
      return new Response(null, {status: 204});
    }
    if (request.method !== 'GET' || request.headers.get('Upgrade') !== 'websocket') {
      return new Response(null, {status: 426});
    }
    const current = this.ctx.getWebSockets();
    if (current.length >= MAX_VIEWERS) {
      try { current[0].close(4001, 'capacity'); } catch {}
    }
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    return new Response(null, {status: 101, webSocket: client});
  }

  webSocketMessage(socket, msg) {
    if (msg === 'ping' || msg === '"ping"') { try { socket.send('pong'); } catch {} return; }
    socket.close(1008, 'read only');
  }
  webSocketClose(socket) { try { socket.close(); } catch {} }
  webSocketError(socket) { try { socket.close(); } catch {} }
}
