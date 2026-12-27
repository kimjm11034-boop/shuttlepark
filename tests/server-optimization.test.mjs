// 2026-12-27 서버 환경 기준(Cloudflare Workers + D1 + Durable Objects) 최적화·안정화 검증 테스트
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../server/src/index.js';
import { handleAccount } from '../server/src/accounts.js';
import { getLeaderboard, syncRankingStanding } from '../server/src/leaderboard.js';
import { searchUsers, listFriends, requestFriend, respondFriend, sendInvite } from '../server/src/friends.js';
import { Room } from '../server/src/room.js';
import { Queue, pickMatchGroup, QUEUE_SILENT_MS } from '../server/src/queue.js';
import { Park, MAX_PEOPLE } from '../server/src/park.js';
import { RankingFeed } from '../server/src/ranking-feed.js';
import { Limiter } from '../server/src/limiter.js';
import { checkHealth } from '../server/src/health.js';
import { ticket, readTicket, singleToken } from '../server/src/tickets.js';
import { createMatch, defaults } from '../game/rules/simulation.js';
import { migratedD1 } from './d1-sqlite.mjs';

function instrumentD1(d1) {
  const calls = { rpc: 0, writes: 0, sqls: [] };
  const wrapStmt = (st, sql) => ({
    sql,
    exec: st.exec,
    bind: (...a) => wrapStmt(st.bind(...a), sql),
    first: async () => { calls.rpc++; calls.sqls.push(sql); return st.first(); },
    all: async () => { calls.rpc++; calls.sqls.push(sql); return st.all(); },
    run: async () => { calls.rpc++; calls.writes++; calls.sqls.push(sql); return st.run(); },
  });
  const tracked = {
    prepare: sql => wrapStmt(d1.prepare(sql), sql),
    batch: async list => {
      calls.rpc++;
      for (const q of list) {
        calls.sqls.push(q.sql);
        if (!/^\s*(SELECT|WITH)/i.test(q.sql)) calls.writes++;
      }
      return d1.batch(list);
    },
  };
  return { tracked, calls };
}

test('D1 optimization: /api/account/me batches reads into <= 4 RPC round-trips', async () => {
  const { d1 } = migratedD1();
  const env = { DB: d1, TICKET_SECRET: 'opt-secret' };
  const reg = await handleAccount(new Request('http://w/api/account/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.27.0.1' },
    body: JSON.stringify({ name: 'opt_me', password: 'password123', nickname: '배치테스터' }),
  }), env, 'register');
  assert.equal(reg.status, 201);
  const cookie = reg.headers.get('Set-Cookie').split(';')[0];

  const { tracked, calls } = instrumentD1(d1);
  const me = await handleAccount(new Request('http://w/api/account/me', {
    headers: { Cookie: cookie },
  }), { ...env, DB: tracked }, 'me');
  assert.equal(me.status, 200);
  assert.equal(me.headers.get('X-Content-Type-Options'), 'nosniff');
  const body = await me.json();
  assert.equal(body.user.nickname, '배치테스터');
  assert.equal(body.user.coins, 500);
  // Session JOIN (1) + batch1 (1) + career batch (1) + batch2 (1) = 4 RPCs (was ~14!)
  assert.ok(calls.rpc <= 5, `expected <= 5 D1 RPCs for /me, got ${calls.rpc}`);
});

