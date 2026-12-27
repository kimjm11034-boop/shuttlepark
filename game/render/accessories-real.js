// Photorealistic 3D head & face accessories (user 12-27): 9 upgraded classics + 3 new items (bandana, headphones, browline).
// Built in the club-player head local frame (radius ~0.30, facing -Z) so both lobby/park-avatar.js and court.js
// (scaled by LR.head / 0.3) wear them identically. Procedural PBR canvas textures are cached once per item and
// gracefully fall back to solid materials in Node.js headless unit tests (when `document` is absent).
import * as T from 'three';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const TAU = Math.PI * 2;
const hasDom = () => typeof document !== 'undefined';

function mkCanvas(w, h) {
  if (!hasDom()) return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  return ctx ? [c, ctx] : null;
}
function texOf(c, {srgb = true, repeat = null} = {}) {
  const t = new T.CanvasTexture(c);
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = Math.imul(s ^ s >>> 15, 2246822507) ^ Math.imul(s ^ s >>> 13, 3266489909)) >>> 0) / 4294967296;
}

const cache = new Map();
const cached = (key, build) => {
  if (!cache.has(key)) cache.set(key, build());
  return cache.get(key);
};

function makeTwillTex(baseHex, seamHex, stitchHex, panels = 6) {
  return cached(`twill|${baseHex}|${seamHex}|${stitchHex}|${panels}`, () => {
    const pair = mkCanvas(512, 512), bPair = mkCanvas(512, 512);
    if (!pair || !bPair) return {};
    const [c, x] = pair, [b, bx] = bPair;
    x.fillStyle = baseHex; x.fillRect(0, 0, 512, 512);
    bx.fillStyle = '#808080'; bx.fillRect(0, 0, 512, 512);
    const r = rng(101);
    for (let y = 0; y < 512; y += 2) {
      for (let i = 0; i < 512; i += 4) {
        const d = ((i + y) % 8 < 4) ? 1 : -1;
        const n = (r() - .5) * 10;
        x.fillStyle = d > 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.055)';
        x.fillRect(i, y, 3, 2);
        const bv = Math.max(0, Math.min(255, 128 + d * 24 + n));
        bx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bx.fillRect(i, y, 3, 2);
      }
    }
    if (panels > 0) {
      for (let k = 0; k < panels; k++) {
        const px = Math.round((k / panels) * 512);
        x.strokeStyle = seamHex; x.lineWidth = 3;
        x.beginPath(); x.moveTo(px, 0); x.lineTo(px, 512); x.stroke();
        bx.strokeStyle = '#383838'; bx.lineWidth = 4;
        bx.beginPath(); bx.moveTo(px, 0); bx.lineTo(px, 512); bx.stroke();
        x.strokeStyle = stitchHex; x.lineWidth = 1.4; x.setLineDash([5, 4]);
        x.beginPath(); x.moveTo(px + 5, 0); x.lineTo(px + 5, 512); x.stroke();
        x.beginPath(); x.moveTo(px - 5, 0); x.lineTo(px - 5, 512); x.stroke();
        x.setLineDash([]);
      }
    }
    return {map: texOf(c), bumpMap: texOf(b, {srgb: false})};
  });
}

function makeKnitTex(c0, c1) {
  return cached(`knit|${c0}|${c1}`, () => {
    const pair = mkCanvas(512, 512), bPair = mkCanvas(512, 512);
    if (!pair || !bPair) return {};
    const [c, x] = pair, [b, bx] = bPair;
    x.fillStyle = c0; x.fillRect(0, 0, 512, 512);
    bx.fillStyle = '#505050'; bx.fillRect(0, 0, 512, 512);
    const ribs = 32, rw = 512 / ribs;
    for (let i = 0; i < ribs; i++) {
      const gx = i * rw;
      const gr = x.createLinearGradient(gx, 0, gx + rw, 0);
      gr.addColorStop(0, c1); gr.addColorStop(.5, c0); gr.addColorStop(1, c1);
      x.fillStyle = gr; x.fillRect(gx, 0, rw, 512);
      const bg = bx.createLinearGradient(gx, 0, gx + rw, 0);
      bg.addColorStop(0, '#282828'); bg.addColorStop(.5, '#e8e8e8'); bg.addColorStop(1, '#282828');
      bx.fillStyle = bg; bx.fillRect(gx, 0, rw, 512);
      x.strokeStyle = 'rgba(255,255,255,0.14)'; x.lineWidth = 1.6;
      bx.strokeStyle = '#ffffff'; bx.lineWidth = 1.6;
      for (let y = 0; y < 512; y += 10) {
        for (const ctx of [x, bx]) {
          ctx.beginPath();
          ctx.moveTo(gx + 2, y); ctx.lineTo(gx + rw * .5, y + 7); ctx.lineTo(gx + rw - 2, y);
          ctx.stroke();
        }
      }
    }
    return {map: texOf(c, {repeat: [2, 1]}), bumpMap: texOf(b, {srgb: false, repeat: [2, 1]})};
  });
}

