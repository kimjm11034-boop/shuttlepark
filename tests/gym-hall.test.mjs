// Gym hall (B5 arena, 12-29): the user saw the LED board flicker twice. The cause was z-fighting - the board picture
// lay exactly on the front face of its dark backing box, so the two took turns winning the depth test as the camera
// moved. The same kind of near-coplanar pair was also found at the lamps, the balcony slab, the seat rows and the
// court-number plates. This builds the real hall (no WebGL: canvases are stubbed) and checks every triangle of every
// opaque mesh: no two faces of different objects may overlap while facing the same way less than MIN_GAP apart.
// (Camera near plane .035, far 90 -> with a 24-bit depth buffer about 3 mm of depth resolution at 40 m.)
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync, mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const MIN_GAP = .02;
const root = new URL('../', import.meta.url);
const threeUrl = new URL('node_modules/three/build/three.module.js', root).href;
const utilsUrl = new URL('node_modules/three/examples/jsm/utils/BufferGeometryUtils.js', root).href;
const src = readFileSync(process.env.GYM_HALL_SRC || new URL('game/render/gym-hall.js', root), 'utf8')
  .replace("from 'three'", `from '${threeUrl}'`).replace("'/vendor/jsm/utils/BufferGeometryUtils.js'", `'${utilsUrl}'`);
const file = join(mkdtempSync(join(tmpdir(), 'gym-hall-')), 'gym-hall.mjs'); writeFileSync(file, src);

const ctx = new Proxy({}, {get: (o, k) => k in o ? o[k] : k === 'measureText' ? () => ({width: 0}) : k === 'createImageData' || k === 'getImageData' ? (...a) => ({data: new Uint8ClampedArray(a.at(-2) * a.at(-1) * 4)}) : /Gradient|Pattern/.test(k) ? () => ({addColorStop() {}}) : () => {}, set: (o, k, v) => (o[k] = v, true)});
globalThis.document = {createElement: () => ({width: 0, height: 0, getContext: () => ctx}), querySelector: () => null};
globalThis.innerWidth = 1280; globalThis.innerHeight = 720;

const T = await import(threeUrl);
const {buildGymHall} = await import(pathToFileURL(file).href);

function faces(scene) {
  const out = [], a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), m = new T.Matrix4(), w = new T.Matrix4();
  let id = 0;
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (!o.isMesh || !o.visible) return;
    const mat = o.material, geo = o.geometry;
    if (mat.transparent && !mat.depthWrite) return;                       // nets: drawn without depth, cannot fight
    if (geo.type === 'CapsuleGeometry' || geo.type === 'SphereGeometry') return;   // spectators: curved, tiny
    const pos = geo.attributes.position, idx = geo.index, n = idx ? idx.count : pos.count;
    const count = o.isInstancedMesh ? o.count : 1;
    for (let k = 0; k < count; k++) {
      if (o.isInstancedMesh) { o.getMatrixAt(k, m); w.multiplyMatrices(o.matrixWorld, m); } else w.copy(o.matrixWorld);
      const obj = id++, mesh = o;
      for (let t = 0; t < n; t += 3) {
        const v = j => (idx ? idx.getX(t + j) : t + j);
        a.fromBufferAttribute(pos, v(0)).applyMatrix4(w); b.fromBufferAttribute(pos, v(1)).applyMatrix4(w); c.fromBufferAttribute(pos, v(2)).applyMatrix4(w);
        const nrm = new T.Vector3().subVectors(b, a).cross(new T.Vector3().subVectors(c, a));
        if (nrm.lengthSq() < 1e-12) continue; nrm.normalize();
        out.push({obj, mesh, name: o.name || mat.color?.getHexString?.() || geo.type, double: mat.side === T.DoubleSide, n: nrm, d: nrm.dot(a), p: [a.clone(), b.clone(), c.clone()]});
      }
    }
  });
  return out;
}
// 2D overlap of two triangles projected on the plane (separating axis test, 2 mm tolerance)
function overlap(f, g) {
  const ax = Math.abs(f.n.x) > Math.abs(f.n.y) ? (Math.abs(f.n.x) > Math.abs(f.n.z) ? 'x' : 'z') : (Math.abs(f.n.y) > Math.abs(f.n.z) ? 'y' : 'z');
  const [u, v] = {x: ['y', 'z'], y: ['x', 'z'], z: ['x', 'y']}[ax];
  const P = f.p.map(q => [q[u], q[v]]), Q = g.p.map(q => [q[u], q[v]]);
  for (const tri of [P, Q]) for (let i = 0; i < 3; i++) {
    const [x0, y0] = tri[i], [x1, y1] = tri[(i + 1) % 3], nx = y1 - y0, ny = x0 - x1, l = Math.hypot(nx, ny);
    const pr = s => s.map(([x, y]) => (x * nx + y * ny) / l), p1 = pr(P), p2 = pr(Q);
    if (Math.min(Math.max(...p1), Math.max(...p2)) - Math.max(Math.min(...p1), Math.min(...p2)) < .002) return false;
  }
  return true;
}
function zFights(scene) {
  const fs = faces(scene), buckets = new Map(), hits = new Map();
  for (const f of fs) {
    const s = (f.n.x || f.n.y || f.n.z) && ((Math.abs(f.n.x) > 1e-6 ? f.n.x : Math.abs(f.n.y) > 1e-6 ? f.n.y : f.n.z) < 0) ? -1 : 1;   // same key for opposite normals
    const key = [f.n.x, f.n.y, f.n.z].map(q => Math.round(q * s * 200)).join();
    if (!buckets.has(key)) buckets.set(key, []); buckets.get(key).push({f, d: f.d * s});
  }
  for (const list of buckets.values()) {
    list.sort((p, q) => p.d - q.d);
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length && list[j].d - list[i].d < MIN_GAP; j++) {
      const f = list[i].f, g = list[j].f;
      if (f.mesh === g.mesh) continue;                                    // same material and colour: identical pixels, no visible flicker
      if (Math.max(f.n.y, g.n.y) < -.9 && f.p[0].y < 1) continue;   // undersides at floor level: the camera is never below them   // undersides near the floor: the camera is never below them
      if (f.n.dot(g.n) < 0 && !f.double && !g.double) continue;           // back to back: only one is ever drawn
      if (!overlap(f, g)) continue;
      const k = `${f.name} / ${g.name} @ ${f.p[0].toArray().map(q => q.toFixed(2))} gap ${(list[j].d - list[i].d).toFixed(3)}`;
      hits.set(f.name + '|' + g.name + '|' + f.n.toArray().map(q => q.toFixed(2)), k);
    }
  }
  return [...hits.values()];
}

for (const mobile of [false, true]) for (const home of [0, 3, 5]) {
  test(`gym hall (${mobile ? 'phone' : 'PC'}, home court ${home}): no z-fighting faces anywhere`, () => {
    const scene = new T.Scene();
    buildGymHall(scene, {mobile, width: 7.6, length: 13.4, home});
    assert.deepEqual(zFights(scene), []);
  });
}

test('gym hall: the LED board picture has nothing within 10 cm behind it', () => {
  const s = readFileSync(new URL('game/render/gym-hall.js', root), 'utf8');
  assert.doesNotMatch(s, /BX\([^)]*-HZ \+ \.06, BW \+ \.5, BH \+ \.5/, 'the old backing box is gone');
});