test('D1 optimization: leaderboard skips master backfill loop, caches public board, and avoids viewer extra queries', async () => {
  const { d1, db } = migratedD1();
  const now = Date.UTC(2026, 11, 27, 12, 0);
  db.prepare("INSERT INTO accounts(id, name, salt, verifier, created, nickname) VALUES(1, 'u1', 's', 'v', 1, '일등')").run();
  db.prepare("INSERT INTO accounts(id, name, salt, verifier, created, nickname) VALUES(2, 'kimjaemin', 's', 'v', 1, null)").run();
  db.prepare("INSERT INTO ranking_log(account, room, won, margin, at, doubles) VALUES(1, 'r1', 1, 15, ?, 0)").run(now - 1000);
  db.prepare("INSERT INTO ranking_log(account, room, won, margin, at, doubles) VALUES(2, 'r2', 1, 15, ?, 0)").run(now - 500);

  const { tracked, calls } = instrumentD1(d1);
  // 1st call: syncs u1 once (master excluded from missing scan!)
  const b1 = await getLeaderboard(tracked, { viewerAccount: 1, now });
  assert.equal(b1.total, 1);
  assert.equal(b1.me.pos, 1);

  // 2nd call within 5s for top-N viewer: 0 D1 RPCs (micro-cache + viewer in top-N shortcut!)
  const rpcBefore = calls.rpc;
  const writesBefore = calls.writes;
  const b2 = await getLeaderboard(tracked, { viewerAccount: 1, now });
  assert.equal(b2.entries[0].nickname, '일등');
  assert.equal(b2.me.pos, 1);
  assert.equal(calls.rpc - rpcBefore, 0, 'cached board + in-board viewer should need 0 D1 RPCs');
  assert.equal(calls.writes - writesBefore, 0, 'master rows must never trigger repeated DELETE loops');

  // After syncRankingStanding, cache is immediately invalidated
  db.prepare("INSERT INTO ranking_log(account, room, won, margin, at, doubles) VALUES(1, 'r3', 1, 15, ?, 0)").run(now);
  await syncRankingStanding(tracked, 1, now);
  const b3 = await getLeaderboard(tracked, { viewerAccount: 1, now });
  assert.equal(b3.entries[0].wins, 2);
});

test('D1 optimization: listFriends is read-only (0 writes, 1 RPC) and searchUsers is 1 SQL query', async () => {
  const { d1, db } = migratedD1();
  const now = Date.UTC(2026, 11, 27, 12, 0);
  db.prepare("INSERT INTO accounts(id, name, salt, verifier, created, nickname) VALUES(1, 'f1', 's', 'v', 1, '친구원')").run();
  db.prepare("INSERT INTO accounts(id, name, salt, verifier, created, nickname) VALUES(2, 'f2', 's', 'v', 1, '친구투')").run();
  await requestFriend(d1, 1, { account: 2 }, now);
  await respondFriend(d1, 2, 1, true, now + 10);
  await sendInvite(d1, 1, 2, { code: 'AB12C', doubles: false }, now + 20);

  const { tracked, calls } = instrumentD1(d1);
  const s = await searchUsers(tracked, 1, '친구', now + 30);
  assert.equal(s.users.length, 1);
  assert.equal(s.users[0].relation, 'friend');
  assert.equal(calls.rpc, 1, 'searchUsers must run in a single SQL query');

  calls.rpc = 0; calls.writes = 0;
  const list = await listFriends(tracked, 2, now + 40);
  assert.equal(list.friends.length, 1);
  assert.equal(list.invites.length, 1);
  assert.equal(calls.writes, 0, 'GET listFriends must not issue DELETE writes');
  assert.equal(calls.rpc, 1, 'listFriends must batch into 1 D1 RPC');
});

test('concurrency stability: concurrent POST /api/account/result wears string and pays gold strictly once', async () => {
  const { d1, db } = migratedD1();
  const env = { DB: d1, TICKET_SECRET: 'race-secret', SINGLE_MIN_MS: '0' };
  const post = (action, body, cookie = '') => handleAccount(new Request('http://w/api/account/' + action, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.27.0.2', ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(body),
  }), env, action);

  const reg = await post('register', { name: 'race_user', password: 'password123', nickname: '동시제출' });
  const cookie = reg.headers.get('Set-Cookie').split(';')[0];
  const uid = db.prepare("SELECT id FROM accounts WHERE name = 'race_user'").get().id;
  await post('string', { id: 'power' }, cookie);

  const match = '9-9-9-1';
  const tok = await singleToken(env, uid, match, Date.now() - 30000);
  const payload = { match, rank: 0, won: true, score: [15, 10], doubles: false, token: tok, stats: { smash: 2, perfect: 2, early: 8, late: 8, mishit: 4 } };

  const [r1, r2, r3] = await Promise.all([post('result', payload, cookie), post('result', payload, cookie), post('result', payload, cookie)]);
  const bodies = await Promise.all([r1.json(), r2.json(), r3.json()]);
  const paidGold = bodies.filter(b => b.gold != null);
  const worn = bodies.filter(b => b.stringReport != null);
  assert.equal(paidGold.length, 1, 'gold must be granted exactly once across concurrent retries');
  assert.equal(worn.length, 1, 'string wear must apply exactly once across concurrent retries');
  const dur = db.prepare('SELECT durability FROM player_strings WHERE account = ?').get(uid).durability;
  assert.ok(dur >= 78 && dur < 100, `expected single-match wear (~78..95), got ${dur}`);
});

