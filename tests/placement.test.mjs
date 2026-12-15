// 12-15 room placement: a room goes to the region where its slowest player is fastest. Korea Telecom enters Cloudflare
// at LAX (measured 12-15: apac room 294 ms, wnam room 160 ms), other Korean ISPs at ICN.
import test from 'node:test';
import assert from 'node:assert/strict';
import {regionFor, placeRoom, edgeGroup} from '../server/src/placement.js';
import {Queue} from '../server/src/queue.js';

test('regionFor: Asian edges stay in apac, LA-routed players get a US-west room', () => {
  assert.equal(regionFor([]), 'apac');
  assert.equal(regionFor([null, undefined, '']), 'apac');
  assert.equal(regionFor(['ICN']), 'apac');
  assert.equal(regionFor(['ICN', 'NRT']), 'apac');
  assert.equal(regionFor(['LAX']), 'wnam');
  assert.equal(regionFor(['LAX', 'LAX']), 'wnam');
  // One player at ICN, one at LAX: apac costs the LAX player 300 ms, wnam costs the ICN player 160 ms.
  assert.equal(regionFor(['ICN', 'LAX']), 'wnam');
  assert.equal(regionFor(['FRA']), 'apac');   // unknown group: apac
  assert.equal(regionFor(['lax', 'x', 42]), 'apac');   // malformed values are ignored
  assert.equal(edgeGroup('SJC'), 'usWest');
  assert.deepEqual(placeRoom(['LAX']), {locationHint: 'wnam'});
});

test('quick match places the room from the players\' own edges', async () => {
  const hints = [];
  const env = {TICKET_SECRET: 's', ROOMS: {idFromName: c => c, get: (code, opt) => { hints.push(opt?.locationHint); return {fetch: async () => Response.json({})}; }}};
  const q = new Queue({}, env);
  const player = (name, edge) => ({name, edge, account: null, target: 21, since: Date.now(), base: 'ws://x', mode: 'singles', ws: {send() {}, close() {}}});
  q.waiting.singles.push(player('a', 'LAX'), player('b', 'LAX'));
  await q.match('singles');
  q.waiting.singles.push(player('c', 'ICN'), player('d', 'ICN'));
  await q.match('singles');
  assert.deepEqual(hints, ['wnam', 'apac']);
});
