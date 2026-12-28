// Quick match (12-02, 12-13 MMR matchmaking): one Durable Object holds the waiting players for singles and doubles.
// Players wait on a WebSocket; as soon as a skill-compatible match can be made the queue opens a room and sends each
// player a signed ticket for it.
// - Singles: pairs two players within an expanding MMR window (base 120 MMR, +40 every 3 s, unlimited after 30 s).
// - Doubles: groups four players within an expanding MMR spread and assigns balanced 2v2 teams (highest+lowest vs middle+middle).
//   After DOUBLES_WAIT_MS (20 s), 2-3 players start and AI fills the empty seats.
import {ticket, newCode} from './tickets.js';
import {DEFAULT_MMR} from '../../game/rules/ladder.js';
import {placeRoom} from './placement.js';

const NEED = {singles: 2, doubles: 4}, DOUBLES_WAIT_MS = 20000;
const BASE_MMR_TOL = 120, MMR_EXPAND_STEP = 40, MMR_EXPAND_MS = 3000, MMR_UNLIMITED_MS = 30000;
export const COURT_TTL_MS = 300000;
// Arena gym (user 12-29): 8 courts. Every started online match gets one that no other live match is using (random
// among the free ones); when all 8 are taken it gets a random one. The reply also lists the courts the others use,
// so the hall can show "경기중" on those and "준비중" on the empty ones.
export const ARENA_COURTS = 8;
// Kept in Durable Object storage, not memory: an idle queue object is evicted within seconds (between two
// heartbeats), which emptied an in-memory map. A match that stops reporting frees its court after ARENA_TTL_MS.
export const ARENA_TTL_MS = 60000;
// Clients ping the queue every 20 s (game/online/online.js); evict ghosts silent for > 65 s so they never trap real players.
export const QUEUE_SILENT_MS = 65000;

export function mmrTolerance(waitMs) {
  const w = Math.max(0, Number(waitMs) || 0);
  if (w >= MMR_UNLIMITED_MS) return Infinity;
  return BASE_MMR_TOL + Math.floor(w / MMR_EXPAND_MS) * MMR_EXPAND_STEP;
}

const playerMmr = p => (Number.isFinite(Number(p?.mmr)) ? Number(p.mmr) : DEFAULT_MMR);
const playerKey = p => (p?.account ? 'a:' + p.account : 'n:' + (p?.name || ''));
const sameAccount = (a, b) => !!(a?.account && b?.account && String(a.account) === String(b.account));
const hasDuplicateAccount = group => {
  const seen = new Set();
  for (const p of group) {
    if (!p?.account) continue;
    const k = String(p.account);
    if (seen.has(k)) return true;
    seen.add(k);
  }
  return false;
};

// Pair 4 players sorted by MMR [p0 <= p1 <= p2 <= p3] into Team A (p0+p3, seats 0,1) vs Team B (p1+p2, seats 2,3).
export function buildSeatPlan(group, doubles) {
  if (!doubles || group.length < 4) return null;
  const sorted = [...group].sort((a, b) => playerMmr(a) - playerMmr(b));
  // Team A = seats 0 & 1 (lowest + highest), Team B = seats 2 & 3 (two middle players).
  return [
    {key: playerKey(sorted[0]), seat: 0},
    {key: playerKey(sorted[3]), seat: 1},
    {key: playerKey(sorted[1]), seat: 2},
    {key: playerKey(sorted[2]), seat: 3},
  ];
}