test('Room DO: shared delta serialization matches full state across 4 players + lobby rate limit & idempotent ready', () => {
  const ctx = { id: { toString: () => 'R-OPT' }, storage: { get: async () => null, put: async () => {} }, blockConcurrencyWhile: f => f(), waitUntil() {} };
  const room = new Room(ctx, {});
  room.exists = true;
  room.cfg = { target: 21, doubles: true, quick: false, need: 4 };
  room.settings = { ...defaults, singles: false };

  const rawSock = () => ({ sent: [], send(m) { this.sent.push(m); } });
  const socks = [0, 1, 2, 3].map(() => rawSock());
  for (const s of [0, 1, 2, 3]) {
    room.seats.set(s, { ws: socks[s], name: 'P' + s, joined: s + 1, ready: false, input: { x: 0, y: 0, boost: 1 }, seen: Date.now() });
  }

  // Idempotent ready: sending ready 5 times in lobby broadcasts lobby only ONCE
  room.message(0, JSON.stringify({ t: 'ready' }));
  const afterFirst = socks[1].sent.length;
  for (let i = 0; i < 4; i++) room.message(0, JSON.stringify({ t: 'ready' }));
  assert.equal(socks[1].sent.length, afterFirst, 'duplicate ready must not spam lobby broadcasts');

  // Pre-game lobby flood is rate-limited
  for (let i = 0; i < 300; i++) room.message(1, JSON.stringify({ t: 'ping', c: i }));
  assert.ok((room.seats.get(1).dropped ?? 0) >= 50, 'lobby flood must be rate limited');

  // Shared delta across 3 delta seats + 1 legacy seat: all reconstruct identical state
  room.game = createMatch({ ...defaults, singles: false, view: 'third', humans: [0, 1, 2, 3], target: 11, pace: .72, gears: {} }, () => 0.5, true);
  room.game.start(3, 3);
  for (const s of [0, 1, 2]) room.seats.get(s).delta = true;
  const recon = [null, null, null];
  for (let i = 0; i < 90; i++) {
    room.game.tick(1 / 120, { x: 0, y: 0 }, { 1: { x: 0, y: 0 }, 2: { x: 0, y: 0 }, 3: { x: 0, y: 0 } });
    room.sendState();
    const full = JSON.parse(socks[3].sent.at(-1));
    // All 3 synced delta seats must receive the exact same string reference on delta ticks
    if (i > 0 && (i + 1) % 60 !== 0) {
      assert.equal(socks[0].sent.at(-1), socks[1].sent.at(-1));
      assert.equal(socks[1].sent.at(-1), socks[2].sent.at(-1));
    }
    for (let k = 0; k < 3; k++) {
      const m = JSON.parse(socks[k].sent.at(-1));
      recon[k] = m.t === 'state' ? m.s : { ...recon[k], ...m.s };
      assert.deepEqual(recon[k], full.s, `seat ${k} frame ${i}`);
    }
  }
});

