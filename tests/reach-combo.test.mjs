import test from 'node:test';
import assert from 'node:assert/strict';
import { createReachMotion } from '../game/render/reach-motion.js';

// Input combo motions (user 12-24) on body A: the dash leap lifts the feet and moves the lead foot toward the dash,
// the jump raises the left hand, the landing sinks the body; every pose stays finite.
const finite = P => ['pelvis', 'shR', 'shL', 'hand', 'lh'].every(k => [P[k].x, P[k].y, P[k].z].every(Number.isFinite)) && P.feet.every(f => [f.x, f.y, f.z].every(Number.isFinite));
const state = () => ({ phase: 'rally', plan: null, ball: null, lastShot: null, players: [] });

test('dash leap: feet leave the floor and the right foot goes toward the dash, then settle back', () => {
  const m = createReachMotion({ scale: .88, netHeading: 0 }), s = state();
  const me = { id: 0, x: 0, y: -5, vx: 0, vy: 0, jump: 0, swing: -10, strikeAt: -10 };
  let t = 0; const dt = 1 / 120;
  const run = (sec, f) => { for (let i = 0; i < sec / dt; i++) { t += dt; f?.(); const o = m.update({ now: t, dt, me, s, human: true, yaw: 0 }); assert.ok(finite(o.pose)); } return m.update({ now: t, dt: 0, me, s, human: true, yaw: 0 }); };
  const rest = run(.3);
  const restR = rest.pose.feet[1].clone(), restL = rest.pose.feet[0].clone();
  me.dash = true; me.vx = 4; me.vy = 0;   // dash to the right (court +x = root +x at heading 0)
  const mid = run(.2), rUp = mid.pose.feet[1].y - restR.y, rX = mid.pose.feet[1].x - restR.x;
  assert.ok(rUp > .02, `right foot in the air ${rUp}`);
  assert.ok(rX > .05, `right foot toward the dash ${rX}`);
  me.dash = false; me.vx = 0;
  const after = run(.5);
  assert.ok(Math.abs(after.pose.feet[1].x - restR.x) < .02 && Math.abs(after.pose.feet[0].x - restL.x) < .02, 'feet back under the body');
});

test('jump: the left hand goes up in the air and the body sinks on landing', () => {
  const m = createReachMotion({ scale: .88, netHeading: 0 }), s = state();
  const me = { id: 0, x: 0, y: -5, vx: 0, vy: 0, jump: 0, swing: -10, strikeAt: -10 };
  let t = 0; const dt = 1 / 120;
  const at = () => m.update({ now: t, dt, me, s, human: true, yaw: 0 });
  for (let i = 0; i < 30; i++) { t += dt; at(); }
  const lh0 = at().pose.lh.y, pel0 = at().pose.pelvis.y;
  let v = 3.65, lhTop = -1;
  while (true) { t += dt; v -= 9.81 * dt; me.jump = Math.max(0, me.jump + v * dt); const o = at(); assert.ok(finite(o.pose)); lhTop = Math.max(lhTop, o.pose.lh.y); if (!me.jump) break; }
  assert.ok(lhTop > lh0 + .3, `left hand up ${lhTop} vs ${lh0}`);
  let low = Infinity; for (let i = 0; i < 20; i++) { t += dt; low = Math.min(low, at().pose.pelvis.y); }
  assert.ok(low < pel0 - .03, `landing sink ${low} vs ${pel0}`);
});
