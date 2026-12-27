// Real badminton shoes for the game (user 12-28): the light game version of docs/racket-head/shoe-real-5.html.
// Same last (side view fitted to the Mizuno-type reference, top view to the Yonex-type reference, 7 % shorter),
// same five quality tiers, but: smaller canvases (colour + bump only), far fewer grid segments, laces / eyelets /
// lace tips merged into one mesh each, no transmission, and MeshStandardMaterial except the iridescent parts.
// Every shop shoe has a look here: the five tier designs as their own items, and the seven older shoes re-drawn on one
// of the five constructions in their own colours (names, stats and prices unchanged).
// Frame of the returned shoe: toe toward -Z, sole on y = 0, origin at the ankle, outer (lateral) side toward +X for the
// right foot; the left foot is the mirror image. Geometry and textures are built once per look and shared.
import * as T from 'three';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- Fixed last (units: shoe length = 1); x heel (0) to toe (1), y up, +z lateral side of a right shoe ----------
function curve(pts) {
  return u => {
    const n = pts.length; if (u <= pts[0][0]) return pts[0][1]; if (u >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0; while (u > pts[i + 1][0]) i++;
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], t = (u - x0) / (x1 - x0), d = x1 - x0;
    const m0 = i > 0 ? (y1 - pts[i - 1][1]) / (x1 - pts[i - 1][0]) * d : y1 - y0, m1 = i < n - 2 ? (pts[i + 2][1] - y0) / (pts[i + 2][0] - x0) * d : y1 - y0, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * m1;
  };
}
const WL = curve([[0, .125], [.15, .125], [.23, .125], [.31, .122], [.4, .125], [.48, .142], [.565, .162], [.65, .172], [.73, .172], [.82, .167], [.9, .152], [1, .15]]);
const WM = curve([[0, .139], [.15, .139], [.23, .145], [.31, .15], [.4, .156], [.48, .159], [.565, .159], [.65, .159], [.73, .159], [.82, .156], [.9, .146], [1, .145]]);
const TH = curve([[0, .104], [.25, .097], [.5, .078], [.72, .062], [.9, .055], [1, .052]]);
const HT = curve([[0, .258], [.06, .27], [.12, .25], [.2, .212], [.27, .208], [.33, .24], [.38, .272], [.45, .268], [.55, .236], [.65, .198], [.75, .16], [.82, .128], [.9, .096], [1, .07]]);
const rr = u => { let k = 1; if (u < .1) k *= Math.sqrt(Math.max(0, 1 - ((.1 - u) / .1) ** 2)); if (u > .88) k *= Math.sqrt(Math.max(0, 1 - ((u - .88) / .12) ** 2)); return Math.max(k, 1e-4); };
const yb = u => .06 * Math.pow(sstep(.68, 1, u), 1.5) + .014 * (1 - sstep(0, .12, u)) ** 2;
const yt = u => yb(u) + TH(u);
const sideW = (u, s) => (s > 0 ? WL(u) : WM(u)) * rr(u);
const COL_C = .215, COL_R = .16;
const collarHalf = u => { const q = (u - COL_C) / COL_R; return Math.abs(q) < 1 ? .135 * Math.pow(1 - q * q, .5) : 0; };
const THROAT = [.36, .765];
const throatHalf = u => u < THROAT[0] || u > THROAT[1] ? 0 : .055 * (1 - sstep(.71, THROAT[1], u));
const openHalf = u => Math.max(collarHalf(u), throatHalf(u));
function upperP(u, t, o = V()) {
  const th = Math.PI * (1 - t), c = Math.cos(th), s = Math.max(0, Math.sin(th)), sd = c >= 0 ? 1 : -1;
  let w = (sd > 0 ? WL(u) : WM(u)) * .99 * (1 + .05 * Math.sin(Math.PI * clamp(u / .22, 0, 1)) * Math.pow(s, .8)), h = HT(u), nose = 0;
  if (u < .1) w *= Math.sqrt(Math.max(0, 1 - ((.1 - u) / .1) ** 2));
  if (u > .8) { const a = (u - .8) / .2, k = Math.pow(Math.max(0, 1 - a ** 2.6), 1 / 2.6); w *= k; h *= k; nose = .032 * (1 - k); }
  const x = u + .075 * Math.pow(s, 1.5) * (1 - sstep(0, .28, u));
  return o.set(x, yt(u) - .003 + (h + nose) * Math.pow(s, .52), sd * w * Math.pow(Math.abs(c), .68));
}
function upperH(u) { let h = HT(u), nose = 0; if (u > .8) { const a = (u - .8) / .2, k = Math.pow(Math.max(0, 1 - a ** 2.6), 1 / 2.6); h *= k; nose = .032 * (1 - k); } return h + nose; }
const dAt = (u, wh) => .5 - Math.asin(Math.min(1, Math.pow(Math.max(0, wh) / Math.max(upperH(u), 1e-4), 1 / .52))) / Math.PI;
const WRAP = curve([[0, .02], [.1, .022], [.2, .024], [.32, .016], [.44, .024], [.56, .019], [.67, .02], [.79, .013], [.9, .012], [1, .012]]);
const wrapH = (u, s) => WRAP(u) * (s < 0 ? 1.12 : 1);
const _a = V(), _b = V(), _c = V(), _d = V(), _ctr = V();
function upperN(u, t, o = V()) {
  const e = .002;
  upperP(clamp(u + e, 0, 1), t, _a); upperP(clamp(u - e, 0, 1), t, _b); _a.sub(_b); upperP(u, clamp(t + e, 0, 1), _c); upperP(u, clamp(t - e, 0, 1), _d); _c.sub(_d);
  o.crossVectors(_c, _a).normalize(); upperP(u, t, _b); const out = _b.sub(_ctr.set(u, yt(u) + .06, 0)); if (o.dot(out) < 0) o.negate(); return o;
}
// normal for offset layers; near the heel point the side normal is faded so the two halves do not split apart
function layerN(u, t, o) { upperN(Math.max(u, .012), t, o); if (u < .012) o.setZ(o.z * u / .012).normalize(); return o; }

