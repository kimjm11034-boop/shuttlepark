// BWF-style 16-feather natural goose shuttlecock (user 12-28, Concept 01).
// Procedural Three.js model replacing shuttle.glb / shuttle-lite.glb across PC web & mobile.
// Coordinate frame matches shuttle.glb exactly:
// - origin (0, 0, 0) at the cork centre of mass (so aimShuttle turnover and ground contact align cleanly)
// - cork nose toward -Y (bottom y ~ -0.0124), feather skirt toward +Y (tip y ~ +0.0725, radius ~ 0.0315)
// Parts are merged by material (5 meshes total) and cached per detail level so both the airborne shuttle
// and the floor InstancedMesh pool render with minimal draw calls.
import * as T from 'three';

function mergeNonIndexed(geos) {
  const flat = geos.map(g => {
    const src = g.index ? g.toNonIndexed() : g;
    if (!src.attributes.normal) src.computeVertexNormals();
    return src;
  });
  let totalVerts = 0;
  let hasUv = true;
  for (const g of flat) {
    totalVerts += g.attributes.position.count;
    if (!g.attributes.uv) hasUv = false;
  }
  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = hasUv ? new Float32Array(totalVerts * 2) : null;
  let offset = 0;
  for (const g of flat) {
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    const count = g.attributes.position.count;
    pos.set(p, offset * 3);
    norm.set(n, offset * 3);
    if (uv) uv.set(g.attributes.uv.array, offset * 2);
    offset += count;
    if (g !== geos[flat.indexOf(g)]) g.dispose();
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.BufferAttribute(pos, 3));
  out.setAttribute('normal', new T.BufferAttribute(norm, 3));
  if (uv) out.setAttribute('uv', new T.BufferAttribute(uv, 2));
  for (const g of geos) g.dispose();
  return out;
}

function makeCorkTexture() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = '#d6ad7a';
  g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 650; i++) {
    g.fillStyle = i % 3 === 0 ? '#9c7040' : 'rgba(255,255,255,0.14)';
    g.globalAlpha = 0.25 + (i % 5) * 0.08;
    g.fillRect((i * 73) % 256, (i * 41) % 128, 2 + (i % 4), 1 + (i % 3));
  }
  g.globalAlpha = 1;
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  return tex;
}

function makeFeatherTexture() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = '#fdfcf8';
  g.fillRect(0, 0, 128, 256);
  g.strokeStyle = '#d5cfc2';
  g.lineWidth = 1.2;
  g.globalAlpha = 0.55;
  for (let y = 4; y < 252; y += 4) {
    g.beginPath(); g.moveTo(64, y + 10); g.lineTo(4, y - 8); g.stroke();
    g.beginPath(); g.moveTo(64, y + 10); g.lineTo(124, y - 6); g.stroke();
  }
  g.globalAlpha = 0.9;
  g.fillStyle = '#efeae0';
  g.fillRect(61, 0, 6, 256);
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function makeBandTexture() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = '#145a3a';
  g.fillRect(0, 0, 512, 64);
  g.fillStyle = '#d8b25c';
  g.fillRect(0, 6, 512, 6);
  g.fillRect(0, 52, 512, 6);
  g.fillStyle = '#f8ebc2';
  g.font = 'bold 26px "Segoe UI", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let i = 0; i < 4; i++) g.fillText('PRO', 64 + i * 128, 33);
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = T.RepeatWrapping;
  return tex;
}

let sharedMats = null;
function getMaterials() {
  if (sharedMats) return sharedMats;
  const corkTex = makeCorkTexture();
  const featherTex = makeFeatherTexture();
  const bandTex = makeBandTexture();
  sharedMats = {
    cork: new T.MeshStandardMaterial({
      color: corkTex ? 0xffffff : 0xd6ad7a,
      map: corkTex,
      roughness: 0.78,
      metalness: 0.02,
    }),
    leather: new T.MeshStandardMaterial({
      color: 0xf8f6f0,
      roughness: 0.46,
      metalness: 0.04,
    }),
    band: new T.MeshStandardMaterial({
      color: bandTex ? 0xffffff : 0x145a3a,
      map: bandTex,
      roughness: 0.35,
      metalness: 0.08,
    }),
    thread: new T.MeshStandardMaterial({
      color: 0xf2ede0,
      roughness: 0.68,
      metalness: 0.02,
    }),
    feather: new T.MeshStandardMaterial({
      color: 0xffffff,
      map: featherTex,
      roughness: 0.6,
      metalness: 0.02,
      side: T.DoubleSide,
    }),
  };
  return sharedMats;
}

function makeAsymmetricVaneGeometry(segW, segH) {
  const geo = new T.PlaneGeometry(0.0138, 0.0405, segW, segH);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i);
    const t = (y + 0.02025) / 0.0405;
    const widthScale = t < 0.15
      ? 0.35 + (t / 0.15) * 0.65
      : (t > 0.82 ? Math.cos(((t - 0.82) / 0.18) * Math.PI * 0.48) : 1.0);
    x = x * widthScale + (x > 0 ? 0.0017 * widthScale : 0.00045 * widthScale);
    const z = -Math.pow(x / 0.0086, 2) * 0.0017 + Math.sin(t * Math.PI) * 0.0011;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

