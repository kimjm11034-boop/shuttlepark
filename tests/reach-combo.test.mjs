import test from 'node:test';
import assert from 'node:assert/strict';
import { createReachMotion } from '../game/render/reach-motion.js';
import { makePlan } from '../game/render/reach-swings.js';
import { JUMP_V, createMatch, defaults } from '../game/rules/simulation.js';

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
  let v = JUMP_V, lhTop = -1;
  while (true) { t += dt; v -= 9.81 * dt; me.jump = Math.max(0, me.jump + v * dt); const o = at(); assert.ok(finite(o.pose)); lhTop = Math.max(lhTop, o.pose.lh.y); if (!me.jump) break; }
  assert.ok(lhTop > lh0 + .3, `left hand up ${lhTop} vs ${lh0}`);
  let low = Infinity; for (let i = 0; i < 20; i++) { t += dt; low = Math.min(low, at().pose.pelvis.y); }
  assert.ok(low < pel0 - .03, `landing sink ${low} vs ${pel0}`);
});

test('auto-prep never cancels physical jump height, dash leap or running stride', () => {
  const m = createReachMotion({ scale: .88, netHeading: 0 });
  const me = { id: 0, x: 0, y: -4.5, vx: 0, vy: 0, jump: 0, dash: false, swing: -10, strikeAt: -10 };
  const target = { x: .2, y: -4.3, z: 2.35, at: 1.5 };
  const s = { phase: 'rally', plan: { actor: 0, human: target, target }, ball: { x: .2, y: -2.0, z: 3.0, vx: 0, vy: -3.5, vz: -1.0 }, lastShot: null, players: [me] };
  let t = 0; const dt = 1 / 120;
  for (let i = 0; i < 36; i++) { t += dt; m.update({ now: t, dt, me, s, human: true, yaw: 0 }); }
  // 1) Jumping during prep must still lift the figure by the full physical jump height.
  let v = JUMP_V, maxZ = 0, maxPhys = 0;
  while (true) {
    t += dt; v -= 9.81 * dt; me.jump = Math.max(0, me.jump + v * dt); maxPhys = Math.max(maxPhys, me.jump);
    const o = m.update({ now: t, dt, me, s, human: true, yaw: 0 });
    assert.ok(finite(o.pose)); maxZ = Math.max(maxZ, o.z);
    if (!me.jump) break;
  }
  assert.ok(maxZ > maxPhys * .85, `prep jump height kept: z=${maxZ.toFixed(3)} vs phys=${maxPhys.toFixed(3)}`);

  // 2) Running during prep must keep alternating footwork instead of ice-skating.
  target.at = t + 1.2; me.vx = 3.5; me.vy = 0;
  let minFx = Infinity, maxFx = -Infinity;
  for (let i = 0; i < 45; i++) {
    t += dt; const o = m.update({ now: t, dt, me, s, human: true, yaw: 0 });
    minFx = Math.min(minFx, o.pose.feet[1].x); maxFx = Math.max(maxFx, o.pose.feet[1].x);
  }
  assert.ok(maxFx - minFx > .25, `running feet still stride during prep (${(maxFx - minFx).toFixed(3)})`);

  // 3) Dashing during prep must preserve the full leap (not shrunk to 35% by prep w=1).
  me.dash = true; me.vx = 4; me.vy = 0;
  let dashRx = -Infinity, dashRy = -Infinity;
  for (let i = 0; i < 36; i++) {
    t += dt; const o = m.update({ now: t, dt, me, s, human: true, yaw: 0 });
    dashRx = Math.max(dashRx, o.pose.feet[1].x);
    dashRy = Math.max(dashRy, o.pose.feet[1].y);
  }
  assert.ok(dashRx > .38 && dashRy > .1, `dash leap preserved during prep (rx=${dashRx.toFixed(3)}, ry=${dashRy.toFixed(3)})`);
});

