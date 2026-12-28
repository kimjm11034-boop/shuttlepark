// 상점 왼쪽의 내 캐릭터 3D 미리보기: 실제 인게임 경기장 캐릭터(reach-figure.js)와 동일한 모델·비율·장비를 그대로 사용.
// 드래그로 돌리고, 손을 떼면 천천히 돈다.
import * as THREE from 'three';
import {dressHead} from '/game/render/figure.js';
import {createReachFigure, paintReach, poseReachFigure, wearReachShoes} from '/game/render/reach-figure.js';
import {LR, SHX, SHY, HIPX, Y0} from '/game/render/reach-swings.js';
import {MATCH_RACKET_SCALE} from '/game/render/racket-model.js';
import {createRealRacketModel} from '/game/render/racket-real.js';
import {racketById, shoeById, uniformById, smashEffectById} from '/game/rules/gear.js';

const SHOP_FIG_SCALE = .88; // court.js 데스크톱 FIGURE 스케일과 동일

export function createAvatar(canvas) {
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: true});
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, .1, 40);
  camera.position.set(0, .98, -4.65); camera.lookAt(0, .72, 0);

  // 상점 조명처럼 따뜻한 키 라이트 + 차가운 림 라이트
  scene.add(new THREE.HemisphereLight('#fff1d6', '#3a2412', 1.1));
  const key = new THREE.DirectionalLight('#ffe2b0', 2.2); key.position.set(-2.2, 3.4, -3); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.camera.near = 1; key.shadow.camera.far = 10; key.shadow.radius = 4; scene.add(key);
  const rim = new THREE.DirectionalLight('#9fe9ff', 1.4); rim.position.set(2.5, 2.2, 3); scene.add(rim);
  const fill = new THREE.PointLight('#ffb760', 6, 6); fill.position.set(1.6, .6, -1.6); scene.add(fill);

  // 받침대: 나무 원판 + 금빛 테 + 은은한 빛 고리
  const podium = new THREE.Group(); scene.add(podium);
  const wood = new THREE.Mesh(new THREE.CylinderGeometry(.78, .84, .14, 64), new THREE.MeshStandardMaterial({color: '#7a4a24', roughness: .45, metalness: .1}));
  wood.position.y = -.07; wood.receiveShadow = true; podium.add(wood);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(.74, .74, .012, 64), new THREE.MeshStandardMaterial({color: '#1f4d49', roughness: .6}));
  top.position.y = .006; top.receiveShadow = true; podium.add(top);
  const trim = new THREE.Mesh(new THREE.TorusGeometry(.79, .016, 10, 96), new THREE.MeshStandardMaterial({color: '#e8c47a', roughness: .25, metalness: .8, emissive: '#6b4a10', emissiveIntensity: .6}));
  trim.rotation.x = Math.PI / 2; trim.position.y = .0; podium.add(trim);
  const glow = new THREE.Mesh(new THREE.RingGeometry(.86, 1.18, 96), new THREE.MeshBasicMaterial({color: '#ffcf73', transparent: true, opacity: .18, side: THREE.DoubleSide, depthWrite: false}));
  glow.rotation.x = -Math.PI / 2; glow.position.y = -.135; podium.add(glow);

  // 인게임 경기장과 동일한 캐릭터(reach-figure.js) + 라켓 단독 전시 홀더
  const turn = new THREE.Group(); scene.add(turn);
  const fig = createReachFigure();
  fig.root.scale.setScalar(SHOP_FIG_SCALE);
  fig.root.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  turn.add(fig.root);

  // 인게임 기본 서 있는 포즈 객체(매 프레임 재사용)
  const pose = {
    pelvis: new THREE.Vector3(0, Y0, 0),
    q: new THREE.Quaternion(),
    E: new THREE.Quaternion(),
    shR: new THREE.Vector3(SHX, Y0 + SHY, 0),
    shL: new THREE.Vector3(-SHX, Y0 + SHY, 0),
    hand: new THREE.Vector3(.38, Y0 + .06, -.34),
    lh: new THREE.Vector3(-.36, Y0 - .02, -.24),
    feet: [new THREE.Vector3(-HIPX * 1.18, 0, .01), new THREE.Vector3(HIPX * 1.18, 0, -.01)],
    twist: 0,
    ow: 0,
  };
  const lookAhead = new THREE.Vector3(0, 1.45, -5);
  poseReachFigure(fig, pose, lookAhead);

  const soloGroup = new THREE.Group(); turn.add(soloGroup);
  let racket = null, equip = {}, lastStencilKey = '', viewMode = 'character', hasRendered = false;
  const camPosTarget = new THREE.Vector3(0, .98, -4.65);
  const camLookCur = new THREE.Vector3(0, .72, 0);
  const camLookTarget = new THREE.Vector3(0, .72, 0);
  const isRacketView = m => m === 'racket' || m === 'stencil';

  function mountRacket() {
    if (!racket) return;
    racket.parent?.remove(racket);
    if (!isRacketView(viewMode)) {
      fig.root.visible = true;
      // reach-figure.js의 손 메시는 scale(LR.hand, ...)을 가지므로 그 자식이 아닌 별도 홀더 또는 보정 스케일 대신
      // fig.root 기준 손 위치에 바로 맞춰서 인게임과 동일한 크기로 들려 준다.
      racket.scale.setScalar(MATCH_RACKET_SCALE / SHOP_FIG_SCALE);
      fig.root.add(racket);
    } else {
      fig.root.visible = false;
      racket.scale.setScalar(2.15);
      racket.position.set(0, .44, 0);
      // 카메라가 -Z 방향에 있으므로 Y를 π 회전해 스텐실 좌우가 캔버스와 1:1 정방향으로 보이게 맞춤
      racket.rotation.set(0, Math.PI, viewMode === 'stencil' ? 0 : -.1);
      soloGroup.add(racket);
    }
  }
  function setMode(nextMode = 'character') {
    const valid = ['character', 'head', 'upper', 'shoes', 'racket', 'stencil'];
    const m = valid.includes(nextMode) ? nextMode : 'character';
    const changed = viewMode !== m;
    viewMode = m;
    if (m === 'stencil') {
      camPosTarget.set(0, 1.40, -1.95);
      camLookTarget.set(0, 1.40, 0);
      if (changed) { yaw = 0; vel = 0; }
    } else if (m === 'racket') {
      camPosTarget.set(0, .96, -3.55);
      camLookTarget.set(0, .93, 0);
      if (changed) { yaw = 0; vel = .24; }
    } else if (m === 'head') {
      camPosTarget.set(0, 1.32, -2.30);
      camLookTarget.set(0, 1.28, 0);
      if (changed) { yaw = 0; vel = .18; }
    } else if (m === 'upper') {
      camPosTarget.set(0, .96, -2.75);
      camLookTarget.set(0, .88, 0);
      if (changed) { yaw = 0; vel = .20; }
    } else if (m === 'shoes') {
      camPosTarget.set(0, .30, -2.10);
      camLookTarget.set(0, .16, 0);
      if (changed) { yaw = .55; vel = .22; }
    } else {
      camPosTarget.set(0, .98, -4.65);
      camLookTarget.set(0, .72, 0);
      if (changed) { vel = .22; }
    }
    if (!hasRendered) {
      camera.position.copy(camPosTarget);
      camLookCur.copy(camLookTarget);
      camera.lookAt(camLookCur);
    }
    mountRacket();
  }
  function setRacket() {
    if (racket) {
      racket.parent?.remove(racket);
      const materials = new Set();
      racket.traverse(node => {
        node.geometry?.dispose();
        if (node.material) for (const material of [].concat(node.material)) materials.add(material);
      });
      for (const material of materials) { material.map?.dispose(); material.dispose(); }
    }
    const r = racketById(equip.racket);
    racket = createRealRacketModel({racket: r, grip: equip.grip || null, stringColor: equip.stringColor || null, stencil: equip.stencil || null});
    racket.traverse(o => { if (o.isMesh && !o.userData?.isStencil) o.castShadow = true; });
    mountRacket();
  }
  function update(next) {
    const sKey = JSON.stringify(next.stencil || null);
    const newRacket = !racket || equip.racket !== next.racket || equip.grip !== next.grip || equip.stringColor !== next.stringColor || lastStencilKey !== sKey;
    equip = {...next}; lastStencilKey = sKey;
    const u = uniformById(equip.uniform), s = shoeById(equip.shoes);
    paintReach(fig, {jersey: u.jersey, trim: u.trim, shorts: u.shorts, shoe: s.color, shoeAccent: s.accent, pattern: u.pattern});
    // 12-28 (afd2c89): 인게임과 동일한 실사 3D 배드민턴화(shoe-real.js) 착용
    wearReachShoes(fig, s.id);
    if (fig.shoes) for (const g of [fig.shoes.right, fig.shoes.left]) g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    // court.js와 동일: 악세사리는 0.3 반지름 기준이므로 reach-figure 머리 반지름(LR.head)에 맞춰 스케일
    const cos = dressHead(fig.head, [equip.head, equip.face].filter(Boolean));
    cos.scale.setScalar(LR.head / .3);
    cos.traverse(o => { if (o.isMesh) o.castShadow = true; });
    if (newRacket) setRacket();
  }

  // 회전: 드래그로 돌리고, 놓으면 천천히 앞을 보며 돈다
  let yaw = 0, vel = .22, drag = null;
  canvas.addEventListener('pointerdown', e => { drag = {x: e.clientX, yaw}; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (drag) { yaw = drag.yaw + (e.clientX - drag.x) * .012; vel = 0; } });
  const release = () => { drag = null; vel = viewMode === 'stencil' ? 0 : (viewMode === 'racket' ? .24 : .22); };
  canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    // 좁은 칸에서도 몸 전체가 들어오게 시야를 넓힌다
    camera.fov = w / h < .7 ? 38 : 28; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);

  // 상점 3D 스매시 연출 미리보기 버스트 (라켓 헤드 주변에서 짧은 링 + 스파크 + 스윙 반동)
  const fxGroup = new THREE.Group(); turn.add(fxGroup);
  const fxRing = new THREE.Mesh(
    new THREE.RingGeometry(.84, 1, 36),
    new THREE.MeshBasicMaterial({color: '#fbbf24', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false})
  );
  fxRing.visible = false; fxGroup.add(fxRing);
  const fxRing2 = new THREE.Mesh(
    new THREE.RingGeometry(.88, 1, 6),
    new THREE.MeshBasicMaterial({color: '#ffffff', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false})
  );
  fxRing2.visible = false; fxGroup.add(fxRing2);
  const fxSparks = Array.from({length: 10}, (_, i) => {
    const a = (i / 10) * Math.PI * 2;
    const m = new THREE.Mesh(
      new THREE.OctahedronGeometry(.045, 0),
      new THREE.MeshBasicMaterial({color: '#fbbf24', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false})
    );
    m.visible = false; fxGroup.add(m);
    return {m, dir: new THREE.Vector3(Math.cos(a), Math.sin(a) * .85, (i % 2 ? .35 : -.35)).normalize()};
  });
  let fxTime = -10, fxColor = '#fbbf24', fxAlt = '#ff4f87';
  const FX_ALT = {arcade:'#ff4f87', sonic:'#ffffff', comic:'#fef08a', paint:'#fde047', volt:'#fef08a', prism:'#f0abfc', laser:'#22d3ee', ink:'#111827', blaze:'#fde047', meteor:'#fde047'};
  function previewSmash(id) {
    const fx = smashEffectById(id);
    fxColor = fx.accent; fxAlt = FX_ALT[fx.id] || '#ffffff';
    fxTime = 0;
  }

  let last = performance.now(), running = true;
  function frame(now) {
    if (!running) return;
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!drag) yaw += vel * dt;
    turn.rotation.y = yaw;
    const camEase = 1 - Math.exp(-9 * dt);
    camera.position.lerp(camPosTarget, camEase);
    camLookCur.lerp(camLookTarget, camEase);
    camera.lookAt(camLookCur);
    const t = now / 1000;
    const swingBump = fxTime >= 0 && fxTime < .32 ? Math.sin(fxTime / .32 * Math.PI) : 0;
    if (!isRacketView(viewMode)) {
      const breath = Math.sin(t * 2.2) * .012;
      const py = Y0 + breath + swingBump * .07;
      pose.pelvis.y = py;
      pose.shR.set(SHX, py + SHY, 0);
      pose.shL.set(-SHX, py + SHY, 0);
      pose.hand.set(.38, py + .08 + Math.sin(t * 2.2 + .6) * .016 + swingBump * .24, -.34 - swingBump * .08);
      pose.lh.set(-.36, py - .02 + Math.sin(t * 2.2 + .9) * .012 + swingBump * .08, -.22);
      pose.ow = swingBump;
      poseReachFigure(fig, pose, lookAhead);
      if (racket) {
        racket.position.copy(pose.hand);
        racket.rotation.set(.18 + swingBump * .65, .28, -.32 - swingBump * .25);
      }
    } else if (racket) {
      racket.position.y = .44 + Math.sin(t * 2.0) * (viewMode === 'stencil' ? .008 : .022);
      racket.rotation.set(0, Math.PI, viewMode === 'stencil' ? 0 : -.1);
    }
    if (fxTime >= 0 && fxTime < .55) {
      fxTime += dt;
      const u = Math.min(1, fxTime / .55);
      const cx = .46, cy = 1.55, cz = -.22;
      fxRing.visible = true; fxRing.position.set(cx, cy, cz); fxRing.scale.setScalar(.12 + Math.pow(u, .5) * .68);
      fxRing.material.color.set(fxColor); fxRing.material.opacity = (1 - u) * .95;
      fxRing2.visible = true; fxRing2.position.set(cx, cy, cz - .04); fxRing2.rotation.z = fxTime * 4;
      fxRing2.scale.setScalar(.09 + Math.pow(u, .6) * .48);
      fxRing2.material.color.set(fxAlt); fxRing2.material.opacity = (1 - u) * .88;
      for (let i = 0; i < fxSparks.length; i++) {
        const s = fxSparks[i]; s.m.visible = true;
        s.m.position.set(cx + s.dir.x * u * .75, cy + s.dir.y * u * .75, cz + s.dir.z * u * .45);
        s.m.rotation.set(fxTime * 8, fxTime * 6, 0); s.m.scale.setScalar(1.1 - u * .7);
        s.m.material.color.set(i % 2 ? fxColor : fxAlt); s.m.material.opacity = 1 - u;
      }
    } else if (fxRing.visible) {
      fxRing.visible = fxRing2.visible = false;
      for (const s of fxSparks) s.m.visible = false;
    }
    glow.material.opacity = .14 + Math.sin(t * 1.6) * .05;
    hasRendered = true;
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  resize(); requestAnimationFrame(frame);
  return {update, setMode, previewSmash, resize, stop: () => { running = false; }, start: () => { if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } }};
}
