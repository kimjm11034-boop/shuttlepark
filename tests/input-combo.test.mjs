import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, defaults, keptGrade } from '../game/rules/simulation.js';
import { mirrorState } from '../game/online/online.js';
import { heldDirection, tapDashDirection, steerDashVector, updateStickDash } from '../game/screen/input-helpers.js';

// Input combos (user 12-24): a shot key kept through the dash or the take-off is graded GOOD at best.
function keyShotAt(kept) {
  const g = createMatch({ ...defaults }, () => .5), s = g.s;
  g.start();
  Object.assign(s, { phase: 'rally', last: 2, serviceFlight: false, pending: null });
  Object.assign(s.players[0], { x: -1, y: -5.4 });
  Object.assign(s.players[1], { x: 1.2, y: -2.2 });
  s.ball = { x: -1, y: -5.25, z: 2.55, vx: 0, vy: -.4, vz: -.6 };
  s.plan = { actor: 0, target: { ...s.ball, at: s.time + .065 }, human: { at: s.time + .065 } };
  g.swing('fore', [{ x: 0, y: 0, t: 0 }], .1, { distance: 0, force: { type: 'attack', power: 1, aim: 0, lane: true, auto: true, ...(kept ? { kept: true } : {}) } });
  for (let i = 0; i < 20 && s.last !== 0; i++) g.tick(1 / 120);
  return s.lastShot;
}

test('a kept shot key is capped at GOOD; the same press made live stays PERFECT', () => {
  assert.equal(keptGrade('PERFECT', true), 'GOOD');
  assert.equal(keptGrade('PERFECT', false), 'PERFECT');
  for (const g of ['GOOD', 'BAD', 'EARLY', 'LATE']) assert.equal(keptGrade(g, true), g);
  const live = keyShotAt(false), kept = keyShotAt(true);
  assert.equal(live.id, 0); assert.equal(kept.id, 0);
  assert.equal(live.grade, 'PERFECT');
  assert.equal(kept.grade, 'GOOD');
});

test('online mirrorState preserves and flips AI plan.target and overhead for far seats', () => {
  const st = {
    score: [3, 5], server: 0, receiver: 2, last: 0,
    players: [
      { id: 0, x: 1, y: -3 }, { id: 1, x: -1, y: -4 },
      { id: 2, x: .5, y: 3 }, { id: 3, x: -.5, y: 4 },
    ],
    plan: { actor: 3, humans: { 0: { x: 1, y: -3, z: 1.2, at: 2 } }, target: { x: -.4, y: 4.2, z: 2.1, at: 2.5 }, overhead: 'smash' },
  };
  const m = mirrorState(st, 2);
  assert.equal(m.plan.actor, 1);
  assert.deepEqual(m.plan.target, { x: .4, y: -4.2, z: 2.1, at: 2.5 });
  assert.equal(m.plan.overhead, 'smash');
});


test('PC keyboard diagonal dash: heldDirection, tapDashDirection and early orthogonal steerDashVector', () => {
  const mk = { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'] };
  const d = heldDirection(new Set(['ArrowUp', 'ArrowRight']), mk);
  assert.ok(Math.abs(d.x - Math.SQRT1_2) < 1e-6 && Math.abs(d.y - Math.SQRT1_2) < 1e-6);

  // Tap mode: holding ArrowUp while double-tapping ArrowRight -> up-right diagonal dash.
  const recent = new Map([['up', 1000], ['right', 1120]]);
  const tapHeld = tapDashDirection('right', new Set(['ArrowUp', 'ArrowRight']), mk, recent, 1120);
  assert.ok(Math.abs(tapHeld.x - Math.SQRT1_2) < 1e-6 && Math.abs(tapHeld.y - Math.SQRT1_2) < 1e-6);

  // Tap mode: simultaneous diagonal double-tap even if orthogonal key was released moments before.
  const tapPair = tapDashDirection('left', new Set(['ArrowLeft']), mk, new Map([['down', 1050], ['left', 1120]]), 1120);
  assert.ok(Math.abs(tapPair.x + Math.SQRT1_2) < 1e-6 && Math.abs(tapPair.y + Math.SQRT1_2) < 1e-6);

  // Early steer upgrade: Shift + ArrowUp started straight, ArrowRight arrives 40 ms later -> upgrades to diagonal.
  const dash = { start: 2.0, x: 0, y: 1 };
  assert.equal(steerDashVector(dash, 2.04, new Set(['ArrowUp', 'ArrowRight']), mk), true);
  assert.ok(Math.abs(dash.x - Math.SQRT1_2) < 1e-6 && Math.abs(dash.y - Math.SQRT1_2) < 1e-6);

  // After DASH_STEER_S (0.08 s), direction stays locked.
  const dashLate = { start: 2.0, x: 0, y: 1 };
  assert.equal(steerDashVector(dashLate, 2.12, new Set(['ArrowUp', 'ArrowRight']), mk), false);
  assert.equal(dashLate.x, 0);
});

test('mobile joystick diagonal double-push re-arms comfortably and fires diagonal dash without triple-fire', () => {
  const stick = { armed: true, push: null };
  // First diagonal push (up-right: stick y is screen-down negative)
  assert.equal(updateStickDash(stick, 0.62, -0.62, 100), null);
  assert.equal(stick.armed, false);
  // Partial return toward center (mag ~0.35 < 0.48) re-arms cleanly
  assert.equal(updateStickDash(stick, 0.25, -0.25, 190), null);
  assert.equal(stick.armed, true);
  // Second diagonal push within 360 ms fires diagonal dash
  const fired = updateStickDash(stick, 0.58, -0.64, 280);
  assert.ok(fired, 'diagonal double-push must trigger dash');
  assert.ok(fired.x > 0.6 && fired.y > 0.6, `expected up-right diagonal, got (${fired.x}, ${fired.y})`);
  // Third push immediately after must not re-fire from stale first push
  updateStickDash(stick, 0.1, -0.1, 330);
  assert.equal(updateStickDash(stick, 0.62, -0.62, 380), null);
});
