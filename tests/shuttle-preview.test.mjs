import test from 'node:test';
import assert from 'node:assert/strict';
import {startPreview,previewBall} from '../game/online/shuttle-preview.js';
import {matchSocketBase} from '../server/src/placement.js';

const incoming=Object.freeze({x:.4,y:-3,z:2.1,vx:0,vy:-10,vz:-2});
test('own shot moves forward at contact before the next snapshot and leaves the server sample intact',()=>{
  const hit=startPreview(4,1,'smash',0,0,170);
  assert.equal(previewBall(hit,incoming,4,.95,0),incoming);
  assert.equal(previewBall(hit,incoming,4,1,30).y,incoming.y);
  const flight=previewBall(hit,incoming,4,1.05,80);
  assert.ok(flight.y>incoming.y && flight.z<incoming.z);
  const acknowledged={...incoming,y:-1};
  // 12-16: the first corrected frame carries on from the predicted flight (no frozen frame): a small step forward.
  const first=previewBall(hit,acknowledged,5,1.06,90).y-flight.y;
  assert.ok(first>0 && first<.5, String(first));
  assert.equal(previewBall(hit,acknowledged,5,1.2,265),acknowledged);   // eased over 170 ms (12-16)
});
test('a missed swing converges on the moving authority and pre-contact acknowledgements skip prediction',()=>{
  const hit=startPreview(2,1,'clear',1,0,300);
  previewBall(hit,incoming,2,1,0);
  previewBall(hit,incoming,2,1.05,50);
  previewBall(hit,incoming,2,1.3,425);
  assert.equal(previewBall(hit,incoming,2,1.4,600),incoming);
  const early=startPreview(2,1,'clear',0,0,200);
  assert.equal(previewBall(early,incoming,3,.9,40),incoming);
  assert.ok(early.done);
});
test('match sockets use the existing route until a secure relay origin is set',()=>{
  assert.equal(matchSocketBase('http://localhost:8797/api/room/create',{}),'ws://localhost:8797');
  assert.equal(matchSocketBase('https://worker.test/api',{SEOUL_RELAY_ORIGIN:'https://relay.test'}),'wss://relay.test');
  assert.throws(()=>matchSocketBase('https://worker.test',{SEOUL_RELAY_ORIGIN:'http://relay.test'}));
});
