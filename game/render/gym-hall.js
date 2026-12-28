// Gym hall arena (user 12-29, B5 "셔틀파크배 동호인 대회 날", docs/racket-head/arena-concept-10.html):
// a club tournament hall with 8 green-mat courts. Our match is on one of them, picked at random each match; the
// other seven show a floating "경기중" tag instead of people. The end-wall LED board lists every court's live score
// (doubles "닉네임/닉네임", singles "닉네임"; 15 points, one game, deuce, cap 21 - the park tournament format). Our
// row follows the real match; the rest come from a small simulation. Our own score: PC and phone landscape show a
// floor-standing monitor behind the far left corner (instead of the top-left HUD plate); phone portrait keeps the plate. Dark navy walls and ceiling
// keep the white shuttle readable. Spectators are cheap static figures with a few empty seats.
// Court numbers hang on the net beside the right post as seen from the camera end.
// 12-30 (user): single play (mode 'solo') - no neighbour tags, the LED board shows only our match, full width.
// Online (mode 'online') - neighbour tags and board rows follow the real matches from the server (names + score for a
// busy court, "준비중" for an empty one). During the entry film and fly-in the board shows the tournament title card;
// it switches to the live board with a short LED fade once the camera lands. mode 'sim' (the entry-film page) keeps
// the old simulation.
// The match court itself (floor, lines, net) stays in court.js; this module only builds what surrounds it.
import * as T from 'three';
import {mergeGeometries} from '/vendor/jsm/utils/BufferGeometryUtils.js';

const CW = 6.1, CL = 13.4, MAT_W = 7.5, MAT_L = 15.5;
const HH = 13;
const COURTS = [-12.9, -4.3, 4.3, 12.9].flatMap(x => [-8.2, 8.2].map(z => ({x, z})));
export const GYM_MAT = '#2f8a57';
const WALL = '#1b2a3a', CEIL = '#141a22', PAD = '#c8392f';
const TAU = Math.PI * 2, F = 'system-ui,"Malgun Gothic",sans-serif';
const TEAMC = ['#2c5ea6', '#2fb67c', '#1f8fbf', '#7a3cff', '#f28a1e', '#c8392f', '#d9a520', '#e05fa8', '#3a8f8f', '#8a5a33'];
const EVENTS = ['남복 40대 A', '남복 50대 B', '여복 30대 C', '혼복 40대 B', '남단 30대 A', '여단 20대 B', '남복 20대 A', '여복 40대 D', '혼복 50대 C', '남단 40대 C', '남복 30대 D', '여복 50대 A'];
const NICKS = ['콕신', '스매시왕', '드롭장인', '셔틀러버', '네트앞요정', '하이클리어', '백핸드킹', '점프스매시', '깃털요정', '라켓소년', '코트여왕', '새벽민턴', '헤어핀달인', '푸시왕', '클리어맨', '드라이브킹', '민턴중독', '왼손잡이', '셔틀콕콕', '강스매시', '수비의신', '민턴고수', '민턴새싹', '코트지킴이', '랠리왕', '서브에이스', '날쌘제비', '번개발', '콕콕이', '민턴하는곰'];
const CLUBS = [['새벽콕 클럽', '#2c5ea6'], ['한빛 배드민턴', '#2fb67c'], ['푸른셔틀', '#c8392f'], ['스매시업', '#7a3cff'], ['바람개비 클럽', '#f28a1e'], ['두레 배드민턴', '#1f2530'], ['아침해 클럽', '#2c5ea6'], ['콕콕 동호회', '#2fb67c']];

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function canvasTexture(w, h) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.minFilter = T.LinearMipmapLinearFilter; return {cv, t, x: cv.getContext('2d')}; }
function fitText(x, s, maxW) { if (x.measureText(s).width <= maxW) return s; while (s.length > 1 && x.measureText(s + '…').width > maxW) s = s.slice(0, -1); return s + '…'; }
const mins = t => `${Math.floor(t / 60)}분`;
export const PTS = 15, CAP = 21;

