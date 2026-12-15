// 12-16 Seoul relay fallback: a match socket through the relay that does not open is replaced by the same request on
// the Worker's own address (wsDirect), and the next match skips the relay for a while.
import test from 'node:test';
import assert from 'node:assert/strict';
import {directSocket} from '../server/src/placement.js';

const opened = [];
class FakeSocket {
  constructor(url) { this.url = url; this.listeners = {}; opened.push(url);
    setTimeout(() => url.startsWith('wss://relay') ? this.fire('close', {code: 1006}) : (this.fire('open'), this.onmessage?.({data: JSON.stringify({t: 'matched', code: 'ABCDE', via: url})})), 5); }
  addEventListener(t, f) { (this.listeners[t] ??= []).push(f); }
  fire(t, e = {}) { this['on' + t]?.(e); for (const f of this.listeners[t] ?? []) f(e); }
  send() {} close() {}
}
const store = new Map();
globalThis.sessionStorage = {getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v)};
globalThis.localStorage = globalThis.sessionStorage;
globalThis.WebSocket = FakeSocket;
globalThis.fetch = async url => ({ok: true, json: async () => String(url).includes('/api/edge') ? {colo: 'ICN'}
  : {ticket: 'T', ws: 'wss://relay.test/ws/queue?mode=singles', wsDirect: 'wss://direct.test/ws/queue?mode=singles'}});
const {findMatch, socketBase} = await import('../game/online/online.js');

test('a relay socket that closes before opening falls back to the Worker directly, and is skipped next time', async () => {
  const m = await findMatch({mode: 'singles', name: 'a'}, {});
  assert.equal(m.code, 'ABCDE');
  assert.ok(m.via.startsWith('wss://direct.test/ws/queue?mode=singles&t=T'));
  assert.deepEqual(opened.map(u => u.split('/')[2]), ['relay.test', 'direct.test']);
  assert.equal(socketBase({ws: 'wss://relay.test/x', wsDirect: 'wss://direct.test/x'}), 'wss://direct.test/x');
  assert.equal(socketBase({ws: 'wss://only.test/x'}), 'wss://only.test/x');
});

test('the server adds wsDirect only when the relay is on', () => {
  assert.deepEqual(directSocket('https://w.test/api/room/create', {}, '/ws/room/ABCDE'), {});
  assert.deepEqual(directSocket('https://w.test/api/room/create', {SEOUL_RELAY_ORIGIN: 'https://r.test'}, '/ws/room/ABCDE'), {wsDirect: 'wss://w.test/ws/room/ABCDE'});
});

test('a match room through a dead relay is joined on the Worker directly, without a "connection lost"', async () => {
  globalThis.performance ??= {now: () => Date.now()};
  globalThis.addEventListener ??= () => {}; globalThis.document ??= {addEventListener() {}, visibilityState: 'visible'};
  store.clear(); opened.length = 0;
  const {connectOnline} = await import('../game/online/online.js');
  const seen = [];
  const net = await connectOnline({mode: 'matched', matched: {code: 'ABCDE', ticket: 'T', ws: 'wss://relay.test/ws/room/ABCDE', wsDirect: 'wss://direct.test/ws/room/ABCDE'}},
    {matched: m => seen.push(m.via), closed: () => seen.push('closed')});
  await new Promise(r => setTimeout(r, 40));
  assert.deepEqual(opened.map(u => u.split('/')[2]), ['relay.test', 'direct.test']);
  assert.ok(!seen.includes('closed'));
  assert.equal(net.wsUrl, 'wss://direct.test/ws/room/ABCDE');
  net.close();
});