// ---------- Painter: one drawing in the full-size uv map feeds a colour and a bump canvas ----------
const GW = 2048, GH = 1024;
class Painter {
  constructor(w, h, rect = [0, 1, 0, 1], gw = GW, gh = GH) {
    this.layers = {};
    for (const k of ['c', 'b']) {
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d');
      const sx = w / ((rect[1] - rect[0]) * gw), sy = h / ((rect[3] - rect[2]) * gh); x.setTransform(sx, 0, 0, sy, -rect[0] * gw * sx, -rect[2] * gh * sy); this.layers[k] = x;
    }
    this.base(null, .5);
  }
  g(v) { const n = Math.round(clamp(v, 0, 1) * 255); return `rgb(${n},${n},${n})`; }
  base(c, _r, b = .5) { const L = this.layers; if (c) { L.c.fillStyle = c; L.c.fillRect(-1e4, -1e4, 3e4, 3e4); } L.b.fillStyle = this.g(b); L.b.fillRect(-1e4, -1e4, 3e4, 3e4); }
  fill(path, {c, b, alpha = 1} = {}) {
    for (const [k, v] of [['c', c], ['b', b]]) {
      if (v === undefined || v === null) continue; const x = this.layers[k]; x.save(); x.globalAlpha = alpha;
      x.fillStyle = k === 'c' ? (typeof v === 'function' ? v(x) : v) : this.g(v); x.beginPath(); path(x); x.fill(); x.restore();
    }
  }
  stroke(path, {c, b, w = 4, dash = null, cap = 'round', alpha = 1, bw} = {}) {
    for (const [k, v] of [['c', c], ['b', b]]) {
      if (v === undefined || v === null) continue; const x = this.layers[k]; x.save(); x.globalAlpha = alpha;
      x.strokeStyle = k === 'c' ? (typeof v === 'function' ? v(x) : v) : this.g(v); x.lineWidth = k === 'b' && bw ? bw : w; x.lineCap = cap; x.lineJoin = 'round';
      if (dash) x.setLineDash(dash); x.beginPath(); path(x); x.stroke(); x.restore();
    }
  }
  clip(path, fn) { for (const x of Object.values(this.layers)) { x.save(); x.beginPath(); path(x); x.clip(); } fn(); for (const x of Object.values(this.layers)) x.restore(); }
  stitch(path, col, {w = 2.4, dash = [7, 5]} = {}) { this.stroke(path, {b: .34, w: w + 2.5}); this.stroke(path, {c: col, b: .6, w, dash, cap: 'butt'}); }
  text(str, x, y, {font = '700 40px system-ui', c, b, rot = 0, flip = false, align = 'center', spacing = 0} = {}) {
    for (const [k, v] of [['c', c], ['b', b]]) {
      if (v === undefined || v === null) continue; const L = this.layers[k]; L.save();
      L.translate(x, y); L.rotate(rot + (flip ? Math.PI : 0)); L.font = font; L.textAlign = align; L.textBaseline = 'middle'; if (spacing) L.letterSpacing = spacing + 'px';
      L.fillStyle = k === 'c' ? v : this.g(v); L.fillText(str, 0, 0); L.restore();
    }
  }
  tex(wrapS = false) {
    const mk = (cv, srgb) => { const t = new T.CanvasTexture(cv); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; if (wrapS) t.wrapS = T.RepeatWrapping; return t; };
    return {map: mk(this.layers.c.canvas, true), bumpMap: mk(this.layers.b.canvas, false)};
  }
}
const X = u => u * GW, Y = (d, s) => (.5 + s * d) * GH;
function poly(pts, s, smooth = true) {
  return x => {
    const P = pts.map(([u, d]) => [X(u), Y(d, s)]); x.moveTo(...P[0]);
    if (!smooth || P.length < 3) { for (const p of P.slice(1)) x.lineTo(...p); return; }
    for (let i = 1; i < P.length - 1; i++) { const m = [(P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2]; x.quadraticCurveTo(P[i][0], P[i][1], ...m); }
    x.lineTo(...P[P.length - 1]);
  };
}
const both = fn => { fn(1); fn(-1); };
function leaf([u0, d0], [u1, d1], w, s, bend = .25) {
  return x => {
    const ax = X(u0), ay = Y(d0, s), bx = X(u1), by = Y(d1, s), dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy), nx = -dy / l * w, ny = dx / l * w, mx = (ax + bx) / 2 + nx * bend, my = (ay + by) / 2 + ny * bend;
    x.moveTo(ax, ay); x.quadraticCurveTo(mx + nx, my + ny, bx, by); x.quadraticCurveTo(mx - nx * .6, my - ny * .6, ax, ay); x.closePath();
  };
}
function speckle(p, n, {r0 = 1, r1 = 2.4, b0 = .42, b1 = .58} = {}) {
  const x = p.layers.b; let s = 1234567; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) { x.fillStyle = p.g(lerp(b0, b1, rnd())); x.beginPath(); x.arc(lerp(0, GW, rnd()), lerp(0, GH, rnd()), lerp(r0, r1, rnd()), 0, 7); x.fill(); }
}
// staggered mesh holes as a repeating tile (much cheaper than one ellipse per hole)
function meshPattern(p, path, {hole = '#000', alpha = .22, cell = 13, b = .3} = {}) {
  const tile = (draw) => { const c = document.createElement('canvas'); c.width = Math.ceil(cell * 4); c.height = Math.ceil(cell * .88 * 2 * 4); const x = c.getContext('2d'); x.scale(4, 4); draw(x); return c; };
  const holes = (x, fill, rx, ry) => { x.fillStyle = fill; for (const [cx, cy] of [[0, 0], [cell, 0], [cell / 2, cell * .88], [0, cell * .88 * 2], [cell, cell * .88 * 2]]) { x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, 7); x.fill(); } };
  const ct = tile(x => { x.globalAlpha = alpha; holes(x, hole, cell * .3, cell * .24); });
  const bt = tile(x => { x.fillStyle = p.g(.5); x.fillRect(0, 0, cell, cell * 2); holes(x, p.g(b), cell * .32, cell * .26); });
  for (const [k, cv] of [['c', ct], ['b', bt]]) {
    const x = p.layers[k], pat = x.createPattern(cv, 'repeat'); pat.setTransform(new DOMMatrix().scale(.25, .25));
    x.save(); x.beginPath(); path(x); x.clip(); x.fillStyle = pat; if (k === 'b') x.globalAlpha = .9; x.fillRect(-100, -100, GW + 200, GH + 200); x.restore();
  }
}
function knitRibs(p, path, {c2, step = 7, b0 = .38, b1 = .66} = {}) {
  p.clip(path, () => {
    const x = p.layers;
    for (let i = 0; i < GW; i += step) {
      x.b.fillStyle = p.g(b1); x.b.fillRect(i, 0, step * .55, GH); x.b.fillStyle = p.g(b0); x.b.fillRect(i + step * .55, 0, step * .45, GH);
      if (c2) { x.c.fillStyle = c2; x.c.globalAlpha = .35; x.c.fillRect(i + step * .55, 0, step * .45, GH); x.c.globalAlpha = 1; }
    }
  });
}
// SP shuttle mark: cork + three fanned feathers (the game's own mark)
function spMark(p, cx, cy, size, s, {c, b = .66} = {}) {
  const sc = size / 100, fl = s < 0;
  const path = x => {
    x.save(); x.translate(cx, cy); if (fl) x.rotate(Math.PI); x.scale(sc, sc);
    x.moveTo(-46, 6); x.arc(-38, 0, 10, Math.PI * .5, Math.PI * 1.5, false); x.lineTo(-30, -8);
    x.lineTo(40, -34); x.quadraticCurveTo(48, -30, 42, -22); x.lineTo(-18, -4); x.lineTo(46, -2); x.quadraticCurveTo(52, 4, 46, 8); x.lineTo(-18, 6);
    x.lineTo(42, 24); x.quadraticCurveTo(46, 32, 38, 34); x.lineTo(-30, 10); x.closePath(); x.restore();
  };
  p.fill(path, {c, b});
}

