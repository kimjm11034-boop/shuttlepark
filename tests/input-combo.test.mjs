import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, defaults, keptGrade } from '../game/rules/simulation.js';
import { mirrorState } from '../game/online/online.js';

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