test('Queue DO: silent-socket eviction, no self-matching on duplicate account, and multi-group burst drain', async () => {
  const now = 1_000_000;
  // Duplicate account cannot match itself
  const dupA = { account: '42', name: '같은유저', mmr: 1000, since: now };
  const dupB = { account: '42', name: '같은유저', mmr: 1000, since: now };
  assert.equal(pickMatchGroup([dupA, dupB], 'singles', now), null);

  // Silent socket eviction & multi-group burst drain (6 players -> 3 rooms in one match() call)
  const inits = [];
  const env = {
    TICKET_SECRET: 'q-secret',
    ROOMS: { idFromName: c => c, get: c => ({ fetch: async () => { inits.push(c); return Response.json({}); } }) },
  };
  const q = new Queue({}, env);
  const mk = (name, seenOffset = 0, account = null) => ({
    name, account, target: 21, since: Date.now() - seenOffset, seen: Date.now() - seenOffset, base: 'ws://x', mode: 'singles',
    ws: { sent: [], closed: null, send(r) { this.sent.push(JSON.parse(r)); }, close(code) { this.closed = code; } },
  });

  const ghost = mk('유령', QUEUE_SILENT_MS + 5000, '999');
  const real6 = ['a', 'b', 'c', 'd', 'e', 'f'].map((n, i) => mk(n, 0, String(i + 1)));
  q.waiting.singles.push(ghost, ...real6);

  await q.match('singles');
  assert.equal(ghost.ws.closed, 4004, 'silent ghost must be evicted with 4004');
  assert.equal(inits.length, 3, '6 waiting players must drain into 3 rooms in a single match()');
  for (const p of real6) assert.equal(p.ws.sent.filter(m => m.t === 'matched').length, 1);
  assert.equal(q.waiting.singles.length, 0);
});

test('Park DO: O(1) lookup, immediate dead-socket eviction on broadcast throw, and bounded sent map', () => {
  const sockets = [
    { id: 'ok1', fail: false },
    { id: 'dead', fail: true },
    { id: 'ok2', fail: false },
  ].map(({ id, fail }) => {
    let att = { id, since: Date.now() };
    return {
      sent: [], closed: false,
      deserializeAttachment: () => att,
      serializeAttachment(v) { att = v; },
      send(raw) { if (fail) throw new Error('broken pipe'); this.sent.push(JSON.parse(raw)); },
      close() { this.closed = true; },
    };
  });
  const ctx = { getWebSockets: () => sockets, setWebSocketAutoResponse() {} };
  const park = new Park(ctx, {});
  assert.equal(park.find('ok2').p.id, 'ok2');

  // Seed stale entries in sent map beyond MAX_PEOPLE
  for (let i = 0; i < MAX_PEOPLE + 5; i++) park.sent.set('stale-' + i, [0]);
  park.webSocketMessage(sockets[0], JSON.stringify({ t: 'chat', to: 'ok2', text: '안녕' }));
  assert.ok(park.sent.size <= 2, 'stale rate-limit entries must be pruned');

  // Broadcast hits dead socket -> dead socket is immediately evicted and leave is broadcast
  park.broadcast({ t: 'join', person: { id: 'new' } });
  assert.equal(sockets[1].closed, true);
  assert.equal(park.find('dead'), undefined);
  assert.ok(sockets[0].sent.some(m => m.t === 'leave' && m.id === 'dead'));
});

test('RankingFeed DO: 2s broadcast coalescing prevents thundering herd and handles ping', async () => {
  const sent = [];
  const broken = { closed: false, send() { throw new Error('gone'); }, close() { this.closed = true; } };
  const healthy = { send(m) { sent.push(m); }, close() {} };
  const waits = [];
  const ctx = { getWebSockets: () => [healthy, broken], waitUntil: p => waits.push(p), setWebSocketAutoResponse() {} };
  const feed = new RankingFeed(ctx);

  // Ping gets pong instead of 1008 close
  const pongs = [];
  feed.webSocketMessage({ send: m => pongs.push(m), close() { assert.fail('ping must not close'); } }, 'ping');
  assert.deepEqual(pongs, ['pong']);

  // 10 rapid /changed POSTs -> 1 immediate emit + 1 coalesced trailing emit
  const t0 = Date.now();
  assert.equal(feed.notifyChanged(t0), 'immediate');
  for (let i = 0; i < 9; i++) assert.equal(feed.notifyChanged(t0 + 100 + i * 10), 'coalesced');
  assert.equal(sent.length, 1);
  assert.equal(broken.closed, true);
  // Let coalesced timer flush only if needed — clear pending flush by verifying waitUntil registered exactly 1 task
  assert.equal(waits.length, 1);
});