// Painted surfaces are cached per page: an online match rebuilds the hall once its court is assigned, and the big
// canvases (2048 px floor, env map) should not be painted twice.
const surfaceCache = new Map(), cached = (key, make) => { if (!surfaceCache.has(key)) surfaceCache.set(key, make()); return surfaceCache.get(key); };
const isCached = t => [...surfaceCache.values()].some(v => v === t || (v && (v.map === t || v.normalMap === t)));
// ---------- realistic surfaces (user 12-29: "해상도·퀄리티를 높여 실사 느낌") - all painted here, no image downloads
const clamp8 = v => Math.max(0, Math.min(255, Math.round(v)));
// Varnished maple sports floor: one 4 m x 4 m tile of 6.25 cm strips, boards of random length with end joints, grain
// streaks and colour variation. Boards are drawn three times (y - N, y, y + N) so the tile repeats without a seam.
function mapleTexture(N) {
  const {t, x} = canvasTexture(N, N), r = rng(91), sw = N / 64, px = Math.max(1, N / 1024);
  const rect = (a, y, w, h) => { for (const o of [-N, 0, N]) x.fillRect(a, y + o, w, h); };
  for (let i = 0; i < 64; i++) {
    let y = r() * N; const end = y + N;
    while (y < end) {
      const len = Math.min(end - y, N * (.16 + r() * .42)), k = .88 + r() * .16, warm = r() * 8 - 3;
      x.fillStyle = `rgb(${clamp8(126 * k + warm)},${clamp8(103 * k)},${clamp8(80 * k - warm)})`; rect(i * sw, y, sw, len);   // 12-29 user: duller, used-floor tone
      for (let g = 0; g < 9; g++) { x.fillStyle = `rgba(96,70,46,${(.03 + r() * .06).toFixed(3)})`; rect(i * sw + r() * sw * .92, y + r() * len * .3, px * (1 + r() * 1.5), len * (.35 + r() * .65)); }
      if (r() < .14) { x.fillStyle = 'rgba(100,74,50,.12)'; rect(i * sw + sw * (.15 + r() * .3), y, sw * .45, len); }
      x.fillStyle = 'rgba(66,38,16,.5)'; rect(i * sw, y, sw, px);
      y += len;
    }
  }
  x.fillStyle = 'rgba(58,34,14,.38)'; for (let i = 0; i < 64; i++) x.fillRect(i * sw, 0, px, N);
  // wear (12-29 user: "더러운" floor): grey-brown grime patches, dust, black shoe-rubber scuffs; each drawn with its
  // wrapped copies so the 4 m tile still repeats seamlessly
  const wrap = f => { for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { x.save(); x.translate(ox, oy); f(); x.restore(); } };
  for (let i = 0; i < 34; i++) {
    const cx = r() * N, cy = r() * N, rad = N * (.06 + r() * .18), a = .12 + r() * .16, g = x.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, `rgba(52,47,42,${a.toFixed(3)})`); g.addColorStop(1, 'rgba(52,47,42,0)');
    wrap(() => { x.fillStyle = g; x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2); });
  }
  for (let i = 0; i < 900; i++) { const cx = r() * N, cy = r() * N, d = px * (.8 + r() * 1.6); x.fillStyle = r() < .65 ? `rgba(50,45,40,${(.07 + r() * .12).toFixed(3)})` : `rgba(170,162,150,${(.05 + r() * .08).toFixed(3)})`; x.fillRect(cx, cy, d, d); }
  x.lineCap = 'round';
  for (let i = 0; i < 55; i++) {
    const cx = r() * N, cy = r() * N, len = N * (.005 + r() * .02), an = r() * TAU, bend = (r() - .5) * len;
    x.strokeStyle = `rgba(22,20,19,${(.2 + r() * .3).toFixed(3)})`; x.lineWidth = px * (.6 + r() * 1.2);
    wrap(() => { x.beginPath(); x.moveTo(cx, cy); x.quadraticCurveTo(cx + Math.cos(an) * len / 2 - Math.sin(an) * bend, cy + Math.sin(an) * len / 2 + Math.cos(an) * bend, cx + Math.cos(an) * len, cy + Math.sin(an) * len); x.stroke(); });
  }
  t.anisotropy = 8; t.wrapS = t.wrapT = T.RepeatWrapping; return t;
}
// PU sports mat: a fine pebble grain (colour map near white, tinted by the material colour) and a matching normal map
function matTextures(N = 256) {
  const r = rng(17), h = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) h[i] = r();
  const at = (x, y) => h[((y + N) % N) * N + (x + N) % N], sm = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += at(x + i, y + j); sm[y * N + x] = s / 9; }
  const col = canvasTexture(N, N), nor = canvasTexture(N, N), ci = col.x.createImageData(N, N), ni = nor.x.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = y * N + x, v = sm[k], dx = (sm[y * N + (x + 1) % N] - sm[y * N + (x + N - 1) % N]) * 3, dy = (sm[((y + 1) % N) * N + x] - sm[((y + N - 1) % N) * N + x]) * 3, l = Math.hypot(dx, dy, 1);
    const c = 226 + v * 29; ci.data.set([c, c, c, 255], k * 4);
    ni.data.set([clamp8((-dx / l * .5 + .5) * 255), clamp8((-dy / l * .5 + .5) * 255), clamp8((1 / l * .5 + .5) * 255), 255], k * 4);
  }
  col.x.putImageData(ci, 0, 0); nor.x.putImageData(ni, 0, 0); nor.t.colorSpace = T.NoColorSpace;
  for (const t of [col.t, nor.t]) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(15, 31); t.anisotropy = 8; }   // ~50 cm per tile on a 7.5 x 15.5 m mat
  return {map: col.t, normalMap: nor.t};
}
// Acoustic wall panels: 2.4 m modules with seams and a woven fabric speckle (tinted by the wall colour)
function panelTexture(N) {
  const {t, x} = canvasTexture(N, N), r = rng(23), px = Math.max(1, N / 256);
  x.fillStyle = '#e8ecf2'; x.fillRect(0, 0, N, N);
  for (let i = 0; i < N * N / 90; i++) { x.fillStyle = r() < .5 ? 'rgba(255,255,255,.18)' : 'rgba(0,0,0,.12)'; x.fillRect(r() * N, r() * N, px, px); }
  for (let i = 0; i < 12; i++) { x.fillStyle = 'rgba(0,0,0,.06)'; x.fillRect(i * N / 12, 0, px * .6, N); }   // slats
  x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, 0, px * 2, N); x.fillRect(0, 0, N, px * 2);
  x.fillStyle = 'rgba(255,255,255,.14)'; x.fillRect(px * 2, px * 2, px, N); x.fillRect(px * 2, px * 2, N, px);
  t.wrapS = t.wrapT = T.RepeatWrapping; return t;
}
// Wall padding: vertical seams every 2 m, a stitched top edge and a little sheen variation
function padTexture(N) {
  const {t, x} = canvasTexture(N, N / 4), px = Math.max(1, N / 256), g = x.createLinearGradient(0, 0, 0, N / 4);
  g.addColorStop(0, '#ffffff'); g.addColorStop(.12, '#f1f1f1'); g.addColorStop(1, '#c9c9c9'); x.fillStyle = g; x.fillRect(0, 0, N, N / 4);
  x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(0, 0, px * 2, N / 4);
  x.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < N; i += px * 6) x.fillRect(i, N / 4 * .06, px * 3, px);
  t.wrapS = t.wrapT = T.RepeatWrapping; return t;
}
// Soft round glow (lamps, LED board halo)
function glowTexture(N = 128) {
  const {t, x} = canvasTexture(N, N), g = x.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.18, 'rgba(255,255,255,.55)'); g.addColorStop(.5, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, N, N); return t;
}
// Contact shade strip: dark at v = 1, clear at v = 0 (drawn on the floor along walls and under the balconies)
function shadeTexture() {
  const {t, x} = canvasTexture(4, 128), g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(.35, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 4, 128); return t;
}
// Reflection environment of this hall (HDR equirect, linear): dark ceiling with the high-bay lamp grid (bright), navy
// walls, the red padding band, the orange LED board at the far end and the maple floor below. Only the hall's own
// materials use it (not scene.environment), so the players keep their look; the glossy floor and mats pick up soft
// lamp reflections, which is most of what makes a real gym read as real.
function hallEnvironment(HX, HZ) {
  const W = 512, H = 256, d = new Float32Array(W * H * 4), lin = c => Math.pow(c / 255, 2.2);
  const put = (px, py, rgb, add) => { if (py < 0 || py >= H) return; const i = (py * W + ((px % W) + W) % W) * 4; for (let k = 0; k < 3; k++) d[i + k] = add ? d[i + k] + rgb[k] : rgb[k]; d[i + 3] = 1; };
  for (let py = 0; py < H; py++) {
    const lat = ((py + .5) / H - .5) * Math.PI, deg = lat * 180 / Math.PI;   // DataTexture row 0 is the bottom (v = 0)
    const c = deg > 32 ? [20, 25, 34] : deg > 6 ? [29, 43, 58] : deg > 1.5 ? [44, 56, 70] : deg > -3.5 ? [150, 46, 40] : deg > -20 ? [118, 88, 58] : [150, 112, 72];
    for (let px = 0; px < W; px++) put(px, py, c.map(lin));
  }
  const dir = (x, y, z) => { const l = Math.hypot(x, y, z); return [Math.round((Math.atan2(z / l, x / l) / (2 * Math.PI) + .5) * W), Math.round((.5 + Math.asin(y / l) / Math.PI) * H)]; };
  // LED board (far end wall, -z): bright orange-white block
  for (let x = -7.5; x <= 7.5; x += .15) for (let y = 2.7; y <= 10.1; y += .15) { const [u, v] = dir(x, y - 1.5, -HZ); put(u, v, [2.2, 1.1, .45]); }
  // lamps: a 2-pixel hot core with a faint ring, seen from the middle of the hall at head height
  for (let x = -HX + 2.15; x < HX - 1; x += 4.3) for (let z = -HZ + 2.75; z < HZ - 1; z += 5.5) {
    const [u, v] = dir(x, 10.2 - 1.5, z);
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const r2 = i * i + j * j; if (r2 <= 10) put(u + i, v + j, r2 <= 2 ? [24, 23, 21] : r2 <= 5 ? [4.5, 4.3, 4] : [1.2, 1.15, 1.1], true); }
  }
  const half = new Uint16Array(d.length); for (let i = 0; i < d.length; i++) half[i] = T.DataUtils.toHalfFloat(Math.min(d[i], 60000));   // half float: filterable everywhere
  const t = new T.DataTexture(half, W, H, T.RGBAFormat, T.HalfFloatType);
  t.mapping = T.EquirectangularReflectionMapping; t.colorSpace = T.LinearSRGBColorSpace; t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true;
  return t;
}