// ---------- Colour helpers ----------
const rgb = h => { const n = parseInt(h.slice(1, 7), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const hex = a => '#' + a.map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return hex(A.map((v, i) => lerp(v, B[i], t))); };
const rgba = (h, a) => { const [r, g, b] = rgb(h); return `rgba(${r},${g},${b},${a})`; };
const W = '#ffffff', K = '#000000';

// ---------- Five constructions (tiers), each drawn in a palette ----------
// LV.1 synthetic leather, stitched overlays, perforated toe, heel panel + one sweep line, herringbone rubber.
function classic(P) {
  const q = {toe: mix(P.base, W, .15), perf: mix(P.base, K, .43), stitch: mix(P.base, K, .16), heelOv: mix(P.base, W, .1), eye: mix(P.base, K, .1),
    eyeStitch: mix(P.base, K, .23), panelStitch: mix(P.panel, W, .25), sweep: mix(P.panel, P.base, .45), word: P.panel, label: mix(P.panel, P.base, .4), ...P};
  return {
    upperMat: {rough: .55}, lining: q.lining, insole: q.insole, collar: q.collar,
    lace: {c: q.lace ?? '#f4f4f0', c2: q.lace2 ?? '#d8d8d2', tip: q.tip ?? '#e8e8e4'}, eyelet: {c: q.eyelet ?? '#e9e9e4', r: .0075},
    tab: {c: q.panel, w: .034}, tongue: {c: q.tongue ?? q.base, patch: q.panel, patchText: q.base},
    sole: {mid: q.mid, out: q.out, outRough: .55, tread: 'herring'},
    paint: p => {
      p.base(q.base, .58, .5); speckle(p, 6000, {r0: 1.2, r1: 2.6, b0: .44, b1: .56});
      both(s => {
        p.fill(poly([[.78, 0], [.8, .2], [.79, .42], [.77, .5], [1.02, .5], [1.02, 0]], s), {c: q.toe, b: .6}); p.stitch(poly([[.785, 0], [.805, .2], [.795, .42], [.775, .5]], s), q.stitch);
        for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) { const u = .85 + i * .018 + (j % 2) * .009, d = .06 + j * .055; if (d > .4) continue; p.fill(x => x.arc(X(u), Y(d, s), 4.6, 0, 7), {c: q.perf, b: .18}); }
        p.fill(poly([[-.02, .1], [.06, .12], [.15, .2], [.2, .32], [.22, .5], [-.02, .5]], s), {c: q.heelOv, b: .62}); p.stitch(poly([[0, .115], [.06, .13], [.145, .21], [.19, .32], [.21, .5]], s), q.stitch);
        p.fill(poly([[.4, .085], [.67, .06], [.68, .13], [.41, .16]], s, false), {c: q.eye, b: .6}); p.stitch(poly([[.405, .152], [.675, .122]], s, false), q.eyeStitch);
        p.fill(poly([[-.02, .16], [.05, .18], [.13, .26], [.17, .38], [.16, .5], [-.02, .5]], s), {c: q.panel, b: .63});
        p.stitch(poly([[0, .175], [.05, .19], [.125, .265], [.16, .38], [.15, .5]], s), q.panelStitch, {w: 1.8});
        p.fill(poly([[.2, .44], [.34, .36], [.5, .3], [.66, .28], [.66, .31], [.5, .33], [.35, .39], [.22, .47]], s, false), {c: q.sweep, b: .6});
        p.text('SHUTTLE PARK', X(.5), Y(.4, s), {font: '800 30px system-ui', c: q.word, b: .58, flip: s < 0, spacing: 3});
      });
      p.text(q.model, X(.08), Y(.3, 1), {font: '700 26px system-ui', c: q.label});
    },
  };
}
// LV.2 breathable mesh vamp + stitched overlays, glossy TPU heel cup, toe bumper, translucent rubber with pivot circle.
function airMesh(P) {
  const q = {vamp: mix(P.base, P.main, .07), hole: mix(P.main, W, .15), vampStitch: mix(P.base, P.main, .22), toe: mix(P.base, W, .2), toeStitch: mix(P.base, P.main, .18),
    mainStitch: mix(P.main, W, .45), heel0: mix(P.main, K, .3), heel1: mix(P.main, W, .1), heelText: W, mark: '#c9a04a', ...P};
  return {
    upperMat: {rough: .5}, lining: q.lining ?? mix(q.main, K, .1), insole: q.insole ?? mix(q.main, W, .05), collar: q.pipe,
    lace: {c: q.lace ?? '#f6f6f3', c2: q.lace2 ?? mix(q.base, q.main, .12), tip: q.main}, eyelet: {c: q.main, r: .0072},
    tab: {c: q.pipe, w: .028}, tongue: {c: q.tongue ?? mix(q.base, W, .3), patch: q.main, patchText: W},
    sole: {mid: q.mid, out: q.out, outRough: .32, clear: q.clear ?? true, stripe: q.main, tread: 'pivot', pivot: q.main, shank: q.main},
    patches: [{rect: [-.02, .24, 0, 1], d: .0032, mat: {rough: .2}, draw: p => both(s => {
      const g = x => { const gr = x.createLinearGradient(X(0), 0, X(.24), 0); gr.addColorStop(0, q.heel0); gr.addColorStop(1, q.heel1); return gr; };
      p.fill(poly([[-.02, .24], [.07, .26], [.17, .34], [.215, .44], [.22, .5], [-.02, .5]], s), {c: g, b: .7});
      p.text(q.label, X(.1), Y(.43, s), {font: '800 26px system-ui', c: q.heelText, b: .75, flip: s < 0, spacing: 2});
    })}],
    paint: p => {
      p.base(q.base, .5, .5); speckle(p, 4000, {r0: 1.2, r1: 2.2, b0: .46, b1: .54});
      both(s => {
        const vamp = poly([[.5, .2], [.6, .17], [.74, .18], [.8, .3], [.76, .5], [.5, .5], [.46, .36]], s);
        p.fill(vamp, {c: q.vamp, b: .45}); meshPattern(p, vamp, {hole: q.hole, alpha: .3, cell: 12});
        p.stitch(poly([[.5, .2], [.6, .17], [.74, .18], [.8, .3], [.76, .5]], s), q.vampStitch);
        p.fill(poly([[.8, 0], [.83, .18], [.82, .42], [.8, .5], [1.02, .5], [1.02, 0]], s), {c: q.toe, b: .6}); p.stitch(poly([[.805, 0], [.835, .18], [.825, .42], [.805, .5]], s), q.toeStitch);
        p.fill(poly([[.39, .075], [.68, .055], [.69, .14], [.55, .17], [.4, .2]], s), {c: q.main, b: .62}); p.stitch(poly([[.395, .195], [.55, .165], [.685, .135]], s), q.mainStitch);
        p.fill(poly([[.86, .5], [.9, .42], [.96, .38], [1.02, .37], [1.02, .5]], s), {c: q.main, b: .62}); p.stitch(poly([[.865, .5], [.905, .425], [.96, .39], [1.02, .38]], s), q.mainStitch);
        p.stroke(poly([[.06, .33], [.14, .3], [.24, .3], [.33, .25], [.37, .17]], s), {c: q.pipe, b: .62, w: 7});
        spMark(p, X(.66), Y(.36, s), 64, s, {c: q.mark, b: .56});
        p.text('SHUTTLE PARK', X(.29), Y(.44, s), {font: '700 20px system-ui', c: q.main, flip: s < 0, spacing: 2});
      });
    },
  };
}
// LV.3 engineered mesh upper with matt overlays, foil pinstripes + SP mark, narrow heel clip, sculpted foam, gum rubber.
function storm(P) {
  const q = {over: mix(P.base, W, .04), overStitch: mix(P.base, W, .15), toe: mix(P.base, W, .02), label: mix(P.base, W, .48), metal: true, ...P};
  const acc = {rough: .26, metal: q.metal ? .55 : 0};
  return {
    upperMat: {rough: .62, sheen: .4, sheenColor: mix(q.base, W, .15)}, lining: mix(q.base, K, .25), insole: q.base, collar: mix(q.base, K, .3),
    lace: {c: mix(q.base, K, .2), c2: q.gold, tip: q.gold, tipMetal: q.metal}, eyelet: {c: q.gold, metal: q.metal, r: .0068},
    tab: {c: q.gold, w: .026, metal: q.metal}, tongue: {c: mix(q.base, K, .1), patch: q.gold, patchText: mix(q.base, K, .25)},
    sole: {mid: q.mid ?? mix(q.base, K, .05), out: q.out, outRough: .5, stripe: q.gold, stripeMetal: q.metal, tread: 'pivot', pivot: q.gold, shank: q.gold, sculpt: true, print: q.print, printC: q.gold},
    patches: [
      {rect: [.2, .82, 0, 1], d: .0022, mat: acc, draw: p => both(s => {
        for (let k = 0; k < 4; k++) { const o = k * .016; p.stroke(poly([[.3 + o, .48], [.42 + o, .32], [.56 + o, .24], [.72 + o, .2]], s), {c: q.gold, b: .8, w: 6}); }
        spMark(p, X(.5), Y(.4, s), 70, s, {c: q.gold, b: .8});
      })},
      {rect: [-.02, .12, 0, 1], d: .003, mat: acc, draw: p => both(s => p.fill(poly([[-.02, .1], [.028, .11], [.04, .5], [-.02, .5]], s, false), {c: q.gold, b: .8}))}],
    paint: p => {
      p.base(q.base, .66, .5); meshPattern(p, x => x.rect(-50, -50, GW + 100, GH + 100), {hole: K, alpha: .5, cell: 9, b: .36});
      both(s => {
        p.fill(poly([[.18, .16], [.3, .14], [.45, .2], [.55, .34], [.6, .5], [.12, .5], [.1, .3]], s), {c: q.over, b: .64});
        p.stitch(poly([[.18, .165], [.3, .145], [.45, .205], [.55, .345], [.6, .5]], s), q.overStitch, {w: 1.8, dash: [5, 4]});
        p.fill(poly([[.83, 0], [.86, .2], [.84, .45], [.82, .5], [1.02, .5], [1.02, 0]], s), {c: q.toe, b: .64});
        p.stitch(poly([[.835, 0], [.865, .2], [.845, .45], [.825, .5]], s), q.overStitch, {w: 1.8, dash: [5, 4]});
        p.fill(poly([[.39, .075], [.68, .055], [.69, .13], [.4, .16]], s, false), {c: q.over, b: .63});
        p.text(q.model, X(.66), Y(.43, s), {font: '800 22px system-ui', c: q.gold, flip: s < 0, spacing: 3});
      });
      p.text('SHUTTLE PARK', X(.3), Y(.42, 1), {font: '800 24px system-ui', c: q.label, spacing: 4});
    },
  };
}
// LV.4 seamless fused upper with a low gradient, three raised feather blades, glossy heel counter, iridescent midsole window.
function prism(P) {
  const q = {heel0: mix(P.accent, K, .08), heel1: mix(P.accent, W, .5), edge: mix(P.base, P.accent, .15), toeLines: mix(P.base, P.accent, .45),
    word: mix(P.accent, K, .2), label: mix(P.accent, P.base, .2), bladeMetal: true, ...P};
  return {
    upperMat: {rough: .32, clearcoat: .8, clearcoatRough: .18, sheen: .5, sheenColor: mix(q.base, q.accent, .3)}, lining: mix(q.base, q.accent, .1), insole: mix(q.accent, W, .4), collar: mix(q.base, W, .3),
    lace: {c: q.lace ?? '#141418', c2: q.lace2 ?? '#2a2a30', tip: q.blade, tipMetal: q.bladeMetal}, eyelet: {c: q.eyelet ?? mix(q.base, W, .5), metal: true, r: .0066},
    tab: {c: q.accent, w: .026}, tongue: {c: mix(q.base, W, .2), patch: q.accent, patchText: W, loop: q.loop ?? true, loopA: q.blade},
    sole: {mid: q.mid ?? mix(q.base, q.accent, .12), out: q.out, outRough: .3, clear: q.clear ?? true, tread: 'pivot', pivot: q.accent, shank: q.accent, sculpt: true, pod: q.pod === undefined ? 'iris' : q.pod, print: q.print, printC: q.word},
    patches: [
      {rect: [.24, .74, 0, 1], d: .0045, mat: {rough: .2, metal: q.bladeMetal ? .55 : 0}, draw: p => both(s => {
        [[[.62, .47], [.42, .19], 78], [[.6, .48], [.35, .27], 66], [[.58, .49], [.29, .36], 54]].forEach(([b0, b1, w]) => p.fill(leaf(b0, b1, w, s, .15), {c: q.blade, b: .85}));
      })},
      {rect: [-.02, .36, 0, 1], d: .0028, mat: {rough: .25, clearcoat: 1}, draw: p => both(s => {
        const g = x => { const gr = x.createLinearGradient(X(0), 0, X(.3), 0); gr.addColorStop(0, q.heel0); gr.addColorStop(1, q.heel1); return gr; };
        p.fill(poly([[-.02, .22], [.06, .24], [.13, .3], [.2, .4], [.24, .5], [-.02, .5]], s), {c: g, b: .62});
        for (let k = 0; k < 3; k++) p.stroke(poly([[0, .3 + k * .05], [.1, .32 + k * .05], [.22, .42 + k * .03]], s), {c: W, alpha: .55, b: .7, w: 3});
      })}],
    paint: p => {
      p.base(q.base, .34, .5);
      both(s => {
        const g = x => { const gr = x.createLinearGradient(0, Y(.2, s), 0, Y(.5, s)); gr.addColorStop(0, rgba(q.accent, 0)); gr.addColorStop(1, rgba(q.accent, .75)); return gr; };
        for (let k = 0; k < 14; k++) { const u0 = .2 + k * .014; p.fill(poly([[u0, .3], [.6, .26], [.85, .3], [1.02, .36], [1.02, .5], [u0, .5]], s, false), {c: g, alpha: .1}); }
        p.stroke(poly([[.4, .075], [.68, .055]], s, false), {b: .66, c: q.edge, w: 3});
        p.fill(poly([[.39, .075], [.68, .055], [.69, .12], [.4, .15]], s, false), {c: q.eyeStay ?? W, b: .6});
        for (let k = 0; k < 5; k++) p.stroke(poly([[.76 + k * .01, .04], [.8 + k * .012, .2], [.78 + k * .01, .42]], s), {c: q.toeLines, b: .58, w: 2, alpha: .7});
        p.text(q.model, X(.84), Y(.44, s), {font: '800 22px system-ui', c: q.word, flip: s < 0, spacing: 3});
      });
      p.text(q.label2, X(.18), Y(.12, 1), {font: '700 17px system-ui', c: q.label, spacing: 2});
    },
  };
}
// LV.5 knit sock collar, raised printed speed lines, iridescent toe overlay, exposed carbon shank, pivot rubber.
function auroraKnit(P) {
  const q = {knit2: mix(P.base, K, .4), word: mix(P.lines[0], W, .65), ...P};
  return {
    upperMat: {rough: .4, clearcoat: .5, clearcoatRough: .25, sheen: .6, sheenColor: q.lines[0], iris: q.iris ?? .6}, lining: q.pop, insole: mix(q.pop, W, .08), collar: mix(q.base, K, .05), knitCollar: true,
    lace: {c: mix(q.base, K, .05), c2: q.pop, tip: q.lines[0], tipMetal: true}, eyelet: {c: q.base, r: .0062, hidden: true},
    tab: {c: q.pop, w: .028}, tongue: {c: mix(q.base, W, .02), patch: q.pop, patchText: W, knit: true},
    sole: {mid: q.mid ?? mix(q.base, W, .05), out: q.out ?? q.pop, outRough: .5, tread: 'pivot', pivot: q.pivot ?? mix(q.pop, W, .7), shank: 'carbon', sculpt: true, pod: 'irisWall', podC: q.podC, print: q.print, printC: q.word},
    patches: [{rect: [.58, 1.02, 0, 1], d: .003, mat: {rough: .22, metal: .3, iris: 1}, draw: p => both(s => {
      const g = x => { const gr = x.createLinearGradient(X(.55), 0, X(1), 0); gr.addColorStop(0, rgba(q.toe[0], 0)); gr.addColorStop(.35, q.toe[0]); gr.addColorStop(1, q.toe[1]); return gr; };
      p.fill(poly([[.6, .5], [.68, .42], [.8, .36], [.92, .33], [1.02, .32], [1.02, .5]], s), {c: g, b: .7});
    })}],
    paint: p => {
      p.base(q.base, .42, .5);
      knitRibs(p, x => { x.ellipse(X(COL_C), Y(0, 1), X(COL_R) + 70, .42 * GH, 0, 0, 7); }, {c2: q.knit2, step: 6});
      both(s => {
        for (let k = 0; k < 16; k++) {
          const d0 = .14 + k * .022, u0 = .1 + k * .012;
          const g = x => { const gr = x.createLinearGradient(X(u0), 0, X(.95), 0); gr.addColorStop(0, rgba(q.lines[0], 0)); gr.addColorStop(.3, q.lines[0]); gr.addColorStop(.7, q.lines[1]); gr.addColorStop(1, q.lines[2]); return gr; };
          p.stroke(poly([[u0, d0 + .06], [.35, d0], [.62, d0 - .03], [.95, d0 + .02]], s), {c: g, b: .74, w: 3.6, bw: 5});
        }
        p.fill(poly([[-.02, .3], [.07, .31], [.15, .4], [.19, .5], [-.02, .5]], s), {c: q.pop, b: .62});
        p.text(q.model, X(.32), Y(.45, s), {font: '800 22px system-ui', c: q.word, flip: s < 0, spacing: 4});
      });
      spMark(p, X(.53), Y(.3, 1), 78, 1, {c: q.pop, b: .7}); spMark(p, X(.53), Y(.3, -1), 78, -1, {c: q.pop, b: .7});
    },
  };
}