function makeTerryTex(base, stripe, logoColor = '#ffffff') {
  return cached(`terry|${base}|${stripe}|${logoColor}`, () => {
    const pair = mkCanvas(512, 192), bPair = mkCanvas(512, 192);
    if (!pair || !bPair) return {};
    const [c, x] = pair, [b, bx] = bPair;
    x.fillStyle = base; x.fillRect(0, 0, 512, 192);
    bx.fillStyle = '#707070'; bx.fillRect(0, 0, 512, 192);
    x.fillStyle = stripe;
    x.fillRect(0, 22, 512, 16);
    x.fillRect(0, 154, 512, 16);
    const r = rng(303);
    for (let i = 0; i < 9500; i++) {
      const px = r() * 512, py = r() * 192, rad = 1.2 + r() * 1.9;
      const bright = r() > .5;
      x.fillStyle = bright ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.14)';
      x.beginPath(); x.arc(px, py, rad, 0, TAU); x.fill();
      bx.fillStyle = bright ? '#dcdcdc' : '#303030';
      bx.beginPath(); bx.arc(px, py, rad, 0, TAU); bx.fill();
    }
    x.save();
    x.translate(256, 96);
    x.fillStyle = 'rgba(0,0,0,0.22)';
    x.font = 'italic 900 62px "Segoe UI",Arial,sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('SP', 2, 3);
    x.fillStyle = logoColor;
    x.fillText('SP', 0, 0);
    x.restore();
    return {map: texOf(c), bumpMap: texOf(b, {srgb: false})};
  });
}

function makePatchTex(bg, border, fg, text = 'SP') {
  return cached(`patch|${bg}|${border}|${fg}|${text}`, () => {
    const pair = mkCanvas(256, 160);
    if (!pair) return null;
    const [c, x] = pair;
    x.fillStyle = bg; x.fillRect(0, 0, 256, 160);
    x.strokeStyle = border; x.lineWidth = 10; x.strokeRect(10, 10, 236, 140);
    x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 2; x.setLineDash([6, 4]);
    x.strokeRect(20, 20, 216, 120); x.setLineDash([]);
    x.fillStyle = fg; x.font = 'italic 900 84px "Segoe UI",Arial,sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 128, 86);
    return texOf(c);
  });
}

function makeBrimStitchTex(base, stitch, piping = null) {
  return cached(`brim|${base}|${stitch}|${piping || ''}`, () => {
    const pair = mkCanvas(512, 256);
    if (!pair) return null;
    const [c, x] = pair;
    x.fillStyle = base; x.fillRect(0, 0, 512, 256);
    for (let y = 0; y < 256; y += 3) {
      x.fillStyle = (y % 6 === 0) ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
      x.fillRect(0, y, 512, 2);
    }
    x.strokeStyle = stitch; x.lineWidth = 2.2; x.setLineDash([7, 5]);
    for (const vy of [52, 96, 140, 184]) {
      x.beginPath(); x.moveTo(0, vy); x.lineTo(512, vy); x.stroke();
    }
    x.setLineDash([]);
    if (piping) { x.fillStyle = piping; x.fillRect(0, 232, 512, 24); }
    return texOf(c);
  });
}

function makeVisorBandTex() {
  return cached('visorBand', () => {
    const pair = mkCanvas(512, 160);
    if (!pair) return null;
    const [c, x] = pair;
    x.fillStyle = '#f8fafc'; x.fillRect(0, 0, 512, 160);
    for (let y = 0; y < 160; y += 4) {
      x.fillStyle = y % 8 ? 'rgba(15,23,42,0.035)' : 'rgba(255,255,255,0.04)';
      x.fillRect(0, y, 512, 2);
    }
    x.fillStyle = '#10b981'; x.fillRect(0, 140, 512, 20);
    x.fillStyle = '#0f172a'; x.fillRect(0, 0, 512, 16);
    x.fillStyle = '#0f172a'; x.beginPath(); x.roundRect(184, 38, 144, 78, 14); x.fill();
    x.strokeStyle = '#10b981'; x.lineWidth = 4; x.stroke();
    x.fillStyle = '#5eead4'; x.font = 'italic 900 40px "Segoe UI",Arial,sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('SP PRO', 256, 78);
    return texOf(c);
  });
}

