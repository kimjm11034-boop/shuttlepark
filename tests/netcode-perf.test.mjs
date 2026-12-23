// 트랙 E-2/E-3 (2026-12-12):
//   - E-2: court.js 단일 적응형 품질 컨트롤러(중복 adaptResolution 제거), 프레임당 projectionMatrix/GC 핫스팟 가드 검증
//   - E-3: RFC 3550 지터 EWMA, 적응형 보간 버퍼(32ms..110ms), 고지연 이동 중 부드러운 위치 보정 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MIN_INTERP_SEC, MAX_INTERP_SEC, updateJitter, interpDelay, reconcilePosition } from '../game/online/jitter.js';

test('E-3 netcode: RFC 3550 jitter EWMA ignores pauses and tracks noisy links', () => {
  const st = { lastArrival: null, jitter: null };
  // Steady 60Hz arrivals (16.67ms apart) -> ~0ms jitter
  let t = 1000;
  for (let i = 0; i < 30; i++) { updateJitter(st, t); t += 1000 / 60; }
  assert.ok(st.jitter < 0.5, `steady arrivals should have near-zero jitter, got ${st.jitter}`);

  // Tab switch gap (800ms) must be ignored and NOT poison jitter
  updateJitter(st, t + 800);
  assert.ok(st.jitter < 0.5, 'large tab-switch gap must not poison jitter EWMA');

  // Jittery link alternating 5ms and 38ms gaps -> jitter rises smoothly
  t += 800;
  for (let i = 0; i < 40; i++) { t += i % 2 ? 38 : 5; updateJitter(st, t); }
  assert.ok(st.jitter > 10 && st.jitter < 25, `jittery link should measure ~15ms jitter, got ${st.jitter}`);
});

test('E-3 netcode: adaptive interpolation buffer stays 32ms on clean links and expands up to 110ms on jittery links', () => {
  assert.equal(interpDelay(0), MIN_INTERP_SEC);
  assert.equal(interpDelay(4), MIN_INTERP_SEC);
  const mid = interpDelay(20); // 32ms + 2*(20-4)ms = 64ms
  assert.ok(Math.abs(mid - 0.064) < 1e-6, `expected 0.064s, got ${mid}`);
  assert.equal(interpDelay(100), MAX_INTERP_SEC);
  assert.equal(interpDelay(NaN), MIN_INTERP_SEC);
});

test('E-3 netcode: smooth local position reconciliation protects crisp feel while preventing drift', () => {
  // Moving with small drift (<= 0.25m): untouched
  const small = reconcilePosition({ x: 1.0, y: -3.0 }, { x: 1.15, y: -3.0 }, 1 / 60, true);
  assert.deepEqual(small, { x: 1.0, y: -3.0 });

  // Moving with moderate drift (0.8m): gently converges toward authoritative position
  const mod = reconcilePosition({ x: 1.0, y: -3.0 }, { x: 1.8, y: -3.0 }, 0.05, true);
  assert.ok(mod.x > 1.05 && mod.x < 1.25, `expected gentle pull, got x=${mod.x}`);

  // Stopped: settles faster toward authoritative position
  const stop = reconcilePosition({ x: 1.0, y: -3.0 }, { x: 1.2, y: -3.0 }, 0.05, false);
  assert.ok(stop.x > 1.06 && stop.x < 1.15, `expected faster stop settle, got x=${stop.x}`);
});

test('E-2 render invariants: single quality controller and guarded projection matrix in court.js', () => {
  const src = fs.readFileSync(new URL('../game/render/court.js', import.meta.url), 'utf8');
  assert.equal(src.includes('function adaptResolution'), false, 'duplicate adaptResolution controller must remain removed');
  assert.match(src, /if\(cam\.fov!==m\.fov\)\{cam\.fov=m\.fov;cam\.updateProjectionMatrix\(\);\}/, 'chase() must guard updateProjectionMatrix on fov change');
  // 12-15: the figures are built in reach-figure.js (body A); the cache lives there and the fade loop uses it.
  const fig = fs.readFileSync(new URL('../game/render/reach-figure.js', import.meta.url), 'utf8');
  assert.match(src + fig, /f\.meshes=\[\]/, 'figures must cache meshes array instead of calling traverse() every fade frame');
  assert.match(src, /for\(const m of f\.fadeMats\)/, 'the see-through fade must walk the cached materials, not traverse()');
});