test('recovery after a hit glides smoothly out of anchor instead of snapping at t=0.88', () => {
  const m = createReachMotion({ scale: .88, netHeading: 0 });
  const me = { id: 0, x: 0, y: -4.5, vx: 0, vy: 0, jump: 0, dash: false, swing: -10, strikeAt: -10 };
  const s = { phase: 'rally', plan: null, ball: { x: .2, y: -4.3, z: 2.1, vx: 0, vy: 12, vz: -2 }, lastShot: null, players: [me] };
  let t = 0; const dt = 1 / 120;
  for (let i = 0; i < 12; i++) { t += dt; m.update({ now: t, dt, me, s, human: true, yaw: 0 }); }
  me.swing = t; me.strikeAt = t + .065; me.shot = 'smash'; me.hit = { x: .2, y: -4.3, z: 2.1 }; me.aim = 0;
  // Advance past contact + 0.25 s while the player runs right at 4 m/s.
  let maxStep = 0, prevX = 0;
  for (let i = 0; i < 70; i++) {
    t += dt;
    if (i > 10) { me.vx = 4; me.x += 4 * dt; }
    const o = m.update({ now: t, dt, me, s, human: true, yaw: 0 });
    if (i > 10) maxStep = Math.max(maxStep, Math.abs(o.x - prevX));
    prevX = o.x;
  }
  assert.ok(maxStep < .09, `no snap warp during post-hit recovery (maxStep=${maxStep.toFixed(4)})`);
  assert.ok(Math.abs(prevX - me.x) < .05, `figure caught up to player cleanly (${prevX.toFixed(3)} vs ${me.x.toFixed(3)})`);
});

test('mobile scale (0.97) and desktop scale (0.88) keep consistent contact fit without cross-scale drift', () => {
  const pc = makePlan({ g: 'under', x: .45, f: .7, h: .25, cross: false, sub: 0 }, .88);
  const mob = makePlan({ g: 'under', x: .45, f: .7, h: .25, cross: false, sub: 0 }, .97);
  const mobNet = makePlan({ g: 'net', x: -.95, f: .8, h: .5, cross: false, sub: 0 }, .97);
  assert.ok(pc.miss < .03 && mob.miss < .03, `underhand contact miss tight (PC ${pc.miss.toFixed(4)}, Mobile ${mob.miss.toFixed(4)})`);
  assert.ok(mobNet.miss < .03, `mobile backhand hairpin miss tight (${mobNet.miss.toFixed(4)})`);
});

test('lesson feed matches single/practice motion: jump & dash work in feed, coach walks without teleporting', () => {
  const g = createMatch({ ...defaults, view: 'third', tutorial: true, singles: true }, () => .25, true);
  g.start(0, 0);
  g.lesson('smash', true);
  assert.equal(g.s.phase, 'feed');
  // Dash (ground) and jump (airborne lock) both work during lesson feed just like rally
  let maxJump = 0, sawDash = false, coachMoved = 0, maxCoachStep = 0;
  let prevCx = g.s.players[2].x, prevCy = g.s.players[2].y;
  for (let i = 0; i < 20; i++) {
    g.tick(1 / 120, { x: 1, y: 1, boost: 1.8 });
    if (g.s.players[0].dash) sawDash = true;
    const step = Math.hypot(g.s.players[2].x - prevCx, g.s.players[2].y - prevCy);
    coachMoved += step; maxCoachStep = Math.max(maxCoachStep, step);
    prevCx = g.s.players[2].x; prevCy = g.s.players[2].y;
  }
  g.jump(0);
  for (let i = 0; i < 40; i++) {
    g.tick(1 / 120, { x: 1, y: 1, boost: 1 });
    maxJump = Math.max(maxJump, g.s.players[0].jump);
    const step = Math.hypot(g.s.players[2].x - prevCx, g.s.players[2].y - prevCy);
    coachMoved += step; maxCoachStep = Math.max(maxCoachStep, step);
    prevCx = g.s.players[2].x; prevCy = g.s.players[2].y;
  }
  assert.ok(maxJump > .3, `player jumps in lesson feed (maxJump=${maxJump.toFixed(3)})`);
  assert.ok(sawDash, 'player dashes in lesson feed');
  assert.ok(coachMoved > .05 && maxCoachStep < .08, `coach walks smoothly in feed (moved=${coachMoved.toFixed(3)}, maxStep=${maxCoachStep.toFixed(4)})`);

  // Feed starts from coach's current spot without teleporting
  const beforeFeed = { x: g.s.players[2].x, y: g.s.players[2].y };
  g.feed('smash', 0);
  const feedStep = Math.hypot(g.s.players[2].x - beforeFeed.x, g.s.players[2].y - beforeFeed.y);
  assert.ok(feedStep < .05, `feed does not teleport coach (step=${feedStep.toFixed(4)})`);

  // Player hits shuttle back to coach -> coach runs smoothly to return without teleporting
  const s = g.s, p0 = s.players[0];
  let hitDone = false, maxRallyStep = 0, coachReturned = false;
  prevCx = s.players[2].x; prevCy = s.players[2].y;
  for (let i = 0; i < 600; i++) {
    const plan = s.plan?.human;
    if (plan && !hitDone) {
      p0.x += (plan.standX - p0.x) * .35; p0.y += (plan.standY - p0.y) * .35;
      if (s.time >= plan.at - .065) {
        g.swing('fore', [{ x: 0, y: 0, t: 0 }], .1, { force: { type: 'lift', power: 1, aim: -1, lane: true, auto: true } });
        hitDone = true;
      }
    }
    g.tick(1 / 120, {});
    const step = Math.hypot(s.players[2].x - prevCx, s.players[2].y - prevCy);
    if (s.phase === 'rally') maxRallyStep = Math.max(maxRallyStep, step);
    prevCx = s.players[2].x; prevCy = s.players[2].y;
    if (hitDone && s.lastShot?.id === 2 && s.lastShot.seq > 2) { coachReturned = true; break; }
  }
  assert.ok(coachReturned, 'coach returned player shot in rally lesson');
  assert.ok(maxRallyStep < .12, `coach never teleports during rally return (maxStep=${maxRallyStep.toFixed(4)})`);
});

