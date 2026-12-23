// Real-racket model for the game (user 12-16): the shape measured from the user's reference photo (classic oval head,
// short throat, long thin shaft, long cone, octagonal see-through handle) with a printed design per racket. This is the
// light game version of docs/racket-head/racket-real-10.html: fewer frame segments, the strings as one textured plane,
// one colour map per part (callers dispose `material.map`), plain MeshStandardMaterial.
// Same frame as racket-model.js: origin = where the hand holds, +Y along the shaft, string-bed centre at `bed`, strings
// face local Z.
import * as T from 'three';
import {renderStencilToContext} from './racket-model.js';
import {GRIP_COLORS} from '../rules/gear.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth01 = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------- Fixed shape (metres), measured from the reference photo: 364 px tip to butt = 675 mm ----------
const MPX = .675 / 364, PXY = y => .455 - (y - 85.5) * MPX;
const BED = .455, BUTT = PXY(381.5), HANDLE_TOP = PXY(294), CONE_TOP = PXY(266), JUNCTION = PXY(156.5), BRIDGE_Y = PXY(150.5), HEAD_TOP = PXY(17.5);
const HW = [10,14.5,17.5,20,22,24.5,25.5,27.5,28.5,29,30,31,32,33,34,36.5,37,37,38,38.5,39,40,40,41,41.5,42.5,42.5,43.5,44.5,44,44.5,45,45.5,46,46.5,46.5,47,47.5,48,48,48,49,49,49.5,49.5,50.5,50.5,50.5,50.5,51,51,51.5,52,51.5,52,53,52.5,52.5,52.5,53,53.5,53.5,53.5,54,53.5,53.5,54,54,54,54,54,54,54,54,54,53.5,54,54,54,54,54,53.5,53,53.5,53.5,53,53,52.5,52.5,52.5,52,51.5,51,51,51,50.5,50,50,49.5,49.5,49,48.5,47.5,47.5,47.5,46.5,46,45.5,45,44.5,44,43,42.5,41.5,40.5,40.5,39.5,38,37.5,36.5,35.5,34.5,33.5,31.5,30.5,29.5,27.5,26.5,25,22.5,21,17.5,16.5,15.5,9,7,4.5,2.5,2];
const PROF = {w: .0058, dIn: .0098, dOut: .0078, m: 4.5, g: .0032, gd: .001};
// User 12-16: the whole racket a little smaller (90 %), shrunk about the string-bed centre so the contact point the game
// plays with does not move; the hand still holds the lower handle.
export const REAL_RACKET_SIZE = .9;
const W_THROAT = .008, SHAFT_R = .0031, SHAFT_BOT = CONE_TOP - .003, SHAFT_TOP = JUNCTION - .006, HANDLE_APO = .0118;

