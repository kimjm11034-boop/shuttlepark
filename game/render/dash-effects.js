function easeOutExpo(u) { return u >= 1 ? 1 : 1 - Math.pow(2, -9 * u); }

function drawChibi(ctx, x, y, s, lean, alpha = 1, tint = null) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.transform(1, 0, lean, 1, 0, 0);
  if (!tint) {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(0, 22 * s, 14 * s, 5 * s, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = tint || '#f8fafc';
  ctx.beginPath(); ctx.ellipse(-5 * s, 20 * s, 5 * s, 3.2 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(6 * s, 20 * s, 5 * s, 3.2 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = tint || '#259b8a';
  ctx.beginPath(); ctx.roundRect(-10 * s, -4 * s, 20 * s, 21 * s, 6 * s); ctx.fill();
  ctx.fillStyle = tint || '#f4c7a1';
  ctx.beginPath(); ctx.arc(0, -14 * s, 12 * s, 0, Math.PI * 2); ctx.fill();
  if (!tint) {
    ctx.fillStyle = '#231815';
    ctx.beginPath(); ctx.arc(0, -16 * s, 12.2 * s, Math.PI * .95, Math.PI * 2.05); ctx.fill();
  }
  ctx.restore();
}

function drawCourt(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#0f3c33'); g.addColorStop(1, '#196953');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = Math.max(1.2, w * .005);
  ctx.beginPath(); ctx.moveTo(w * .06, h * .78); ctx.lineTo(w * .94, h * .78); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w * .14, h * .46); ctx.lineTo(w * .86, h * .46); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w * .5, h * .46); ctx.lineTo(w * .5, h * .78); ctx.stroke();
}

export function drawTrail(ctx, id, local, distance, s, angle = 0) {
  const x0 = 0, y = 0, x1 = distance;
  const u = Math.min(1, local / .42), px = distance * easeOutExpo(u);
  const fade = Math.max(0, 1 - Math.max(0, local - .12) / .78);
  if (fade > 0.01) {
    ctx.save();
    if (id === 'wind') {
      // 1. Aero Wind Cut: takeoff sonic ring + 3 crisp mint/white wind streaks
      ctx.strokeStyle = `rgba(167,243,208,${fade * .85})`;
      ctx.lineWidth = 2.6 * s;
      ctx.beginPath();
      ctx.ellipse(x0, y + 6 * s, (6 + (1 - fade) * 14) * s, (14 + (1 - fade) * 16) * s, 0, 0, Math.PI * 2);
      ctx.stroke();
      const ys = [-14, 2, 16];
      ys.forEach((dy, k) => {
        const grd = ctx.createLinearGradient(x0, 0, px, 0);
        grd.addColorStop(0, 'rgba(94,240,196,0)');
        grd.addColorStop(0.55, `rgba(94,240,196,${fade * .75})`);
        grd.addColorStop(1, `rgba(255,255,255,${fade * .95})`);
        ctx.strokeStyle = grd;
        ctx.lineWidth = (k === 1 ? 3.2 : 2.1) * s;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x0 + (k * 8) * s, y + dy * s);
        ctx.lineTo(px - 8 * s, y + dy * s);
        ctx.stroke();
      });
    } else if (id === 'skid') {
      // 2. Gym Court Friction Sparks & Skid Marks
      ctx.strokeStyle = `rgba(255,255,255,${fade * .45})`;
      ctx.lineWidth = 3 * s; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x0 - 4 * s, y + 18 * s); ctx.lineTo(x0 + (px - x0) * .65, y + 18 * s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x0 + 3 * s, y + 23 * s); ctx.lineTo(x0 + (px - x0) * .58, y + 23 * s); ctx.stroke();
      // Dust puffs
      for (let k = 0; k < 5; k++) {
        const pu = Math.min(1, local / 0.55);
        ctx.fillStyle = `rgba(241,245,249,${fade * .38})`;
        ctx.beginPath();
        ctx.arc(x0 + k * 7 * s - pu * 14 * s, y + 18 * s - pu * (4 + k * 2) * s, (4 + pu * 6) * s, 0, Math.PI * 2);
        ctx.fill();
      }
      // Friction sparks
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 8; k++) {
        const sp = Math.min(1, local / 0.45);
        const ang = Math.PI + (k - 3.5) * 0.22;
        const sx = x0 + Math.cos(ang) * sp * (24 + k * 4) * s;
        const sy = y + 19 * s + Math.sin(ang) * sp * 16 * s - sp * 6 * s;
        ctx.fillStyle = k % 2 ? `rgba(254,240,138,${(1 - sp) * .95})` : `rgba(251,146,60,${(1 - sp) * .9})`;
        ctx.beginPath(); ctx.arc(sx, sy, 2.5 * s * (1 - sp * .5), 0, Math.PI * 2); ctx.fill();
      }
    } else if (id === 'phantom') {
      // 3. Phantom Afterimage (3 translucent cyan silhouettes)
      [0.18, 0.46, 0.74].forEach((frac, k) => {
        if (u > frac * 0.6) {
          const gx = x0 + (x1 - x0) * easeOutExpo(Math.min(1, frac));
          const al = Math.max(0, fade * (0.28 + k * 0.16));
          ctx.save(); ctx.translate(gx, y + 18 * s); ctx.rotate(-angle);
          drawChibi(ctx, 0, -18 * s, s, 0.26, al, k === 2 ? '#5eead4' : '#38bdf8');
          ctx.restore();
        }
      });
    } else if (id === 'boost') {
      // 4. Arcade Boost Chevrons (>>>) on court floor
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 3; k++) {
        const cx = x0 + (x1 - x0) * (0.16 + k * 0.24);
        const lit = Math.max(0, fade * (1 - Math.abs(u - (0.2 + k * 0.24)) * 1.4));
        ctx.strokeStyle = k === 2 ? `rgba(254,240,138,${Math.max(fade * .45, lit)})` : `rgba(56,189,248,${Math.max(fade * .45, lit)})`;
        ctx.lineWidth = 4 * s; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - 9 * s, y + 8 * s);
        ctx.lineTo(cx + 5 * s, y + 18 * s);
        ctx.lineTo(cx - 9 * s, y + 28 * s);
        ctx.stroke();
      }
    } else if (id === 'feather') {
      // 5. Shuttle Feather Wake Burst
      ctx.strokeStyle = `rgba(255,255,255,${fade * .32})`;
      ctx.lineWidth = 2.2 * s;
      ctx.beginPath();
      ctx.moveTo(x0, y + 10 * s);
      ctx.quadraticCurveTo((x0 + px) * .5, y - 4 * s, px - 6 * s, y + 6 * s);
      ctx.stroke();
      for (let k = 0; k < 6; k++) {
        const fu = Math.min(1, local / 0.85);
        const fx = x0 + (px - x0) * (0.1 + k * 0.14) - fu * 12 * s;
        const fy = y + ((k % 3) - 1) * 12 * s - Math.sin(fu * Math.PI) * 14 * s + fu * 6 * s;
        ctx.save();
        ctx.translate(fx, fy);
        ctx.rotate(-0.6 + k * 0.55 + fu * 2.1);
        ctx.fillStyle = `rgba(255,255,255,${fade * .92})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, 7 * s, 2.5 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(148,163,184,${fade * .7})`;
        ctx.lineWidth = 0.8 * s;
        ctx.beginPath(); ctx.moveTo(-6 * s, 0); ctx.lineTo(6 * s, 0); ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }
}

export function previewDash(canvas, id) {
  const ctx = canvas.getContext('2d');
  const start = performance.now();
  function frame(now) {
    if (!canvas.isConnected || !ctx) return;
    const w = canvas.width, h = canvas.height, scale = h / 140;
    const age = ((now - start) / 1000) % 1.65;
    const u = Math.min(1, age / .42);
    drawCourt(ctx, w, h);
    ctx.save();
    ctx.translate(w * .22, h * .62);
    drawTrail(ctx, id, age, w * .56, scale);
    drawChibi(ctx, w * .56 * easeOutExpo(u), 0, scale, age < .42 ? .34 * (1 - u * .7) : 0);
    ctx.restore();
    requestAnimationFrame(frame);
  }
  frame(start);
}