const cachedGeos = { full: null, lite: null };

function getMergedGeometries(lite) {
  const key = lite ? 'lite' : 'full';
  if (cachedGeos[key]) return cachedGeos[key];

  // Vertical shift so cork centre of mass sits at local y = 0 (cork bottom y = -0.0124, feather top y = +0.0725).
  const radius = 0.0126;
  const corkHeight = 0.0242;
  const baseY = -0.0124;

  // 1. Lower natural cork hemisphere
  const corkHemi = new T.SphereGeometry(radius, lite ? 14 : 24, lite ? 10 : 16, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
  corkHemi.translate(0, baseY + radius, 0);

  // 2. Upper white leather cylinder + top cork cap
  const cylH = corkHeight - radius;
  const leatherCyl = new T.CylinderGeometry(radius * 1.01, radius, cylH, lite ? 14 : 24);
  leatherCyl.translate(0, baseY + radius + cylH * 0.5, 0);
  const topCap = new T.CircleGeometry(radius * 1.01, lite ? 14 : 24);
  topCap.rotateX(-Math.PI / 2);
  topCap.translate(0, baseY + corkHeight, 0);
  const leatherGeo = mergeNonIndexed([leatherCyl, topCap]);

  // 3. Tournament PRO green & gold band
  const bandGeo = new T.CylinderGeometry(radius * 1.032, radius * 1.026, 0.0064, lite ? 16 : 28, 1, true);
  bandGeo.translate(0, baseY + corkHeight - 0.0036, 0);

  // 4 & 5. 16 asymmetric overlapping goose feathers + quills + dual cross-laced cotton stitching
  const N = 16;
  const quillParts = [];
  const featherParts = [];
  const baseVane = makeAsymmetricVaneGeometry(lite ? 3 : 5, lite ? 4 : 7);
  const baseQuill = new T.CylinderGeometry(0.00052, 0.0008, 0.0625, lite ? 4 : 6);

  const mRotY = new T.Matrix4();
  const mArm = new T.Matrix4();
  const mTilt = new T.Matrix4().makeRotationX(0.305);
  const mShift = new T.Matrix4().makeTranslation(0, baseY + corkHeight - 0.0006, 0.0098);
  const mQuillLocal = new T.Matrix4().makeTranslation(0, 0.0312, 0);
  const mVaneLocal = new T.Matrix4().makeTranslation(0.00075, 0.0432, 0.00055)
    .multiply(new T.Matrix4().makeRotationY(0.24));
  const mTmp = new T.Matrix4();

  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    mRotY.makeRotationY(a);
    mArm.copy(mRotY).multiply(mShift).multiply(mTilt);

    const q = baseQuill.clone();
    mTmp.copy(mArm).multiply(mQuillLocal);
    q.applyMatrix4(mTmp);
    quillParts.push(q);

    const v = baseVane.clone();
    mTmp.copy(mArm).multiply(mVaneLocal);
    v.applyMatrix4(mTmp);
    featherParts.push(v);
  }
  baseQuill.dispose();
  baseVane.dispose();

  // Dual cotton stitching rings + cross-laced diagonal knots (omitted in lite floor mode to save triangles)
  const rings = [
    [baseY + corkHeight + 0.0092, 0.0132],
    [baseY + corkHeight + 0.0208, 0.0168],
  ];
  for (const [ry, rr] of rings) {
    const ring = new T.TorusGeometry(rr, 0.00072, lite ? 5 : 7, lite ? 20 : 32);
    ring.rotateX(Math.PI / 2);
    ring.translate(0, ry, 0);
    quillParts.push(ring);

    if (!lite) {
      for (let i = 0; i < N; i++) {
        const a0 = (i / N) * Math.PI * 2;
        const a1 = ((i + 0.5) / N) * Math.PI * 2;
        const p0 = new T.Vector3(Math.sin(a0) * rr, ry - 0.0013, Math.cos(a0) * rr);
        const p1 = new T.Vector3(Math.sin(a1) * rr, ry + 0.0013, Math.cos(a1) * rr);
        quillParts.push(new T.TubeGeometry(new T.LineCurve3(p0, p1), 1, 0.00042, 4, false));
      }
    }
  }

  cachedGeos[key] = {
    cork: corkHemi,
    leather: leatherGeo,
    band: bandGeo,
    structure: mergeNonIndexed(quillParts),
    feathers: mergeNonIndexed(featherParts),
  };
  return cachedGeos[key];
}

export function createRealShuttle({ lite = false } = {}) {
  const mats = getMaterials();
  const geos = getMergedGeometries(lite);
  const group = new T.Group();
  group.name = lite ? 'BwfGooseShuttleLite' : 'BwfGooseShuttle';

  const parts = [
    ['cork', geos.cork, mats.cork],
    ['leather', geos.leather, mats.leather],
    ['band', geos.band, mats.band],
    ['structure', geos.structure, mats.thread],
    ['feathers', geos.feathers, mats.feather],
  ];
  for (const [name, geo, mat] of parts) {
    const mesh = new T.Mesh(geo, mat);
    mesh.name = name;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return group;
}