function profFn(P, wAt = null) {
  return (phi, f = 1) => {
    const th = phi - Math.PI, c = Math.cos(th), s = Math.sin(th), e = 2 / P.m, w = wAt ? wAt(f) : P.w;
    let u = w / 2 * Math.sign(c) * Math.abs(c) ** e;
    const d = lerp(P.dIn, P.dOut, clamp(u / w + .5)), v = d / 2 * Math.sign(s) * Math.abs(s) ** e;
    if (c > 0 && P.g) { const k = Math.max(0, 1 - (Math.abs(v) / (P.g / 2)) ** 6); u -= P.gd * k * c ** 8; }
    return [u, v];
  };
}
const armW = f => lerp(W_THROAT, PROF.w, smooth01(0, .16, f));
function sweepGeo(pts, prof, P, flipU = false, fr = null) {
  const n = pts.length, Ls = [0];
  for (let r = 1; r < n; r++) Ls.push(Ls[r - 1] + pts[r].distanceTo(pts[r - 1]));
  const tot = Ls[n - 1] || 1, pos = [], uv = [], idx = [], Tn = V(), N = V();
  for (let i = 0; i < n; i++) {
    Tn.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize(); N.set(Tn.y, -Tn.x, 0);
    const f = fr ? fr[i] : (flipU ? 1 - Ls[i] / tot : Ls[i] / tot);
    for (let k = 0; k <= P; k++) { const [u, v] = prof(k / P * TAU, f), p = pts[i]; pos.push(p.x + N.x * u, p.y + N.y * u, p.z + v); uv.push(flipU ? 1 - Ls[i] / tot : Ls[i] / tot, k / P); }
  }
  for (let r = 0; r < n - 1; r++) for (let k = 0; k < P; k++) { const a = r * (P + 1) + k, b = a + P + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
// one arm from the throat to the top of the head (the left arm mirrors it), the bridge and the string bed outline
const SHAPE = (() => {
  const HWS = HW.map((_, i) => { const r = Math.min(6, i, HW.length - 1 - i); let s = 0, w = 0; for (let k = -r; k <= r; k++) { const g = Math.exp(-k * k / (2 * (r / 2 + .01) ** 2)); s += HW[i + k] * g; w += g; } return s / w; });
  const raw = [V(0, HEAD_TOP, 0)];
  for (let i = 0; i < HW.length - 5; i += 4) raw.push(V(HWS[i] * MPX, PXY(18 + i), 0));
  for (let i = HW.length - 5; i < HW.length; i++) raw.push(V(HWS[i] * MPX, PXY(18 + i), 0));
  raw.push(V(.0012, JUNCTION, 0));
  const outer = new T.CatmullRomCurve3(raw.reverse(), false, 'centripetal').getSpacedPoints(110);
  const cum = [0]; for (let i = 1; i < outer.length; i++) cum.push(cum[i - 1] + outer[i].distanceTo(outer[i - 1]));
  const len = cum.at(-1), frac = cum.map(c => c / len), Tt = V(), N = V();
  const off = k => outer.map((p, i) => { Tt.subVectors(outer[Math.min(outer.length - 1, i + 1)], outer[Math.max(0, i - 1)]).normalize(); N.set(Tt.y, -Tt.x, 0);
    const q = p.clone().addScaledVector(N, -k * armW(frac[i])); q.x = Math.max(.0012, q.x); return q; });
  const right = off(.5), innerR = off(1); right.at(-1).x = 0;
  const left = right.map(p => V(-p.x, p.y, 0)).reverse();
  let bx = right[0].x, best = 1e9; for (const p of right) { const d = Math.abs(p.y - BRIDGE_Y); if (d < best) { best = d; bx = p.x; } }
  const bridge = []; for (let i = 0; i <= 12; i++) bridge.push(V(lerp(-bx, bx, i / 12), BRIDGE_Y, 0));
  const bedBottom = BRIDGE_Y + .0032, ir = innerR.filter(p => p.y > bedBottom), inner = [...ir, ...ir.map(p => V(-p.x, p.y, 0)).reverse()].map(p => [p.x, p.y - BED]);
  let perim = 0; { const pf = profFn(PROF); let prev = null; for (let k = 0; k <= 64; k++) { const q = pf(k / 64 * TAU); if (prev) perim += Math.hypot(q[0] - prev[0], q[1] - prev[1]); prev = q; } }
  const join = frac[outer.findIndex(p => p.y > BRIDGE_Y)] || .03;
  return {right, left, frac, len, join, bridge, inner, perim, bedTop: HEAD_TOP - PROF.w - BED, bedBot: bedBottom - BED};
})();
// string layout: 22 mains x 21 crosses inside the bed (for the grommets and the string texture)
const STRING_LAYOUT = (() => {
  const inner = SHAPE.inner, Bi = Math.max(...inner.map(p => p[0]));
  const span = (axis, val) => { let lo = 1e9, hi = -1e9; for (let i = 0; i < inner.length; i++) { const p = inner[i], q = inner[(i + 1) % inner.length], a = axis ? p[1] : p[0], b = axis ? q[1] : q[0];
    if ((a - val) * (b - val) <= 0 && a !== b) { const t = (val - a) / (b - a), o = axis ? p[0] + t * (q[0] - p[0]) : p[1] + t * (q[1] - p[1]); lo = Math.min(lo, o); hi = Math.max(hi, o); } } return [lo, hi]; };
  const mains = [], crosses = [];
  for (let i = 0; i < 22; i++) { const xv = (i - 10.5) * (2 * Bi - .012) / 21; mains.push([xv, ...span(0, xv)]); }
  for (let j = 0; j < 21; j++) { const yv = lerp(SHAPE.bedBot + .007, SHAPE.bedTop - .008, j / 20); crosses.push([yv, ...span(1, yv)]); }
  const ys = inner.map(p => p[1]);
  return {mains, crosses, Bi, yMin: Math.min(...ys), yMax: Math.max(...ys)};
})();

// ---------- Designs ----------
// frame.art paints the arm: f = along the arm (0 at the throat, ~.5 at 3 o'clock, 1 at the top), lengths in mm,
// v = across the half section (0 inner face .. .25 front face .. .5 outer groove); the back face is mirrored.
const NEW = {
  school100: {model: 'SCHOOL 100', print: '3U G5 · ALUMINIUM · MAX 22 LBS',
    frame: {base: '#1d4fb0', finish: 'metal', art: (g, D) => {
      g.band(.2, .44, '#f4f6f8', {v0: .165, v1: .335, sk0: 6, sk1: 6}); g.text('SCHOOL 100', .32, 30, '#1d4fb0', {weight: 900});
      g.pin(.47, .82, .185, '#f4f6f8', .5); g.pin(.47, .82, .315, '#f4f6f8', .5);
      g.text('SHUTTLE PARK', .64, 17, '#ffffff', {weight: 700}); g.text(D.print, .1, 12, '#dbe6ff', {weight: 600}); }},
    shaft: {stops: [[0, '#c3c8cf'], [1, '#eef1f4']], finish: 'chrome', art: s => { s.ring(.96, 3, '#1d4fb0'); s.ring(.06, 2, '#1d4fb0'); s.text('SCHOOL 100', .55, 40, '#1d4fb0'); }},
    cone: {c: '#1b1c1f', t: '#ffffff', finish: 'gloss'}, collar: {c: '#c9ced5', finish: 'chrome'},
    bumper: '#1a1a1c', grommet: '#1a1a1c', strings: {color: '#f4f2ea', stencil: null}, grip: '#1a1a1c', cap: {c: '#18181a', logo: '#ffffff'}},
  flare300: {model: 'FLARE 300', print: '4U G5 · HEAD HEAVY · MAX 24 LBS',
    frame: {base: '#121214', finish: 'gloss', art: (g, D) => {
      g.band(.12, .7, '#d4161e', {sk0: 12, sk1: -16}); g.shard(.4, 30, '#121214', {v0: .06, v1: .2, sk: 10});
      g.chev(.55, 6, '#121214', {v0: .16, v1: .34}); g.chev(.575, 6, '#121214', {v0: .16, v1: .34});
      g.shard(.75, 22, '#d4161e', {v0: .12, v1: .4, sk: 7}); g.shard(.83, 14, '#ff4a3a', {v0: .18, v1: .34, sk: 5}); g.pin(.15, .38, .18, '#ffffff', .4);
      g.text('FLARE 300', .27, 32, '#ffffff', {weight: 900, italic: true}); g.text('SHUTTLE PARK', .47, 16, '#121214'); g.text(D.print, .64, 12, '#121214', {weight: 600}); }},
    shaft: {stops: [[0, '#141416'], [1, '#1c1c1f']], finish: 'gloss', art: s => { s.ring(.92, 2, '#e2262d'); s.streak(.8, 40, '#e2262d'); s.text('FLARE 300', .42, 40, '#e2262d', {italic: true}); }},
    cone: {c: '#141416', t: '#e2262d', finish: 'gloss'},
    bumper: '#141416', grommet: '#141416', strings: {color: '#f2f2ee', stencil: '#141416'}, grip: '#dc2a2e', cap: {c: '#141416', logo: '#e0262c'}},
  spark330: {model: 'SPARK 330', print: '4U G5 · EVEN · MAX 25 LBS',
    frame: {base: '#111214', finish: 'gloss', art: (g, D) => {
      for (let k = 0; k < 7; k++) g.shard(.36 + k * .048, 26 - k * 2, k % 2 ? '#d8b36a' : '#e3272c', {v0: .06 + .025 * (k % 2), v1: .44, sk: 14});
      g.shard(.33, 10, '#e3272c', {v0: .18, v1: .32, sk: 5}); g.pin(.04, .18, .25, '#e3272c', .5);
      g.text('SPARK 330', .2, 30, '#d8b36a', {weight: 900}); g.text('SHUTTLE PARK', .82, 16, '#e3272c'); g.text(D.print, .1, 11, '#9a9aa0', {weight: 600}); }},
    shaft: {stops: [[0, '#121315'], [1, '#1a1b1e']], finish: 'gloss', art: s => { s.streak(.85, 30, '#e3272c'); s.ring(.06, 2, '#d8b36a'); s.text('SPARK 330', .5, 40, '#d8b36a'); }},
    cone: {c: '#111214', t: '#d8b36a', finish: 'gloss'},
    bumper: '#111214', grommet: '#111214', strings: {color: '#f6f6f2', stencil: '#121212', big: true}, grip: '#151517', cap: {c: '#111214', logo: '#d8b36a'}},
  airstream200: {model: 'AIRSTREAM 200', print: '4U G5 · SPEED · MAX 28 LBS', sticker: true,
    frame: {base: '#0b0c0f', finish: 'gloss', art: g => { const B = '#1f5fe0', B2 = '#3f86ff';
      g.shard(.05, 26, B, {v0: .2, v1: .32, sk: 9}); g.shard(.12, 18, B2, {v0: .13, v1: .25, sk: 7}); g.shard(.21, 30, B, {v0: .24, v1: .4, sk: 12});
      g.shard(.45, 22, B, {v0: .09, v1: .21, sk: 8}); g.shard(.51, 34, B2, {v0: .2, v1: .34, sk: 12}); g.shard(.61, 16, B, {v0: .29, v1: .42, sk: 6});
      g.shard(.69, 26, B, {v0: .11, v1: .25, sk: 10}); g.shard(.8, 20, B2, {v0: .2, v1: .32, sk: 8}); g.shard(.9, 14, B, {v0: .15, v1: .29, sk: 6});
      g.shard(.3, 8, '#d9b35b', {v0: .2, v1: .3, sk: 4}); g.shard(.76, 6, '#d9b35b', {v0: .26, v1: .36, sk: 3});
      g.text('AIRSTREAM 200', .375, 22, '#d9b35b', {weight: 900}); g.text('SHUTTLE PARK', .955, 13, '#d9b35b'); }},
    shaft: {stops: [[0, '#0d0e11'], [1, '#121317']], finish: 'gloss', art: s => { s.streak(.72, 40, '#1f5fe0'); s.streak(.5, 18, '#3f86ff', {sk: 8}); s.ring(.97, 1.5, '#d9b35b'); s.text('AIRSTREAM 200', .6, 34, '#d9b35b'); s.text('HIGH MODULUS 24T', .26, 20, '#8b8f98', {weight: 600}); }},
    cone: {c: '#0d0e11', t: '#d9b35b', finish: 'gloss'},
    bumper: '#0b0c0f', grommet: '#0b0c0f', strings: {color: '#f6f6f2', stencil: '#1f5fe0'}, grip: '#121214', cap: {c: '#111214', logo: '#c0c4ca'}},
  petal5u: {model: 'PETAL 5U', print: '5U G6 · HEAD LIGHT · MAX 26 LBS',
    frame: {base: '#f6f5f2', finish: 'gloss', art: g => {
      g.band(.58, 1.01, '#f3b6cb', {sk0: -14}); g.chev(.24, 5, '#b48ae6', {v0: .18, v1: .32}); g.chev(.265, 5, '#cfa8f0', {v0: .18, v1: .32});
      g.shard(.36, 26, '#b48ae6', {v0: .07, v1: .3, sk: 10}); g.shard(.44, 18, '#cfa8f0', {v0: .2, v1: .43, sk: 8}); g.shard(.52, 14, '#f5d870', {v0: .15, v1: .28, sk: 6});
      g.shard(.63, 20, '#b48ae6', {v0: .06, v1: .2, sk: 8}); g.shard(.71, 12, '#ffffff', {v0: .24, v1: .38, sk: 6}); g.shard(.9, 10, '#b48ae6', {v0: .12, v1: .24, sk: 5});
      g.text('PETAL 5U', .14, 28, '#8f66d0', {weight: 900, italic: true}); g.text('SHUTTLE PARK', .8, 15, '#ffffff'); }},
    shaft: {stops: [[0, '#f2f1ee'], [1, '#ffffff']], finish: 'gloss', art: s => { s.streak(.86, 30, '#f3b6cb'); s.streak(.18, 20, '#b48ae6', {sk: 8}); s.text('PETAL 5U', .55, 40, '#b48ae6', {italic: true}); }},
    cone: {c: '#f2f1ee', t: '#b48ae6', finish: 'gloss'},
    bumper: '#f0a9c1', grommet: '#18181b', strings: {color: '#fbfbf8', stencil: '#2a3350'}, grip: '#f5f5f3', cap: {c: '#f5f5f3', logo: '#b48ae6'}},
  blaze800: {model: 'BLAZE 800', print: '4U G5 · HEAD HEAVY · MAX 30 LBS', power: true,
    frame: {base: '#131315', finish: 'gloss', art: g => {
      g.band(.3, .64, '#caa24a', {sk0: 12, sk1: -16}); g.band(.62, 1.01, '#d0161c', {sk0: -16});
      g.shard(.36, 20, '#131315', {v0: .1, v1: .3, sk: 9}); g.shard(.46, 26, '#131315', {v0: .22, v1: .42, sk: 10}); g.shard(.56, 14, '#131315', {v0: .07, v1: .22, sk: 6});
      g.shard(.41, 8, '#d0161c', {v0: .29, v1: .41, sk: 5}); g.shard(.08, 18, '#d0161c', {v0: .18, v1: .32, sk: 8}); g.pin(.14, .3, .2, '#caa24a', .4);
      g.shard(.7, 16, '#131315', {v0: .08, v1: .2, sk: 7}); g.shard(.86, 12, '#ff5a3a', {v0: .2, v1: .32, sk: 5});
      g.text('BLAZE 800', .2, 30, '#caa24a', {weight: 900, italic: true}); g.text('SHUTTLE PARK', .79, 16, '#f3d17a'); }},
    shaft: {stops: [[0, '#d21d1f'], [.45, '#d21d1f'], [.55, '#151517'], [1, '#151517']], finish: 'gloss', art: s => { s.ring(.5, 1.5, '#caa24a'); s.streak(.28, 25, '#caa24a'); s.text('BLAZE 800', .76, 36, '#caa24a', {italic: true}); s.text('30T CARBON', .2, 22, '#ffd9a0', {weight: 700}); }},
    cone: {c: '#cf1d1f', t: '#f0cf7a', finish: 'gloss'},
    bumper: '#131315', grommet: '#131315', strings: {color: '#f6f6f2', stencil: '#1b1b1d'}, grip: '#2a2b2f', cap: {c: '#d8344a', logo: '#ffffff'}},
  mintguard70: {model: 'MINT GUARD 70', print: '4U G5 · HEAD LIGHT · MAX 29 LBS',
    frame: {base: '#0f1113', finish: 'gloss', art: g => {
      g.fade(.24, .44, '#5fe0c8'); g.band(.44, .72, '#5fe0c8'); g.fade(.72, .82, '#5fe0c8', {rev: true});
      g.shard(.5, 20, '#0f1113', {v0: .06, v1: .2, sk: 8}); g.shard(.6, 24, '#0f1113', {v0: .28, v1: .44, sk: 10}); g.shard(.55, 8, '#ffffff', {v0: .3, v1: .4, sk: 4});
      g.pin(.12, .46, .175, '#8a6ad8', .4); g.pin(.66, .92, .325, '#8a6ad8', .4);
      g.shard(.86, 16, '#5fe0c8', {v0: .14, v1: .3, sk: 7}); g.shard(.93, 10, '#9ef0de', {v0: .2, v1: .32, sk: 5});
      g.text('MINT GUARD 70', .15, 24, '#5fe0c8', {weight: 900}); g.text('SHUTTLE PARK', .58, 15, '#0f1113'); }},
    shaft: {stops: [[0, '#101214'], [1, '#15181b']], finish: 'gloss', art: s => { s.streak(.82, 34, '#5fe0c8'); s.ring(.06, 1.5, '#8a6ad8'); s.text('MINT GUARD 70', .5, 32, '#5fe0c8'); }},
    cone: {c: '#f2f3f2', t: '#0f1113', finish: 'gloss'},
    bumper: '#0f1113', grommet: '#0f1113', strings: {color: '#f6f6f2', stencil: '#1d2a3a'}, grip: '#f3f4f3', cap: {c: '#f3f4f3', logo: '#3cc7ad'}},
  novapro99: {model: 'NOVA PRO 99', print: '3U G5 · EXTRA STIFF · MAX 31 LBS', power: true,
    frame: {base: '#1b2430', finish: 'matte', art: g => {
      g.band(.66, 1.01, '#ff5a7a', {sk0: -18, grad: ['#ff7a2a', '#ff4f8b']});
      g.shard(.74, 18, '#1b2430', {v0: .06, v1: .2, sk: 8}); g.shard(.87, 14, '#1b2430', {v0: .3, v1: .44, sk: 6});
      g.shard(.2, 30, '#9cf05a', {v0: .3, v1: .38, sk: 12}); g.shard(.47, 26, '#9cf05a', {v0: .11, v1: .19, sk: 10}); g.shard(.63, 12, '#9cf05a', {v0: .26, v1: .34, sk: 5}); g.shard(.91, 10, '#9cf05a', {v0: .16, v1: .24, sk: 4});
      g.shard(.09, 22, '#ff4f8b', {v0: .15, v1: .29, sk: 9}); g.shard(.3, 16, '#ff7a2a', {v0: .07, v1: .19, sk: 7}); g.shard(.37, 28, '#ff4f8b', {v0: .22, v1: .43, sk: 12});
      g.shard(.56, 6, '#e0c070', {v0: .18, v1: .3, sk: 3});
      g.text('NOVA PRO 99', .575, 22, '#e0c070', {weight: 900, italic: true}); g.text('SHUTTLE PARK', .16, 14, '#ffffff'); }},
    shaft: {stops: [[0, '#e8331f'], [1, '#ff7a1a']], finish: 'gloss', art: s => { s.ring(.96, 3, '#1b2430'); s.streak(.2, 18, '#9cf05a'); s.text('NOVA PRO 99', .6, 36, '#f1d27a', {italic: true}); s.text('40T ULTRA CARBON', .3, 20, '#1b2430', {weight: 700}); }},
    cone: {c: '#d92a1d', t: '#f1d27a', finish: 'gloss'},
    bumper: '#141a24', grommet: '#141a24', strings: {color: '#f6f6f2', stencil: '#1b2430'}, grip: '#141518', cap: {c: '#141518', logo: '#ff7a2a'}},
  carbonx: {model: 'CARBON X ZERO', print: '4U G5 · TOUR · MAX 32 LBS',
    frame: {base: '#16171a', carbon: ['#141518', '#3a3c42'], finish: 'gloss', art: g => {
      g.pin(.05, .95, .165, '#d6b25e', .35); g.pin(.05, .95, .335, '#d6b25e', .35);
      g.chev(.49, 4, '#d6b25e', {v0: .19, v1: .31}); g.chev(.505, 4, '#d6b25e', {v0: .19, v1: .31});
      g.text('CARBON X ZERO', .3, 22, '#d6b25e', {weight: 900}); g.text('SHUTTLE PARK', .7, 15, '#d6b25e'); g.text('TOUR EDITION', .88, 11, '#d6b25e', {weight: 700}); }},
    shaft: {stops: [[0, '#16171a'], [1, '#16171a']], carbon: ['#141518', '#3a3c42'], finish: 'gloss', art: s => { s.ring(.96, 1.2, '#d6b25e'); s.ring(.06, 1.2, '#d6b25e'); s.text('CARBON X ZERO', .55, 32, '#d6b25e'); }},
    cone: {c: '#141518', t: '#d6b25e', finish: 'gloss'},
    bumper: '#0e0f11', grommet: '#c9a24e', strings: {color: '#1f1f22', stencil: '#d6b25e'}, grip: '#0f1012', cap: {c: '#4a4c52', logo: '#d6b25e', metal: true}},
  aurora: {model: 'AURORA SIGNATURE', print: 'LIMITED 0001 / 2026', sticker: 'limited',
    frame: {base: '#f3f1ec', finish: 'pearl', art: g => {
      for (const [f, l, c] of [[.3, 30, '#cfe6ff'], [.38, 24, '#f6d3ef'], [.62, 28, '#e3d6ff'], [.7, 18, '#cfe6ff'], [.84, 16, '#f6d3ef']]) g.shard(f, l, c, {alpha: .8, v0: .07, v1: .43, sk: 10});
      g.pin(.08, .96, .25, '#d4ae5a', .3); for (const f of [.46, .475, .49]) g.chev(f, 3.5, '#d4ae5a', {v0: .2, v1: .3});
      g.text('AURORA', .19, 30, '#c9a24e', {serif: true, weight: 700}); g.text('SHUTTLE PARK', .56, 15, '#c9a24e', {serif: true, weight: 700}); g.text('LIMITED 0001 / 2026', .82, 11, '#b08a3a', {weight: 700}); }},
    shaft: {stops: [[0, '#f1efe9'], [1, '#f7f5f0']], finish: 'pearl', art: s => { s.ring(.96, 1.5, '#d4ae5a'); s.ring(.06, 1.5, '#d4ae5a'); s.text('AURORA SIGNATURE', .55, 30, '#c9a24e', {serif: true, weight: 700}); }},
    cone: {c: '#c9a24e', t: '#f7f5f0', finish: 'goldmetal'}, collar: {c: '#f3f1ec', finish: 'pearl'},
    bumper: '#e9e5dc', grommet: '#d4ae5a', strings: {color: '#f7f3e6', stencil: '#c9a24e'}, grip: '#f6f4ef', cap: {c: '#c9a24e', logo: '#ffffff', metal: true}},
};
// The original shop rackets keep their colours and get a printed design in the same style, chosen by racket type.
const OLD_MODEL = {starter: 'STARTER 100', thunder: 'THUNDER STRIKE', blaze: 'BLAZE X', bolt: 'BOLT JET', phoenix: 'PHOENIX EDGE', ironwall: 'IRON WALL',
  mist: 'MIST GUARD', shield: 'SHIELD COUNTER', silk: 'SILK TOUCH', airwave: 'AIRWAVE', core: 'CORE ALLROUND', balance: 'BALANCE PRO'};
const lum = h => { const c = new T.Color(h); return .2126 * c.r + .7152 * c.g + .0722 * c.b; };
function mixHex(a, b, t) { return '#' + new T.Color(a).lerp(new T.Color(b), t).getHexString(); }
function autoDesign(r) {
  const base = r.frame, light = lum(base) > .45, acc = Math.abs(lum(r.accent) - lum(base)) < .12 ? (light ? '#8a929c' : '#e8eaee') : r.accent;
  const dark = mixHex(base, '#000000', light ? .15 : .35), model = OLD_MODEL[r.id] || String(r.name || r.id).toUpperCase(), type = r.type || '';
  const art = g => {
    if (/공격/.test(type)) { g.band(.66, 1.01, acc, {sk0: -16}); g.shard(.74, 16, base, {v0: .08, v1: .22, sk: 7}); g.shard(.22, 26, acc, {v0: .2, v1: .34, sk: 10}); g.shard(.46, 20, acc, {v0: .1, v1: .24, sk: 8}); g.shard(.55, 10, acc, {v0: .28, v1: .4, sk: 5}); }
    else if (/수비/.test(type)) { g.pin(.06, .94, .18, acc, .5); g.pin(.06, .94, .32, acc, .5); g.fade(.38, .5, acc); g.band(.5, .62, acc); g.fade(.62, .74, acc, {rev: true}); }
    else if (/컨트롤/.test(type)) { g.pin(.08, .95, .25, acc, .35); for (const f of [.45, .465, .48]) g.chev(f, 4, acc, {v0: .19, v1: .31}); g.shard(.7, 18, acc, {v0: .1, v1: .2, sk: 7}); }
    else if (/스피드/.test(type)) { for (const [f, l, v0, v1] of [[.08, 24, .2, .32], [.22, 30, .1, .24], [.47, 26, .24, .38], [.62, 18, .12, .24], [.78, 22, .2, .34], [.9, 12, .14, .26]]) g.shard(f, l, acc, {v0, v1, sk: 9}); }
    else if (/올라운드/.test(type)) { g.band(.4, .62, acc, {sk0: 10, sk1: -10}); g.shard(.47, 16, base, {v0: .1, v1: .24, sk: 7}); g.pin(.1, .36, .25, acc, .4); g.pin(.68, .94, .25, acc, .4); }
    else { g.pin(.46, .82, .2, acc, .35); g.pin(.46, .82, .3, acc, .35); }
    g.text(model, .3, 26, acc, {weight: 900}); g.text('SHUTTLE PARK', /공격/.test(type) ? .56 : .84, 15, acc);
  };
  return {model, print: '', frame: {base, finish: 'gloss', art},
    shaft: {stops: [[0, base], [1, base]], finish: 'gloss', art: s => { s.streak(.8, 30, acc); s.ring(.06, 2, acc); s.text(model, .5, 34, acc); }},
    cone: {c: base, t: acc, finish: 'gloss'}, bumper: dark, grommet: light ? '#1a1b1e' : dark, strings: {color: r.accent, stencil: null},
    grip: r.frame, cap: {c: base, logo: acc}};
}
export const REAL_RACKET_IDS = Object.keys(NEW);
export function racketDesign(r) { return NEW[r?.id] ? {...NEW[r.id], id: r.id} : {...autoDesign(r || {}), id: r?.id || 'starter'}; }

// ---------- Paint (canvas colour maps, cached per design) ----------
const FINISH = {gloss: [.22, .04], matte: [.62, .03], metal: [.34, .7], chrome: [.12, .95], goldmetal: [.22, .95], pearl: [.26, .12]};
const FONT = (px, serif, weight = 800, italic = false) => `${italic ? 'italic ' : ''}${weight} ${px}px ${serif ? 'Georgia,"Times New Roman",serif' : '"Segoe UI","Arial Narrow",Arial,sans-serif'}`;
const hexA = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
function rand(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ s >>> 15, 2246822507) ^ Math.imul(s ^ s >>> 13, 3266489909)) >>> 0) / 4294967296; }
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function weave(x, W, H, ku, kv, c0, c1, size = 2.2) {
  const tu = size * ku, tv = size * kv;
  for (let i = 0; i * tu < W + tu; i++) for (let j = 0; j * tv < H + tv; j++) {
    const hz = ((i + j) & 3) < 2, X = i * tu, Y = j * tv, g = hz ? x.createLinearGradient(0, Y, 0, Y + tv) : x.createLinearGradient(X, 0, X + tu, 0);
    g.addColorStop(0, c0); g.addColorStop(.5, c1); g.addColorStop(1, c0); x.fillStyle = g; x.fillRect(X, Y, tu + .6, tv + .6);
  }
}
const cache = new Map();
const cached = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
function paintFrame(D, strung, stringCol) {
  return cached(`f|${D.id}|${strung}|${stringCol}`, () => {
    const F = D.frame, W = 2048, H = 256, [c, x] = canvas(W, H);
    const Lmm = SHAPE.len * 1000, ku = W / Lmm, kv = H / (SHAPE.perim * 1000), sx = ku / kv, mm = v => v / Lmm;
    x.fillStyle = F.base; x.fillRect(0, 0, W, H);
    if (F.carbon) weave(x, W, H, ku, kv, F.carbon[0], F.carbon[1]);
    const shape = (pts, col, o = {}) => { for (const m of [0, 1]) { const p = new Path2D(); pts.forEach(([f, v], i) => { const X = f * W, Y = (m ? 1 - v : v) * H; i ? p.lineTo(X, Y) : p.moveTo(X, Y); }); p.closePath();
      let fill = col; if (o.grad) { const gr = x.createLinearGradient(pts[0][0] * W, 0, pts[1][0] * W, 0); gr.addColorStop(0, o.grad[0]); gr.addColorStop(1, o.grad[1]); fill = gr; } else if (o.fill) fill = o.fill;
      x.globalAlpha = o.alpha ?? 1; x.fillStyle = fill; x.fill(p); x.globalAlpha = 1; } };
    const g = {
      band: (f0, f1, col, o = {}) => { const a = mm(o.sk0 || 0), b = mm(o.sk1 || 0), v0 = o.v0 ?? 0, v1 = o.v1 ?? .5; shape([[f0, v0], [f1, v0], [f1 + b, v1], [f0 + a, v1]], col, o); },
      shard: (f, len, col, o = {}) => { const v0 = o.v0 ?? .06, v1 = o.v1 ?? .44, s = mm(o.sk ?? 8), L = mm(len); shape([[f, v1], [f + s, v0], [f + L, v0], [f + L - s, v1]], col, o); },
      chev: (f, size, col, o = {}) => { const v0 = o.v0 ?? .1, v1 = o.v1 ?? .4, vm = (v0 + v1) / 2, a = mm(size), t = mm(o.th ?? size * .5); shape([[f, v0], [f + t, v0], [f + t + a, vm], [f + t, v1], [f, v1], [f + a, vm]], col, o); },
      pin: (f0, f1, v, col, w = .45, o = {}) => { const h = w * kv / H / 2; shape([[f0, v - h], [f1, v - h], [f1, v + h], [f0, v + h]], col, o); },
      fade: (f0, f1, col, o = {}) => { const gr = x.createLinearGradient(f0 * W, 0, f1 * W, 0); gr.addColorStop(0, hexA(col, o.rev ? 1 : 0)); gr.addColorStop(1, hexA(col, o.rev ? 0 : 1)); shape([[f0, 0], [f1, 0], [f1, .5], [f0, .5]], col, {...o, fill: gr}); },
      text: (str, f, px, col, o = {}) => { for (const yc of [.25, .75]) { x.save(); x.translate(W * f, H * yc); x.scale(sx, 1); x.fillStyle = col; x.font = FONT(px, o.serif, o.weight ?? 800, o.italic); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(str, 0, 0); x.restore(); } },
    };
    F.art?.(g, D);
    // outer groove: channel, grommet heads every ~7.9 mm (bigger at 3/9 o'clock with power grommets), string over the groove
    const gy = H * .5, step = 7.9 * ku;
    x.fillStyle = 'rgba(0,0,0,.22)'; x.fillRect(0, gy - 1.7 * kv, W, 3.4 * kv);
    for (let px = W * SHAPE.join + step * .5, i = 0; px < W; px += step, i++) {
      const f = px / W, big = D.power && f > .33 && f < .67 ? 1.35 : 1;
      x.fillStyle = D.grommet; x.beginPath(); x.ellipse(px, gy, 1.15 * ku * big, 1.45 * kv * big, 0, 0, TAU); x.fill();
      x.fillStyle = 'rgba(0,0,0,.6)'; x.beginPath(); x.ellipse(px, gy, .42 * ku * big, .55 * kv * big, 0, 0, TAU); x.fill();
      if (strung && i % 2 === 0) { x.fillStyle = stringCol; x.fillRect(px, gy - .36 * kv, step, .72 * kv); }
    }
    return c;
  });
}
function paintShaft(D) {
  return cached(`s|${D.id}`, () => {
    const S = D.shaft, W = 128, H = 1024, [c, x] = canvas(W, H);
    const Lmm = (SHAFT_TOP - SHAFT_BOT) * 1000, ky = H / Lmm, kx = W / (TAU * SHAFT_R * 1000), Y = fy => (1 - fy) * H, k = W / 256;
    const g0 = x.createLinearGradient(0, H, 0, 0); for (const [t, col] of S.stops) g0.addColorStop(t, col); x.fillStyle = g0; x.fillRect(0, 0, W, H);
    if (S.carbon) weave(x, W, H, kx, ky, S.carbon[0], S.carbon[1], 1.6);
    const s = {
      ring: (fy, h, col) => { x.fillStyle = col; x.fillRect(0, Y(fy) - h * ky / 2, W, h * ky); },
      streak: (fy, len, col, o = {}) => { const d = (o.sk ?? 12) * ky, y0 = Y(fy), y1 = y0 - len * ky; x.fillStyle = col; for (const cu of [0, .5, 1]) { const a = (cu - .2) * W, b = (cu + .2) * W; x.beginPath(); x.moveTo(a, y0); x.lineTo(b, y0 - d); x.lineTo(b, y1 - d); x.lineTo(a, y1); x.closePath(); x.fill(); } },
      text: (str, fy, px, col, o = {}) => { x.save(); x.translate(W * .5, Y(fy)); x.rotate(-Math.PI / 2); x.scale(ky / kx, 1); x.fillStyle = col; x.font = FONT(px * k, o.serif, o.weight ?? 800, o.italic); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(str, 0, 0); x.restore(); },
    };
    S.art?.(s, D);
    return c;
  });
}
const FRONT_U = 1 - 4.5 / 16;
function paintCone(D) {
  return cached(`c|${D.id}`, () => {
    const C = D.cone, W = 256, H = 128, [c, x] = canvas(W, H); x.fillStyle = C.c; x.fillRect(0, 0, W, H);
    x.save(); x.translate(W * .5, H * .56); x.rotate(-Math.PI / 2); x.scale(.62, 1); x.fillStyle = C.t; x.font = FONT(15, false, 900); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('SHUTTLE PARK', 0, 0); x.restore();
    x.fillStyle = C.t; x.font = FONT(17, false, 900, true); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('SP', W * .75, H * .6); x.fillText('SP', W * .25, H * .6);
    return c;
  });
}
function paintHandle(D) {
  return cached(`h|${D.id}`, () => {
    const W = 256, H = 512, [c, x] = canvas(W, H); x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H);
    for (let e = 1; e < 16; e += 2) { x.fillStyle = 'rgba(40,44,52,.2)'; x.fillRect(W * (1 - (e + 1) / 16), 0, W / 16, H); }
    for (const u of [FRONT_U, FRONT_U - .5]) { x.save(); x.translate(W * u, H * .55); x.rotate(-Math.PI / 2); x.scale(.55, 1); x.fillStyle = 'rgba(60,64,72,.75)'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = FONT(15, false, 900, true); x.fillText('SP AIR CORE', 0, 0); x.font = FONT(9, false, 700); x.fillText(D.model, 0, 15); x.restore(); }
    return c;
  });
}
function paintCap(D) {
  return cached(`k|${D.id}`, () => {
    const [c, x] = canvas(128, 128); x.fillStyle = D.cap.c; x.fillRect(0, 0, 128, 128);
    x.strokeStyle = D.cap.logo; x.lineWidth = 3; x.beginPath(); x.arc(64, 64, 48, 0, TAU); x.stroke();
    x.fillStyle = D.cap.logo; x.font = FONT(46, false, 900, true); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('SP', 64, 67); return c;
  });
}
function paintSticker(D) {
  return cached(`l|${D.id}`, () => {
    const W = 150, H = 640, [c, x] = canvas(W, H), r = rand(D.id.length * 71 + 5), ltd = D.sticker === 'limited';
    x.fillStyle = ltd ? '#fbf7ec' : '#fbfbf8'; x.fillRect(0, 0, W, H); x.save(); x.translate(W, 0); x.rotate(Math.PI / 2);
    x.fillStyle = '#16171a'; x.textAlign = 'left'; x.textBaseline = 'middle';
    x.font = FONT(22, ltd, 800); x.fillText('SHUTTLE PARK', 14, 28); x.font = FONT(17, false, 700); x.fillText(D.model, 14, 56);
    x.font = FONT(11, false, 700); x.fillText(ltd ? 'LIMITED EDITION 0001' : 'MADE FOR SHUTTLE PARK', 14, 96); x.font = FONT(10, false, 600); x.fillText(D.print || '', 14, 118);
    let xx = 230; while (xx < 450) { const w = 1 + Math.floor(r() * 4); x.fillRect(xx, 16, w, 96); xx += w + 1 + Math.floor(r() * 3); }
    const q = 5, qx = 478, qy = 22; for (let i = 0; i < 21; i++) for (let j = 0; j < 21; j++) { const ci = i < 7 ? i : 20 - i, cj = j < 7 ? j : 20 - j, inF = (i < 7 || i > 13) && (j < 7 || j > 13) && !(i > 13 && j > 13);
      if (inF ? Math.max(Math.abs(ci - 3), Math.abs(cj - 3)) !== 2 : r() < .48) x.fillRect(qx + i * q, qy + j * q, q, q); }
    x.restore(); return c;
  });
}
// The string bed as one picture: the 22 x 21 strings, then the stencil (the design's SP mark, or the player's own
// stencil) painted only where there is string, as on a real racket.
const BED_W = 512, BED_H = Math.round(512 * (STRING_LAYOUT.yMax - STRING_LAYOUT.yMin) / (2 * STRING_LAYOUT.Bi));
const bedPx = (x, y) => [(x / STRING_LAYOUT.Bi + 1) / 2 * BED_W, (1 - (y - STRING_LAYOUT.yMin) / (STRING_LAYOUT.yMax - STRING_LAYOUT.yMin)) * BED_H];
function paintStrings(D, color, stencil) {
  const [c, x] = canvas(BED_W, BED_H), lw = 1.9;
  x.strokeStyle = color; x.lineWidth = lw; x.lineCap = 'butt';
  for (const [xv, a, b] of STRING_LAYOUT.mains) { const [p0, q0] = bedPx(xv, a), [, q1] = bedPx(xv, b); x.beginPath(); x.moveTo(p0, q0); x.lineTo(p0, q1); x.stroke(); }
  for (const [yv, a, b] of STRING_LAYOUT.crosses) { const [p0, q0] = bedPx(a, yv), [p1] = bedPx(b, yv); x.beginPath(); x.moveTo(p0, q0); x.lineTo(p1, q0); x.stroke(); }
  x.globalCompositeOperation = 'source-atop';
  if (stencil?.strokes?.length) {
    // the player's stencil fills the head the same way the old racket placed it (head box, a little inset)
    const [sx0, sy0] = bedPx(-STRING_LAYOUT.Bi * .98, STRING_LAYOUT.yMax * .95), [sx1, sy1] = bedPx(STRING_LAYOUT.Bi * .98, STRING_LAYOUT.yMin * .95);
    x.save(); x.translate(sx0, sy0); renderStencilToContext(x, sx1 - sx0, sy1 - sy0, {...stencil, strokes: stencil.strokes}); x.restore();
  } else if (D.strings.stencil) {
    x.fillStyle = D.strings.stencil; x.font = FONT(D.strings.big ? 300 : 250, false, 900, true); x.textAlign = 'center'; x.textBaseline = 'middle';
    const [cx, cy] = bedPx(0, .004); x.fillText('SP', cx, cy);
  }
  return c;
}