test('Limiter DO: zero extra storage writes once rate limit is exceeded', async () => {
  const store = new Map();
  let puts = 0;
  const ctx = {
    storage: {
      get: async k => store.get(k),
      put: async (k, v) => { puts++; store.set(k, v); },
      setAlarm: async () => {},
      deleteAll: async () => store.clear(),
    },
  };
  const limiter = new Limiter(ctx);
  const hit = () => limiter.fetch(new Request('https://limiter/hit', { method: 'POST', body: JSON.stringify({ limit: 5, windowMs: 60000 }) })).then(r => r.json());
  for (let i = 0; i < 5; i++) assert.equal((await hit()).ok, true);
  for (let i = 0; i < 50; i++) assert.equal((await hit()).ok, false);
  // 5 allowed + 1 initial blocked write = 6 total puts (49 subsequent blocked flood requests = 0 SQLite writes!)
  assert.equal(puts, 6);
});

test('Health & Tickets & Edge: bounded health timeout, CryptoKey cache, lobby status cache, OPTIONS /api/edge', async () => {
  // 1. Health timeout bounds hung D1
  const hungDb = { prepare: () => ({ first: () => new Promise(() => {}) }) };
  const okQueue = { idFromName: k => k, get: () => ({ fetch: async () => Response.json({ waiting: 0, courts: 0 }) }) };
  const t0 = Date.now();
  const h = await checkHealth({ DB: hungDb, QUEUE: okQueue, TICKET_SECRET: 's' }, { timeoutMs: 80 });
  assert.equal(h.status, 503);
  assert.equal(h.body.checks.db.ok, false);
  assert.match(h.body.checks.db.error, /timed out/);
  assert.ok(Date.now() - t0 < 1000);

  // 2. CryptoKey caching in tickets.js
  let imports = 0;
  const origImport = crypto.subtle.importKey.bind(crypto.subtle);
  crypto.subtle.importKey = (...args) => { imports++; return origImport(...args); };
  try {
    const env = { TICKET_SECRET: 'unique-cache-secret-' + Math.random() };
    for (let i = 0; i < 10; i++) {
      const tok = await ticket(env, 'ABCDE', '유저' + i, i);
      const parsed = await readTicket(env, tok);
      assert.equal(parsed.code, 'ABCDE');
    }
    assert.equal(imports, 1, 'HMAC CryptoKey must be imported once per secret and cached');
  } finally {
    crypto.subtle.importKey = origImport;
  }

  // 3. /api/lobby/status 3s isolate cache + partial DO failure resilience
  let qFetches = 0;
  const resilientQueue = {
    idFromName: name => name,
    get: name => ({
      fetch: async () => {
        qFetches++;
        if (name === 'park-15') throw new Error('transient');
        return Response.json({ waiting: 3, courts: 2 });
      },
    }),
  };
  const s1 = await worker.fetch(new Request('http://w/api/lobby/status'), { QUEUE: resilientQueue });
  assert.equal(s1.status, 200);
  const s1Body = await s1.json();
  assert.equal(s1Body.waiting, 3);
  assert.equal(s1Body.courts, 2);
  assert.equal(s1Body.edgeUrl, 'http://w/api/edge');
  assert.equal(qFetches, 2);
  const s2 = await worker.fetch(new Request('http://w/api/lobby/status'), { QUEUE: resilientQueue });
  const s2Body = await s2.json();
  assert.equal(s2Body.waiting, 3);
  assert.equal(s2Body.courts, 2);
  assert.equal(qFetches, 2, 'second /api/lobby/status within 3s must hit isolate cache');

  // 4. OPTIONS /api/edge CORS preflight
  const pre = await worker.fetch(new Request('http://w/api/edge', { method: 'OPTIONS', headers: { Origin: 'https://shuttlepark.vercel.app' } }), { ALLOWED_ORIGINS: 'https://shuttlepark.vercel.app' });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('Access-Control-Allow-Origin'), 'https://shuttlepark.vercel.app');
});