// ---------- Looks per shop shoe (game/rules/gear.js SHOES ids) ----------
const LOOKS = {
  // the five tier designs (user 12-28 drafts), in their own colours
  cb100: () => classic({base: '#f3f2ee', panel: '#1d1d20', model: 'CB 100', lining: '#2b2b2e', insole: '#3a3a3e', collar: '#222226', tongue: '#f2f2ee', mid: '#f1f1ec', out: '#c79a52',
    perf: '#8a8a86', stitch: '#cfcfc8', eye: '#dcdcd6', sweep: '#9a9a9e', label: '#6b6b70'}),
  as300: () => airMesh({base: '#f7f7f5', main: '#1f2d55', pipe: '#ff6f98', label: 'AIR STEP', lining: '#1f2b4d', insole: '#26335a', mid: '#f5f6f8', out: '#a9c8ea',
    vamp: '#e9ebf0', hole: '#3c4660', heel0: '#16224a', heel1: '#2a3d78', lace2: '#dfe3ee', tongue: '#f4f5f7'}),
  sb500: () => storm({base: '#1b1b1e', gold: '#d2ab56', mid: '#1a1a1d', out: '#b8833f', print: 'SP FOAM', model: 'SB 500', label: '#8c8c92'}),
  pw700: () => prism({base: '#f6f5fa', accent: '#9d8fe6', blade: '#d8b25c', out: '#b9aef0', mid: '#ebe7fa', model: 'PRISM WING', label2: 'SHUTTLE PARK · PW 700', print: 'PRISM CELL',
    heel0: '#8f80e0', heel1: '#c9c0f4', word: '#7b6fd0', label: '#9a90c8', eyelet: '#f4f2fa'}),
  akx: () => auroraKnit({base: '#1b2556', pop: '#ff4b2b', lines: ['#5f7bff', '#9b6bff', '#d36bff'], toe: ['#6f63e8', '#a46bff'], mid: '#202a5e', pivot: '#ffd0c4', podC: '#4d5fe0',
    model: 'AURORA KNIT X', print: 'AURORA FOAM', word: '#c9d0ff', knit2: '#0f1638'}),
  // the seven older shoes, same names and stats, re-drawn on one of the constructions in their own colours
  basic: () => classic({base: '#f4f4f0', panel: '#aeb2b8', model: 'COURT', lining: '#c9ccd0', insole: '#7d828a', collar: '#d6d8d4', mid: '#f4f4f0', out: '#d3d4cf'}),
  grip: () => storm({base: '#2b2f3a', gold: '#ffb02e', metal: false, out: '#b8833f', print: 'GRIP FOAM', model: 'GRIP PRO'}),
  light: () => airMesh({base: '#ffffff', main: '#ff4f7b', pipe: '#ffc2d2', label: 'LIGHT STEP', mid: '#ffffff', out: '#f5b8c9', lining: '#ffd6e0', insole: '#ff7a9a'}),
  switch: () => classic({base: '#1c6dd0', panel: '#ffffff', model: 'SIDE SWITCH', lining: '#123f7a', insole: '#123f7a', collar: '#13498c', tongue: '#2a78d6', mid: '#f4f6f8', out: '#1d2a44',
    lace: '#ffffff', lace2: '#d6e4f7', eyelet: '#ffffff', sweep: '#9cc4f2', word: '#ffffff'}),
  cushion: () => airMesh({base: '#e8e3d9', main: '#2fb67c', pipe: '#ffffff', label: 'AIR CUSHION', mid: '#f3efe6', out: '#c79a52', clear: false, lining: '#1f6b4b', insole: '#2a8f63', mark: '#2fb67c'}),
  sprint: () => prism({base: '#ff5a1f', accent: '#1c1c1c', blade: '#1c1c1c', bladeMetal: false, out: '#26262a', mid: '#f4f4f2', clear: false, pod: null, loop: false,
    model: 'SPRINT X', label2: 'SHUTTLE PARK · SPRINT X', print: 'SPRINT FOAM', eyeStay: '#ffffff', word: '#1c1c1c', label: '#3a1a0c', lace: '#1c1c1c', lace2: '#ff5a1f', eyelet: '#f2f2f2'}),
  allcourt: () => auroraKnit({base: '#111827', pop: '#7dd3fc', lines: ['#38bdf8', '#7dd3fc', '#e0f2fe'], toe: ['#38bdf8', '#a5e8ff'], mid: '#1f2937', out: '#7dd3fc', pivot: '#e0f2fe', podC: '#38bdf8',
    model: 'ALL COURT', print: 'ALL COURT FOAM', iris: .3}),
};
export const REAL_SHOE_LOOKS = Object.keys(LOOKS);