// ---------- neighbour-court simulation (15 points, one game, deuce, cap 21)
const capOf = t => ({11: 15, 15: 21, 21: 30})[t] ?? 30;
function makeLive(n, r, home) {
  const pick = a => a[Math.floor(r() * a.length)];
  const team = type => ({names: Array.from({length: type === 'D' ? 2 : 1}, () => pick(NICKS)), color: pick(TEAMC)});
  const mk = () => { const ev = pick(EVENTS), type = ev.includes('단') ? 'S' : 'D'; return {ev, type, A: team(type), B: team(type), edge: (r() - .5) * .2}; };
  const over = (a, b) => { const hi = Math.max(a, b), lo = Math.min(a, b); return hi >= CAP || (hi >= PTS && hi - lo >= 2); };
  const courts = [];
  for (let i = 0; i < n; i++) courts.push({m: mk(), a: Math.floor(r() * 13), b: Math.floor(r() * 13), serve: r() < .5 ? 0 : 1, phase: 'play', t: 0, next: 1 + r() * 6, el: 60 + r() * 540});
  const L = {courts, onEvent: null,
    gamePoint(c) { if (c.phase !== 'play') return false; const P = c.tg ?? PTS, C = c.tg ? capOf(c.tg) : CAP, gp = (me, op) => me === C - 1 || (me >= P - 1 && me - op >= 1); return gp(c.a, c.b) || gp(c.b, c.a); },
    step(dt) {
      courts.forEach((c, ci) => {
        if (ci === home || c.real) return; c.t -= dt;
        if (c.phase === 'play') {
          c.el += dt; c.next -= dt; if (c.next > 0) return;
          c.next = 3 + r() * 6; const w = r() < .5 + c.m.edge ? 0 : 1; if (w) c.b++; else c.a++; c.serve = w;
          if (over(c.a, c.b)) { c.phase = 'done'; c.t = 12; }
          L.onEvent?.(ci);
        } else if (c.phase === 'done' && c.t <= 0) { c.m = mk(); c.a = c.b = 0; c.el = 0; c.phase = 'warm'; c.t = 8; L.onEvent?.(ci); }
        else if (c.phase === 'warm' && c.t <= 0) { c.phase = 'play'; c.next = 2 + r() * 3; L.onEvent?.(ci); }
      });
    }};
  return L;
}