// Pure MMR group picker (unit-tested in tests/ranking-mmr.test.mjs).
export function pickMatchGroup(list, mode, now = Date.now()) {
  const pool = list.filter(p => !p.gone);
  if (mode === 'singles') {
    if (pool.length < NEED.singles) return null;
    let bestPair = null, bestScore = Infinity;
    for (let i = 0; i < pool.length; i++) {
      const a = pool[i], tolA = mmrTolerance(now - (a.since ?? now));
      for (let j = i + 1; j < pool.length; j++) {
        const b = pool[j], tolB = mmrTolerance(now - (b.since ?? now));
        if (sameAccount(a, b)) continue;
        const gap = Math.abs(playerMmr(a) - playerMmr(b));
        if (gap > Math.max(tolA, tolB)) continue;
        // Favor smallest MMR gap, gently prioritizing players who waited longer.
        const waitSec = Math.max(0, (now - Math.min(a.since ?? now, b.since ?? now)) / 1000);
        const score = gap - waitSec * 3;
        if (score < bestScore) { bestScore = score; bestPair = [a, b]; }
      }
    }
    return bestPair;
  }

  // Doubles: 4-player MMR-clustered group when >= 4 waiting
  if (pool.length >= NEED.doubles) {
    const sorted = [...pool].sort((a, b) => playerMmr(a) - playerMmr(b));
    let bestGroup = null, bestScore = Infinity;
    for (let i = 0; i <= sorted.length - 4; i++) {
      const win = sorted.slice(i, i + 4);
      if (hasDuplicateAccount(win)) continue;
      const spread = playerMmr(win[3]) - playerMmr(win[0]);
      const oldestWait = Math.max(...win.map(p => Math.max(0, now - (p.since ?? now))));
      // Doubles allows a slightly wider 4-player total spread (1.4x pairwise tolerance)
      const tol = mmrTolerance(oldestWait);
      const allowed = tol === Infinity ? Infinity : tol * 1.4;
      if (spread > allowed) continue;
      // Team balance score: |(p0 + p3) - (p1 + p2)| + spread penalty - wait priority
      const imbalance = Math.abs((playerMmr(win[0]) + playerMmr(win[3])) - (playerMmr(win[1]) + playerMmr(win[2])));
      const score = spread + imbalance * 0.5 - (oldestWait / 1000) * 4;
      if (score < bestScore) { bestScore = score; bestGroup = win; }
    }
    return bestGroup;
  }

  // Doubles partial fallback (2 or 3 players) after DOUBLES_WAIT_MS
  if (pool.length >= 2 && now - (pool[0].since ?? now) > DOUBLES_WAIT_MS) {
    const unique = [];
    const seen = new Set();
    for (const p of pool) {
      if (p.account) {
        const k = String(p.account);
        if (seen.has(k)) continue;
        seen.add(k);
      }
      unique.push(p);
    }
    if (unique.length >= 2) return unique;
  }
  return null;
}

// a match's board line as reported by its room: team names (1-2 each, 16 chars), score, serving team, points to win
function arenaInfo(x) {
  if (!x || typeof x !== 'object') return null;
  const names = Array.isArray(x.n) && x.n.length === 2 ? x.n.map(t => (Array.isArray(t) ? t : []).slice(0, 2).map(n => String(n ?? '').slice(0, 16))) : null;
  const score = Array.isArray(x.s) && x.s.length === 2 && x.s.every(n => Number.isInteger(n) && n >= 0 && n < 100) ? x.s : null;
  if (!names || !score) return null;
  return {n: names, s: score, v: x.v === 1 ? 1 : 0, t: Number.isInteger(x.t) && x.t > 0 && x.t < 100 ? x.t : 21};
}

