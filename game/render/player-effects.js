import {Vector3} from 'three';
import {drawTrail} from './dash-effects.js';

// Project onto the same camera as the racket and shoes, including the smash camera kick.
export function createPlayerEffects(canvas, camera) {
  const overlay = document.createElement('canvas');
  overlay.className = 'player-fx-overlay';
  overlay.setAttribute('aria-hidden', 'true');
  Object.assign(overlay.style, {position:'absolute', inset:'0', width:'100%', height:'100%', pointerEvents:'none', zIndex:'1'});
  canvas.after(overlay);
  const ctx = overlay.getContext('2d'), point = new Vector3();
  const trails = new Map();
  let dirty = false;
  function pixel() {
    point.project(camera);
    return {x:(point.x + 1) * overlay.width / 2, y:(1 - point.y) * overlay.height / 2, z:point.z};
  }
  function ground(x, y, height = 0) {
    point.set(x, height, -y);
    return pixel();
  }
  function solar(racket, outline, time) {
    point.set(0, 0, 0).applyMatrix4(racket.matrixWorld);
    const hand = pixel();
    if (Math.abs(hand.z) > 1) return;
    const rim = outline.map(v => { point.copy(v).applyMatrix4(racket.matrixWorld); return pixel(); });
    const scale = Math.max(.1, Math.hypot(rim[0].x - hand.x, rim[0].y - hand.y) / 82);
    const radius = 30 * scale * (.85 + .18 * Math.sin(time * 9));
    ctx.save();
    ctx.translate(hand.x, hand.y);
    const halo = ctx.createRadialGradient(0, 0, 0, 0, -2 * scale, radius);
    halo.addColorStop(0, '#fff4aaf2'); halo.addColorStop(.42, '#ff941eb8');
    halo.addColorStop(.8, '#f43f5e47'); halo.addColorStop(1, '#f43f5e00');
    ctx.fillStyle = halo;
    ctx.fillRect(-radius, -radius - 2 * scale, radius * 2, radius * 2 + 2 * scale);
    const wave = (time * 1.4) % 1;
    ctx.strokeStyle = `rgba(254,240,138,${(1 - wave) * .75})`;
    ctx.lineWidth = 2 * scale;
    ctx.beginPath(); ctx.arc(0, 0, (10 + wave * 20) * scale, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const age = (i * .618 + time * (.85 + (i % 3) * .17)) % 1;
      ctx.globalAlpha = (1 - age) * .92;
      ctx.fillStyle = age < .35 ? '#fef9c3' : '#fb923c';
      ctx.beginPath(); ctx.arc(Math.sin(2.4 * i + time * 5) * (9 + age * 8) * scale,
        -age * 58 * scale, (3 - age * 2) * scale, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = `rgba(253,224,71,${.55 + .35 * Math.sin(time * 8)})`;
    ctx.lineWidth = 3 * scale; ctx.shadowColor = '#fb923c'; ctx.shadowBlur = 8 * scale;
    ctx.beginPath();
    rim.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath(); ctx.stroke(); ctx.restore();
  }
  function dash(seat, id, x, y, dx, dy) {
    const length = Math.hypot(dx, dy);
    if (id && id !== 'none' && length > 0) {
      trails.set(seat, {id, x, y, dx:dx / length, dy:dy / length, start:performance.now() / 1000});
    }
  }
  function render(s, rackets, ownRing, otherRing, time) {
    if (!ctx) return;
    const playing = s.phase === 'rally' || s.phase === 'serve';
    if (!playing) trails.clear();
    for (const [seat, fx] of trails) if (time - fx.start >= .9) trails.delete(seat);
    const full = playing && rackets.some((r, id) => r?.visible && (id ? s.gauges?.[id] : s.gauge) >= 100);
    if (!full && !trails.size && !dirty) return;
    if (full || trails.size) {
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (overlay.width !== w) overlay.width = w;
      if (overlay.height !== h) overlay.height = h;
    }
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    dirty = Boolean(full || trails.size);
    if (full) rackets.forEach((r, id) => {
      if (r?.visible && (id ? s.gauges?.[id] : s.gauge) >= 100) solar(r, id ? otherRing : ownRing, time + id * .13);
    });
    for (const fx of trails.values()) {
      const origin = ground(fx.x, fx.y), end = ground(fx.x + fx.dx * 1.5, fx.y + fx.dy * 1.5);
      if (Math.abs(origin.z) > 1 || Math.abs(end.z) > 1) continue;
      const hip = ground(fx.x, fx.y, .60), scale = Math.max(.12, Math.abs(origin.y - hip.y) / 22);
      const angle = Math.atan2(end.y - origin.y, end.x - origin.x);
      ctx.save(); ctx.translate(origin.x, origin.y); ctx.rotate(angle);
      ctx.translate(0, -18 * scale);
      drawTrail(ctx, fx.id, Math.max(0, time - fx.start), Math.hypot(end.x - origin.x, end.y - origin.y), scale, angle);
      ctx.restore();
    }
  }
  return {dash, render, reset:() => trails.clear()};
}