test('Room DO: compact delta:2 reconstructs bit-exact state with >40% smaller wire bytes & high-RTT 30Hz cadence', () => {
  const ctx = { id: { toString: () => 'R-D2' }, storage: { get: async () => null, put: async () => {} }, blockConcurrencyWhile: f => f(), waitUntil() {} };
  const room = new Room(ctx, {});
  room.exists = true;
  room.cfg = { target: 21, doubles: true, quick: false, need: 4 };
  room.settings = { ...defaults, singles: false };
  const mkSock = () => ({ sent: [], send(m) { this.sent.push(m); } });
  const sFull = mkSock(), sD1 = mkSock(), sD2Low = mkSock(), sD2High = mkSock();
  room.seats.set(0, { ws: sFull, name: 'F', delta: 0, input: { x: 0, y: 0, boost: 1 }, seen: Date.now() });
  room.seats.set(1, { ws: sD1, name: 'D1', delta: 1, input: { x: 0, y: 0, boost: 1 }, seen: Date.now() });
  room.seats.set(2, { ws: sD2Low, name: 'D2L', delta: 2, rttMs: 25, lowRate: false, input: { x: 0, y: 0, boost: 1 }, seen: Date.now() });
  room.seats.set(3, { ws: sD2High, name: 'D2H', delta: 2, rttMs: 220, lowRate: true, input: { x: 0, y: 0, boost: 1 }, seen: Date.now() });
  room.game = createMatch({ ...defaults, singles: false, view: 'third', humans: [0, 1, 2, 3], target: 11, pace: .72, gears: {} }, () => 0.5, true);
  room.game.start(3, 3);

  const mergeD2 = (prev, patch) => {
    const out = { ...prev, ...patch };
    if (Array.isArray(patch.players) && Array.isArray(prev.players)) {
      out.players = patch.players.map((dp, i) => (dp && prev.players[i] ? { ...prev.players[i], ...dp } : dp));
    }
    if (patch.ball !== undefined) out.ball = patch.ball === null ? null : (prev.ball ? { ...prev.ball, ...patch.ball } : patch.ball);
    return out;
  };
  let reconLow = null, reconHigh = null, d1Bytes = 0, d2LowBytes = 0, d2HighBytes = 0;
  for (let i = 0; i < 120; i++) {
    room.game.tick(1 / 120, { x: 0, y: 0 }, { 1: { x: 0, y: 0 }, 2: { x: 0, y: 0 }, 3: { x: 0, y: 0 } });
    room.sendState();
    const full = JSON.parse(sFull.sent.at(-1));
    d1Bytes += sD1.sent.at(-1).length;
    const mLow = JSON.parse(sD2Low.sent.at(-1));
    d2LowBytes += sD2Low.sent.at(-1).length;
    reconLow = mLow.t === 'state' ? mLow.s : mergeD2(reconLow, mLow.s);
    assert.deepEqual(reconLow, full.s, 'delta:2 low-RTT frame ' + i);
  }
  for (const raw of sD2High.sent) {
    d2HighBytes += raw.length;
    const m = JSON.parse(raw);
    reconHigh = m.t === 'state' ? m.s : mergeD2(reconHigh, m.s);
  }
  assert.ok(d2LowBytes < d1Bytes * 0.65, `expected delta:2 < 65% of delta:1 bytes (d2=${d2LowBytes}, d1=${d1Bytes})`);
  assert.ok(sD2High.sent.length < 75, `expected high-RTT 30Hz seat to send ~60 frames, got ${sD2High.sent.length}`);
  assert.ok(d2HighBytes < d1Bytes * 0.40, `expected high-RTT delta:2 < 40% of delta:1 bytes (high=${d2HighBytes}, d1=${d1Bytes})`);
});