export class Queue {
  constructor(ctx, env) { this.ctx = ctx; this.env = env; this.waiting = {singles: [], doubles: []}; this.timer = null; this.courts = new Map(); this.arena = null; this.busy = {}; }
  pruneCourts(now = Date.now()) { for (const [room, last] of this.courts) if (now - last > COURT_TTL_MS) this.courts.delete(room);}
  // court: the court this room already holds (sent back on every report, so a lost entry is restored, not moved);
  // info: its names / score / serving team, kept in memory only and handed to the other matches for their LED board.
  async arenaReport(room, active, now = Date.now(), rnd = Math.random, court = null, info = null) {
    if (!this.arena) { const saved = await this.ctx?.storage?.get?.('arena'); this.arena = new Map(Array.isArray(saved) ? saved.map(([r, c, last]) => [r, {court: c, last}]) : []); }
    const arena = this.arena, live = this.arenaLive ??= new Map(), size = arena.size;
    for (const [r, v] of arena) if (now - v.last > ARENA_TTL_MS) { arena.delete(r); live.delete(r); }
    let v = null, changed = arena.size !== size;
    if (active) {
      v = arena.get(room);
      if (!v) {
        const used = new Set([...arena.values()].map(e => e.court)), free = [...Array(ARENA_COURTS).keys()].filter(c => !used.has(c));
        v = {court: Number.isInteger(court) && court >= 0 && court < ARENA_COURTS ? court : free.length ? free[Math.floor(rnd() * free.length)] : Math.floor(rnd() * ARENA_COURTS)};
        arena.set(room, v); changed = true;
      }
      v.last = now;
      if (info) live.set(room, info);
    } else { changed = arena.delete(room) || changed; live.delete(room); }
    // storage only when the set of courts changes (or every 20 s to keep the timestamps) - scores change every rally
    if (changed || now - (this.arenaSaved ?? 0) > 20000) { this.arenaSaved = now; await this.ctx?.storage?.put?.('arena', [...arena].map(([r, e]) => [r, e.court, e.last])); }
    if (!v) return null;
    const others = [...arena].filter(([r, e]) => r !== room && e.court !== v.court);
    return {court: v.court, busy: [...new Set(others.map(([, e]) => e.court))].sort((a, b) => a - b),
      live: others.filter(([r]) => live.has(r)).map(([r, e]) => ({c: e.court, ...live.get(r)}))};
  }
  pruneSilent(mode, now = Date.now()) {
    const list = this.waiting[mode];
    if (!list.length) return false;
    let removed = false;
    const kept = [];
    for (const p of list) {
      const last = p.seen ?? p.since ?? now;
      if (p.gone || now - last > QUEUE_SILENT_MS) {
        p.gone = true; removed = true;
        try { p.ws?.close?.(4004, 'silent'); } catch {}
      } else kept.push(p);
    }
    if (removed) { this.waiting[mode] = kept; this.status(mode); }
    return removed;
  }
  stopTimerIfEmpty() {
    if (this.timer && !this.waiting.singles.length && !this.waiting.doubles.length) {
      clearInterval(this.timer); this.timer = null;
    }
  }
  async fetch(request) {
    const url = new URL(request.url);
    if (url.hostname === 'lobby') {
      if (url.pathname === '/courts' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const room = typeof body?.room === 'string' && body.room.length <= 128 ? body.room : '';
        if (room) { if (body.active) this.courts.set(room, Date.now()); else this.courts.delete(room); }
        this.pruneCourts();
        const arena = room ? await this.arenaReport(room, !!body.active, Date.now(), Math.random, body.court, arenaInfo(body.live)) : null;
        return arena ? Response.json(arena) : new Response(null, {status: 204});
      }
      if (url.pathname === '/status') {
        const now = Date.now();
        this.pruneCourts(now);
        this.pruneSilent('singles', now); this.pruneSilent('doubles', now);
        return Response.json({waiting: this.waiting.singles.length + this.waiting.doubles.length, courts: this.courts.size});
      }
    }
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', {status: 426});
    const mode = url.searchParams.get('mode') === 'doubles' ? 'doubles' : 'singles';
    const pair = new WebSocketPair(), [client, ws] = Object.values(pair);
    ws.accept();
    const mmrHeader = Number(request.headers.get('X-Player-Mmr'));
    const now = Date.now();
    const account = request.headers.get('X-Account') || null;
    // 12-27 (stability): if the same signed-in account re-queues (dual-tab / double-tap), replace the old socket
    // instead of letting the player match against themselves.
    if (account) {
      for (const m of ['singles', 'doubles']) {
        const prev = this.waiting[m].filter(p => p.account && String(p.account) === String(account));
        if (prev.length) {
          this.waiting[m] = this.waiting[m].filter(p => !prev.includes(p));
          for (const old of prev) { old.gone = true; try { old.ws.close(4003, 'replaced'); } catch {} }
          this.status(m);
        }
      }
    }
    const player = {
      ws, mode,
      target: url.searchParams.get('target') === '15' ? 15 : 21,
      name: decodeURIComponent(request.headers.get('X-Player-Name') || '게스트'),
      account,
      mmr: Number.isFinite(mmrHeader) && mmrHeader > 0 ? mmrHeader : DEFAULT_MMR,
      rank: Number(request.headers.get('X-Player-Rank')) || 0,
      since: now, seen: now,
      base: request.headers.get('X-WS-Base'),
      direct: request.headers.get('X-WS-Direct') || null,   // 12-16: the Worker's own address when the relay is on
      edge: request.headers.get('X-Edge') || null,   // 12-15: Cloudflare edge of this player's connection (placement.js)
    };
    this.waiting[mode].push(player);
    const drop = () => {
      if (player.gone) return;
      player.gone = true;
      this.waiting[mode] = this.waiting[mode].filter(p => p !== player);
      this.status(mode);
      this.stopTimerIfEmpty();
    };
    ws.addEventListener('close', drop); ws.addEventListener('error', drop);
    ws.addEventListener('message', e => {
      player.seen = Date.now();
      if (e.data === '"ping"' || e.data === 'ping') try { ws.send('"pong"'); } catch { drop(); }
    });
    this.status(mode);
    await this.match(mode);
    if (!this.timer && (this.waiting.singles.length || this.waiting.doubles.length)) {
      this.timer = setInterval(() => {
        const t = Date.now();
        for (const m of ['singles', 'doubles']) {
          this.pruneSilent(m, t);
          this.match(m).catch(e => console.error(JSON.stringify({at: 'queue.tick', mode: m, error: e?.message || String(e)})));
        }
        this.stopTimerIfEmpty();
      }, 2000);
    }
    return new Response(null, {status: 101, webSocket: client});
  }
  status(mode) {
    const list = this.waiting[mode];
    if (!list.length) return;
    let dead = null;
    for (const p of list) {
      try { p.ws.send(JSON.stringify({t: 'queue', mode, waiting: list.length, need: NEED[mode], mmr: p.mmr})); }
      catch { p.gone = true; (dead ??= []).push(p); }
    }
    if (dead) {
      this.waiting[mode] = list.filter(p => !p.gone);
      if (this.waiting[mode].length) this.status(mode);
    }
  }
  async match(mode) {
    if (this.busy[mode]) return;
    this.busy[mode] = true;
    try {
      for (let rounds = 0; rounds < 32; rounds++) {
        const now = Date.now();
        this.pruneSilent(mode, now);
        const group = pickMatchGroup(this.waiting[mode], mode, now);
        if (!group) break;
        this.waiting[mode] = this.waiting[mode].filter(p => !group.includes(p));
        try {
          const {code, tickets} = await this.openRoom(mode, group);
          const ready = group.filter(p => !p.gone);
          if (ready.length < 2) {
            if (ready.length) this.waiting[mode] = [...ready, ...this.waiting[mode]];
            break;
          }
          for (const p of ready) {
            try { p.ws.send(JSON.stringify({t: 'matched', code, name: p.name, ticket: tickets.get(p), ws: p.base + '/ws/room/' + code, ...(p.direct ? {wsDirect: p.direct + '/ws/room/' + code} : {}), players: ready.length})); p.ws.close(1000, 'matched'); } catch {}
          }
        } catch (e) {
          console.error(JSON.stringify({at: 'queue.match', mode, players: group.length, error: e.message}));
          this.waiting[mode] = [...group.filter(p => !p.gone), ...this.waiting[mode]];
          break;
        }
      }
    } finally {
      this.busy[mode] = false;
      this.status(mode);
      this.stopTimerIfEmpty();
    }
  }
  async openRoom(mode, group) {
    const seatPlan = buildSeatPlan(group, mode === 'doubles');
    for (let tries = 0; ; tries++) {
      const code = newCode();
      const hint = this.env.SEOUL_RELAY_ORIGIN ? {locationHint: 'apac'} : placeRoom(group.map(p => p.edge));
      const res = await this.env.ROOMS.get(this.env.ROOMS.idFromName(code), hint).fetch('https://room/init', {method: 'POST',
        body: JSON.stringify({code, target: group[0].target, doubles: mode === 'doubles', quick: true, need: group.length, seatPlan})});
      if (res.ok) {
        const tickets = new Map(await Promise.all(group.map(async p => [p, await ticket(this.env, code, p.name, p.account)])));
        return {code, tickets};
      }
      if (res.status !== 409 || tries >= 4) throw new Error('room init ' + res.status);
    }
  }
}
