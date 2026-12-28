// Arena gym courts (user 12-29): an online match gets a court no other live match is using; when all 8 are in use it
// gets a random one; the reply lists the courts the others use (shown as "경기중", the rest "준비중"). The court is
// fixed for the match (heartbeats keep it) and freed when the match ends or stops reporting.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Queue, ARENA_TTL_MS, ARENA_COURTS } from '../server/src/queue.js';

// storage like a Durable Object's; evict() drops the in-memory copy the way Cloudflare unloads an idle object
const queue = () => { const store = new Map(), q = new Queue({storage: {get: async k => store.get(k), put: async (k, v) => { store.set(k, structuredClone(v)); }}}, {}); q.evict = () => { q.arena = null; q.arenaLive = null; q.arenaSaved = undefined; q.courts = new Map(); }; return q; };
const post = async (q, room, active = true, extra = {}) => { const r = await q.fetch(new Request('https://lobby/courts', { method: 'POST', body: JSON.stringify({ room, active, ...extra }) })); return r.status === 204 ? null : r.json(); };

test('arena: every live match gets its own court while there are free ones', async () => {
  const q = queue(), got = [];
  for (let i = 0; i < ARENA_COURTS; i++) got.push((await post(q, 'r' + i)).court);
  assert.equal(new Set(got).size, ARENA_COURTS);
  for (const c of got) assert.ok(Number.isInteger(c) && c >= 0 && c < ARENA_COURTS);
});

test('arena: the busy list is the other matches\' courts, and a heartbeat keeps the same court', async () => {
  const q = queue();
  const a = await post(q, 'a'), b = await post(q, 'b');
  assert.deepEqual(b.busy, [a.court]);
  const again = await post(q, 'a');
  assert.equal(again.court, a.court); assert.deepEqual(again.busy, [b.court]);
  await post(q, 'b', false);
  assert.deepEqual((await post(q, 'a')).busy, []);
});

test('arena: when all 8 courts are taken a new match still gets a court (random) and sees every other one busy', async () => {
  const q = queue();
  for (let i = 0; i < ARENA_COURTS; i++) await post(q, 'r' + i);
  const extra = await post(q, 'extra');
  assert.ok(extra.court >= 0 && extra.court < ARENA_COURTS);
  assert.equal(extra.busy.length, ARENA_COURTS - 1);
  assert.ok(!extra.busy.includes(extra.court));
});

test('arena: a match that stopped reporting frees its court', async () => {
  const q = queue();
  await post(q, 'a');
  q.arena.get('a').last = Date.now() - ARENA_TTL_MS - 1;
  const b = await post(q, 'b');
  assert.deepEqual(b.busy, []);
  assert.equal(q.arena.has('a'), false);
});

test('arena: courts survive the queue object being unloaded between heartbeats', async () => {
  const q = queue();
  const a = await post(q, 'a');
  q.evict();
  const b = await post(q, 'b');
  assert.deepEqual(b.busy, [a.court]);
  q.evict();
  assert.equal((await post(q, 'a')).court, a.court);
});

// 12-30 (user): the LED board shows each busy court's real names and score; empty courts read "준비중"
test('arena: the reply carries the other matches names and scores, cleaned', async () => {
  const q = queue();
  const a = await post(q, 'a', true, {live: {n: [['김민턴'], ['박셔틀']], s: [3, 1], v: 1, t: 21}});
  assert.deepEqual(a.live, []);
  const b = await post(q, 'b', true, {live: {n: [['가', '나'], ['다'.repeat(40), '라']], s: [0, 0], v: 0, t: 15}});
  assert.deepEqual(b.live, [{c: a.court, n: [['김민턴'], ['박셔틀']], s: [3, 1], v: 1, t: 21}]);
  const a2 = await post(q, 'a', true, {live: {n: [['김민턴'], ['박셔틀']], s: [4, 1], v: 0, t: 21}});
  assert.equal(a2.live[0].c, b.court); assert.equal(a2.live[0].n[1][0].length, 16);
  assert.deepEqual((await post(q, 'b')).live[0].s, [4, 1]);
  // junk is dropped (the court still counts as busy)
  await post(q, 'c', true, {live: {n: 'x', s: [1e9, -1]}});
  const c = await post(q, 'a');
  assert.equal(c.busy.length, 2); assert.equal(c.live.length, 1);
  // a finished match leaves the list
  await post(q, 'b', false);
  assert.deepEqual((await post(q, 'a')).live, []);
});

test('arena: a match that re-reports its court after the queue lost it keeps that court', async () => {
  const q = queue();
  const a = await post(q, 'a');
  q.arena = new Map(); q.arenaLive = null;   // lost entry (e.g. storage reset)
  const b = await post(q, 'b');
  const again = await post(q, 'a', true, {court: a.court});
  assert.equal(again.court, a.court);
  assert.ok(Number.isInteger(b.court));
});