test('serve setup clears stale dash state and split step deduplicates by shot seq', () => {
  const g = createMatch({ ...defaults, view: 'third', singles: true }, () => .5, false);
  g.start(1, 1);
  g.s.players[0].dash = true;
  g.tick(1 / 120, { x: 1, y: 0, boost: 2 });
  assert.equal(g.s.players[0].dash, false, 'server waiting in serve phase clears dash');

  // Split step triggers once per shot seq even if snapshot `at` is rounded slightly
  const m = createReachMotion({ scale: .88, netHeading: 0 });
  const me = { id: 0, x: 0, y: -4.5, vx: 0, vy: 0, jump: 0, dash: false, swing: -10, strikeAt: -10 };
  const s = { phase: 'rally', plan: null, ball: null, lastShot: { id: 2, seq: 7, at: 1.0, type: 'clear' }, players: [me] };
  let t = 1.0; const dt = 1 / 120;
  for (let i = 0; i < 15; i++) { t += dt; m.update({ now: t, dt, me, s, human: true, yaw: 0 }); }
  // Same seq with rounded `at` must not restart split step
  s.lastShot = { id: 2, seq: 7, at: 1.0001, type: 'clear' };
  for (let i = 0; i < 30; i++) { t += dt; m.update({ now: t, dt, me, s, human: true, yaw: 0 }); }
  const after = m.update({ now: t + dt, dt, me, s, human: true, yaw: 0 });
  assert.ok(after.pose.feet[0].y < .02, 'split step finished and did not re-trigger on same seq');
});