// ---------- Geometry helpers ----------
// Octagonal prism along Y with flat faces: face k is centred at angle k·π/4 (from +X toward +Z), so one flat face looks
// at the string side (+Z) as on a real handle; ch = chamfer of each corner; apo(t), t = 0 bottom .. 1 top = apothem.
function octPrism(y0, y1, rows, apo, o = {}) {
  const ch = o.ch ?? .12, e0 = o.e0 ?? 0, e1 = o.e1 ?? 16, ta = Math.tan(Math.PI / 8), pos = [], uv = [], idx = [];
  const ring = A => { const P = []; for (let k = 0; k < 8; k++) { const th = k * Math.PI / 4, c = Math.cos(th), s = Math.sin(th), w = A * ta * (1 - ch); P.push([A * c + w * s, A * s - w * c], [A * c - w * s, A * s + w * c]); } return P; };
  for (let e = e0; e < e1; e++) {
    const base = pos.length / 3;
    for (let r = 0; r <= rows; r++) { const t = r / rows, y = lerp(y0, y1, t), P = ring(apo(t)), a = P[e % 16], b = P[(e + 1) % 16];
      for (const [q, k] of [[a, 0], [b, 1]]) { pos.push(q[0], y, q[1]); const u = (e - e0 + k) / (e1 - e0); uv.push(o.flip ? 1 - u : u, t); } }
    for (let r = 0; r < rows; r++) { const i = base + r * 2; idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal; if (n.getX(0) * pos[0] + n.getZ(0) * pos[2] < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}
const texOf = (c, wrap = false) => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; if (wrap) t.wrapS = T.RepeatWrapping; return t; };
const flipV = t => { const c = t.clone(); c.repeat.set(1, -1); c.offset.set(0, 1); c.needsUpdate = true; return c; };
const std = (finish, o = {}) => { const [r, m] = FINISH[finish] || FINISH.gloss; return new T.MeshStandardMaterial({roughness: r, metalness: m, ...o}); };

/**
 * Build a real racket for a shop racket spec (game/rules/gear.js RACKETS entry) and the player's kit.
 * grip = handle tint (a bought shop grip colour; null or the free default grip = the design's own handle colour),
 * stringColor / stencil as in racket-model.js.
 */
export function createRealRacketModel({bed = BED, racket = null, grip = null, stringColor = null, stencil = null, strung = true} = {}) {
  const D = racketDesign(racket), outer = new T.Group(), root = new T.Group(), F = D.frame;
  root.scale.setScalar(bed / BED * REAL_RACKET_SIZE); root.position.y = bed * (1 - REAL_RACKET_SIZE); outer.add(root);
  const strCol = stringColor || D.strings.color;
  // frame: two arms (the left one reads the same picture flipped), bridge, collar, bumper
  const frameTex = texOf(paintFrame(D, strung, strCol)), armMat = std(F.finish, {map: frameTex}), armMatL = armMat.clone(); armMatL.map = flipV(frameTex);
  const prof = profFn(PROF, armW);
  root.add(new T.Mesh(sweepGeo(SHAPE.right, prof, 12, false, SHAPE.frac), armMat));
  root.add(new T.Mesh(sweepGeo(SHAPE.left, prof, 12, true, [...SHAPE.frac].reverse()), armMatL));
  const solid = std(F.finish, {color: F.base});
  root.add(new T.Mesh(sweepGeo(SHAPE.bridge, profFn({w: .0052, dIn: .0068, dOut: .0068, m: 4, g: 0, gd: 0}), 8), solid));
  const collar = new T.Mesh(new T.CylinderGeometry(.0042, .0034, .016, 12), D.collar ? std(D.collar.finish, {color: D.collar.c}) : solid); collar.position.y = JUNCTION - .004; root.add(collar);
  { const bp = phi => { const th = phi - Math.PI, c = Math.cos(th), s = Math.sin(th); return [PROF.w / 2 + .0003 + .001 * Math.sign(c) * Math.abs(c) ** .5, PROF.dOut * .44 * Math.sign(s) * Math.abs(s) ** .5]; };
    const from = SHAPE.frac.findIndex(f => f > .84), bm = new T.MeshStandardMaterial({color: D.bumper, roughness: .55});
    root.add(new T.Mesh(sweepGeo(SHAPE.right.slice(from), bp, 8), bm), new T.Mesh(sweepGeo(SHAPE.left.slice(0, SHAPE.left.length - from), bp, 8), bm)); }
  // shaft and the octagonal cone
  const shaft = new T.Mesh(new T.CylinderGeometry(SHAFT_R - .0001, SHAFT_R + .0001, SHAFT_TOP - SHAFT_BOT, 12, 1, true, Math.PI), std(D.shaft.finish, {map: texOf(paintShaft(D))}));
  shaft.position.y = (SHAFT_TOP + SHAFT_BOT) / 2; root.add(shaft);
  const A0 = HANDLE_APO, apo = t => A0 + .0022 * (1 - smooth01(0, .14, t)), hb = BUTT + .009, hl = HANDLE_TOP - hb, apoAt = y => apo((y - hb) / hl);
  const coneT = texOf(paintCone(D), true); coneT.offset.x = .5 - FRONT_U;
  root.add(new T.Mesh(octPrism(HANDLE_TOP, CONE_TOP, 6, t => lerp(A0 + .0004, .003, 1 - (1 - t) ** 2.2), {ch: .14, flip: true}), std(D.cone.finish, {map: coneT})));
  // see-through octagonal handle tinted by the grip colour, with the shaft running on inside it; label; octagonal cap
  const gc = grip && grip !== GRIP_COLORS[0] ? grip : D.grip, tint = mixHex(gc, '#ffffff', .18);
  root.add(new T.Mesh(octPrism(hb, HANDLE_TOP, 4, apo, {ch: .1, flip: true}), new T.MeshStandardMaterial({color: tint, map: texOf(paintHandle(D), true), roughness: .2, metalness: 0, transparent: true, opacity: .8, depthWrite: false})));
  const core = new T.Mesh(new T.CylinderGeometry(SHAFT_R, SHAFT_R, HANDLE_TOP - (BUTT + .028), 8), std('gloss', {color: mixHex(D.shaft.stops[0][1], gc, .35)}));
  core.position.y = (HANDLE_TOP + BUTT + .028) / 2; root.add(core);
  if (D.sticker) { const y0 = BUTT + .03, sh = .056; root.add(new T.Mesh(octPrism(y0, y0 + sh, 1, t => apoAt(lerp(y0, y0 + sh, t)) + .00025, {ch: .1, e0: 3, e1: 6, flip: true}), new T.MeshStandardMaterial({map: texOf(paintSticker(D)), roughness: .4}))); }
  { const capMat = std(D.cap.metal ? 'chrome' : 'gloss', {color: D.cap.c});
    root.add(new T.Mesh(octPrism(BUTT, hb, 1, t => .0143 + .0004 * t, {ch: .28}), capMat));
    root.add(new T.Mesh(octPrism(hb - .0012, hb, 1, () => .01455, {ch: .28}), std(D.cap.metal ? 'chrome' : 'gloss', {color: mixHex(D.cap.c, '#ffffff', .35)})));
    const bot = new T.Mesh(new T.CircleGeometry(.0143 / Math.cos(Math.PI / 8) * .985, 8, Math.PI / 8), std(D.cap.metal ? 'chrome' : 'gloss', {map: texOf(paintCap(D))}));
    bot.geometry.rotateX(Math.PI / 2); bot.position.y = BUTT; root.add(bot); }
  // grommets: the tubes sticking out of the inner edge where every string enters the frame
  { const ends = []; STRING_LAYOUT.mains.forEach(([xv, a, b]) => ends.push([xv, a, 0, -1], [xv, b, 0, 1])); STRING_LAYOUT.crosses.forEach(([yv, a, b]) => ends.push([a, yv, -1, 0], [b, yv, 1, 0]));
    const gm = new T.InstancedMesh(new T.CylinderGeometry(.00105, .0012, .0042, 6, 1, true), new T.MeshStandardMaterial({color: D.grommet, roughness: .4}), ends.length);
    const m4 = new T.Matrix4(), q = new T.Quaternion(), Y1 = V(0, 1, 0), d = V(), p = V(), s = V();
    ends.forEach(([ex, ey, dx, dy], i) => { const big = D.power && dx !== 0 && Math.abs(ey) < .06 ? 1.3 : 1; q.setFromUnitVectors(Y1, d.set(dx, dy, 0)); m4.compose(p.set(ex + dx * .0006, BED + ey + dy * .0006, 0), q, s.set(big, 1, big * 1.15)); gm.setMatrixAt(i, m4); });
    gm.instanceMatrix.needsUpdate = true; root.add(gm); }
  // strings: one plane over the bed, both sides
  if (strung) {
    const sh = new T.Shape(); SHAPE.inner.forEach(([x, y], i) => i ? sh.lineTo(x, y) : sh.moveTo(x, y));
    const g = new T.ShapeGeometry(sh), pos = g.attributes.position, uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) { const [px, py] = bedPx(pos.getX(i), pos.getY(i)); uv[i * 2] = px / BED_W; uv[i * 2 + 1] = 1 - py / BED_H; }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    const sm = new T.Mesh(g, new T.MeshStandardMaterial({map: texOf(paintStrings(D, strCol, stencil)), transparent: true, alphaTest: .05, side: T.DoubleSide, roughness: .45, depthWrite: false}));
    sm.position.y = BED; sm.userData.isStencil = true; root.add(sm);
  }
  outer.traverse(o => { if (o.isMesh) o.castShadow = false; });
  outer.userData = {bed, real: true, design: D.id};
  return outer;
}