// 12-15 (user: "멀티에서 선수 이동 속도가 싱글만큼 안 나옴"): a running player, simulated through the real protocol -
// input every 100 ms with my position and clock (c), the room taking it whole and echoing ack/ackAge in 60 Hz
// snapshots, one-way delays of RTT/2 with jitter - must cover the same ground as in single play.
import { reconcileLagged, trailAt } from '../game/online/jitter.js';
function runOnline({ rttMs, jitterMs = 0, mode, seconds = 3, wallAt = Infinity }) {
  const dt = 1 / 60, v = 4.65 * 0.72, rnd = (() => { let h = 7; return () => ((h = (h * 16807) % 2147483647) / 2147483647); })();
  const delay = () => Math.max(0, rttMs / 2 + (rnd() * 2 - 1) * jitterMs) / 1000;
  let t = 0, me = { x: 0, y: 0 }, room = { x: 0, ack: null, ackWall: 0 }, auth = null, lastSend = -1;
  const up = [], down = [], trail = [];
  while (t < seconds) {
    t += dt;
    up.sort((a, b) => a.at - b.at); down.sort((a, b) => a.at - b.at);
    while (up.length && up[0].at <= t) { const m = up.shift(); room.x = Math.min(wallAt, m.x); room.ack = m.c; room.ackWall = t; }
    room.x = Math.min(wallAt, room.x + v * dt);
    down.push({ at: t + delay(), x: room.x, ack: room.ack, ackAge: (t - room.ackWall) * 1000 });
    while (down.length && down[0].at <= t) auth = down.shift();
    me.x += v * dt;
    if (auth) {
      const a = { x: auth.x, y: 0 };
      if (mode === 'old') me = reconcilePosition(me, a, dt, true);
      else if (auth.ack != null) { const past = trailAt(trail, auth.ack + auth.ackAge); if (past) me = reconcileLagged(me, a, past, dt, true); }
    }
    trail.push({ t: t * 1000, x: me.x, y: 0 });
    if (t - lastSend >= 0.1) { lastSend = t; up.push({ at: t + delay(), x: me.x, c: t * 1000 }); }
  }
  return { speed: me.x / (v * seconds), x: me.x };
}
test('12-15 lag-aware reconciliation: online running speed matches single play at any RTT', () => {
  for (const rttMs of [0, 50, 100, 160, 300, 450, 600]) for (const jitterMs of [0, 30]) {
    const { speed } = runOnline({ rttMs, jitterMs, mode: 'new' });
    assert.ok(speed > 0.97 && speed < 1.03, `RTT ${rttMs} jitter ${jitterMs}: ${(speed * 100).toFixed(1)}% of single speed`);
  }
  // The bug it fixes: the old comparison with "now" lost a fifth of the speed at 160 ms and a third at 300 ms.
  assert.ok(runOnline({ rttMs: 160, mode: 'old' }).speed < 0.85);
  assert.ok(runOnline({ rttMs: 300, mode: 'old' }).speed < 0.72);
});
test('12-15 lag-aware reconciliation: a move the room refuses is still pulled back', () => {
  // The room stops me at x = 1 (say a wall the client does not know); after running to the end I must end near it.
  const { x } = runOnline({ rttMs: 300, jitterMs: 20, mode: 'new', seconds: 4, wallAt: 1 });
  const free = runOnline({ rttMs: 300, mode: 'new', seconds: 4 }).x;
  assert.ok(x < free - 5, `pulled back: ${x.toFixed(2)} vs free ${free.toFixed(2)}`);
});
