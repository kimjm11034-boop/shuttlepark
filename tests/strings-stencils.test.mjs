// 라켓 줄(거트) 스펙·소모성 리거팅·내구도 파손 & 커스텀 스텐실·UGC 신고 테스트 (2026-12-14)
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  STRINGS,
  STRING_COLORS,
  STENCIL_PRICE,
  STENCIL_PRESETS,
  gearStats,
  sanitizeStencil,
  applyStringWear,
} from '../game/rules/gear.js';
import { gearEffect } from '../game/rules/simulation.js';
import { Room } from '../server/src/room.js';
import { buyString, getStringState } from '../server/src/strings.js';
import worker from '../server/src/index.js';
import { createAccounts } from '../lobby/accounts.mjs';
import { migratedD1 } from './d1-sqlite.mjs';

test('strings & gear: string stats tune gearEffect mildly and sanitizeStencil enforces bounds', () => {
  assert.equal(STRINGS.length, 6);
  const baseFx = gearEffect(gearStats({ racket: 'starter', shoes: 'basic', string: 'basic' }));
  const powerFx = gearEffect(gearStats({ racket: 'starter', shoes: 'basic', string: 'power' }));
  const ctrlFx = gearEffect(gearStats({ racket: 'starter', shoes: 'basic', string: 'control' }));
  const speedFx = gearEffect(gearStats({ racket: 'starter', shoes: 'basic', string: 'speed' }));

  assert.ok(powerFx.power > baseFx.power, 'power string must boost repulsion power');
  assert.ok(speedFx.window > baseFx.window, 'speed string must slightly widen timing window');
  assert.ok(ctrlFx.mishit < baseFx.mishit, 'control string must reduce mishit probability');

  // Stencil sanitizer caps elements (<=16), total points (<=260), supports circle shapes + per-stroke color/width, clamps coords 4..96
  const huge = {
    color: '#FF00AA',
    strokes: [
      { t: 'circle', c: '#2F7DFF', w: 1, cx: 50, cy: 50, rx: 24, ry: 28 },
      ...Array.from({ length: 20 }, () => Array.from({ length: 60 }, (_, i) => [i * 3 - 20, i * 4])),
    ],
  };
  const clean = sanitizeStencil(huge);
  assert.equal(clean.color, '#ff00aa');
  assert.ok(clean.strokes.length <= 16);
  assert.equal(clean.strokes[0].t, 'circle');
  assert.equal(clean.strokes[0].c, '#2f7dff');
  assert.equal(clean.strokes[0].w, 1);
  const totalPts = clean.strokes.reduce((n, s) => n + (s.t === 'circle' ? 4 : s.p.length), 0);
  assert.ok(totalPts <= 260);
  for (const s of clean.strokes) if (s.p) for (const [x, y] of s.p) {
    assert.ok(x >= 4 && x <= 96 && y >= 4 && y <= 96);
  }
  assert.equal(sanitizeStencil({ color: 'bad', strokes: [] }), null);
  assert.ok(sanitizeStencil({ color: '#111827', strokes: STENCIL_PRESETS[1].strokes }));
});

test('strings wear: heavy EARLY/LATE still lasts 4-5+ matches even on fragile power string, <25% can break, 0% always breaks', () => {
  // Basic never breaks
  const b = applyStringWear({ id: 'basic', durability: 100, brokenCount: 0 }, { early: 30, late: 30, mishit: 20 }, () => 0);
  assert.equal(b.report.damage, 0);
  assert.equal(b.report.broken, false);
  assert.equal(b.next.id, 'basic');

  // Clean PERFECT/GOOD match causes 0 wear even on fragile power string
  const clean = applyStringWear({ id: 'power', durability: 20, brokenCount: 0 }, { early: 0, late: 0, mishit: 0 }, () => 0);
  assert.equal(clean.report.damage, 0);
  assert.equal(clean.report.broken, false);
  assert.equal(clean.next.durability, 20);

  // Heavy EARLY/LATE (12 early + 12 late + 8 mishit) on most fragile power string: capped <= 22%/match -> lasts at least 4-5 games!
  const heavy = { early: 12, late: 12, mishit: 8 };
  const wDur = applyStringWear({ id: 'durable', durability: 100, brokenCount: 0 }, heavy, () => 0.99);
  const wPow = applyStringWear({ id: 'power', durability: 100, brokenCount: 0 }, heavy, () => 0.99);
  assert.ok(wPow.report.damage <= 22, `power string max damage/match must allow 4-5 games (got ${wPow.report.damage})`);
  assert.ok(wPow.report.damage > wDur.report.damage * 1.4);
  assert.equal(wDur.report.breakChance, 0);

  // Simulate 4 heavy matches on power string -> still >= 12% left after 4 full heavy matches (4-5 match lifespan!)
  let st = { id: 'power', durability: 100, brokenCount: 0 };
  for (let i = 0; i < 4; i++) st = applyStringWear(st, heavy, () => 0.99).next;
  assert.equal(st.id, 'power');
  assert.ok(st.durability >= 10 && st.durability <= 20);

  // Below 25% durability -> nonzero breakChance; rng()=0.001 triggers break & auto-switches to basic
  const lowBreak = applyStringWear({ id: 'power', durability: 20, brokenCount: 1 }, { early: 3, late: 2, mishit: 1 }, () => 0.001);
  assert.ok(lowBreak.report.breakChance > 0);
  assert.equal(lowBreak.report.broken, true);
  assert.equal(lowBreak.next.id, 'basic');
  assert.equal(lowBreak.next.durability, 100);
  assert.equal(lowBreak.next.brokenCount, 2);

  // Hitting 0% guarantees break even with rng()=0.999
  const zeroBreak = applyStringWear({ id: 'allround', durability: 5, brokenCount: 0 }, { early: 6, late: 6, mishit: 4 }, () => 0.999);
  assert.equal(zeroBreak.report.breakChance, 1);
  assert.equal(zeroBreak.report.broken, true);
  assert.equal(zeroBreak.next.id, 'basic');
});