// ---------- Geometry helpers ----------
function grid(nu, nt, fn, uvFn) {
  const pos = [], uv = [], idx = [], p = V();
  for (let j = 0; j <= nt; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, t = j / nt; fn(u, t, p); pos.push(p.x, p.y, p.z); const q = uvFn ? uvFn(u, t) : [u, t]; uv.push(q[0], 1 - q[1]); }
  for (let j = 0; j < nt; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function faceOut(g, probe, outDir) {
  const n = g.attributes.normal, v = V(n.getX(probe), n.getY(probe), n.getZ(probe));
  if (v.dot(outDir) < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); }
  return g;
}
// one geometry from many (position, normal, uv); each input may carry a matrix to bake in
function merge(list) {
  const pos = [], nor = [], uv = [], idx = []; let base = 0; const v = V();
  for (const [g0, m] of list) {
    const g = g0; if (m) g.applyMatrix4(m);
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); v.set(n.getX(i), n.getY(i), n.getZ(i)); nor.push(v.x, v.y, v.z); uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); }
    if (g.index) for (const i of g.index.array) idx.push(i + base); else for (let i = 0; i < p.count; i++) idx.push(i + base);
    base += p.count; g.dispose();
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
// Standard material unless the part needs clearcoat, sheen or iridescence (no transmission in the game)
function mat(o) {
  const phys = (o.clearcoat ?? 0) > .3 || (o.sheen ?? 0) > 0 || (o.iris ?? 0) > 0;
  const m = phys ? new T.MeshPhysicalMaterial({clearcoat: o.clearcoat ?? 0, clearcoatRoughness: o.clearcoatRough ?? .3, sheen: o.sheen ?? 0, sheenColor: new T.Color(o.sheenColor ?? '#ffffff'), sheenRoughness: .6,
    iridescence: o.iris ?? 0, iridescenceIOR: 1.7, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 620}) : new T.MeshStandardMaterial();
  m.color.set(o.color ?? '#ffffff'); m.roughness = o.rough ?? .5; m.metalness = o.metal ?? 0; m.side = o.side ?? T.FrontSide;
  for (const k of ['map', 'bumpMap', 'alphaMap']) if (o[k]) m[k] = o[k];
  m.bumpScale = o.bumpScale ?? 1; if (o.alphaTest) m.alphaTest = o.alphaTest;
  return m;
}

// sole perimeter (lateral heel to toe, then medial toe to heel) with outward 2D normals and arc length
const PER = (() => {
  const N = 44, us = []; for (let i = 0; i <= N; i++) us.push((1 - Math.cos(Math.PI * i / N)) / 2);
  const pts = []; for (const u of us) pts.push({u, s: 1}); for (const u of us.slice(1, -1).reverse()) pts.push({u, s: -1});
  for (const p of pts) { p.x = p.u; p.z = p.s * sideW(p.u, p.s); }
  const n = pts.length; let L = 0; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; a.len = L; L += Math.hypot(b.x - a.x, b.z - a.z); }
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n]; let tx = b.x - a.x, tz = b.z - a.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; pts[i].nx = tz; pts[i].nz = -tx;
    if (pts[i].nx * (pts[i].x - .5) + pts[i].nz * pts[i].z < 0) { pts[i].nx *= -1; pts[i].nz *= -1; } pts[i].sv = pts[i].len / L;
  }
  return {pts, L};
})();
const sOf = (u, s) => { const P = PER.pts; let best = 0, bd = 9; for (let i = 0; i < P.length; i++) { if (P[i].s !== s && !(P[i].u < .001 || P[i].u > .999)) continue; const d = Math.abs(P[i].u - u); if (d < bd) { bd = d; best = i; } } return P[best].sv; };
const OUT = (u, sd) => Math.min(.019 + .04 * sstep(.84, .985, u) * (sd < 0 ? 1 : .8) + .008 * (1 - sstep(0, .1, u)), yt(u) - yb(u) - .006);

function buildSole(D, add) {
  const S = D.sole, P = PER.pts, n = P.length;
  // midsole side wall: canvas x = perimeter position, y = height
  const WW = 4096, WH = 320, wp = new Painter(1024, 96, [0, 1, 0, 1], WW, WH); wp.base(S.mid, .6, .5);
  const SX = s => s * WW, HY = h => (1 - h) * WH;
  if (S.sculpt) for (let k = 0; k < 26; k++) {
    const s0 = k / 26; wp.stroke(x => { x.moveTo(SX(s0), HY(.95)); x.quadraticCurveTo(SX(s0 + .012), HY(.6), SX(s0 + .03), HY(.3)); }, {b: .38, w: 8, bw: 10, c: 'rgba(0,0,0,.05)'});
  }
  if (S.stripe) wp.fill(x => x.rect(0, HY(.5), WW, WH * .05), {c: S.stripe, b: .56});
  for (const s of [1, -1]) {
    const a = sOf(.36, s), b = sOf(.52, s), lo = Math.min(a, b), hi = Math.max(a, b);
    if (S.shank === 'carbon' && s < 0) {
      wp.fill(x => x.roundRect(SX(lo), HY(.8), SX(hi - lo), WH * .35, 14), {c: '#1a1a1c', b: .6});
      for (let k = SX(lo); k < SX(hi); k += 12) for (let j = HY(.8); j < HY(.45); j += 12) wp.fill(x => x.rect(k, j, 6, 12), {c: ((k + j) / 12) % 2 ? '#2c2c30' : '#121214'});
    }
    if (S.print) { const c = (sOf(.64, s) + sOf(.74, s)) / 2; wp.text(S.print, SX(c), HY(.62), {font: '800 44px system-ui', c: S.printC, b: .6, spacing: 4}); }
  }
  const wt = wp.tex(true), NH = 4;
  const wall = (lo, hi, bulgeF, vF, m) => {
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= NH; j++) { const f = j / NH; for (let i = 0; i <= n; i++) { const p = P[i % n], y = lerp(yb(p.u) + lo(p), yb(p.u) + hi(p), f), bl = bulgeF(f); pos.push(p.x + p.nx * bl, y, p.z + p.nz * bl); uv.push(i === n ? 1 : p.sv, vF(p, y)); } }
    for (let j = 0; j < NH; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    add(faceOut(g, Math.round(n * .25) + (n + 1) * 2, V(0, 0, 1)), m);
  };
  wall(p => OUT(p.u, p.s), p => yt(p.u) - yb(p.u), f => .01 * Math.pow(Math.sin(Math.PI * f), .7) + .0015 * (1 - f), (p, y) => (y - yb(p.u)) / (yt(p.u) - yb(p.u)), mat({...wt, bumpScale: 1.5, rough: .6}));
  // rubber outsole wall: its own material, standing a little proud with a rounded lower edge
  const op = new Painter(512, 16, [0, 1, 0, 1], 4096, 64); op.base(S.out, 0, .5);
  for (let i = 0; i < 4096; i += 12) op.fill(x => x.rect(i, 6, 5, 40), {b: .34, c: 'rgba(0,0,0,.1)'}); op.fill(x => x.rect(0, 0, 4096, 5), {b: .7, c: 'rgba(255,255,255,.14)'});
  const rub = {...op.tex(true), bumpScale: 1.5, rough: S.outRough, clearcoat: S.clear ? .6 : 0, clearcoatRough: .35};
  wall(() => 0, p => OUT(p.u, p.s), f => .0045 - .007 * Math.pow(1 - f, 4), (p, y) => (y - yb(p.u)) / Math.max(OUT(p.u, p.s), 1e-3), mat(rub));
  // iridescent window (LV.4) / iridescent side (LV.5), both sides in one mesh
  if (S.pod && !D.lite) {
    const iris = S.pod === 'iris', u0 = iris ? .3 : .12, u1 = iris ? .6 : .84, h0 = iris ? .42 : .4, h1 = iris ? .95 : .82, parts = [];
    for (const s of [1, -1]) {
      const pg = grid(20, 3, (u, t, o) => {
        const uu = lerp(u0, u1, u), h = lerp(h0, h1, t);
        const k = P.reduce((bi, q, qi) => (q.s === s || q.u < .001 || q.u > .999) && Math.abs(q.u - uu) < Math.abs(P[bi].u - uu) ? qi : bi, s > 0 ? 1 : n - 1), q = P[k];
        const bulge = .01 * Math.pow(Math.sin(Math.PI * h), .7) + .003; return o.set(uu + q.nx * bulge, lerp(yb(uu), yt(uu), h), s * sideW(uu, s) + q.nz * bulge);
      });
      parts.push([faceOut(pg, 10 + 21 * 2, V(0, 0, s))]);
    }
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 32; const x = cv.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 256, 32); x.fillStyle = '#fff'; x.beginPath();
    if (iris) { x.moveTo(10, 30); x.bezierCurveTo(60, 0, 190, 0, 246, 30); } else { x.moveTo(0, 30); x.lineTo(20, 5); x.lineTo(256, 2); x.lineTo(256, 30); } x.closePath(); x.fill();
    add(merge(parts), mat({color: S.podC ?? (iris ? '#8f6ff0' : '#4d5fe0'), rough: .15, metal: .2, iris: 1, clearcoat: 1, alphaMap: new T.CanvasTexture(cv), alphaTest: .5}));
  }
  // bottom: outsole with tread
  const tp = new Painter(512, 256, [0, 1, 0, 1], 2048, 1024); tp.base(S.out, 0, .5);
  const TX = u => u * 2048, TY = k => (k + 1) / 2 * 1024;
  if (S.tread === 'herring') { for (let i = -40; i < 200; i++) { const x0 = i * 14; tp.stroke(x => { x.moveTo(x0, 0); x.lineTo(x0 + 60, 512); x.lineTo(x0, 1024); }, {b: .3, w: 5, c: 'rgba(0,0,0,.18)'}); } }
  else {
    for (let i = -40; i < 200; i++) { const x0 = i * 16; tp.stroke(x => { x.moveTo(x0, 0); x.lineTo(x0 + 70, 512); x.lineTo(x0, 1024); }, {b: .3, w: 5.5, c: 'rgba(0,0,0,.16)'}); }
    tp.fill(x => x.ellipse(TX(.74), TY(-.15), 150, 240, 0, 0, 7), {c: S.pivot, b: .55, alpha: .45});
    for (let k = 0; k < 5; k++) tp.stroke(x => x.ellipse(TX(.74), TY(-.15), 40 + k * 24, 64 + k * 38, 0, 0, 7), {b: .3, w: 6, c: 'rgba(0,0,0,.25)'});
    tp.fill(x => x.ellipse(TX(.12), TY(0), 120, 230, 0, 0, 7), {c: S.pivot, b: .55, alpha: .35});
  }
  if (S.shank === 'carbon') {
    tp.fill(x => x.roundRect(TX(.33), TY(-.62), TX(.22), TY(.62) - TY(-.62), 60), {c: '#151517', b: .6});
    for (let i = TX(.33); i < TX(.55); i += 16) for (let j = TY(-.62); j < TY(.62); j += 16) tp.fill(x => x.rect(i, j, 8, 16), {c: ((i + j) / 16) % 2 ? '#303036' : '#0e0e10'});
  } else tp.fill(x => x.roundRect(TX(.34), TY(-.55), TX(.2), TY(.55) - TY(-.55), 70), {c: S.shank ?? S.mid, b: .58});
  spMark(tp, TX(.44), TY(0), 120, 1, {c: 'rgba(255,255,255,.85)', b: .66});
  const bot = grid(36, 6, (u, k, o) => { const kk = k * 2 - 1, sd = kk >= 0 ? 1 : -1; return o.set(u, yb(u), kk * (sideW(u, sd) - .0025)); }, (u, k) => [u, k]);
  add(faceOut(bot, 3 * 37 + 18, V(0, -1, 0)), mat({...tp.tex(), bumpScale: 1.5, rough: S.outRough}));
  // top lip of the midsole
  if (D.lite) return;
  const top = grid(30, 4, (u, k, o) => { const kk = k * 2 - 1, sd = kk >= 0 ? 1 : -1; return o.set(u, yt(u) - .003, kk * sideW(u, sd) * .995); });
  add(faceOut(top, 2 * 31 + 15, V(0, 1, 0)), mat({color: S.mid, rough: .6}));
}

