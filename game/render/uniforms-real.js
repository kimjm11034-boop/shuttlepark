// Procedural realistic BWF pro-tour badminton jersey textures (user 12-27).
// Shared by shop turntable (club-player.glb via figure.js) and live match court (reach-figure.js).
import * as T from 'three';

const TAU = Math.PI * 2;
const cache = new Map();

export function applyCylUV(geo) {
  if (!geo?.attributes?.position) return;
  geo.computeBoundingBox();
  const bb = geo.boundingBox, pos = geo.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  const dy = Math.max(0.001, bb.max.y - bb.min.y);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    // Center u = 0.5 at front chest (-Z)
    uvs[i * 2] = Math.atan2(x, -z) / TAU + 0.5;
    uvs[i * 2 + 1] = (y - bb.min.y) / dy;
  }
  geo.setAttribute('uv', new T.BufferAttribute(uvs, 2));
}

function texOf(c, srgb = true) {
  const t = new T.CanvasTexture(c);
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function getJerseyTextures(pattern) {
  if (!pattern || typeof document === 'undefined') return null;
  if (cache.has(pattern)) return cache.get(pattern);
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const b = document.createElement('canvas'); b.width = b.height = 512;
  const x = c.getContext('2d'), bx = b.getContext('2d');
  if (!x || !bx) return null;

  // Athletic micro-mesh fabric bump map
  bx.fillStyle = '#808080'; bx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 6) for (let i = 0; i < 512; i += 6) {
    bx.fillStyle = ((i + y) % 12 === 0) ? '#9e9e9e' : '#646464';
    bx.fillRect(i, y, 3, 3);
  }

  const drawCollar = (col, accent = null) => {
    x.fillStyle = col; x.fillRect(0, 0, 512, 26);
    x.beginPath(); x.moveTo(205, 0); x.lineTo(256, 76); x.lineTo(307, 0); x.closePath();
    x.lineWidth = 14; x.strokeStyle = col; x.stroke();
    if (accent) {
      x.beginPath(); x.moveTo(214, 0); x.lineTo(256, 63); x.lineTo(298, 0);
      x.lineWidth = 5; x.strokeStyle = accent; x.stroke();
    }
  };
  const drawCrest = (color, bg = null) => {
    x.save(); x.translate(306, 134);
    if (bg) { x.fillStyle = bg; x.beginPath(); x.roundRect(-24, -15, 48, 30, 6); x.fill(); }
    x.fillStyle = color; x.font = 'italic 900 22px "Segoe UI",Arial,sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('SP', 0, 1);
    x.restore();
  };
  const drawSideMesh = col => {
    x.fillStyle = col;
    for (const sx of [128, 384]) {
      for (let y = 130; y < 480; y += 16) for (let dx = -16; dx <= 16; dx += 12) {
        x.beginPath(); x.arc(sx + dx, y, 2.6, 0, TAU); x.fill();
      }
    }
  };

  if (pattern === 'taegeuk') {
    const g = x.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#0f204b'); g.addColorStop(1, '#162f6e');
    x.fillStyle = g; x.fillRect(0, 0, 512, 512);
    x.fillStyle = '#e11d48';
    x.beginPath(); x.moveTo(130, 310); x.quadraticCurveTo(240, 210, 390, 140); x.lineTo(390, 205); x.quadraticCurveTo(250, 275, 130, 370); x.closePath(); x.fill();
    x.fillStyle = '#2563eb';
    x.beginPath(); x.moveTo(130, 380); x.quadraticCurveTo(255, 290, 390, 225); x.lineTo(390, 285); x.quadraticCurveTo(255, 350, 130, 440); x.closePath(); x.fill();
    x.strokeStyle = 'rgba(255,255,255,0.75)'; x.lineWidth = 4;
    x.beginPath(); x.moveTo(130, 302); x.quadraticCurveTo(240, 202, 390, 132); x.stroke();
    drawCollar('#f8fafc', '#e11d48'); drawCrest('#fbbf24');
  } else if (pattern === 'thunder') {
    x.fillStyle = '#14171f'; x.fillRect(0, 0, 512, 512);
    x.fillStyle = '#1e293b';
    x.beginPath(); x.moveTo(110, 170); x.lineTo(390, 90); x.lineTo(390, 320); x.lineTo(110, 410); x.closePath(); x.fill();
    x.fillStyle = '#a3e635';
    x.beginPath(); x.moveTo(145, 250); x.lineTo(275, 165); x.lineTo(245, 240); x.lineTo(365, 185); x.lineTo(230, 315); x.lineTo(260, 245); x.closePath(); x.fill();
    x.fillStyle = '#22d3ee';
    x.beginPath(); x.moveTo(140, 330); x.lineTo(375, 245); x.lineTo(375, 265); x.lineTo(140, 355); x.closePath(); x.fill();
    drawSideMesh('rgba(163,230,53,0.38)'); drawCollar('#a3e635', '#22d3ee'); drawCrest('#ffffff', '#0f172a');
  } else if (pattern === 'sakura') {
    const g = x.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#fff7fb'); g.addColorStop(.52, '#fbcfe8'); g.addColorStop(1, '#f472b6');
    x.fillStyle = g; x.fillRect(0, 0, 512, 512);
    x.fillStyle = 'rgba(255,255,255,0.45)';
    x.beginPath(); x.moveTo(120, 260); x.quadraticCurveTo(260, 170, 400, 290); x.lineTo(400, 370); x.quadraticCurveTo(260, 250, 120, 340); x.closePath(); x.fill();
    const petals = [[190,190,.4],[235,245,-.5],[290,210,.8],[325,295,-.3],[215,320,.6],[275,345,-.8],[175,280,.2]];
    for (const [px, py, rot] of petals) {
      x.save(); x.translate(px, py); x.rotate(rot);
      x.fillStyle = '#ffffff'; x.beginPath(); x.ellipse(0, 0, 14, 7, 0, 0, TAU); x.fill();
      x.fillStyle = '#f43f5e'; x.globalAlpha = .45; x.beginPath(); x.ellipse(3, 0, 8, 4, 0, 0, TAU); x.fill();
      x.restore();
    }
    drawCollar('#be185d', '#fde68a'); drawCrest('#9d174d');
  } else if (pattern === 'blaze') {
    const g = x.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#991b1b'); g.addColorStop(.55, '#dc2626'); g.addColorStop(1, '#450a0a');
    x.fillStyle = g; x.fillRect(0, 0, 512, 512);
    for (let k = 0; k < 3; k++) {
      const yy = 175 + k * 68;
      x.fillStyle = k === 1 ? '#fbbf24' : '#f97316';
      x.beginPath(); x.moveTo(130, yy); x.lineTo(256, yy + 74); x.lineTo(382, yy); x.lineTo(382, yy + 24); x.lineTo(256, yy + 98); x.lineTo(130, yy + 24); x.closePath(); x.fill();
    }
    drawCollar('#111827', '#fbbf24'); drawCrest('#fde68a');
  } else if (pattern === 'aqua') {
    const g = x.createLinearGradient(0, 0, 512, 512);
    g.addColorStop(0, '#0284c7'); g.addColorStop(.5, '#38bdf8'); g.addColorStop(1, '#2dd4bf');
    x.fillStyle = g; x.fillRect(0, 0, 512, 512);
    x.fillStyle = '#f8fafc';
    x.beginPath(); x.moveTo(120, 100); x.lineTo(380, 220); x.lineTo(380, 290); x.lineTo(120, 170); x.closePath(); x.fill();
    x.fillStyle = '#0f172a';
    x.beginPath(); x.moveTo(120, 175); x.lineTo(380, 295); x.lineTo(380, 312); x.lineTo(120, 192); x.closePath(); x.fill();
    drawSideMesh('rgba(255,255,255,0.55)'); drawCollar('#0f172a', '#5eead4'); drawCrest('#0f172a');
  } else if (pattern === 'champgold') {
    x.fillStyle = '#111318'; x.fillRect(0, 0, 512, 512);
    const gg = x.createLinearGradient(140, 120, 370, 380);
    gg.addColorStop(0, '#b48324'); gg.addColorStop(.5, '#fde68a'); gg.addColorStop(1, '#ca8a04');
    x.strokeStyle = gg; x.lineWidth = 16;
    x.beginPath(); x.moveTo(140, 165); x.lineTo(256, 265); x.lineTo(372, 165); x.stroke();
    x.lineWidth = 7;
    x.beginPath(); x.moveTo(140, 210); x.lineTo(256, 310); x.lineTo(372, 210); x.stroke();
    x.fillStyle = 'rgba(212,175,90,0.22)'; x.fillRect(105, 0, 32, 512); x.fillRect(375, 0, 32, 512);
    drawCollar('#d4af5a', '#111318'); drawCrest('#fde68a');
  } else if (pattern === 'clubpolo') {
    x.fillStyle = '#124e41'; x.fillRect(0, 0, 512, 512);
    x.fillStyle = '#fbf7ec'; x.fillRect(0, 175, 512, 28);
    x.fillStyle = '#f59e0b'; x.fillRect(0, 208, 512, 12);
    x.fillStyle = '#fbf7ec'; x.fillRect(0, 225, 512, 10);
    x.fillStyle = '#fbf7ec'; x.fillRect(0, 0, 512, 34); x.fillRect(242, 30, 28, 86);
    x.fillStyle = '#124e41';
    x.beginPath(); x.arc(256, 56, 5, 0, TAU); x.arc(256, 90, 5, 0, TAU); x.fill();
    drawCrest('#fde68a');
  } else if (pattern === 'aurora') {
    x.fillStyle = '#f8f7f4'; x.fillRect(0, 0, 512, 512);
    for (const [col, yy] of [['#a5f3fc', 160], ['#c4b5fd', 215], ['#fbcfe8', 270], ['#fde68a', 325]]) {
      x.fillStyle = col; x.globalAlpha = 0.72;
      x.beginPath(); x.moveTo(0, yy); x.bezierCurveTo(160, yy - 55, 340, yy + 55, 512, yy); x.lineTo(512, yy + 48); x.bezierCurveTo(340, yy + 103, 160, yy - 7, 0, yy + 48); x.closePath(); x.fill();
    }
    x.globalAlpha = 1;
    drawCollar('#c9a24e', '#ffffff'); drawCrest('#b48324');
  } else {
    return null;
  }

  const out = {map: texOf(c, true), bumpMap: texOf(b, false)};
  cache.set(pattern, out);
  return out;
}