function makeIridiumTex() {
  return cached('iridium', () => {
    const pair = mkCanvas(512, 256);
    if (!pair) return null;
    const [c, x] = pair;
    const g = x.createLinearGradient(0, 0, 512, 256);
    g.addColorStop(0, '#0ea5e9');
    g.addColorStop(0.28, '#38bdf8');
    g.addColorStop(0.52, '#6366f1');
    g.addColorStop(0.76, '#ec4899');
    g.addColorStop(1, '#f59e0b');
    x.fillStyle = g; x.fillRect(0, 0, 512, 256);
    const s = x.createLinearGradient(0, 0, 512, 160);
    s.addColorStop(0.25, 'rgba(255,255,255,0)');
    s.addColorStop(0.42, 'rgba(255,255,255,0.45)');
    s.addColorStop(0.55, 'rgba(255,255,255,0)');
    x.fillStyle = s; x.fillRect(0, 0, 512, 256);
    return texOf(c);
  });
}

function makeBandanaTex() {
  return cached('bandana', () => {
    const pair = mkCanvas(512, 160);
    if (!pair) return null;
    const [c, x] = pair;
    x.fillStyle = '#13213d'; x.fillRect(0, 0, 512, 160);
    x.strokeStyle = 'rgba(56,189,248,0.22)'; x.lineWidth = 4;
    for (let i = -160; i < 640; i += 28) {
      x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 160, 160); x.stroke();
    }
    x.fillStyle = '#fb7185'; x.fillRect(0, 14, 512, 8); x.fillRect(0, 138, 512, 8);
    x.fillStyle = '#fbbf24'; x.fillRect(0, 26, 512, 4); x.fillRect(0, 130, 512, 4);
    x.fillStyle = '#ffffff'; x.font = 'italic 900 54px "Segoe UI",Arial,sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('SP', 256, 82);
    return texOf(c);
  });
}