function cutOpenings(ctx) {
  ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000'; ctx.beginPath();
  const pts = []; for (let i = 0; i <= 120; i++) { const u = .04 + .65 * i / 120; pts.push([u, openHalf(u)]); }
  ctx.moveTo(X(pts[0][0]), (.5 - pts[0][1]) * GH); for (const [u, h] of pts) ctx.lineTo(X(u), (.5 - h) * GH); for (const [u, h] of pts.slice().reverse()) ctx.lineTo(X(u), (.5 + h) * GH);
  ctx.closePath(); ctx.fill(); ctx.restore();
}
function buildUpper(D, add) {
  const NU = D.lite ? 48 : 64, NT = D.lite ? 24 : 36, p = new Painter(1024, 512); D.paint(p); cutOpenings(p.layers.c);
  const g = faceOut(grid(NU, NT, (u, tt, o) => upperP(u, tt, o)), NT / 2 * (NU + 1) + NU / 2, V(0, 1, 0)), M = D.upperMat;
  add(g, mat({...p.tex(), bumpScale: 2, rough: M.rough, clearcoat: M.clearcoat, clearcoatRough: M.clearcoatRough, sheen: M.sheen, sheenColor: M.sheenColor, iris: M.iris, alphaTest: .5, side: D.lite ? T.DoubleSide : T.FrontSide}));
  // lining: the same surface seen from inside (the light version shows the upper's inside instead)
  if (!D.lite) {
  const mc = document.createElement('canvas'); mc.width = 512; mc.height = 256; const mx = mc.getContext('2d'); mx.fillStyle = '#fff'; mx.fillRect(0, 0, 512, 256); mx.scale(.25, .25); cutOpenings(mx);
  add(g, mat({color: D.lining, rough: .85, side: T.BackSide, alphaMap: new T.CanvasTexture(mc), alphaTest: .5}));
  }
  // raised overlays
  for (const P of D.patches ?? []) {
    const [u0, u1, t0, t1] = P.rect, w = Math.round(clamp((u1 - u0) * 1024, 64, 1024)), h = Math.round(clamp((t1 - t0) * 512, 64, 512));
    const pp = new Painter(w, h, P.rect); pp.layers.c.clearRect(-1e4, -1e4, 3e4, 3e4); P.draw(pp); const nn = V();
    const nu = Math.max(6, Math.round((u1 - u0) * NU) + 2);
    const pg = grid(nu, NT, (u, tt, o) => { const uu = clamp(lerp(u0, u1, u), 0, 1), ti = clamp(lerp(t0, t1, tt), 0, 1); upperP(uu, ti, o); layerN(uu, ti, nn); return o.addScaledVector(nn, P.d); }, (u, tt) => [u, tt]);
    faceOut(pg, NT / 2 * (nu + 1) + Math.round(nu / 2), upperN((u0 + u1) / 2, (t0 + t1) / 2));
    const m = P.mat; add(pg, mat({...pp.tex(), rough: m.rough, metal: m.metal ?? 0, clearcoat: m.clearcoat ?? 0, iris: m.iris ?? 0, alphaTest: .5, bumpScale: 1.5}));
  }
  // midsole wrap rising onto the upper (both sides in one canvas: top half lateral, bottom half medial)
  {
    const S = D.sole, cv = {c: document.createElement('canvas'), b: document.createElement('canvas')};
    for (const k in cv) { cv[k].width = 512; cv[k].height = 192; }
    const parts = [];
    [1, -1].forEach((sd, half) => {
      const rect = sd > 0 ? [0, 1, .84, 1] : [0, 1, 0, .16], pp = new Painter(512, 96, rect); pp.layers.c.clearRect(-1e4, -1e4, 3e4, 3e4);
      const edge = []; for (let i = 0; i <= 100; i++) { const u = i / 100; edge.push([u, dAt(u, wrapH(u, sd))]); }
      pp.fill(x => { x.moveTo(X(-.01), Y(.51, sd)); for (const [u, d] of edge) x.lineTo(X(u), Y(d, sd)); x.lineTo(X(1.01), Y(.51, sd)); x.closePath(); }, {c: S.mid, b: .6});
      const line = (f, style) => pp.stroke(x => { edge.forEach(([u, d], i) => { const dd = d + (.5 - d) * f; i ? x.lineTo(X(u), Y(dd, sd)) : x.moveTo(X(u), Y(dd, sd)); }); }, style);
      line(.45, {b: .4, w: 4, c: 'rgba(0,0,0,.06)'}); line(0, {b: .42, w: 3});
      if (S.stripe) line(.7, {c: S.stripe, b: .58, w: 5});
      for (const k in cv) cv[k].getContext('2d').drawImage(pp.layers[k].canvas, 0, half * 96);
      const [, , t0, t1] = rect, nn = V();
      parts.push([faceOut(grid(NU, 6, (u, tt, o) => { const ti = lerp(t0, t1, tt); upperP(u, ti, o); layerN(u, ti, nn); return o.addScaledVector(nn, .0035); }, (u, tt) => [u, (half + tt) / 2]), 3 * (NU + 1) + NU / 2, V(0, 0, sd))]);
    });
    const map = new T.CanvasTexture(cv.c); map.colorSpace = T.SRGBColorSpace;
    add(merge(parts), mat({map, bumpMap: new T.CanvasTexture(cv.b), rough: .58, alphaTest: .5, bumpScale: 1.5}));
  }
  // rubber toe guard wrapping up over the toe, more on the medial (drag) side
  {
    const S = D.sole, rect = [.76, 1, 0, 1], pp = new Painter(128, 256, rect); pp.layers.c.clearRect(-1e4, -1e4, 3e4, 3e4);
    for (const sd of [1, -1]) {
      const edge = []; for (let i = 0; i <= 40; i++) { const u = lerp(.76, 1, i / 40), wh = Math.min(.064 * sstep(.79, .975, u) * (sd < 0 ? 1.1 : 1), .72 * upperH(u)); edge.push([u, wh > .001 ? dAt(u, wh) : .5]); }
      pp.fill(x => { x.moveTo(X(.76), Y(.51, sd)); for (const [u, d] of edge) x.lineTo(X(u), Y(d, sd)); x.lineTo(X(1.01), Y(edge[edge.length - 1][1], sd)); x.lineTo(X(1.01), Y(.51, sd)); x.closePath(); }, {c: S.out, b: .6});
      for (let k = 0; k < 6; k++) pp.stroke(x => { edge.forEach(([u, d], i) => { const dd = d + (.5 - d) * (.2 + k * .13); i ? x.lineTo(X(u), Y(dd, sd)) : x.moveTo(X(u), Y(dd, sd)); }); }, {b: .36, w: 3, c: 'rgba(0,0,0,.1)'});
    }
    const nn = V(), pg = grid(16, 30, (u, tt, o) => { const uu = lerp(.76, 1, u); upperP(uu, tt, o); upperN(Math.min(uu, .995), tt, nn); return o.addScaledVector(nn, .0055); }, (u, tt) => [u, tt]);
    add(faceOut(pg, 15 * 17 + 8, V(1, 0, 0)), mat({...pp.tex(), rough: S.outRough, clearcoat: S.clear ? .6 : 0, alphaTest: .5, bumpScale: 1.5}));
  }
  // insole
  if (!D.lite) {
  const ip = new Painter(256, 128, [0, 1, 0, 1], 1024, 512); ip.base(D.insole, 0, .5);
  spMark(ip, 190, 256, 150, 1, {c: 'rgba(255,255,255,.8)', b: .6}); ip.text('SHUTTLE PARK', 380, 256, {font: '800 40px system-ui', c: 'rgba(255,255,255,.75)', spacing: 4});
  const ins = grid(20, 4, (u, k, o) => { const uu = lerp(.03, .97, u), kk = k * 2 - 1, sd = kk >= 0 ? 1 : -1; return o.set(uu, yt(uu) + .004, kk * sideW(uu, sd) * .86); });
  add(faceOut(ins, 2 * 21 + 10, V(0, 1, 0)), mat({...ip.tex(), rough: .9}));
  }
  // padded collar rim
  const rim = []; for (let i = 0; i <= 30; i++) { const u = lerp(.37, .06, i / 30); rim.push([u, .5 + collarHalf(u)]); } for (let i = 1; i <= 30; i++) { const u = lerp(.06, .37, i / 30); rim.push([u, .5 - collarHalf(u)]); }
  const rp = rim.map(([u, t]) => upperP(u, clamp(t, 0, 1)).addScaledVector(upperN(u, clamp(t, 0, 1)), -.009));
  add(new T.TubeGeometry(new T.CatmullRomCurve3(rp), 60, D.knitCollar ? .016 : .024, 6, false), mat({color: D.collar, rough: .8, sheen: D.knitCollar ? .8 : 0, sheenColor: D.upperMat.sheenColor}));
  if (D.knitCollar) {
    const kc = grid(40, 2, (u, tt, o) => {
      const i = u * (rp.length - 1), a = Math.floor(i), f = i - a, q = rp[Math.min(a, rp.length - 1)].clone().lerp(rp[Math.min(a + 1, rp.length - 1)], f);
      return o.copy(q).add(V((q.x - .24) * -.12 * tt, .04 * tt, -q.z * .1 * tt));
    });
    const kp = new Painter(256, 32, [0, 1, 0, 1], 1024, 128); kp.base(D.collar, 0, .5); for (let i = 0; i < 1024; i += 8) kp.fill(x => x.rect(i, 0, 4, 128), {b: .68, c: mix(D.collar, W, .08)});
    add(kc, mat({...kp.tex(), rough: .9, sheen: 1, sheenColor: D.upperMat.sheenColor, side: T.DoubleSide, bumpScale: 1.5}));
  }
}
function tongueMask(ctx) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 60); ctx.quadraticCurveTo(0, 0, 90, 0); ctx.closePath(); ctx.moveTo(512, 0); ctx.lineTo(512, 60); ctx.quadraticCurveTo(512, 0, 422, 0); ctx.closePath(); }
function buildTongue(D, add) {
  const Tg = D.tongue, tp = new Painter(128, 128, [0, 1, 0, 1], 512, 512); tp.base(Tg.c, 0, .5);
  if (Tg.knit) for (let i = 0; i < 512; i += 6) tp.fill(x => x.rect(i, 0, 3, 512), {b: .64});
  tp.fill(x => x.roundRect(150, 40, 212, 110, 26), {c: Tg.patch, b: .66}); tp.text('SP', 256, 95, {font: '900 64px system-ui', c: Tg.patchText, b: .72});
  const c = tp.layers.c; c.save(); c.globalCompositeOperation = 'destination-out'; tongueMask(c); c.fill(); c.restore();
  const n = V(), g = grid(14, 8, (a, s, o) => {
    const u = lerp(.765, .33, a), t = .5 + (s * 2 - 1) * (.115 + .02 * sstep(.44, .33, u)); upperP(clamp(u, 0, 1), t, o); upperN(u, t, n);
    return o.addScaledVector(n, -.003).add(V(.004 * Math.pow(sstep(.45, .33, u), 1.4), .07 * Math.pow(sstep(.45, .33, u), 1.1), 0));
  }, (a, s) => [s, 1 - a]);
  faceOut(g, 4 * 15 + 11, V(0, 1, 0));
  add(g, mat({...tp.tex(), rough: .7, sheen: Tg.knit ? .8 : 0, sheenColor: D.upperMat.sheenColor, alphaTest: .5, bumpScale: 1.5, side: D.lite ? T.DoubleSide : T.FrontSide}));
  if (D.lite) return;
  const mk = document.createElement('canvas'); mk.width = mk.height = 128; const mq = mk.getContext('2d'); mq.fillStyle = '#fff'; mq.fillRect(0, 0, 128, 128); mq.scale(.25, .25); mq.fillStyle = '#000'; tongueMask(mq); mq.fill();
  add(g, mat({color: D.lining, rough: .85, side: T.BackSide, alphaMap: new T.CanvasTexture(mk), alphaTest: .5}));
  if (Tg.loop) {
    const base = upperP(.335, .5).add(V(.004, .072, 0));
    const pts = [base.clone().add(V(.01, -.01, 0)), base.clone().add(V(-.012, .012, 0)), base.clone().add(V(-.03, .012, 0)), base.clone().add(V(-.035, -.01, 0))];
    const lp = new Painter(128, 16, [0, 1, 0, 1], 256, 32); lp.base('#141418', 0, .5); for (let i = 0; i < 256; i += 24) { lp.fill(x => x.rect(i, 4, 8, 24), {c: Tg.loopA}); lp.fill(x => x.rect(i + 12, 4, 4, 24), {c: '#ffffff'}); }
    add(ribbon(pts, .024, V(0, 0, 1)), mat({...lp.tex(), rough: .5, side: T.DoubleSide}));
  }
}
function ribbonN(pts, ns, w, rep = 1) {
  const pos = [], uv = [], idx = [], N = pts.length - 1, Tn = V(), S = V();
  for (let i = 0; i <= N; i++) {
    Tn.subVectors(pts[Math.min(N, i + 1)], pts[Math.max(0, i - 1)]).normalize(); S.crossVectors(Tn, ns[i]).normalize().multiplyScalar(w / 2); const p = pts[i];
    pos.push(p.x - S.x, p.y - S.y, p.z - S.z, p.x + S.x, p.y + S.y, p.z + S.z); uv.push(0, i / N * rep, 1, i / N * rep); if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function ribbon(pts, w, side) {
  const c = new T.CatmullRomCurve3(pts), N = 12, pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) { const p = c.getPoint(i / N), s = side.clone().multiplyScalar(w / 2); pos.push(p.x - s.x, p.y - s.y, p.z - s.z, p.x + s.x, p.y + s.y, p.z + s.z); uv.push(i / N, 0, i / N, 1); if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const at = (p, dir) => new T.Matrix4().compose(p, new T.Quaternion().setFromUnitVectors(V(0, 0, 1), dir), V(1, 1, 1));
function buildLaces(D, add) {
  const L = D.lace, E = D.eyelet, NP = 8, us = []; for (let i = 0; i < NP; i++) us.push(lerp(.385, .735, i / (NP - 1)));
  const eye = (u, s) => { const t = .5 + s * (throatHalf(u) + .058); return {p: upperP(u, t), n: upperN(u, t), u, t}; };
  const lc = document.createElement('canvas'); lc.width = 32; lc.height = 128; const x = lc.getContext('2d'); x.fillStyle = L.c; x.fillRect(0, 0, 32, 128);
  x.strokeStyle = L.c2; x.lineWidth = 2; for (let i = -32; i < 160; i += 8) { x.beginPath(); x.moveTo(0, i); x.lineTo(32, i + 12); x.stroke(); } x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, 0, 3, 128); x.fillRect(29, 0, 3, 128);
  const lt = new T.CanvasTexture(lc); lt.colorSpace = T.SRGBColorSpace; lt.wrapS = lt.wrapT = T.RepeatWrapping;
  const parts = [], seg = (A, B, lift = .0075) => {
    const pts = [], ns = [];
    for (let i = 0; i <= 6; i++) { const f = i / 6, u = lerp(A.u, B.u, f), t = lerp(A.t, B.t, f), p = upperP(u, t), n = upperN(u, t); pts.push(p.addScaledVector(n, (i === 0 || i === 6) ? .001 : lift + .004 * Math.sin(Math.PI * f))); ns.push(n); }
    parts.push([ribbonN(pts, ns, .019, 4)]);
  };
  seg(eye(us[NP - 1], -1), eye(us[NP - 1], 1));
  for (let i = NP - 1; i > 0; i--) { seg(eye(us[i], 1), eye(us[i - 1], -1), .009); seg(eye(us[i], -1), eye(us[i - 1], 1), .0068); }
  // bow
  const top = upperP(.385, .5).add(upperN(.385, .5).multiplyScalar(.016));
  for (const s of [1, -1]) {
    const pts = [top.clone(), top.clone().add(V(-.012, .016, s * .022)), top.clone().add(V(-.036, .018, s * .046)), top.clone().add(V(-.05, .004, s * .036)), top.clone().add(V(-.02, -.002, s * .01)), top.clone()];
    parts.push([new T.TubeGeometry(new T.CatmullRomCurve3(pts), 14, .0046, 4, false)]);
  }
  const knot = new T.SphereGeometry(.0095, 8, 6); parts.push([knot, new T.Matrix4().compose(top, new T.Quaternion(), V(1.2, .75, 1.2))]);
  const tips = [];
  for (const s of [1, -1]) {
    const a = upperP(.43, .5 + s * .16).addScaledVector(upperN(.43, .5 + s * .16), .008), b = upperP(.47, .5 + s * .24).addScaledVector(upperN(.47, .5 + s * .24), .008);
    const c = new T.CatmullRomCurve3([top.clone(), top.clone().add(V(.012, -.006, s * .016)), a, b]); parts.push([new T.TubeGeometry(c, 12, .0046, 4, false)]);
    const end = c.getPoint(1), dir = c.getTangent(1), cyl = new T.CylinderGeometry(.005, .0046, .022, 6);
    tips.push([cyl, new T.Matrix4().compose(end.clone().addScaledVector(dir, .01), new T.Quaternion().setFromUnitVectors(V(0, 1, 0), dir), V(1, 1, 1))]);
  }
  add(merge(parts), mat({map: lt, rough: .75, side: T.DoubleSide}));
  if (!D.lite) add(merge(tips), mat({color: L.tip, rough: L.tipMetal ? .25 : .45, metal: L.tipMetal ? .5 : 0}));
  if (D.lite) return;
  if (!E.hidden) {
    const rings = []; for (const u of us) for (const s of [1, -1]) { const e = eye(u, s); rings.push([new T.TorusGeometry(E.r, .0022, 4, 10), at(e.p.clone().addScaledVector(e.n, .0012), e.n)]); }
    add(merge(rings), mat({color: E.c, rough: E.metal ? .25 : .5, metal: E.metal ? .5 : 0}));
  }
}
function buildHeelTab(D, add) {
  const Tb = D.tab, off = V(-.005, 0, 0), pts = [upperP(0, .34).add(off), upperP(0, .42).add(off), upperP(0, .5).add(off), upperP(0, .5).add(V(-.006, .03, 0)), upperP(0, .5).add(V(.012, .036, 0))];
  add(ribbon(pts, Tb.w, V(0, 0, 1)), mat({color: Tb.c, rough: Tb.metal ? .25 : .6, metal: Tb.metal ? .5 : 0, side: T.DoubleSide}));
}

// ---------- Public ----------
export const REAL_SHOE_LEN = .93;      // heel-to-toe length factor of the draft (user 12-28)
const ANKLE_U = .215;                  // centre of the collar opening along the last
const cache = new Map();
function look(id, lite = false) {
  const key = (LOOKS[id] ? id : 'basic') + (lite ? ':lite' : '');
  if (!cache.has(key)) {
    const D = LOOKS[key.split(':')[0]](), parts = [], add = (geo, material) => parts.push({geo, material}); D.lite = lite;
    buildSole(D, add); buildUpper(D, add); buildTongue(D, add); buildLaces(D, add); buildHeelTab(D, add);
    cache.set(key, parts);
  }
  return cache.get(key);
}
// One figure's pair. Materials are cloned per pair (figures fade see-through on their own); geometry and textures are shared.
// size: {length, width, height} of the shoe in the caller's units (defaults: the draft's own proportions at length 1).
// lite (the match): no inside lining, insole, eyelets, lace tips, midsole windows or pull loop, and a coarser upper.
export function createRealShoePair(id, {length = 1, width, height, lite = false} = {}) {
  const parts = look(id, lite), k = length / REAL_SHOE_LEN, materials = parts.map(p => p.material.clone());
  const make = left => {
    const outer = new T.Group(), inner = new T.Group(); outer.name = 'realShoe'; outer.add(inner);
    // model frame: +x toe, +z lateral; turned so the toe points -Z and the lateral side +X
    inner.scale.x = REAL_SHOE_LEN; inner.position.x = -ANKLE_U * REAL_SHOE_LEN;
    parts.forEach((p, i) => { const m = new T.Mesh(p.geo, materials[i]); m.castShadow = false; inner.add(m); });
    outer.rotation.y = Math.PI / 2;
    outer.scale.set(k, height != null ? height / .362 : k, (width != null ? width / .33 : k) * (left ? -1 : 1));
    return outer;
  };
  return {right: make(false), left: make(true), materials, dispose: () => materials.forEach(m => m.dispose())};
}
// Debug / test helper: triangle and draw-call count of one shoe.
export function realShoeStats(id, lite = false) { const parts = look(id, lite); return {draws: parts.length, tris: Math.round(parts.reduce((t, p) => t + (p.geo.index ? p.geo.index.count : p.geo.attributes.position.count) / 3, 0))}; }

// Shop thumbnails (outer side, toe to the right, like the old flat icons): one small offscreen renderer, one shoe at a
// time so opening the shoe tab never stalls; the renderer is released once the queue is empty.
const thumbs = new Map();
let thumbKit = null, thumbQueue = Promise.resolve(), thumbPending = 0;
function thumbStage() {
  if (thumbKit) return thumbKit;
  const canvas = document.createElement('canvas'); canvas.width = 360; canvas.height = 210;
  const r = new T.WebGLRenderer({canvas, antialias: true, alpha: true, preserveDrawingBuffer: true});
  r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.1; r.setClearColor(0, 0);
  const scene = new T.Scene(); scene.add(new T.HemisphereLight('#ffffff', '#8a7a66', 2));
  const key = new T.DirectionalLight('#ffffff', 2.4); key.position.set(2, 3, 1.5); scene.add(key);
  const rim = new T.DirectionalLight('#dfe8ff', 1.2); rim.position.set(-2, 1.5, -2); scene.add(rim);
  const cam = new T.PerspectiveCamera(22, 360 / 210, .1, 20);
  // shoe frame: toe -Z, lateral +X; a camera on +X sees the outer side with the toe to the right
  const cx = 0, cz = -(.5 - ANKLE_U) * REAL_SHOE_LEN; cam.position.set(1.6, .6, cz + .36); cam.lookAt(cx, .15, cz);
  return (thumbKit = {r, scene, cam, canvas});
}
export function realShoeThumb(id) {
  if (thumbs.has(id)) return thumbs.get(id);
  thumbPending++;
  const job = thumbQueue.then(() => new Promise(res => setTimeout(res, 16))).then(() => {
    const k = thumbStage(), pair = createRealShoePair(id);
    k.scene.add(pair.right); k.r.render(k.scene, k.cam); const url = k.canvas.toDataURL('image/png');
    k.scene.remove(pair.right); pair.dispose();
    return url;
  }).finally(() => {
    if (--thumbPending === 0 && thumbKit) { thumbKit.r.dispose(); thumbKit.r.forceContextLoss(); thumbKit = null; }
  });
  thumbQueue = job.catch(() => {});
  thumbs.set(id, job);
  return job;
}
