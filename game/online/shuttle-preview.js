import {clamp, integrate} from '../rules/physics.js';

// First fraction of a shot only. Avoid running a landing solver on the input frame.
// Speeds (horizontal, vertical) in m/s, in the local player's court coordinates.
const launch = {
  smash: [24, -4], jump: [24, -4], drive: [17, 1], push: [12, -1],
  drop: [8, 1], jumpDrop: [8, 1], slice: [11, 1], block: [6, 3],
  net: [3, 4], crossNet: [4, 4], clear: [13, 17], lift: [10, 14],
  short: [4, 5], long: [10, 14],
};

export function startPreview(seq, contact, type, aim, now, rtt) {
  if (!Object.hasOwn(launch, type)) return null;
  return {seq, contact, type, aim, expires: now + clamp(rtt + 120, 180, 420)};
}

// Returns just the displayed ball. A new authoritative stroke, including a partner's,
// or a missed swing ends prediction. Blend a positional offset onto the moving real ball.
export function previewBall(hit, real, seq, time, now) {
  if (!hit || hit.done) return real;
  // 12-16: a further stroke while easing onto the acknowledged one (the opponent already hit it back) ends the preview.
  if (hit.offset && hit.ackSeq !== undefined && seq !== hit.ackSeq) { hit.done = true; return real; }
  if (seq !== hit.seq || now >= hit.expires) {
    if (!hit.flight) { hit.done = true; return real; }
    if (!hit.offset) {
      // 12-16: bring the predicted flight up to now first - blending from last frame's spot froze the shuttle a frame.
      let catchUp = clamp(time-hit.time,0,.1);
      while (catchUp > 1e-6) { const step = Math.min(catchUp,1/120); integrate(hit.flight,step); catchUp -= step; }
      hit.time = Math.max(hit.time,time);
      hit.blendAt = now; hit.ackSeq = seq;
      hit.offset = {x: hit.flight.x-real.x, y: hit.flight.y-real.y, z: hit.flight.z-real.z};
    }
  }
  if (hit.offset) {
    const t = clamp((now-hit.blendAt)/170, 0, 1);   // 12-16: 100 ms read as a sharp turn
    if (t >= 1) { hit.done = true; return real; }
    const weight = 1-t*t*(3-2*t);
    return {...real, x: real.x+weight*hit.offset.x, y: real.y+weight*hit.offset.y, z: real.z+weight*hit.offset.z};
  }
  if (time < hit.contact && !hit.flight) return real;
  if (!hit.flight) {
    const [speed, vz] = launch[hit.type];
    const dx = 2*clamp(hit.aim,-1,1)-real.x, dy = Math.max(1,3-real.y);
    const scale = speed/Math.hypot(dx,dy);
    hit.flight = {x: real.x, y: real.y, z: real.z, vx: dx*scale, vy: dy*scale, vz};
    hit.time = time;
  }
  let remaining = clamp(time-hit.time,0,.32);
  while (remaining > 1e-6) {
    const step = Math.min(remaining,1/120);
    integrate(hit.flight,step);
    if (hit.flight.z < .05) { hit.flight.z = .05; hit.flight.vz = 0; }
    remaining -= step;
  }
  hit.time = Math.max(hit.time,time);
  return {...real,...hit.flight};
}