test('semi-side backhand serve: mid-upper handle grip, short vs flick follow-through, court position unchanged', () => {
  const pcShort = makePlan({ g: 'serve', x: .14, f: .94, h: 1.1, cross: false, sub: 0 }, .88);
  const pcLong = makePlan({ g: 'serve', x: .14, f: .94, h: 1.1, cross: false, sub: 1 }, .88);
  const mobShort = makePlan({ g: 'serve', x: .14, f: .94, h: 1.1, cross: false, sub: 0 }, .97);
  assert.equal(pcShort.v.serveMode, 'short');
  assert.equal(pcLong.v.serveMode, 'long');
  // Consistent physical grip offset (~0.168 m up the handle = upper-middle handle below cone) on both PC and mobile
  assert.ok(Math.abs(pcShort.o.choke * .88 - .168) < .002 && Math.abs(mobShort.o.choke * .97 - .168) < .002);

  // Motion controller holds setup without shifting the server's court position (doubles front / singles center preserved)
  const m = createReachMotion({ scale: .88, netHeading: 0 });
  const me = { id: 0, x: .85, y: -2.05, vx: 0, vy: 0, jump: 0, dash: false, swing: -10, strikeAt: -10 };
  const s = { phase: 'serve', server: 0, plan: null, ball: { x: .99, y: -1.11, z: 1.1, vx: 0, vy: 0, vz: 0 }, lastShot: null, players: [me] };
  let t = 0; const dt = 1 / 120;
  let o;
  for (let i = 0; i < 36; i++) { t += dt; o = m.update({ now: t, dt, me, s, human: true, yaw: 0 }); assert.ok(finite(o.pose)); }
  assert.ok(Math.abs(o.x - me.x) < 1e-6 && Math.abs(o.y - me.y) < 1e-6, 'server stands at exact court spot');
  assert.ok(o.pose.grip > .18 && o.pose.grip < .21, `mid-upper handle grip held (${o.pose.grip.toFixed(3)})`);
  assert.ok(o.pose.twist < -15, `semi-side open torso twist (${o.pose.twist.toFixed(1)})`);
  assert.ok(o.pose.elbowBias != null, 'serve elbow bias active');

  // Trigger flick (long) serve and confirm upward snap finishes higher than short serve
  const runFollow = (type) => {
    const mm = createReachMotion({ scale: .88, netHeading: 0 });
    const p = { ...me };
    const st = { ...s, ball: { ...s.ball }, lastShot: null, players: [p] };
    let tt = 0;
    for (let i = 0; i < 30; i++) { tt += dt; mm.update({ now: tt, dt, me: p, s: st, human: true, yaw: 0 }); }
    st.phase = 'rally';
    st.lastShot = { id: 0, seq: 1, at: tt, type };
    let maxAxisY = -1;
    for (let i = 0; i < 40; i++) { tt += dt; const r = mm.update({ now: tt, dt, me: p, s: st, human: true, yaw: 0 }); maxAxisY = Math.max(maxAxisY, r.pose.axis.y); }
    return maxAxisY;
  };
  const shortY = runFollow('short'), longY = runFollow('long');
  assert.ok(longY > shortY + .15, `flick serve finishes higher than short serve (${longY.toFixed(3)} vs ${shortY.toFixed(3)})`);
});

test('jump locks horizontal movement until landing, then held direction resumes immediately; ground swing stays movable', () => {
  const g = createMatch({ ...defaults, view: 'third', singles: true }, () => .5, false);
  g.start(0, 0);
  g.swing('fore', [], .1, { force: { type: 'long', power: .8 } });
  const p = g.s.players[0];
  // Advance a moment into rally on the ground: ground swing allows moving immediately
  g.tick(1 / 120, { x: 1, y: 0, boost: 1 });
  const groundX0 = p.x;
  for (let i = 0; i < 12; i++) g.tick(1 / 120, { x: 1, y: 0, boost: 1 });
  assert.ok(p.x > groundX0 + .2, `ground movement works after normal swing (${groundX0.toFixed(3)} -> ${p.x.toFixed(3)})`);

  // Jump while holding direction + dash: horizontal spot stays locked until landing!
  const jumpX = p.x, jumpY = p.y;
  g.jump(0);
  let peaked = false, landedAt = -1;
  for (let i = 0; i < 140; i++) {
    const wasAir = p.jump > 0 || p.jumpV > 0;
    g.tick(1 / 120, { x: -1, y: 1, boost: 1.8 });
    if (p.jump > .5) peaked = true;
    if (wasAir) {
      assert.equal(p.x, jumpX, `airborne tick ${i}: x locked`);
      assert.equal(p.y, jumpY, `airborne tick ${i}: y locked`);
      assert.equal(p.dash, false, `airborne tick ${i}: dash suppressed`);
    }
    if (peaked && p.jump === 0 && p.jumpV === 0) { landedAt = i; break; }
  }
  assert.ok(peaked && landedAt > 0, 'jump peaked and landed');
  // Holding the same direction after landing immediately resumes moving without releasing the key
  for (let i = 0; i < 15; i++) g.tick(1 / 120, { x: -1, y: 1, boost: 1 });
  assert.ok(p.x < jumpX - .2 && p.y > jumpY + .2, `movement resumed immediately on landing (${p.x.toFixed(3)}, ${p.y.toFixed(3)})`);
});