function makeCurvedBrim(rInner = 0.28, rOuter = 0.485, spread = 0.94, archDrop = 0.068, forwardDrop = 0.026, thick = 0.016) {
  const segU = 24, segV = 7;
  const pos = [], uv = [], idx = [];
  const pt = (u, v, top) => {
    const a = (u - 0.5) * 2 * spread;
    const r = rInner + (rOuter - rInner) * v;
    const x = Math.sin(a) * r;
    const z = -Math.cos(a) * r;
    const y = -archDrop * (a * a) * (0.35 + 0.65 * v) - forwardDrop * v + (top ? thick * (1 - 0.25 * v) : 0);
    return [x, y, z];
  };
  for (let j = 0; j <= segV; j++) for (let i = 0; i <= segU; i++) {
    const u = i / segU, v = j / segV;
    pos.push(...pt(u, v, true)); uv.push(u, v);
  }
  const stride = segU + 1, topCount = (segV + 1) * stride;
  for (let j = 0; j < segV; j++) for (let i = 0; i < segU; i++) {
    const a = j * stride + i, b = a + stride;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  for (let j = 0; j <= segV; j++) for (let i = 0; i <= segU; i++) {
    const u = i / segU, v = j / segV;
    pos.push(...pt(u, v, false)); uv.push(u, v);
  }
  for (let j = 0; j < segV; j++) for (let i = 0; i < segU; i++) {
    const a = topCount + j * stride + i, b = a + stride;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  for (let i = 0; i < segU; i++) {
    const t0 = segV * stride + i, t1 = t0 + 1;
    const b0 = topCount + segV * stride + i, b1 = b0 + 1;
    idx.push(t0, b0, t1, t1, b0, b1);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

const stdMat = (fallbackColor, texOpts = {}, opts = {}) => {
  const o = {...opts};
  if (texOpts?.map) o.map = texOpts.map; else o.color = fallbackColor;
  if (texOpts?.bumpMap) { o.bumpMap = texOpts.bumpMap; o.bumpScale = opts.bumpScale ?? .008; }
  return new T.MeshStandardMaterial(o);
};

export function addRealAccessory(group, id) {
  const add = (geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1]) => {
    const m = new T.Mesh(geo, mat);
    m.position.set(...pos); m.rotation.set(...rot); m.scale.set(...scl);
    group.add(m); return m;
  };

  if (id === 'cap') {
    const tw = makeTwillTex('#1d448a', '#132f66', 'rgba(219,234,254,0.45)', 6);
    const capMat = stdMat('#1d448a', tw, {roughness: .78, metalness: .04, bumpScale: .006});
    add(new T.SphereGeometry(.336, 36, 20, 0, TAU, 0, Math.PI * .52), capMat, [0, .035, .005], [0, 0, 0], [1, .92, 1.01]);
    add(new T.TorusGeometry(.334, .014, 10, 44), new T.MeshStandardMaterial({color: '#15346e', roughness: .82}), [0, .042, .005], [Math.PI / 2, 0, 0]);
    const eyeMat = new T.MeshStandardMaterial({color: '#dbeafe', roughness: .4, metalness: .4});
    for (let i = 0; i < 6; i++) {
      const a = (i + .5) / 6 * TAU;
      const e = add(new T.TorusGeometry(.011, .004, 8, 14), eyeMat, [Math.sin(a) * .17, .295, Math.cos(a) * .17]);
      e.lookAt(Math.sin(a) * .5, .65, Math.cos(a) * .5);
    }
    add(new T.SphereGeometry(.024, 14, 10), new T.MeshStandardMaterial({color: '#f59e0b', roughness: .55}), [0, .348, .005], [0, 0, 0], [1, .58, 1]);
    const brimMap = makeBrimStitchTex('#193b7a', 'rgba(254,240,138,0.55)', '#f59e0b');
    add(makeCurvedBrim(.28, .485, .94, .068, .026, .016), stdMat('#193b7a', {map: brimMap}, {roughness: .74}), [0, .062, .012]);
    const patchMap = makePatchTex('#102854', '#f59e0b', '#ffffff', 'SP');
    add(new T.CylinderGeometry(.326, .342, .084, 18, 1, true, Math.PI - .20, .40), stdMat('#102854', {map: patchMap}, {roughness: .62}), [0, .178, .004]);
    add(new T.TorusGeometry(.12, .016, 8, 18, Math.PI * .75), new T.MeshStandardMaterial({color: '#112957', roughness: .85}), [0, .075, .285], [Math.PI / 2, 0, Math.PI * .125]);
    add(new T.BoxGeometry(.038, .032, .018), new T.MeshStandardMaterial({color: '#cbd5e1', metalness: .88, roughness: .22}), [.05, .075, .34]);
  }

  if (id === 'beanie') {
    const kn = makeKnitTex('#d9463e', '#a82c26');
    const cuffKn = makeKnitTex('#c83932', '#8f221d');
    const knitMat = stdMat('#d9463e', kn, {roughness: .92, bumpScale: .015});
    const cuffMat = stdMat('#c83932', cuffKn, {roughness: .94, bumpScale: .018});
    add(new T.SphereGeometry(.342, 36, 20, 0, TAU, 0, Math.PI * .55), knitMat, [0, .04, .006], [0, 0, 0], [1, 1.08, 1.02]);
    add(new T.TorusGeometry(.326, .052, 14, 44), cuffMat, [0, .068, .005], [Math.PI / 2 - .08, 0, 0], [1.01, 1.02, 1.25]);
    const tagMap = makePatchTex('#f5f0e4', '#1f2937', '#1f2937', 'SP');
    add(new T.BoxGeometry(.095, .058, .014), stdMat('#f5f0e4', {map: tagMap}, {roughness: .85}), [-.12, .092, -.348], [-.14, -.34, 0]);
    const pomMat = new T.MeshStandardMaterial({color: '#f5f2ea', ...(kn.bumpMap ? {bumpMap: kn.bumpMap, bumpScale: .02} : {}), roughness: .96});
    add(new T.SphereGeometry(.078, 18, 14), pomMat, [0, .435, .02]);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU, y = (i % 2 ? .035 : -.025);
      add(new T.SphereGeometry(.032, 8, 6), pomMat, [Math.cos(a) * .055, .435 + y, .02 + Math.sin(a) * .055]);
    }
  }

  if (id === 'headband') {
    const tr = makeTerryTex('#e11d48', '#ffffff', '#fef08a');
    const mat = stdMat('#e11d48', tr, {roughness: .94, bumpScale: .015, side: T.DoubleSide});
    add(new T.CylinderGeometry(.329, .334, .096, 44, 2, true), mat, [0, .105, -.002], [-.20, 0, 0]);
    const edgeMat = new T.MeshStandardMaterial({color: '#e11d48', ...(tr.bumpMap ? {bumpMap: tr.bumpMap, bumpScale: .012} : {}), roughness: .95});
    add(new T.TorusGeometry(.329, .012, 10, 44), edgeMat, [0, .150, .007], [Math.PI / 2 - .20, 0, 0]);
    add(new T.TorusGeometry(.334, .012, 10, 44), edgeMat, [0, .060, -.011], [Math.PI / 2 - .20, 0, 0]);
  }

  if (id === 'visor') {
    const bandMat = stdMat('#f8fafc', {map: makeVisorBandTex()}, {roughness: .72, side: T.DoubleSide});
    add(new T.CylinderGeometry(.328, .335, .092, 44, 2, true), bandMat, [0, .112, -.002], [-.18, 0, 0]);
    add(new T.TorusGeometry(.328, .012, 10, 44), new T.MeshStandardMaterial({color: '#0f172a', roughness: .9}), [0, .154, .006], [Math.PI / 2 - .18, 0, 0]);
    add(new T.TorusGeometry(.335, .011, 10, 44), new T.MeshStandardMaterial({color: '#10b981', roughness: .55}), [0, .070, -.010], [Math.PI / 2 - .18, 0, 0]);
    const brimMap = makeBrimStitchTex('#f8fafc', 'rgba(16,185,129,0.55)', '#10b981');
    add(makeCurvedBrim(.29, .485, .94, .062, .022, .014), stdMat('#f8fafc', {map: brimMap}, {roughness: .68}), [0, .080, .004], [-.16, 0, 0]);
  }

  if (id === 'bucket') {
    const tw = makeTwillTex('#d4c09c', '#b69f78', 'rgba(92,74,48,0.35)', 4);
    const hatMat = stdMat('#d4c09c', tw, {roughness: .84, bumpScale: .007, side: T.DoubleSide});
    add(new T.CylinderGeometry(.278, .338, .21, 40, 1, false), hatMat, [0, .25, .004]);
    add(new T.TorusGeometry(.278, .009, 10, 40), new T.MeshStandardMaterial({color: '#b8a27c', roughness: .85}), [0, .354, .004], [Math.PI / 2, 0, 0]);
    add(new T.CylinderGeometry(.336, .341, .04, 40, 1, true), new T.MeshStandardMaterial({color: '#2f4b3c', roughness: .85}), [0, .165, .004]);
    add(new T.BoxGeometry(.055, .028, .012), stdMat('#f7f1e3', {map: makePatchTex('#f7f1e3', '#2f4b3c', '#2f4b3c', 'SP')}, {roughness: .8}), [-.18, .166, -.295], [0, -.55, 0]);
    const brass = new T.MeshStandardMaterial({color: '#d4a64a', metalness: .85, roughness: .28});
    for (const side of [-1, 1]) for (const dz of [-.05, .05]) {
      add(new T.TorusGeometry(.012, .004, 8, 14), brass, [side * .315, .245, dz], [0, Math.PI / 2, 0]);
    }
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      pts.push(new T.Vector2(.335 + u * .155, .15 - Math.pow(u, 1.25) * .095));
    }
    const brimMat = stdMat('#d1bc96', {map: makeBrimStitchTex('#d1bc96', 'rgba(110,88,58,0.48)'), bumpMap: tw.bumpMap}, {roughness: .84, bumpScale: .006, side: T.DoubleSide});
    add(new T.LatheGeometry(pts, 44), brimMat, [0, 0, .004]);
  }

  if (id === 'crown') {
    const gold = new T.MeshStandardMaterial({color: '#f5c542', metalness: .92, roughness: .20});
    const goldHi = new T.MeshStandardMaterial({color: '#fde68a', metalness: .94, roughness: .16});
    const velvet = new T.MeshStandardMaterial({color: '#881337', roughness: .95, metalness: .02});
    add(new T.CylinderGeometry(.225, .215, .095, 32, 1, true), gold, [0, .34, 0]);
    add(new T.TorusGeometry(.218, .014, 10, 32), goldHi, [0, .295, 0], [Math.PI / 2, 0, 0]);
    add(new T.TorusGeometry(.226, .012, 10, 32), goldHi, [0, .386, 0], [Math.PI / 2, 0, 0]);
    add(new T.SphereGeometry(.212, 20, 14, 0, TAU, 0, Math.PI * .52), velvet, [0, .31, 0], [0, 0, 0], [1, .75, 1]);
    const gems = ['#ef4444', '#3b82f6', '#10b981', '#ef4444', '#3b82f6', '#10b981'];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + Math.PI / 6;
      const sx = Math.sin(a) * .224, sz = Math.cos(a) * .224;
      add(new T.ConeGeometry(.048, .125, 4), gold, [sx, .44, sz], [0, a, 0], [1, 1, .45]);
      add(new T.SphereGeometry(.021, 12, 8), goldHi, [sx * 1.02, .508, sz * 1.02]);
      const bx = Math.sin(a) * .229, bz = Math.cos(a) * .229;
      const bez = add(new T.TorusGeometry(.021, .006, 8, 14), goldHi, [bx, .34, bz]);
      bez.lookAt(bx * 2, .34, bz * 2);
      const gemMat = new T.MeshStandardMaterial({color: gems[i], emissive: gems[i], emissiveIntensity: .22, roughness: .08, metalness: .15});
      add(new T.OctahedronGeometry(.018, 0), gemMat, [Math.sin(a) * .234, .34, Math.cos(a) * .234]);
    }
  }

  if (id === 'round') {
    const ti = new T.MeshStandardMaterial({color: '#d4af5a', metalness: .92, roughness: .22});
    const lensMat = new T.MeshPhysicalMaterial({color: '#e0f7ff', transparent: true, opacity: .28, roughness: .05, metalness: .1, clearcoat: 1});
    const padMat = new T.MeshStandardMaterial({color: '#e2e8f0', transparent: true, opacity: .65, roughness: .4});
    const tipMat = new T.MeshStandardMaterial({color: '#3b2416', roughness: .42});
    for (const s of [-1, 1]) {
      add(new T.TorusGeometry(.068, .0058, 10, 32), ti, [s * .096, -.012, -.306]);
      add(new T.CircleGeometry(.065, 28), lensMat, [s * .096, -.012, -.305], [0, Math.PI, 0]);
      add(new T.SphereGeometry(.009, 8, 6), padMat, [s * .032, -.016, -.296], [0, 0, 0], [.65, 1.3, .5]);
      add(new T.BoxGeometry(.024, .009, .012), ti, [s * .172, -.005, -.302]);
      const curve = new T.CatmullRomCurve3([V(s * .18, -.005, -.300), V(s * .28, -.004, -.22), V(s * .322, -.005, -.05), V(s * .315, -.025, .09)]);
      add(new T.TubeGeometry(curve, 16, .0052, 8, false), ti);
      const tipCurve = new T.CatmullRomCurve3([V(s * .32, -.006, -.02), V(s * .315, -.025, .09), V(s * .295, -.058, .13)]);
      add(new T.TubeGeometry(tipCurve, 10, .0075, 8, false), tipMat);
    }
    const br = new T.CatmullRomCurve3([V(-.028, -.002, -.306), V(0, .012, -.312), V(.028, -.002, -.306)]);
    add(new T.TubeGeometry(br, 12, .005, 8, false), ti);
  }

  if (id === 'sunglasses') {
    const ace = new T.MeshStandardMaterial({color: '#111318', roughness: .16, metalness: .08});
    const rivet = new T.MeshStandardMaterial({color: '#e2e8f0', metalness: .95, roughness: .15});
    const lensMat = new T.MeshPhysicalMaterial({color: '#0f172a', emissive: '#1e3a5f', emissiveIntensity: .18, roughness: .05, metalness: .55, clearcoat: 1});
    const makeFrame = s => {
      const sh = new T.Shape();
      sh.moveTo(-.074, .048); sh.quadraticCurveTo(0, .054, .074, .042);
      sh.quadraticCurveTo(.082, -.01, .058, -.052);
      sh.quadraticCurveTo(0, -.064, -.058, -.050);
      sh.quadraticCurveTo(-.080, -.008, -.074, .048);
      const hole = new T.Path();
      hole.moveTo(-.058, .034); hole.quadraticCurveTo(0, .040, .058, .029);
      hole.quadraticCurveTo(.064, -.008, .044, -.038);
      hole.quadraticCurveTo(0, -.048, -.044, -.036);
      hole.quadraticCurveTo(-.062, -.006, -.058, .034);
      sh.holes.push(hole);
      const geo = new T.ExtrudeGeometry(sh, {depth: .015, bevelEnabled: true, bevelThickness: .0035, bevelSize: .0035, bevelSegments: 2});
      add(geo, ace, [s * .098, -.008, -.315], [0, s * -.12, 0], [s, 1, 1]);
      const lsh = new T.Shape(hole.getPoints(16));
      add(new T.ShapeGeometry(lsh), lensMat, [s * .098, -.008, -.307], [0, s * -.12 + Math.PI, 0], [-s, 1, 1]);
      add(new T.SphereGeometry(.0055, 8, 6), rivet, [s * .162, .026, -.306]);
      add(new T.SphereGeometry(.0055, 8, 6), rivet, [s * .152, .026, -.308]);
      const tc = new T.CatmullRomCurve3([V(s * .174, .02, -.296), V(s * .288, .016, -.20), V(s * .325, .006, -.04), V(s * .315, -.025, .10)]);
      add(new T.TubeGeometry(tc, 16, .012, 8, false), ace, [0, 0, 0], [0, 0, 0], [1, 1.35, 1]);
    };
    makeFrame(-1); makeFrame(1);
    add(new T.BoxGeometry(.058, .022, .018), ace, [0, .018, -.312]);
  }

  if (id === 'goggles') {
    const carbon = new T.MeshStandardMaterial({color: '#14171f', roughness: .35, metalness: .35});
    const lime = new T.MeshStandardMaterial({color: '#bef264', emissive: '#65a30d', emissiveIntensity: .22, roughness: .32});
    const irid = makeIridiumTex();
    const shieldMat = new T.MeshPhysicalMaterial({...(irid ? {map: irid} : {color: '#38bdf8'}), roughness: .05, metalness: .42, clearcoat: 1, transparent: true, opacity: .94, side: T.DoubleSide});
    const arc = 1.32;
    add(new T.CylinderGeometry(.326, .320, .114, 36, 1, true, Math.PI - arc / 2, arc), shieldMat, [0, -.008, -.004]);
    add(new T.TorusGeometry(.329, .016, 10, 36, arc + .12), carbon, [0, .052, -.004], [Math.PI / 2, 0, -Math.PI / 2 - (arc + .12) / 2]);
    add(new T.TorusGeometry(.334, .007, 8, 36, arc + .06), lime, [0, .056, -.004], [Math.PI / 2, 0, -Math.PI / 2 - (arc + .06) / 2]);
    add(new T.TorusGeometry(.323, .009, 8, 24, .44), carbon, [0, -.065, -.004], [Math.PI / 2, 0, -Math.PI / 2 - arc / 2]);
    add(new T.TorusGeometry(.323, .009, 8, 24, .44), carbon, [0, -.065, -.004], [Math.PI / 2, 0, -Math.PI / 2 + arc / 2 - .44]);
    add(new T.BoxGeometry(.034, .048, .024), carbon, [0, -.042, -.326]);
    for (const s of [-1, 1]) {
      const a = arc / 2 + .03;
      add(new T.BoxGeometry(.024, .056, .048), lime, [s * Math.sin(a) * .328, -.002, -Math.cos(a) * .328 - .004], [0, -s * a, 0]);
    }
    add(new T.CylinderGeometry(.324, .324, .048, 40, 1, true, Math.PI + arc / 2, TAU - arc), new T.MeshStandardMaterial({color: '#1e293b', roughness: .88, side: T.DoubleSide}), [0, .002, 0]);
  }

  if (id === 'bandana') {
    const mat = stdMat('#13213d', {map: makeBandanaTex()}, {roughness: .82, side: T.DoubleSide});
    add(new T.CylinderGeometry(.327, .332, .080, 44, 2, true), mat, [0, .105, -.002], [-.18, 0, 0]);
    const knotMat = new T.MeshStandardMaterial({color: '#13213d', roughness: .8});
    const tailMat = new T.MeshStandardMaterial({color: '#1d3768', roughness: .75, side: T.DoubleSide});
    const trimMat = new T.MeshStandardMaterial({color: '#fb7185', roughness: .7, side: T.DoubleSide});
    add(new T.SphereGeometry(.044, 14, 10), knotMat, [0, .062, .336], [0, 0, 0], [1.15, .9, .9]);
    const mkRibbon = (pts, width, matUsed) => {
      const n = pts.length, pos = [], idx = [];
      for (let i = 0; i < n; i++) {
        const p = pts[i], w = width * (0.7 + 0.55 * (i / (n - 1)));
        pos.push(p.x, p.y + w, p.z, p.x, p.y - w, p.z);
        if (i < n - 1) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
      }
      const g0 = new T.BufferGeometry();
      g0.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g0.setIndex(idx); g0.computeVertexNormals();
      return add(g0, matUsed);
    };
    mkRibbon([V(-.02, .055, .34), V(-.05, .01, .41), V(-.08, -.06, .49), V(-.10, -.12, .56)], .036, tailMat);
    mkRibbon([V(.02, .050, .34), V(.06, -.03, .40), V(.09, -.13, .47), V(.11, -.22, .53)], .034, tailMat);
    mkRibbon([V(-.02, .055, .34), V(-.05, .01, .41), V(-.08, -.06, .49), V(-.10, -.12, .56)], .008, trimMat);
    mkRibbon([V(.02, .050, .34), V(.06, -.03, .40), V(.09, -.13, .47), V(.11, -.22, .53)], .008, trimMat);
  }

  if (id === 'headphones') {
    const matte = new T.MeshStandardMaterial({color: '#181a20', roughness: .42, metalness: .25});
    const gold = new T.MeshStandardMaterial({color: '#d9b566', metalness: .92, roughness: .22});
    const leather = new T.MeshStandardMaterial({color: '#22252e', roughness: .68, metalness: .05});
    const glow = new T.MeshStandardMaterial({color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: .9, roughness: .2});
    add(new T.TorusGeometry(.345, .024, 12, 44, Math.PI), matte, [0, .01, .01], [0, 0, 0], [1.01, 1.07, 1.3]);
    add(new T.TorusGeometry(.328, .016, 10, 36, Math.PI * .72), leather, [0, .01, .01], [0, 0, Math.PI * .14], [1.01, 1.07, 1.2]);
    for (const s of [-1, 1]) {
      add(new T.BoxGeometry(.024, .09, .036), gold, [s * .345, .055, .01], [0, 0, s * -.08]);
      add(new T.TorusGeometry(.092, .034, 12, 28), leather, [s * .318, -.03, .01], [0, Math.PI / 2, 0], [1.12, 1, .85]);
      add(new T.CylinderGeometry(.095, .105, .056, 28), matte, [s * .358, -.03, .01], [0, 0, s * Math.PI / 2], [1, 1, 1.12]);
      add(new T.TorusGeometry(.082, .009, 10, 28), gold, [s * .386, -.03, .01], [0, Math.PI / 2, 0], [1.12, 1, 1]);
      add(new T.TorusGeometry(.052, .005, 8, 24), glow, [s * .389, -.03, .01], [0, Math.PI / 2, 0], [1.12, 1, 1]);
    }
  }

  if (id === 'browline') {
    const brow = new T.MeshStandardMaterial({color: '#2b1b12', roughness: .18, metalness: .08});
    const gold = new T.MeshStandardMaterial({color: '#d4af5a', metalness: .92, roughness: .20});
    const lens = new T.MeshPhysicalMaterial({color: '#dbeafe', transparent: true, opacity: .24, roughness: .04, metalness: .1, clearcoat: 1});
    for (const s of [-1, 1]) {
      add(new T.TorusGeometry(.071, .012, 10, 26, Math.PI * .92), brow, [s * .097, -.008, -.308], [0, 0, Math.PI * .04]);
      add(new T.TorusGeometry(.069, .0045, 10, 26, Math.PI * 1.08), gold, [s * .097, -.008, -.307], [0, 0, Math.PI * .96]);
      add(new T.CircleGeometry(.066, 24), lens, [s * .097, -.008, -.306], [0, Math.PI, 0]);
      add(new T.BoxGeometry(.024, .012, .014), gold, [s * .174, .012, -.302]);
      const tc = new T.CatmullRomCurve3([V(s * .182, .012, -.298), V(s * .288, .010, -.21), V(s * .323, .002, -.05), V(s * .315, -.026, .09)]);
      add(new T.TubeGeometry(tc, 16, .007, 8, false), brow);
    }
    const br = new T.CatmullRomCurve3([V(-.028, .004, -.308), V(0, .015, -.314), V(.028, .004, -.308)]);
    add(new T.TubeGeometry(br, 10, .0055, 8, false), gold);
  }
}