// LED live-score board: one panel per court (2 x 4), drawn in 2048 x 1024 units. Redrawn only when a score,
// server or status changes (elapsed time in whole minutes), so the texture is not re-uploaded every frame.
function drawBoard(x, L, order, nums, rule) {
  const W = 2048, H = 1024; x.fillStyle = '#04050a'; x.fillRect(0, 0, W, H); x.textBaseline = 'middle';
  x.fillStyle = '#ff2d2d'; x.beginPath(); x.arc(46, 46, 14, 0, TAU); x.fill();
  x.textAlign = 'left'; x.fillStyle = '#ff6a1a'; x.font = `900 46px ${F}`; x.fillText('LIVE SCORE', 72, 47);
  x.textAlign = 'center'; x.fillStyle = '#ffffff'; x.font = `800 40px ${F}`; x.fillText('제1회 셔틀파크배 동호인 배드민턴 대회', W / 2, 47);
  x.textAlign = 'right'; x.fillStyle = '#9fb0c8'; x.font = `800 34px ${F}`; x.fillText(rule || `${PTS}점 단판 · 듀스 · 최대 ${CAP}점`, W - 30, 47);
  const M = 16, top = 92, pw = (W - M * 3) / 2, ph = (H - top - M * 4) / 4;
  order.forEach((ci, k) => {
    const c = L.courts[ci], px = M + (k % 2) * (pw + M), py = top + Math.floor(k / 2) * (ph + M);
    x.fillStyle = '#0a0b14'; x.fillRect(px, py, pw, ph); x.strokeStyle = c.mine ? '#ffd23a' : '#5d56c2'; x.lineWidth = 5; x.strokeRect(px + 2.5, py + 2.5, pw - 5, ph - 5);
    x.textAlign = 'left'; x.fillStyle = '#ff6a1a'; x.font = `900 42px ${F}`; x.fillText(`Court ${nums[ci]}`, px + 20, py + 38);
    x.fillStyle = '#8f97b8'; x.font = `700 28px ${F}`; if (!c.real || c.mine || c.info) x.fillText(c.m.ev, px + 230, py + 40);
    if (c.real && !c.mine && !c.info) {   // online: an empty court (or a busy one whose score an older server didn't send)
      x.textAlign = 'right'; x.fillStyle = c.busy ? '#ff6a1a' : '#7fa6e0'; x.font = `900 32px ${F}`; x.fillText(c.busy ? '경기중' : '준비중', px + pw - 22, py + 38);
      x.textAlign = 'center'; x.fillStyle = c.busy ? '#ffffff' : '#8f97b8'; x.font = `800 40px ${F}`; x.fillText(c.busy ? '동호인 경기 진행 중' : '빈 코트 · 다음 경기 준비중', px + pw / 2, py + ph / 2 + 22);
      return;
    }
    const [lab, col] = c.phase === 'done' ? ['경기 종료', '#9fb0c8'] : c.phase === 'warm' ? ['경기 준비중', '#7fa6e0'] : L.gamePoint(c) ? ['GAME POINT', '#ffd23a'] : c.mine ? ['내 경기', '#ffd23a'] : [c.el >= 60 ? mins(c.el) : '경기중', '#ff6a1a'];
    x.textAlign = 'right'; x.fillStyle = col; x.font = `900 32px ${F}`; x.fillText(lab, px + pw - 22, py + 38);
    [c.m.A, c.m.B].forEach((tm, side) => {
      const ry = py + 72 + side * 62, rh = 54, sx = px + pw - 130;
      x.fillStyle = tm.color; x.fillRect(px + 20, ry + 6, 62, rh - 12); x.fillStyle = '#ffffff'; x.fillRect(px + 20, ry + rh / 2 - 4, 62, 8);
      const nx = px + 96, nw = sx - nx - 18;
      if (c.phase === 'play' && c.serve === side) { x.fillStyle = '#ff5a0a'; x.fillRect(nx, ry, nw, rh); }
      x.textAlign = 'left'; x.fillStyle = '#ffffff'; x.font = `900 38px ${F}`; x.fillText(fitText(x, tm.names.join('/'), nw - 24), nx + 12, ry + rh / 2 + 2);
      if (c.phase === 'warm') return;
      const mine = side ? c.b : c.a, other = side ? c.a : c.b;
      x.fillStyle = '#16182a'; x.fillRect(sx, ry, 108, rh);
      x.textAlign = 'center'; x.font = '900 50px ui-monospace,Consolas,monospace'; x.fillStyle = c.phase === 'done' ? (mine > other ? '#ffffff' : '#7d839c') : '#ffd23a'; x.fillText(String(mine), sx + 54, ry + rh / 2 + 3);
    });
  });
}
// Single play (12-30 user): the whole board is our match - court, format, status, names, serving dot, big scores.
function drawSoloBoard(x, m) {
  const W = 2048, H = 1024; x.fillStyle = '#04050a'; x.fillRect(0, 0, W, H); x.textBaseline = 'middle';
  x.fillStyle = '#ff2d2d'; x.beginPath(); x.arc(46, 46, 14, 0, TAU); x.fill();
  x.textAlign = 'left'; x.fillStyle = '#ff6a1a'; x.font = `900 46px ${F}`; x.fillText('LIVE SCORE', 72, 47);
  x.textAlign = 'center'; x.fillStyle = '#ffffff'; x.font = `800 40px ${F}`; x.fillText('제1회 셔틀파크배 동호인 배드민턴 대회', W / 2, 47);
  x.textAlign = 'right'; x.fillStyle = '#9fb0c8'; x.font = `800 34px ${F}`; x.fillText(`${m.target}점 단판 · 듀스 · 최대 ${capOf(m.target)}점`, W - 30, 47);
  const px = 16, py = 92, pw = W - 32, ph = H - py - 16;
  x.fillStyle = '#0a0b14'; x.fillRect(px, py, pw, ph); x.strokeStyle = '#ffd23a'; x.lineWidth = 6; x.strokeRect(px + 3, py + 3, pw - 6, ph - 6);
  x.textAlign = 'left'; x.fillStyle = '#ff6a1a'; x.font = `900 84px ${F}`; x.fillText(`Court ${m.court}`, px + 44, py + 86);
  x.fillStyle = '#8f97b8'; x.font = `700 50px ${F}`; x.fillText('내 경기', px + 440, py + 90);
  x.textAlign = 'right'; x.fillStyle = m.statusColor; x.font = `900 66px ${F}`; x.fillText(m.status, px + pw - 44, py + 88);
  [[m.names[0], m.score[0], '#5de1f4'], [m.names[1], m.score[1], '#ff9c47']].forEach(([name, pts, col], side) => {
    const ry = py + 176 + side * 360, rh = 320, sx = px + pw - 420;
    x.fillStyle = side ? '#0d1019' : '#0f131d'; x.fillRect(px + 30, ry, pw - 60, rh);
    x.fillStyle = col; x.fillRect(px + 60, ry + 60, 28, rh - 120);
    if (m.serve === side) { x.fillStyle = '#ff5a0a'; x.fillRect(px + 120, ry + 40, sx - px - 160, rh - 80); }
    x.textAlign = 'left'; x.fillStyle = '#ffffff'; x.font = `900 120px ${F}`; x.fillText(fitText(x, name, sx - px - 220), px + 150, ry + rh / 2 + 6);
    x.fillStyle = '#16182a'; x.fillRect(sx, ry + 20, 360, rh - 40);
    x.textAlign = 'center'; x.font = '900 230px ui-monospace,Consolas,monospace'; x.fillStyle = m.done ? (pts >= m.score[1 - side] ? '#ffffff' : '#7d839c') : '#ffd23a'; x.fillText(String(pts), sx + 180, ry + rh / 2 + 12);
  });
}
// Title card while the entry film / fly-in plays (the same picture is in the film's last frame)
function drawTitleBoard(x) {
  const W = 2048, H = 1024; x.fillStyle = '#04050a'; x.fillRect(0, 0, W, H); x.textBaseline = 'middle';
  x.strokeStyle = '#5d56c2'; x.lineWidth = 6; x.strokeRect(19, 19, W - 38, H - 38);
  x.textAlign = 'center'; x.fillStyle = '#ff6a1a'; x.font = `900 64px ${F}`; x.fillText('SHUTTLE PARK CUP', W / 2, 250);
  x.fillStyle = '#ffffff'; x.font = `900 120px ${F}`; x.fillText('제1회 셔틀파크배', W / 2, 420); x.fillText('동호인 배드민턴 대회', W / 2, 570);
  x.fillStyle = '#ffd23a'; x.fillRect(W / 2 - 300, 680, 600, 8);
  x.fillStyle = '#9fb0c8'; x.font = `800 60px ${F}`; x.fillText('곧 경기가 시작됩니다', W / 2, 790);
}
// Court-side monitor for our match (TV style): names left, serving dot, big score right, status on top.
function drawMonitor(x, m) {
  const W = 1024, H = 400; x.fillStyle = '#05070c'; x.fillRect(0, 0, W, H); x.textBaseline = 'middle';
  x.fillStyle = '#121a2a'; x.fillRect(0, 0, W, 78);
  x.textAlign = 'left'; x.fillStyle = '#ff6a1a'; x.font = `900 46px ${F}`; x.fillText(`COURT ${m.court}`, 24, 41);
  x.fillStyle = '#9fb0c8'; x.font = `700 34px ${F}`; x.fillText(`${m.target}점 단판`, 250, 42);
  if (m.status) { x.textAlign = 'right'; x.fillStyle = m.status === '경기 종료' ? '#c9d3df' : '#ffd23a'; x.font = `900 40px ${F}`; x.fillText(m.status, W - 24, 42); }
  [[m.names[0], m.score[0], '#5de1f4'], [m.names[1], m.score[1], '#ff9c47']].forEach(([name, pts, col], side) => {
    const y = 96 + side * 150, h = 136;
    x.fillStyle = side ? '#0d1019' : '#0f131d'; x.fillRect(0, y, W, h);
    x.fillStyle = col; x.fillRect(18, y + 28, 14, h - 56);
    x.textAlign = 'left'; x.fillStyle = '#ffffff'; x.font = `900 66px ${F}`; x.fillText(fitText(x, name, 600), 54, y + h / 2 + 3);
    if (m.serve === side) { x.fillStyle = '#ffd23a'; x.beginPath(); x.arc(700, y + h / 2, 16, 0, TAU); x.fill(); }
    x.fillStyle = m.serve === side ? '#ffd23a' : '#1c2233'; x.fillRect(W - 250, y + 10, 226, h - 20);
    x.textAlign = 'center'; x.fillStyle = m.serve === side ? '#1a1300' : '#ffffff'; x.font = '900 112px ui-monospace,Consolas,monospace'; x.fillText(String(pts), W - 137, y + h / 2 + 6);
  });
}
function drawTag(x, phase) {
  const W = 512, H = 150; x.clearRect(0, 0, W, H);
  const [lab, bg] = phase === 'done' ? ['경기 종료', 'rgba(40,46,58,.88)'] : phase === 'warm' ? ['준비중', 'rgba(20,50,96,.88)'] : ['경기중', 'rgba(10,14,20,.82)'];
  x.fillStyle = bg; x.beginPath(); x.roundRect(8, 14, W - 16, H - 28, (H - 28) / 2); x.fill(); x.strokeStyle = 'rgba(255,255,255,.25)'; x.lineWidth = 3; x.stroke();
  if (phase === 'play') { x.fillStyle = '#ff3b3b'; x.beginPath(); x.arc(120, H / 2, 17, 0, TAU); x.fill(); }
  x.fillStyle = '#ffffff'; x.font = `900 64px ${F}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(lab, phase === 'play' ? W / 2 + 28 : W / 2, H / 2 + 3);
}

// width / length: the game's court size (settings.width is wider than BWF for play); every court and the hall are
// stretched by the same ratio so the neighbour courts match ours. Text, people and boards keep their proportions.
export function buildGymHall(scene, {mobile = false, width = CW, length = CL, home = Math.floor(Math.random() * COURTS.length), mode = 'sim'} = {}) {
  const kx = width / CW, kz = length / CL, HX = 22 * kx, HZ = 21 * kz, W = c => ({x: c.x * kx, z: c.z * kz});
  const r = rng(Date.now() % 100000), O = W(COURTS[home]), ox = -O.x, oz = -O.z;
  const root = new T.Group(); root.position.set(ox, 0, oz); scene.add(root);
  const cg = new T.Group(); cg.scale.set(kx, 1, kz); root.add(cg);   // neighbour courts, built at BWF size and stretched
  // one draw call per colour for every box
  const batches = new Map(), o3 = new T.Object3D();
  const BX = (color, x, y, z, w, h, d, ry = 0, into = root) => { const key = color + (into === cg ? '|c' : ''); if (!batches.has(key)) batches.set(key, []); o3.position.set(x, y, z); o3.rotation.set(0, ry, 0); o3.scale.set(w, h, d); o3.updateMatrix(); batches.get(key).push(o3.matrix.clone()); };
  const std = (o) => new T.MeshStandardMaterial({roughness: .8, ...o});
  const TQ = mobile ? 1024 : 2048, env = cached('env' + HX + '/' + HZ, () => hallEnvironment(HX, HZ)), matTex = cached('mat', () => matTextures()), glow = cached('glow', () => glowTexture()), shade = cached('shade', () => shadeTexture());
  // the match court in court.js gets the very same mat and line finish through dress()
  const surfaces = {
    mat: m => Object.assign(m, {map: matTex.map, normalMap: matTex.normalMap, normalScale: new T.Vector2(.5, .5), roughness: .6, envMap: env, envMapIntensity: .2}),
    line: m => Object.assign(m, {roughness: .42, envMap: env, envMapIntensity: .5}),
  };
  const shadeMat = new T.MeshBasicMaterial({color: '#000000', map: shade, transparent: true, opacity: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4});
  const add = (geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], into = root) => { const m = new T.Mesh(geo, mat); m.position.set(...pos); m.rotation.set(...rot); m.receiveShadow = true; into.add(m); return m; };

  // varnished maple floor (12-29 realism): 2048 px per 4 m tile (1024 on phones), glossy, reflecting the lamp grid
  {
    const t = cached('maple' + TQ, () => mapleTexture(TQ)); t.repeat.set(HX * 2 / 4, HZ * 2 / 4);
    // PC: satin wood under a clear varnish coat - the coat mirrors the lamp grid in soft spots while the lights' own
    // highlight stays broad and weak (a plain glossy material turned the key light into one big white glare)
    const fm = mobile ? std({map: t, roughness: .55, envMap: env, envMapIntensity: .5})
      : new T.MeshPhysicalMaterial({map: t, roughness: .7, clearcoat: .55, clearcoatRoughness: .16, envMap: env, envMapIntensity: .5})   // worn varnish;
    add(new T.PlaneGeometry(HX * 2, HZ * 2), fm, [0, -.045, 0], [-Math.PI / 2, 0, 0]);
    // contact shade: along every wall, and the floor under both balconies (the slab hides the lamps there)
    const sg = [];
    for (const [x, z, ry, w] of [[0, -HZ, 0, HX * 2], [0, HZ, Math.PI, HX * 2], [-HX, 0, Math.PI / 2, HZ * 2], [HX, 0, -Math.PI / 2, HZ * 2]])
      sg.push(new T.PlaneGeometry(w, 1.1).rotateX(-Math.PI / 2).translate(0, 0, .55).rotateY(ry).translate(x, -.035, z));
    for (const s of [1, -1]) sg.push(new T.PlaneGeometry(HZ * 2, 5.6).rotateX(-Math.PI / 2).rotateY(s > 0 ? -Math.PI / 2 : Math.PI / 2).translate(s * (HX - 2.8), -.034, 0));   // dark side at the wall
    add(mergeGeometries(sg), shadeMat).receiveShadow = false;
  }
  // neighbour mats, lines, nets (our own court is drawn by court.js)
  const others = COURTS.map((c, i) => ({...c, i})).filter(c => c.i !== home);
  {
    const matGeo = [], lineGeo = [], netGeo = [], tapeGeo = [];
    const LR = (x0, x1, z0, z1) => lineGeo.push(new T.PlaneGeometry(Math.abs(x1 - x0), Math.abs(z1 - z0)).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, .005, (z0 + z1) / 2));
    for (const c of others) {
      matGeo.push(new T.BoxGeometry(MAT_W, .03, MAT_L).translate(c.x, -.031, c.z));   // 3 cm thick, edges visible like ours
      const w = .04, L = CL / 2, W = CW / 2, rr = (x0, x1, z0, z1) => LR(c.x + x0, c.x + x1, c.z + z0, c.z + z1);
      for (const sg of [-1, 1]) {
        rr(sg * W - (sg > 0 ? w : 0), sg * W + (sg < 0 ? w : 0), -L, L); rr(sg * 2.59 - (sg > 0 ? w : 0), sg * 2.59 + (sg < 0 ? w : 0), -L, L);
        rr(-W, W, sg * L - (sg > 0 ? w : 0), sg * L + (sg < 0 ? w : 0)); rr(-W, W, sg * (L - .76) - (sg > 0 ? w : 0), sg * (L - .76) + (sg < 0 ? w : 0));
        rr(-W, W, sg * 1.98 + (sg > 0 ? 0 : -w), sg * 1.98 + (sg > 0 ? w : 0)); rr(-w / 2, w / 2, sg > 0 ? 1.98 + w : -L, sg > 0 ? L : -1.98 - w);
        BX('#2b3038', c.x + sg * W, .775, c.z, .045, 1.55, .045, 0, cg); BX('#2b3038', c.x + sg * (W + .15), .05, c.z, .5, .1, .42, 0, cg);
      }
      netGeo.push(new T.PlaneGeometry(CW, .76).translate(c.x, 1.14, c.z)); tapeGeo.push(new T.BoxGeometry(CW - .045, .07, .012).translate(c.x, 1.515, c.z));   // ends at the posts' inner faces
    }
    add(mergeGeometries(matGeo), surfaces.mat(std({color: GYM_MAT})), undefined, undefined, cg);
    add(mergeGeometries(lineGeo), surfaces.line(std({color: '#f4f6f3', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2})), undefined, undefined, cg);
    const n = canvasTexture(32, 32); n.x.strokeStyle = '#344541'; n.x.lineWidth = 1.8; n.x.strokeRect(0, 0, 32, 32); n.t.wrapS = n.t.wrapT = T.RepeatWrapping; n.t.repeat.set(280 / 6.1 * CW, 34);
    const ng = mergeGeometries(netGeo); add(ng, new T.MeshBasicMaterial({map: n.t, transparent: true, side: T.DoubleSide, depthWrite: false, opacity: .43}), undefined, undefined, cg);
    add(mergeGeometries(tapeGeo), std({color: '#f6f6f4', roughness: .6}), undefined, undefined, cg);
  }
  // shell: inward-facing planes, so a camera that backs past the near wall still sees the court
  {
    // acoustic panels with a vertical light falloff (vertex colours: lit band at 3-7 m, darker toward floor and roof)
    const shadeY = (g, h, f) => { const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const v = f(p.getY(i) + h / 2); c.set([v, v, v], i * 3); } g.setAttribute('color', new T.BufferAttribute(c, 3)); return g; };
    const wallLight = y => y < 2.2 ? .62 + (y - 1.7) * .4 : y < 3.4 ? .82 + (y - 2.2) * .15 : y < 7 ? 1 : Math.max(.5, 1 - (y - 7) * .085);
    const panels = cached('panel' + mobile, () => panelTexture(mobile ? 256 : 512)), pads = cached('pad' + mobile, () => padTexture(mobile ? 512 : 1024));
    const wall = std({color: WALL, roughness: .92, map: panels, vertexColors: true, envMap: env, envMapIntensity: .25});
    const pad = std({color: PAD, roughness: .55, map: pads, vertexColors: true, envMap: env, envMapIntensity: .4});
    for (const [x, z, ry, w] of [[0, -HZ, 0, HX * 2], [0, HZ, Math.PI, HX * 2], [-HX, 0, Math.PI / 2, HZ * 2], [HX, 0, -Math.PI / 2, HZ * 2]]) {
      const wg = shadeY(new T.PlaneGeometry(w, HH + .2, 1, 14), HH + .2, y => wallLight(y)); wg.attributes.uv.array.forEach((v, i, a) => { a[i] = i % 2 ? v * (HH + .2) / 2.4 : v * w / 2.4; });
      add(wg, wall, [x, HH / 2 + .05, z], [0, ry, 0]);
      const k = .06, pg = shadeY(new T.PlaneGeometry(w, 1.8, 1, 3), 1.8, y => .68 + y * .18); pg.attributes.uv.array.forEach((v, i, a) => { if (i % 2 === 0) a[i] = v * w / 2; });
      add(pg, pad, [x + (x ? -Math.sign(x) * k : 0), .85, z + (z ? -Math.sign(z) * k : 0)], [0, ry, 0]);
    }
    add(new T.PlaneGeometry(HX * 2, HZ * 2), std({color: CEIL, roughness: .95}), [0, HH, 0], [Math.PI / 2, 0, 0]);
    // roof trusses + highbay lights
    for (let z = -HZ + 3; z <= HZ - 3; z += 6) {
      BX('#22262d', 0, HH - .4, z, HX * 2, .24, .24); BX('#22262d', 0, HH - 2.2, z, HX * 2, .2, .2);
      for (let x = -HX; x <= HX; x += 2) BX('#22262d', x, HH - 1.3, z, .08, 1.8, .08);
    }
    for (let x = -HX + 3; x <= HX - 3; x += 3) BX('#22262d', x, HH - .4, 0, .1, .1, HZ * 2 - 6);
    const lamps = [];
    for (let x = -HX + 2.15; x < HX - 1; x += 4.3) for (let z = -HZ + 2.75; z < HZ - 1; z += 5.5) {
      BX('#2b3038', x, HH - 2.55, z, .62, .38, .62); BX('#2b3038', x, HH - 2.3 + .05, z, .02, .5, .02);
      lamps.push(new T.CircleGeometry(.34, 16).rotateX(Math.PI / 2).translate(x, HH - 2.8, z));
    }
    const lm = new T.Mesh(mergeGeometries(lamps), new T.MeshBasicMaterial({color: '#ffffff', toneMapped: false})); root.add(lm);
    // glare around each lamp (one draw call); fog dims the far rows like real haze
    const gp = []; for (let x = -HX + 2.15; x < HX - 1; x += 4.3) for (let z = -HZ + 2.75; z < HZ - 1; z += 5.5) gp.push(x, HH - 2.86, z);
    const gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(gp, 3));
    root.add(new T.Points(gg, new T.PointsMaterial({map: glow, color: '#fff1d8', size: 2.4, sizeAttenuation: true, transparent: true, opacity: .5, depthWrite: false, blending: T.AdditiveBlending})));
  }
  // balconies (both sides) with seats
  const fans = [];
  {
    const bc = ['#2a3644', '#34414f', '#222c38', '#2e3a48'], fill = mobile ? .4 : .6;   // some seats stay empty
    for (const s of [1, -1]) {
      const x0 = HX - 4.2, y = 4.6;
      BX(bc[0], s * (HX - 2.1), y - .2, 0, 4.2, .3, HZ * 2 - 1); BX(bc[1], s * x0, y + .45, 0, .12, 1.1, HZ * 2 - .9);
      for (let z = -HZ + 3; z <= HZ - 3; z += 6) BX(bc[2], s * (x0 + .4), (y - .3) / 2, z, .45, y - .3, .45);
      for (let rI = 0; rI < 3; rI++) {
        const d = x0 + .6 + rI * .9, yy = y + rI * .32; BX(bc[3], s * (d + .45), (yy + y - .4) / 2, 0, .9, yy - y + .4, HZ * 2 - 1.1); let n = 0;
        for (let z = -HZ + 1; z <= HZ - 1; z += .55) {
          if (++n % 14 === 0) continue;
          if (s > 0 && Math.abs(z - 13) < 1.5) continue;   // aisle in front of the entry fly-in's start (overview()): no seat, no head in the shot
          const ry = s > 0 ? -Math.PI / 2 : Math.PI / 2, col = (Math.floor((z + HZ) / 6) + rI) % 2 ? '#c8392f' : '#2c5ea6';
          BX(col, s * (d + .45 + .1), yy + .45, z, .4, .06, .45); BX(col, s * (d + .45 + .32), yy + .72, z, .05, .5, .45);
          if (r() < fill) fans.push({x: s * (d + .45 - .25), y: yy, z, ry});
        }
      }
    }
    // club banners on the balcony fronts (one atlas, one draw call)
    const AS = mobile ? 1 : 2, at = canvasTexture(1024 * AS, 1024 * AS); at.x.scale(AS, AS);
    CLUBS.forEach(([name, color], i) => { at.x.fillStyle = color; at.x.fillRect(0, i * 128, 1024, 128); at.x.fillStyle = 'rgba(255,255,255,.12)'; at.x.fillRect(0, i * 128 + 6, 1024, 3); at.x.fillRect(0, i * 128 + 119, 1024, 3); at.x.fillStyle = '#ffffff'; at.x.font = `900 76px ${F}`; at.x.textAlign = 'center'; at.x.textBaseline = 'middle'; at.x.fillText(name, 512, i * 128 + 66); });
    const bg = [];
    for (const s of [1, -1]) for (let i = 0; i < 6; i++) {
      const k = (i + (s > 0 ? 0 : 4)) % 8, g = new T.PlaneGeometry(3.4, .85), uv = g.attributes.uv;
      for (let j = 0; j < uv.count; j++) uv.setY(j, 1 - (k + 1 - uv.getY(j)) / 8);
      bg.push(g.rotateY(s > 0 ? -Math.PI / 2 : Math.PI / 2).translate(s * (HX - 4.2 - .12), 4.8, -15 + i * 6));
    }
    add(mergeGeometries(bg), new T.MeshStandardMaterial({map: at.t, roughness: .85}));
  }
  // court-side life (12-29 realism): an umpire's high chair at every neighbour court's left post (facing the court),
  // and team benches with kit bags and a few waiting players under both balconies
  for (const c of others) {
    const x = (c.x - CW / 2) * kx - .85, z = c.z * kz;
    for (const [i, j] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) BX('#c9ced6', x + i * .25, .7775, z + j * .25, .05, 1.645, .05);   // from the floor (y -.045)
    BX('#2c5ea6', x, 1.63, z, .6, .06, .6); BX('#2c5ea6', x - .31, 1.95, z, .05, .6, .56); BX('#c9ced6', x + .3, .8, z, .05, .05, .6);
    BX('#c9ced6', x - .25, .45, z, .05, .04, .45);   // rung between the back legs
  }
  const waiting = [];
  for (const s of [1, -1]) for (const bz of [-12, 0, 12]) {
    const bx = s * (HX - 1.05);
    BX('#b8875a', bx, .45, bz, .42, .05, 3); for (const e of [-1.3, 1.3]) BX('#2b3038', bx, .1875, bz + e, .36, .465, .06);
    for (let k = 0; k < 3; k++) { const kz = bz - 1.1 + k * 1.05 + (r() - .5) * .3; BX(TEAMC[Math.floor(r() * TEAMC.length)], bx - s * .5, .12, kz, .32, .32, .62, (r() - .5) * .5); }
    if (r() < .8) waiting.push({x: bx - s * .75, y: -.045, z: bz + (r() - .5) * 2, ry: s > 0 ? -Math.PI / 2 : Math.PI / 2, sc: 1.28});
  }
  // HQ tables under the board
  for (let i = -2; i <= 2; i++) { BX('#e9e6df', i * 1.9, .74, -HZ + 2.2, 1.8, .04, .7); BX('#2c5ea6', i * 1.9, .37, -HZ + 2.5, 1.8, .7, .04); BX('#2b3038', i * 1.9, .45, -HZ + 1.5, .5, .06, .5); }

  // court numbers: far row 1-4, near row 5-8. Plate hung on the net just inside the right post (camera end), under the
  // tape (user sketch 12-29; it used to stand on a stick above the post), numbered both sides
  const order = COURTS.map((c, i) => i).sort((a, b) => (COURTS[a].z - COURTS[b].z) || (COURTS[a].x - COURTS[b].x)), nums = [];
  order.forEach((ci, k) => nums[ci] = k + 1);
  COURTS.forEach((c, ci) => {
    const t = canvasTexture(128, 128); t.x.fillStyle = '#ffffff'; t.x.fillRect(0, 0, 128, 128); t.x.fillStyle = '#1d2430'; t.x.font = '900 96px system-ui'; t.x.textAlign = 'center'; t.x.textBaseline = 'middle'; t.x.fillText(String(nums[ci]), 64, 70);
    const m = new T.MeshStandardMaterial({map: t.t, roughness: .6}), x = (c.x + CW / 2) * kx - .32, z = c.z * kz, py = 1.2;
    BX('#14161a', x, py, z, .5, .5, .02);
    for (const f of [1, -1]) add(new T.PlaneGeometry(.46, .46), m, [x, py, z + f * .04], [0, f > 0 ? 0 : Math.PI, 0]);
  });

  // live scores: LED board + "경기중" tags
  const live = makeLive(COURTS.length, r, home), me = live.courts[home];
  me.mine = true; me.m = {ev: '내 경기', type: 'D', A: {names: ['우리'], color: '#d9283c'}, B: {names: ['상대'], color: '#1f5fae'}}; me.el = 0;
  const S = mobile ? .5 : 1, board = canvasTexture(2048 * S, 1024 * S), BW = 15, BH = 7.5, by = 6.4;
  // (12-29 flicker fix) the picture used to sit exactly on the front face of a dark box -> z-fighting. Now nothing is
  // within 15 cm behind it: the frame is four bars around the edge whose fronts stand 5 cm ahead of the picture.
  const BZ = .3, bz = -HZ + .15;
  const boardMat = new T.MeshBasicMaterial({map: board.t, toneMapped: false, color: '#d4d4d4'}), boardTint = boardMat.color.clone();
  add(new T.PlaneGeometry(BW, BH), boardMat, [0, by, bz]);
  for (const sg of [-1, 1]) { BX('#14161a', sg * (BW + BZ) / 2, by, -HZ + .1, BZ, BH + BZ * 2, .2); BX('#14161a', 0, by + sg * (BH + BZ) / 2, -HZ + .1, BW, BZ, .2); }
  // the LED light spilling onto the dark wall around the frame
  add(new T.PlaneGeometry(BW * 1.7, BH * 2.1), new T.MeshBasicMaterial({map: glow, color: '#ff8a3a', transparent: true, opacity: .2, depthWrite: false, blending: T.AdditiveBlending}), [0, by, -HZ + .04]).receiveShadow = false;
  const tags = COURTS.map((c, ci) => {
    if (ci === home || mode === 'solo') return null; const t = canvasTexture(512, 150);
    const sp = new T.Sprite(new T.SpriteMaterial({map: t.t, transparent: true, depthWrite: false})); sp.position.set(c.x * kx, 2.9, c.z * kz); sp.scale.set(2.2, 2.2 * 150 / 512, 1); root.add(sp);
    t.sp = sp; return t;
  });
  // our score (user 12-29 round 2): PC and phone landscape - a floor-standing monitor behind the far left corner, turned
  // toward the camera end and leaning back a little (no pole). Phone portrait keeps the top-left HUD plate instead and
  // hides the monitor; the check runs every frame because a phone can be turned mid-match.
  const mon = canvasTexture(1024, 400), MW = mobile ? 4.4 : 3.8, MH = MW * 400 / 1024, monitor = new T.Group();
  {
    // behind the far left corner (user sketch 12-29: top left of the picture); the number plate is on the right post,
    // so nothing of ours covers the score
    const dx = -(CW / 2 * kx + MW * .2), mx = O.x + dx, mz = O.z - (CL / 2 * kz + 1.6), ry = Math.atan2(-dx, CL / 2 * kz + 1.6 + 12);
    monitor.position.set(mx, 0, mz); monitor.rotation.y = ry; root.add(monitor);
    const dark = std({color: '#14161a', roughness: .5});
    const tilt = new T.Group(); tilt.rotation.x = -.14; monitor.add(tilt);             // ~8 degrees back
    const cy = .06 + (MH + .16) / 2;
    const body = new T.Mesh(new T.BoxGeometry(MW + .16, MH + .16, .24), dark); body.position.set(0, cy, -.12); tilt.add(body);   // front face at z 0
    // the picture stands 5 cm clear of the body's front face (and is pulled forward in depth too) - no z-fighting
    const sm = new T.MeshBasicMaterial({map: mon.t, toneMapped: false, color: '#e2e2e2', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2});
    const scr = new T.Mesh(new T.PlaneGeometry(MW, MH), sm); scr.position.set(0, cy, .05); tilt.add(scr);
    const base = new T.Mesh(new T.BoxGeometry(MW + .4, .16, .72), dark); base.position.set(0, .03, -.14); monitor.add(base);   // sits into the floor
  }
  const plate = document.querySelector('.score');
  let portrait = null, intro = false, tagFade = 1;
  const layout = () => {
    const p = mobile && innerWidth < innerHeight * .95; if (p === portrait) return; portrait = p;
    monitor.visible = !p;
    if (plate) { if (p) plate.style.removeProperty('display'); else plate.style.setProperty('display', 'none', 'important'); }
  };
  layout();

  // flush boxes
  const unit = new T.BoxGeometry();
  for (const [key, list] of batches) {
    const [color, into] = key.split('|');
    const mesh = new T.InstancedMesh(unit, std({color}), list.length); list.forEach((m, i) => mesh.setMatrixAt(i, m)); mesh.receiveShadow = true; mesh.computeBoundingSphere(); (into ? cg : root).add(mesh);
  }

  // spectators: cheap static park-style figures (round head + hair + body), three instanced meshes, no per-frame work
  const crowdMeshes = [];
  fans.push(...waiting);   // standing by the benches: the same figures, a little taller, on the floor
  if (fans.length) {
    const lam = c => new T.MeshLambertMaterial({color: c});
    const parts = [[new T.CapsuleGeometry(.17, .3, 2, 8), lam('#ffffff'), .62], [new T.SphereGeometry(.2, 10, 8), lam('#ffffff'), 1.08], [new T.SphereGeometry(.212, 10, 5, 0, TAU, 0, Math.PI * .55), lam('#2a201b'), 1.11]];
    const SH = ['#2b2f3a', '#d8dde4', '#3a4c6b', '#7a2f3a', '#4a6a4a', '#c9a24a', '#1f1f23', '#d9283c', '#1f5fae', '#2fb67c', '#f28a1e', '#7a3cff', '#ffffff'], SK = ['#f1c8a4', '#e0b089', '#c98e64', '#f5d5b8'];
    const o = new T.Object3D(), c = new T.Color();
    parts.forEach(([geo, mat, h], k) => {
      const m = new T.InstancedMesh(geo, mat, fans.length);
      fans.forEach((f, i) => {
        const sc = f.sc ??= .92 + r() * .14; o.position.set(f.x, f.y + h * sc, f.z); o.rotation.set(0, f.ry + (f.tw ??= (r() - .5) * .5), 0); o.scale.setScalar(sc); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
        if (k === 0) m.setColorAt(i, c.set(f.shirt ??= SH[Math.floor(r() * SH.length)])); else if (k === 1) m.setColorAt(i, c.set(f.skin ??= SK[Math.floor(r() * SK.length)]));
      });
      m.computeBoundingSphere(); root.add(m); crowdMeshes.push(m);
    });
  }
  const crowdApi = {count: fans.length, set visible(v) { for (const m of crowdMeshes) m.visible = v; }, update() {}};

  // per frame: neighbour simulation + our match; textures are redrawn only when what they show changes
  let names = ['우리', '상대'], acc = 1, boardSig = '', monSig = '', boardView = '', boardDip = 1;
  const readNames = () => {
    const a = document.querySelector('.score .line.home span')?.textContent?.trim(), b = document.querySelector('.score .line.away span')?.textContent?.trim();
    if (a && b) names = [a, b];
  };
  function update(s, dt) {
    acc += dt; if (mode !== 'solo') live.step(dt); layout(); if (acc >= 1) { acc = 0; readNames(); }
    if (!intro && tagFade < 1) { tagFade = Math.min(1, tagFade + dt / .6); const e = tagFade * tagFade * (3 - 2 * tagFade); for (const t of tags) if (t) t.sp.material.opacity = e; }
    const st = s.settings || {}, target = st.parkTarget === 15 || st.target === 15 ? 15 : (st.target || 21), cap = {11: 15, 15: 21, 21: 30}[target] ?? 30;
    const [a, b] = s.score, serve = s.server < 2 ? 0 : 1;
    me.m.A.names = names[0].split(/\s*[\/·]\s*/); me.m.B.names = names[1].split(/\s*[\/·]\s*/);
    me.a = a; me.b = b; me.serve = serve; me.el = s.time || 0; me.phase = s.phase === 'over' ? 'done' : s.phase === 'ready' ? 'warm' : 'play'; me.tg = target;
    const gp = (x, y) => x === cap - 1 || (x >= target - 1 && x - y >= 1);
    const status = s.phase === 'over' ? '경기 종료' : a === b && a >= target - 1 ? '듀스' : gp(a, b) || gp(b, a) ? 'GAME POINT' : '';
    const ms = [a, b, serve, status, names.join('|'), target].join();
    if (ms !== monSig) { monSig = ms; drawMonitor(mon.x, {court: nums[home], target, names, score: [a, b], serve: s.phase === 'over' ? -1 : serve, status}); mon.t.needsUpdate = true; }
    // which picture the board shows: title card during the entry, then our match alone (solo) or every court
    const view = intro ? 'title' : mode;
    const bs = view === 'title' ? 'title' : view === 'solo' ? ['solo', ms, Math.floor(me.el / 60), me.phase].join() :
      view + names.join('|') + live.courts.map(c => [c.a, c.b, c.serve, c.phase, Math.floor(c.el / 60), c.real ? (c.busy ? 'B' : 'F') + (c.info ? c.m.A.names.join('/') + c.m.B.names.join('/') : '') : ''].join()).join(';');
    if (view !== boardView) { if (boardView) boardDip = 0; boardView = view; }
    if (boardDip < .6) {   // LED switch: dim out, swap the picture at the dark point, light up again
      boardDip = Math.min(.6, boardDip + dt); const k = boardDip < .25 ? 1 - boardDip / .25 : (boardDip - .25) / .35;
      boardMat.color.copy(boardTint).multiplyScalar(Math.max(0, Math.min(1, k)));
    }
    if (bs !== boardSig && (boardDip >= .25 || boardSig === '')) {
      boardSig = bs; board.x.setTransform(S, 0, 0, S, 0, 0);
      if (view === 'title') drawTitleBoard(board.x);
      else if (view === 'solo') {
        const time = me.el >= 60 ? mins(me.el) : '경기중';
        const [st, col] = s.phase === 'over' ? ['경기 종료', '#c9d3df'] : me.phase === 'warm' ? ['경기 준비중', '#7fa6e0'] : status ? [status, '#ffd23a'] : [time, '#ff6a1a'];
        drawSoloBoard(board.x, {court: nums[home], target, names, score: [a, b], serve: me.phase === 'play' ? serve : -1, status: st, statusColor: col, done: s.phase === 'over'});
      } else drawBoard(board.x, live, order, nums, mode === 'online' ? `${target}점 단판 · 실시간 코트 현황` : '');
      board.t.needsUpdate = true;
      tags.forEach((t, ci) => { if (!t) return; const ph = live.courts[ci].phase; if (t.ph !== ph) { t.ph = ph; drawTag(t.x, ph); t.t.needsUpdate = true; } });
    }
  }
  // Entry fly-in start pose (user 12-29): exactly the last frame of the arena entry film (lobby/park/arena*.mp4, rendered
  // from this hall: right balcony, hall-local (22.6, 7.1, 13)). The film is shown object-fit: cover, so the vertical
  // field of view shrinks when the screen is wider than the film.
  const OV = {land: {look: [-4, .8, -7], fov: 62, aspect: 16 / 9}, port: {look: [-2, 1.2, -10], fov: 80, aspect: 2 / 3}};
  function overview(portrait, aspect) {
    const o = portrait ? OV.port : OV.land, fov = aspect > o.aspect ? 2 * Math.atan(Math.tan(o.fov * Math.PI / 360) * o.aspect / aspect) * 180 / Math.PI : o.fov;
    return {pos: new T.Vector3(22.6 + ox, 7.1, 13 + oz), look: new T.Vector3(o.look[0] + ox, o.look[1], o.look[2] + oz), fov};
  }
  // during the entry fly-in the floating "경기중" tags stay hidden; when the camera lands they fade in over 0.6 s
  // (12-29: they used to pop in, which read as a flicker). The monitor is part of the hall and of the entry film.
  function setIntro(on) { intro = on; tagFade = on ? 0 : tagFade; for (const t of tags) if (t) { t.sp.visible = !on; t.sp.material.opacity = on ? 0 : t.sp.material.opacity; } }
  // the match court (court.js) gets the same mat / line finish as the seven others
  function dress(floorMat, lineMat) { surfaces.mat(floorMat); if (lineMat) surfaces.line(lineMat); floorMat.needsUpdate = true; lineMat && (lineMat.needsUpdate = true); }
  // Online (user 12-29): neighbours show the real occupancy - courts other live matches use read "경기중", the empty ones
  // "준비중" - instead of the simulation. busy = court indices (0-7) from the server.
  // live = [{c, n: [[names], [names]], s: [a, b], v: serving team, t: points}] - the other matches' board lines
  function setCourts(busy, lines) {
    const set = new Set(busy), by = new Map((Array.isArray(lines) ? lines : []).filter(l => Number.isInteger(l?.c)).map(l => [l.c, l]));
    live.courts.forEach((c, ci) => {
      if (ci === home) return; const l = by.get(ci);
      c.real = true; c.busy = set.has(ci) || !!l; c.phase = c.busy ? 'play' : 'warm'; c.info = !!l; c.el = 0;
      if (l) {
        const n = l.n.map(t => t.map(String)), dbl = n[0].length > 1 || n[1].length > 1;
        c.m = {ev: dbl ? '복식' : '단식', type: dbl ? 'D' : 'S', A: {names: n[0], color: '#d9283c'}, B: {names: n[1], color: '#1f5fae'}};
        c.a = l.s[0] | 0; c.b = l.s[1] | 0; c.serve = l.v ? 1 : 0; c.tg = l.t;
      }
    });
  }
  function dispose() {
    scene.remove(root); if (plate) plate.style.removeProperty('display');
    root.traverse(o => {
      o.geometry?.dispose?.();
      for (const m of [o.material].flat()) { if (!m) continue; for (const k of ['map', 'normalMap']) if (m[k] && !isCached(m[k]) && m[k] !== env) m[k].dispose(); m.dispose(); }
    });
  }
  return {home, number: nums[home], update, crowd: crowdApi, overview, setIntro, dress, setCourts, dispose, courts: COURTS.length};
}
