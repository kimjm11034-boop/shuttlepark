// Articulated Blender club player. Body, feet and racket grip remain the motion controllers' targets.
import * as THREE from 'three';
import {addRealAccessory} from './accessories-real.js';
import {applyCylUV, getJerseyTextures} from './uniforms-real.js';
import {createRealShoePair} from './shoe-real.js';

export const PELVIS = .6;
const up = new THREE.Vector3(0, 1, 0);
const start = new THREE.Vector3(), end = new THREE.Vector3(), joint = new THREE.Vector3();
const axis = new THREE.Vector3(), bend = new THREE.Vector3(), direction = new THREE.Vector3();

export function createFigure(template, {jersey, shadow = true} = {}) {
  const root = template.getObjectByName('ClubPlayer').clone(true);
  const part = name => root.getObjectByName(name);
  const body = part('Body'), head = part('Head');
  const limbs = ['L', 'R'].map(s => ({
    hand: part('Hand' + s),
    thigh: part('Thigh' + s), shin: part('Shin' + s), foot: part('Shoe' + s)
  }));
  const materials = new Map();
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    const original = mesh.material;
    if (!materials.has(original)) materials.set(original, original.clone());
    mesh.material = materials.get(original);
    mesh.userData.role = original.name;
    mesh.castShadow = shadow;
  });
  if (jersey) paintFigure(root, {jersey});
  return {root, body, head, limbs, feet: limbs.map(l => l.foot), hand: limbs[1].hand};
}

// The Blender pieces use local +Y from socket to joint, with a 20 cm nominal length.
function placeSegment(piece, a, b, width) {
  direction.subVectors(b, a);
  const length = Math.max(.0001, direction.length());
  piece.position.copy(a);
  piece.quaternion.setFromUnitVectors(up, direction.multiplyScalar(1 / length));
  piece.scale.set(width, length / .2, width);
}

function poseChain(first, second, span, size) {
  axis.subVectors(end, start);
  const distance = Math.max(.0001, axis.length());
  axis.multiplyScalar(1 / distance);
  bend.addScaledVector(axis, -bend.dot(axis));
  if (bend.lengthSq() < .00001) {
    bend.set(0, Math.abs(axis.y)<.85 ? 1 : 0, Math.abs(axis.y)<.85 ? 0 : 1);
    bend.addScaledVector(axis, -bend.dot(axis));
  }
  const half = distance * .5;
  joint.copy(start).lerp(end, .5).addScaledVector(bend.normalize(),
    Math.sqrt(Math.max(0, span * span - half * half)));
  placeSegment(first, start, joint, size);
  placeSegment(second, joint, end, size);
}

export function poseLimbs(f) {
  const b = f.body, size = b.scale.y;
  // All targets are in the figure parent's space, including when the shop turntable turns.
  b.updateMatrix();
  for (let i = 0; i < 2; i++) {
    const l = f.limbs[i], side = i ? 1 : -1;
    start.set(side * .135, -.128, 0).applyMatrix4(b.matrix);
    end.set(0, .137 * l.foot.scale.y, 0).applyQuaternion(l.foot.quaternion).add(l.foot.position);
    bend.set(side * .15, .03, -1).applyQuaternion(b.quaternion);
    poseChain(l.thigh, l.shin, .191 * size, size);
    if (!i) {
      // Counterbalance the racket arm, opening the free hand slightly during a high reach.
      const reach = THREE.MathUtils.clamp(f.hand.position.y - b.position.y - .38, 0, .4);
      l.hand.position.set(-.412 - reach * .09, .202 + reach * .19, -.145).applyMatrix4(b.matrix);
    }

  }
}

// Costumes (user 12-04, upgraded realistic 3D 12-27): head and face items on the figure's head group (radius .3, facing -z).
export function dressHead(head, ids = []) {
  const prev = head.getObjectByName('costume');
  if (prev) {
    prev.removeFromParent();
    prev.traverse(o => { if (o.isMesh) { o.geometry?.dispose(); if (o.material) for (const m of [].concat(o.material)) m.dispose(); } });
  }
  const g = new THREE.Group(); g.name = 'costume'; head.add(g);
  for (const id of ids) addRealAccessory(g, id);
  return g;
}
// Real 3D shoes (user 12-28, game/render/shoe-real.js) on the club player's feet; the toy shoe meshes stay as the
// feet's pose handles but are hidden.
export function wearShoes(fig, shoeId, {shadow = true} = {}) {
  if (fig.shoeId === shoeId) return;
  if (fig.shoes) { for (const g of [fig.shoes.right, fig.shoes.left]) g.removeFromParent(); fig.shoes.dispose(); }
  const s = createRealShoePair(shoeId, {length: .36, width: .17, height: .145});
  fig.feet.forEach((foot, i) => {
    foot.traverse(c => { if (c.isMesh) c.visible = false; });
    const g = i ? s.right : s.left; g.traverse(o => { if (o.isMesh) o.castShadow = shadow; }); foot.add(g);
  });
  fig.shoes = s; fig.shoeId = shoeId;
}
// Equipment colours and optional pro-tour jersey pattern on a figure (uniform and shoes).
export function paintFigure(root, {jersey, trim, shorts, shoe, shoeAccent, pattern = null} = {}) {
  const colors = {jersey, trim, shorts, shoe, shoeAccent};
  const tex = pattern ? getJerseyTextures(pattern) : null;
  root.traverse(o => {
    const role = o.userData?.role;
    if (!o.isMesh || !role) return;
    if (role === 'trim') {
      o.visible = !tex;
      if (!tex && trim) o.material.color.set(trim);
      return;
    }
    if (role === 'jersey') {
      if (tex) {
        if (!o.geometry.attributes.uv) applyCylUV(o.geometry);
        o.material.color.set('#ffffff');
        o.material.map = tex.map;
        o.material.bumpMap = tex.bumpMap;
        o.material.bumpScale = .005;
        o.material.needsUpdate = true;
      } else {
        if (o.material.map || o.material.bumpMap) {
          o.material.map = null;
          o.material.bumpMap = null;
          o.material.needsUpdate = true;
        }
        if (jersey) o.material.color.set(jersey);
      }
      return;
    }
    const c = colors[role];
    if (c) o.material.color.set(c);
  });
}