test('strings & stencils API (Worker + Room DO + local parity): buy string/color, wear only in tour & single, never friend room, report stencil', async t => {
  const { d1, db } = migratedD1();
  const env = { DB: d1, ALLOWED_ORIGINS: 'http://w', TICKET_SECRET: 'test-secret-0123456789', SINGLE_MIN_MS: '0' };
  const post = (url, body, cookie = '') => worker.fetch(new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'http://w', ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(body),
  }), env);
  const get = (url, cookie = '') => worker.fetch(new Request(url, { headers: { Origin: 'http://w', ...(cookie ? { Cookie: cookie } : {}) } }), env);

  // Register user (starts with 500 signup gold after /me settle)
  const reg = await post('http://w/api/account/register', { name: 'str_u1', password: 'password123', nickname: '거트테스터' });
  assert.equal(reg.status, 201);
  const cookie = reg.headers.get('Set-Cookie').split(';')[0];
  const me0 = await (await get('http://w/api/account/me', cookie)).json();
  assert.equal(me0.user.coins, 500);
  assert.equal(me0.user.stringState.id, 'basic');

  // 1. Buy permanent stringColor (#c8f03c = 150 gold)
  const colRes = await post('http://w/api/account/buy', { item: 'stringColor:' + STRING_COLORS[1] }, cookie);
  assert.equal(colRes.status, 200);
  const colBody = await colRes.json();
  assert.equal(colBody.user.coins, 350);
  assert.ok(colBody.user.owned.includes('stringColor:' + STRING_COLORS[1]));

  // 2. Equip consumable power string (200 gold -> coins 150)
  const strRes = await post('http://w/api/account/string', { id: 'power' }, cookie);
  assert.equal(strRes.status, 200);
  const strBody = await strRes.json();
  assert.equal(strBody.user.coins, 150);
  assert.equal(strBody.user.stringState.id, 'power');
  assert.equal(strBody.user.stringState.durability, 100);

  // 2b. Trying to buy another 200G power string with only 150G returns 402
  const accId = db.prepare("SELECT id FROM accounts WHERE name='str_u1'").get().id;
  await assert.rejects(() => buyString(d1, accId, 'power', false, Date.now() + 99), err => err.status === 402);

  // 3. Single ranked match wears down the string and returns stringReport
  const matchId = '1-2-3-4';
  const startRes = await (await post('http://w/api/account/start', { match: matchId }, cookie)).json();
  const res1 = await post('http://w/api/account/result', {
    match: matchId, rank: 0, won: true, score: [15, 10], doubles: false, token: startRes.token,
    stats: { smash: 3, perfect: 4, early: 5, late: 3, mishit: 2 },
  }, cookie);
  assert.equal(res1.status, 200);
  const body1 = await res1.json();
  assert.ok(body1.stringReport.damage > 0);
  assert.ok(body1.user.stringState.durability < 100);
  const afterSingleDur = body1.user.stringState.durability;

  // 4. Room DO: Friend room (quick:false) does NOT wear string; Tournament room (quick:true) DOES wear string & sends {t:'string'}
  const runRoom = async (id, quick) => {
    const waits = [], sent = [];
    const ctx = { id: { toString: () => id }, blockConcurrencyWhile: f => f(), storage: { get: async () => null, put: async () => {} }, waitUntil: p => waits.push(p) };
    const room = new Room(ctx, { DB: d1 });
    room.cfg = { target: 15, doubles: false, quick, need: 2 };
    room.exists = true; room.reportCourt = () => {};
    room.seats.set(0, { ws: { send: msg => sent.push(JSON.parse(msg)) }, name: '거트테스터', account: accId, rank: 0, ready: true });
    room.seats.set(2, { ws: null, name: '상대', account: null, rank: 0, ready: true });
    room.shotStats = new Map([[0, { smash: 2, perfect: 1, early: 4, late: 4, mishit: 2 }]]);
    room.game = { s: { score: [15, 8], winner: 0, over: true, lastShot: null } };
    await room.finish(null);
    await Promise.all(waits);
    return sent;
  };

  // Friend room: durability unchanged
  const frMsgs = await runRoom('FR-STR-1', false);
  assert.equal(frMsgs.some(m => m.t === 'string'), false);
  assert.equal((await getStringState(d1, accId)).durability, afterSingleDur);

  // Tournament room: durability decreases and {t:'string'} message delivered
  const trMsgs = await runRoom('TR-STR-1', true);
  const strMsg = trMsgs.find(m => m.t === 'string');
  assert.ok(strMsg && strMsg.damage > 0);
  assert.ok((await getStringState(d1, accId)).durability < afterSingleDur);

  // 5. Report opponent custom stencil (UGC compliance)
  const repRes = await post('http://w/api/account/report-stencil', {
    targetAccount: 999, targetName: '나쁜그림', roomCode: 'ABC12',
    stencil: { color: '#e23b3b', strokes: [[[10, 10], [80, 80]]] }, reason: 'inappropriate',
  }, cookie);
  assert.equal(repRes.status, 200);
  const repRow = db.prepare('SELECT target_name, reason, stencil_json FROM stencil_reports WHERE reporter = ?').get(accId);
  assert.equal(repRow.target_name, '나쁜그림');
  assert.equal(repRow.reason, 'inappropriate');
  assert.ok(repRow.stencil_json.includes('#e23b3b'));

  // 5b. Pay 350G to apply a custom stencil (Option A), and clearing is free
  const stRes = await post('http://w/api/account/stencil', {
    stencil: { color: '#e23b3b', strokes: [{ t: 'circle', c: '#e23b3b', w: 1, cx: 50, cy: 50, rx: 18, ry: 20 }] },
  }, cookie);
  assert.equal(stRes.status, 200);
  const stBody = await stRes.json();
  assert.equal(stBody.paid, STENCIL_PRICE);
  assert.equal(stBody.stencil.strokes[0].t, 'circle');
  const clearRes = await post('http://w/api/account/stencil', { stencil: null }, cookie);
  assert.equal(clearRes.status, 200);
  assert.equal((await clearRes.json()).paid, 0);

  // 6. Local dev server (lobby/accounts.mjs) parity check
  const dir = await mkdtemp(path.join(tmpdir(), 'astra-str-'));
  const acc = createAccounts(path.join(dir, 'str.sqlite'), { minMatchMs: 0 });
  const srv = http.createServer((req, res) => acc.handle(req, res, new URL(req.url, 'http://localhost')));
  await new Promise(resolve => srv.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${srv.address().port}`;
  t.after(async () => { srv.close(); acc.close(); await rm(dir, { recursive: true, force: true }); });

  const lReg = await fetch(`${base}/api/account/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'loc_str', password: 'password123', nickname: '로컬거트' }),
  });
  const lCookie = lReg.headers.get('set-cookie').split(';')[0];
  await fetch(`${base}/api/account/me`, { headers: { Cookie: lCookie } });
  const lBuy = await fetch(`${base}/api/account/string`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: lCookie },
    body: JSON.stringify({ id: 'durable' }),
  });
  assert.equal(lBuy.status, 200);
  const lBody = await lBuy.json();
  assert.equal(lBody.user.stringState.id, 'durable');
  assert.equal(lBody.user.coins, 420);
  const lRep = await fetch(`${base}/api/account/report-stencil`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: lCookie },
    body: JSON.stringify({ targetName: '상대1', stencil: { color: '#111827', strokes: [[[20, 20], [50, 50]]] } }),
  });
  assert.equal(lRep.status, 200);
  const lSten = await fetch(`${base}/api/account/stencil`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: lCookie },
    body: JSON.stringify({ stencil: { color: '#e23b3b', strokes: [{ c: '#e23b3b', w: 1, p: [[20, 20], [70, 70]] }] } }),
  });
  assert.equal(lSten.status, 200);
  assert.equal((await lSten.json()).paid, STENCIL_PRICE);
});
