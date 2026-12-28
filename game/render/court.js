import * as T from 'three';
import {buildStands,arenaScoreboard} from './arena.js';
import {dressHead} from './figure.js';
// User 12-15: all four players are the long-reach body A (arm 2/3) and swing by the motion study's distance rules
// (docs/racket-head/long-reach-swing-45.html), racket path included.
import {createReachFigure,poseReachFigure,paintReach,wearReachShoes} from './reach-figure.js';
import {createReachMotion} from './reach-motion.js';
import {LR,racketLength} from './reach-swings.js';
import {MATCH_RACKET_SCALE,STRING_BED_HEIGHT} from './racket-model.js';
import {createRealRacketModel} from './racket-real.js';
import {createRealShuttle} from './shuttle-real.js';
import {racketById,shoeById,uniformById} from '../rules/gear.js';
import {integrate} from '../rules/physics.js';
import {createCrowd} from './crowd.js';
import {buildGymHall,GYM_MAT} from './gym-hall.js';
import {createPlayerEffects} from './player-effects.js';
import {createSmashVfx} from './smash-vfx.js';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const mat=(color,roughness=.78)=>new T.MeshStandardMaterial({color,roughness});
const world=p=>V(p.x,p.z,-p.y);
function box(parent,w,h,d,position,material){
 const m=new T.Mesh(new T.BoxGeometry(w,h,d),material);m.position.copy(position);m.receiveShadow=true;parent.add(m);return m;
}
function pole(parent,start,end,r,m){
 const dir=end.clone().sub(start),o=new T.Mesh(new T.CylinderGeometry(r,r,dir.length(),10),m);
 o.position.copy(start).lerp(end,.5);o.quaternion.setFromUnitVectors(V(0,1,0),dir.normalize());parent.add(o);return o;
}
function banner(parent,words,w,h,x,y,z,bg,fg){
 const c=document.createElement('canvas');c.width=1600;c.height=230;const g=c.getContext('2d');g.fillStyle=bg;g.fillRect(0,0,c.width,c.height);
 g.fillStyle=fg;g.font='italic 800 132px Arial';g.textAlign='center';g.textBaseline='middle';g.fillText(words,800,125,1520);
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
 const plane=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex}));plane.position.set(x,y,z);parent.add(plane);
}
export async function createCourt(canvas,settings){
 const gl=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});gl.setPixelRatio(Math.min(devicePixelRatio,1.5));gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFShadowMap;gl.shadowMap.autoUpdate=false;gl.shadowMap.needsUpdate=true;
 // Third-person view (user 2026-11-30): the same match, court, colours and rules as first person, seen
 // from a fixed camera behind and above the player (court-facing, like a sports-game singles view).
 // The player's view anchor faces the net and carries the racket; articulated figures stand in for
 // the athletes, the shuttle is 3x and the rackets bigger.
 // Mobile (user 2026-11-30): bigger racket and shuttle, slightly bigger figures. Third person is the only view
 // (12-03: the first-person game was removed; its code is kept in archive/first-person/).
 // Racket scale (user 12-06): one size for everyone - mine and every other player's - on PC and phone, the bigger one.
 const mobile=Boolean(settings.mobile),RS=MATCH_RACKET_SCALE;
 gl.toneMapping=T.ACESFilmicToneMapping;gl.toneMappingExposure=1.22;const scene=new T.Scene();scene.background=new T.Color('#111b26');scene.fog=new T.FogExp2('#101c2b',.012);
 const cam=new T.PerspectiveCamera(settings.fov,1,.035,90);cam.rotation.order='YXZ';scene.add(cam);
 const eye=new T.Object3D();eye.rotation.order='YXZ';scene.add(eye);
 scene.add(new T.HemisphereLight('#fff0cd','#759c95',1.8));const sun=new T.DirectionalLight('#fff3de',2.6);sun.position.set(-4,9,3);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-10,right:10,top:12,bottom:-12});sun.shadow.normalBias=.016;scene.add(sun);
 const fill=new T.DirectionalLight('#bfe6ff',1.3);fill.position.set(5,5,-5);scene.add(fill);
 // Arena (user 12-29): the B5 club tournament gym (gym-hall.js) - our court is one of 8, picked at random each match.
 // Only the arena building's matches (tournament entry, friend match, single play) use it; the academy (12-29 user:
 // 헌볼 레슨 mode=tutorial, AI 연습 mode=practice) keeps the previous stadium. ?arena=stadium / ?arena=gym force either.
 const arenaParam=[location.search,(()=>{try{return window.parent.location.search;}catch{return '';}})()].map(q=>new URLSearchParams(q).get('arena')).find(Boolean);
 const academy=['tutorial','practice'].includes(new URLSearchParams(location.search).get('mode'));
 const gymMode=arenaParam==='gym'||(arenaParam!=='stadium'&&!academy);
 const floor=mat(gymMode?GYM_MAT:'#117c52'),line=mat('#f4f3d6'),hall=mat('#921c2b'),blue=mat('#1a514e');
 const weave=document.createElement('canvas');weave.width=weave.height=128;
 const brush=weave.getContext('2d'),pix=brush.createImageData(128,128);let seed=73;
 for(let i=0;i<128*128;i++){seed=(1664525*seed+1013904223)>>>0;const v=215+(seed>>>28)+(i%4===0?7:0);pix.data.set([v,v,v,255],i*4);}
 brush.putImageData(pix,0,0);const grain=new T.CanvasTexture(weave);grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.repeat.set(12,25);grain.colorSpace=T.SRGBColorSpace;floor.map=grain;
 if(!gymMode)box(scene,48,.16,52,V(0,-.125,0),hall);
 const court=new T.Group();scene.add(court);
 box(court,7.5,.025,15.5,V(0,-.028,0),floor);box(court,6.1,.019,13.4,V(0,-.010,0),floor);
 for(const x of [-3.05,-2.59,2.59,3.05])box(court,.04,.004,13.4,V(x,.002,0),line);
 for(const z of [-6.7,-5.94,-1.98,1.98,5.94,6.7])box(court,6.1,.004,.04,V(0,.002,z),line);
 for(const z of [-4.34,4.34])box(court,.04,.004,4.72,V(0,.002,z),line);
 for(const x of [-3.05,3.05]){pole(court,V(x,0,0),V(x,1.55,0),.034,mat('#db9d52'));box(court,.26,.12,.33,V(x,.06,0),blue);}
 const c=document.createElement('canvas');c.width=c.height=32;const ctx=c.getContext('2d');ctx.strokeStyle='#344541';ctx.lineWidth=1.8;ctx.strokeRect(0,0,32,32);
 const netTex=new T.CanvasTexture(c);netTex.wrapS=netTex.wrapT=T.RepeatWrapping;netTex.repeat.set(280,34);
 const net=new T.Mesh(new T.PlaneGeometry(6.1,.76),new T.MeshBasicMaterial({map:netTex,transparent:true,side:T.DoubleSide,depthWrite:false,opacity:.43}));net.position.y=1.14;court.add(net);
 pole(court,V(-3.05,1.55,0),V(0,1.524,0),.014,line);pole(court,V(0,1.524,0),V(3.05,1.55,0),.014,line);
 // 12-30 (user): single play = 'solo' (board shows our match only, no neighbour tags); online = real courts
 const gymKind=new URLSearchParams(location.search).get('online')?'online':'solo';
 let gym=gymMode?buildGymHall(scene,{mobile,width:settings.width,length:settings.length,mode:gymKind}):null;
 // Arena court (user 12-29): single play keeps a random court (12-30: no neighbour tags, board = our match). Online matches get their
 // court from the server - a court no other live match is using (random when all 8 are taken) - and the neighbours
 // show the real occupancy ("경기중" / "준비중"). The court arrives after the match starts (online.js 'arena-courts'),
 // so the hall is rebuilt around it then; the entry fly-in waits on the overview until it is known.
 const onlineArena=!!(gym&&gymKind==='online');
 let arenaBusy=null,arenaLive=null;
 function arenaCourts({court,busy,live,start}={}){
  if(!gym)return;
  if(Number.isInteger(court)&&court>=0&&court<gym.courts&&court!==gym.home){
   gym.dispose();gym=buildGymHall(scene,{mobile,width:settings.width,length:settings.length,home:court,mode:gymKind});gym.dress(floor,line);
   if(intro&&!intro.done)gym.setIntro(true);
  }
  if(busy){arenaBusy=busy;arenaLive=live;gym.setCourts(busy,live);}else if(arenaBusy&&Number.isInteger(court))gym.setCourts(arenaBusy,arenaLive);
  if(intro&&!intro.court&&(Number.isInteger(court)||start)){
   if(Number.isInteger(court))intro.court=true;
   else setTimeout(()=>{if(intro)intro.court=true;},1500);   // an older server never sends the court: fly to the random one
  }
 }
 // messages that come in before the fly-in below is set up are merged and applied once it is
 let arenaPending=null;
 if(onlineArena){addEventListener('arena-courts',e=>{const d=e.detail||{};if(arenaPending){arenaPending={court:Number.isInteger(d.court)?d.court:arenaPending.court,busy:d.busy||arenaPending.busy,live:d.busy?d.live:arenaPending.live,start:d.start||arenaPending.start};}else arenaCourts(d);});arenaPending={};gym.setCourts([]);}
 gym?.dress(floor,line);   // 12-29 realism: our mat and lines get the same pebble grain and sheen as the neighbour courts
 const scoreboard=gym?null:(buildStands(scene),arenaScoreboard(scene,!!settings.singles));
 if(!gym)for(let i=-2;i<=2;i++){
  box(scene,3.35,.68,.12,V(i*3.48,.34,-9.8),mat('#293648'));
  banner(scene,i===0?'Shuttle Park':i%2?(settings.singles?'SINGLES    /    01':'DOUBLES    /    01'):'SHUTTLE PARK',3.26,.42,i*3.48,.35,-9.73,'#1c2d3d','#d2dddb');
 }
 const shadow=new T.Mesh(new T.CircleGeometry(.075,20),new T.MeshBasicMaterial({color:'#18382e',transparent:true,opacity:.55,depthWrite:false}));shadow.rotation.x=-Math.PI/2;scene.add(shadow);
 const ringGeometry=new T.RingGeometry(.338,.357,64);
 const playerRings=['#81efd2','#ffb36e'].map(color=>{
  const ring=new T.Mesh(ringGeometry,new T.MeshBasicMaterial({color,transparent:true,opacity:.86,depthWrite:false,toneMapped:false}));
  ring.rotation.x=-Math.PI/2;scene.add(ring);return ring;
 });
 // Body A (12-15, 12-24) and the BWF 16-feather shuttle (12-28) are built procedurally, so the court needs no GLB fetches.
 const shuttle=createRealShuttle();scene.add(shuttle);
 const liteShuttle=createRealShuttle({lite:true});
 const stringBedHeight=STRING_BED_HEIGHT;
 // 12-04, 12-14: the player's racket is drawn from the equipped racket, grip colour, string colour and custom stencil.
 const kit=settings.equipment??{},myRacket=racketById(kit.racket);
 const own=new T.Group();
 const ownModel=createRealRacketModel({bed:stringBedHeight,racket:myRacket,grip:kit.grip||null,stringColor:kit.stringColor||null,stencil:kit.stencil||null});
 ownModel.traverse(o=>{if(o.isMesh){o.castShadow=false;o.frustumCulled=false;}});
 own.add(ownModel);own.scale.setScalar(RS);scene.add(own);
 // Landing marker (third-person only): shown for the whole flight so the player can take position early.
 const landing=new T.Group(),landRing=new T.Mesh(new T.RingGeometry(.3,.4,56),new T.MeshBasicMaterial({color:'#ffe14d',transparent:true,opacity:.9,depthWrite:false,side:T.DoubleSide}));
 const landDisc=new T.Mesh(new T.CircleGeometry(.3,48),new T.MeshBasicMaterial({color:'#fff6b0',transparent:true,opacity:.22,depthWrite:false,side:T.DoubleSide}));
 landing.add(landDisc,landRing);landing.rotation.x=-Math.PI/2;landing.visible=false;scene.add(landing);
 const JERSEY=['#2f7de1','#27b3a6','#e0663a','#e0663a'];
 // Cheering crowd in the stands (12-01; settings.crowd turns it off). Fewer people on phones.
 const crowd=gym?{get count(){return gym.crowd.count;},set visible(v){gym.crowd.visible=v;},update(...a){gym.crowd.update(...a);}}:createCrowd(scene,{density:mobile?.38:.55});   // follows a rebuilt hall
 let nextCrowdUpdate=0;
 // Team colours on the same club player mesh.
 // 12-03 (user): the figures are smaller overall (88%; phones 97%) so they hide less of the court and the shuttle.
 const FIGURE=mobile?.97:.88;
 // Players 0 and 1 are the near side (facing -z in the world), 2 and 3 the far side.
 const figures=[0,1,2,3].map(i=>{const f=createReachFigure({jersey:JERSEY[i]});f.root.scale.setScalar(FIGURE);scene.add(f.root);
  f.motion=createReachMotion({scale:FIGURE,netHeading:i<2?0:Math.PI});return f;});
 // Static arena shadows are baked once. A soft footprint follows each moving athlete.
 const stamp=document.createElement('canvas');stamp.width=stamp.height=64;
 const ink=stamp.getContext('2d'),soft=ink.createRadialGradient(32,32,0,32,32,32);
 soft.addColorStop(0,'rgba(8,25,18,.48)');soft.addColorStop(.55,'rgba(8,25,18,.25)');soft.addColorStop(1,'rgba(8,25,18,0)');
 ink.fillStyle=soft;ink.fillRect(0,0,64,64);
 const shadeTex=new T.CanvasTexture(stamp),shadePlane=new T.PlaneGeometry(1.03,.68);
 for(const f of figures){
  f.groundShade=new T.Mesh(shadePlane,new T.MeshBasicMaterial({map:shadeTex,transparent:true,depthWrite:false}));
  f.groundShade.rotation.x=-Math.PI/2;scene.add(f.groundShade);
 }
 // My uniform, shoes and costume (12-04, shop).
 {const u=uniformById(kit.uniform),sh=shoeById(kit.shoes);paintReach(figures[0],{jersey:u.jersey,trim:u.trim,shorts:u.shorts,shoe:sh.color,shoeAccent:sh.accent,pattern:u.pattern});
  // Real 3D shoes (12-28): mine from the shop, everyone else the basic court shoe until online gear says otherwise.
  figures.forEach((f,i)=>wearReachShoes(f,i?'basic':sh.id));
  // Costumes are made for the club player's 0.3 head; body A's head is smaller.
  dressHead(figures[0].head,[kit.head,kit.face].filter(Boolean)).scale.setScalar(LR.head/.3);}
 // A figure standing between the camera and the shuttle turns see-through so the shuttle never disappears behind it.
 // E-2 (12-12): reuse scratch Vector3s and cached f.meshes instead of allocating ~10 Vector3s + traversing every frame.
 const shuttleW=V(),shuttleNdc=V(),figNdc=V(),figTop=V(),figFoot=V(),figMid=V(),figEdge=V();
 function seeShuttle(b){
  let shuttleDist=0;
  if(b){shuttleW.set(b.x,b.z,-b.y);shuttleNdc.copy(shuttleW).project(cam);shuttleDist=cam.position.distanceTo(shuttleW);}
  for(const f of figures){
   let want=1;
   if(b&&f.root.visible&&shuttleNdc.z<1){
    f.body.getWorldPosition(figNdc);const dist=cam.position.distanceTo(figNdc);
    if(dist<shuttleDist-.8){
     f.head.getWorldPosition(figTop);figTop.y+=.3;figTop.project(cam);
     figFoot.set(figNdc.x,0,figNdc.z).project(cam);
     figMid.copy(figNdc).project(cam);
     figEdge.set(figNdc.x+.32,figNdc.y,figNdc.z).project(cam);
     const halfW=Math.abs(figEdge.x-figMid.x);
     if(Math.abs(shuttleNdc.x-figMid.x)<halfW+.02&&shuttleNdc.y<figTop.y+.02&&shuttleNdc.y>figFoot.y-.02)want=.3;
    }
   }
   const next=f.fade+(want-f.fade)*.25;
   if(Math.abs(next-f.fade)<.002&&(f.fade===1||f.fade===want))continue;
   f.fade=Math.abs(next-want)<.01?want:next;
   for(const m of f.fadeMats){const base=m.userData.alpha??1;m.transparent=f.fade<1||base<1;m.opacity=base*f.fade;m.depthWrite=f.fade>=1;}
  }
 }
 // Partner and opponents (local ids 1..3) also carry real rackets in every mode; online overrides them via setPlayerRacket().
 const actors=[];
 const defaultAiRacket=racketById('starter');
 for(let i=1;i<=3;i++){
  const bigRacket=new T.Group();
  const baseModel=createRealRacketModel({bed:stringBedHeight,racket:defaultAiRacket});
  baseModel.traverse(o=>{if(o.isMesh){o.castShadow=false;o.frustumCulled=false;}});
  bigRacket.add(baseModel);bigRacket.scale.setScalar(RS);scene.add(bigRacket);
  actors.push({bigRacket,baseModel,customRacket:null});
 }
 // 12-03 (user): no hit or swing effects any more - only a faint streak behind the flying shuttle.
 const samples=[],trailGeometry=new T.BufferGeometry();
 const trailPositions=new T.Float32BufferAttribute(new Float32Array(12*3),3);
 trailGeometry.setAttribute('position',trailPositions);
 // 12-24: the streak fades out towards its tail (vertex alpha) instead of ending in a hard cut.
 const trailColors=new T.Float32BufferAttribute(new Float32Array(12*4),4),TRAIL_RGB=new T.Color('#e3f5e1');
 trailGeometry.setAttribute('color',trailColors);
 const trail=new T.Line(trailGeometry,new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.36,depthWrite:false}));
 trail.frustumCulled=false;scene.add(trail);
 let trailShot=null;
 function updateTrail(s){
  trail.visible=s.phase==='rally'&&Boolean(s.ball);
  if(!trail.visible||trailShot!==s.lastShot){samples.length=0;trailShot=s.lastShot;}
  if(!trail.visible)return;
  while(samples.length && samples[0].time<s.time-.16)samples.shift();
  if(!samples.length||s.time-samples.at(-1).time>=1/55)samples.push({time:s.time,x:s.ball.x,y:s.ball.z,z:-s.ball.y});
  samples.forEach((p,i)=>trailPositions.setXYZ(i,p.x,p.y,p.z));
  trailPositions.setXYZ(samples.length,s.ball.x,s.ball.z,-s.ball.y);
  for(let i=0;i<=samples.length;i++){const a=samples.length?i/samples.length:1;trailColors.setXYZW(i,TRAIL_RGB.r,TRAIL_RGB.g,TRAIL_RGB.b,a*a*(3-2*a));}
  trailGeometry.setDrawRange(0,samples.length+1);trailPositions.needsUpdate=true;trailColors.needsUpdate=true;
 }
 const playerFx=createPlayerEffects(canvas,cam);
 const effectRackets=[own,...actors.map(a=>a.bigRacket)];
 const smashVfx=createSmashVfx({scene,cam,canvas,mobile});
 const vfxHeadTmp=V(),vfxQuatTmp=new T.Quaternion(),vfxCamBase=V();
 const BASE_EXPOSURE=1.22;
 let zoom=0,twist=0;
 const toyAnchor=V(),toyYaw=new T.Quaternion(),toyUp=V(0,1,0);
 let yaw=0,lookPitch=0,previousTime=0;const point=V();
 let targetYaw=0,targetPitch=0,turnToShuttle=false,previousPhase=null;
 const serviceOffset=V();
 const wrap=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));
 let lastInReach=null,lastCourtW=0,lastCourtL=0;
 const COLOR_REACH=new T.Color('#d7f65a'),COLOR_IDLE=new T.Color('#81efd2'),shuttleVelTmp=V(),serviceTmp=V(),aimTmp=V(),serveHandTmp=V(),serveFwdTmp=V(),serveQuatTmp=new T.Quaternion();
 // E-2 (12-12): removed duplicate adaptResolution() which fought with adaptQuality() below and ignored ?quality=.
 // 12-24: the shuttle turns to its flight like a real one - it flips over just after the hit (skirt first to cork
 // first) and swings round as it turns over at the end of a flight, faster the faster it flies, instead of snapping
 // to the new direction in a single frame.
 const shuttleAim=new T.Quaternion();let shuttleAimed=false;
 function aimShuttle(b,dt){
  shuttleVelTmp.set(-b.vx,-b.vz,b.vy);if(shuttleVelTmp.lengthSq()<=.01)return;
  shuttleAim.setFromUnitVectors(UP,shuttleVelTmp.normalize());
  if(!shuttleAimed){shuttle.quaternion.copy(shuttleAim);shuttleAimed=true;return;}
  shuttle.quaternion.slerp(shuttleAim,1-Math.exp(-T.MathUtils.clamp(4+1.1*Math.hypot(b.vx,b.vy,b.vz),6,40)*dt));
 }
 function render(s,_held,_handOffset,_winding=false){
  const renderStart=performance.now();
  const p=s.players[0],b=s.ball,dt=Math.min(.08,Math.max(0,s.time-previousTime));previousTime=s.time;
  const contactPlan=s.plan?.human;
  for(const [i,ring] of playerRings.entries()){
   const player=s.players[i];
   ring.visible=s.phase!=='ready'&&s.phase!=='over'&&(!i||!s.settings.singles);
   ring.position.set(player.x,.016,-player.y);
  }
  const inReach=Boolean(contactPlan&&s.last>=2&&Math.hypot(p.x-contactPlan.x,p.y-contactPlan.y)<=.55);
  if(inReach!==lastInReach){lastInReach=inReach;playerRings[0].material.color.copy(inReach?COLOR_REACH:COLOR_IDLE);}
  if(gym)gym.update(s,dt);else scoreboard(s.score);
  if(settings.width!==lastCourtW||settings.length!==lastCourtL){lastCourtW=settings.width;lastCourtL=settings.length;court.scale.set(settings.width/6.10,1,settings.length/13.40);}
  const walking=Math.min(1,Math.hypot(p.vx,p.vy)/4.65)*(p.jump>0?0:1);
  const eyeY=settings.eye+p.jump+.014*walking*Math.sin(s.time*15);
  if(previousPhase==='point'&&s.phase==='serve')serviceOffset.copy(eye.position).sub(serviceTmp.set(p.x,eyeY,-p.y));
  previousPhase=s.phase;
  serviceOffset.multiplyScalar(Math.exp(-6*dt));
  eye.position.set(p.x,eyeY,-p.y).add(serviceOffset);
  const restPitch=Math.atan2(1.524-settings.eye,Math.max(1.1,eye.position.z))+T.MathUtils.degToRad(settings.pitch);
  // Consume look input over frames. A delayed mouse event or a shuttle behind the
  // player can request a big turn, but cannot rotate the rendered view in a single frame.
  const viewDt=Math.min(.032,dt/settings.pace);
  const blend=1-Math.exp(-(turnToShuttle?10:55)*viewDt);
  const limit=(turnToShuttle?5:11)*viewDt;
  yaw=wrap(yaw+T.MathUtils.clamp(wrap(targetYaw-yaw)*blend,-limit,limit));
  lookPitch+=T.MathUtils.clamp((targetPitch-lookPitch)*blend,-limit,limit);
  eye.rotation.set(T.MathUtils.clamp(restPitch+lookPitch,-1.48,1.52),yaw,0,'YXZ');
  own.visible=s.phase!=='over';
  eye.updateMatrixWorld();
  chase(p,b,dt,s);introCam(dt);
  for(const [i,actor] of actors.entries()){
   // Singles: players 1 and 3 sit out and are not drawn.
   const q=s.players[i+1],out=Boolean(s.settings.singles)&&q.id%2===1;
   figures[i+1].root.visible=!out;if(actor.bigRacket)actor.bigRacket.visible=!out;
   if(out)continue;
   {const f=figures[i+1],o=f.motion.update({now:s.time,dt,me:q,s,human:Boolean(s.humanSeats?s.humanSeats[q.id]:s.plan?.humans?.[q.id]),length:s.settings.length});
    placeReach(f,o,b);f.lastO=o;
    if(actor.bigRacket){racketWorld(f,o,actor.bigRacket.position,actor.bigRacket.quaternion);keepOffFloor(actor.bigRacket,aiRing);}
    // A partner behind us can come right up to the camera: hide it there instead of filling the screen.
    const close=cam.position.distanceTo(f.pelvis.getWorldPosition(reachTmp))<2.6;f.root.visible=!close;if(actor.bigRacket)actor.bigRacket.visible=!close;}
  }
  shuttle.visible=shadow.visible=!!b;
  if(!b)shuttleAimed=false;
  updateTrail(s);
  if(b){shuttle.position.set(b.x,b.z,-b.y);const distance=shuttle.position.distanceTo(cam.position);
   const metresPerPixel=2*distance*Math.tan(T.MathUtils.degToRad(cam.fov/2))/Math.max(1,canvas.clientHeight);
   const visibilityScale=T.MathUtils.clamp(12*metresPerPixel/.065,1,4);
   shuttle.scale.setScalar(settings.bird*(mobile?4:3)*T.MathUtils.clamp(visibilityScale/2,1,1.6));aimShuttle(b,dt);
   shadow.position.set(b.x,.012,-b.y);shadow.scale.setScalar(2.2);}
  showLanding(s);groundShuttles(s,b);
  if(crowd){const on=settings.crowd!=='off';crowd.visible=on;const now=performance.now();if(on&&now>=nextCrowdUpdate){crowd.update(s.time,s.phase==='point'?1:0);nextCrowdUpdate=now+1000/(mobile?20:30);}}
  // Body A and the study's swing place my own figure and racket directly in world space.
  {const f=figures[0],o=f.motion.update({now:s.time,dt,me:p,s,human:true,yaw,length:s.settings.length});
   f.root.visible=s.phase!=='over';placeReach(f,o,b);f.lastO=o;
   f.body.localToWorld(toyAnchor.set(0,.48,0));toyYaw.setFromAxisAngle(toyUp,yaw);twist=o.pose.twist*Math.PI/180;
   racketWorld(f,o,own.position,own.quaternion);}
  own.updateMatrix();keepOffFloor(own,ownRing);
  // Backhand serve (user 12-28): while waiting in serve phase, visually pinch the shuttle in the server's left hand
  // right in front of the backhand string bed; the moment the serve launches, normal physics coordinates take over.
  if(s.phase==='serve'&&b&&figures[s.server]?.root.visible){
   const sf=figures[s.server],sh=sf.lastO?.heading??0;
   sf.hands[0].getWorldPosition(serveHandTmp);
   serveFwdTmp.set(-Math.sin(sh),0,-Math.cos(sh));
   shuttle.position.copy(serveHandTmp).addScaledVector(serveFwdTmp,.015*FIGURE);
   shuttle.position.y-=.095*FIGURE;
   serveQuatTmp.setFromEuler(new T.Euler(-.42,sh+.1,.06,'YXZ'));
   shuttle.quaternion.copy(serveQuatTmp);shuttleAimed=false;
   shadow.position.set(shuttle.position.x,.012,shuttle.position.z);
  }
  for(const f of figures){
    f.groundShade.visible=f.root.visible;
    if(!f.root.visible)continue;
    const left=f.feet[0].getWorldPosition(footA),right=f.feet[1].getWorldPosition(footB),height=Math.max(0,Math.min(left.y,right.y));
    f.groundShade.position.copy(left).lerp(right,.5);
    f.groundShade.position.y=.007;f.groundShade.position.x+=.072;
    f.groundShade.scale.setScalar(1+height*.4);f.groundShade.material.opacity=.74/(1+height*3);
   }
  seeShuttle(b);
  const vfxNow=performance.now()/1000;
  own.localToWorld(vfxHeadTmp.set(0,stringBedHeight,0));
  own.getWorldQuaternion(vfxQuatTmp);
  smashVfx.recordRacket(vfxHeadTmp,vfxQuatTmp,vfxNow);
  const fxCam=smashVfx.update({s,now:vfxNow,camPos:cam.position});
  vfxCamBase.copy(cam.position);const baseFov=cam.fov;
  if(fxCam.shakeX||fxCam.shakeY||fxCam.punchZ||fxCam.fovKick){
   cam.position.set(vfxCamBase.x+fxCam.shakeX,vfxCamBase.y+fxCam.shakeY,vfxCamBase.z+fxCam.punchZ);
   if(fxCam.fovKick){cam.fov=baseFov+fxCam.fovKick;cam.updateProjectionMatrix();}
   cam.updateMatrixWorld();
  }
  gl.toneMappingExposure=BASE_EXPOSURE+(fxCam.exposureDelta||0);
  if(gpuTimer)gpuTimer.begin();
  gl.render(scene,cam);adaptQuality(renderStart);
  if(gpuTimer)gpuTimer.end();
  playerFx.render(s,effectRackets,ownRing,aiRing,vfxNow);
  smashVfx.draw2D(vfxNow);
  if(fxCam.shakeX||fxCam.shakeY||fxCam.punchZ||fxCam.fovKick){
   cam.position.copy(vfxCamBase);
   if(cam.fov!==baseFov){cam.fov=baseFov;cam.updateProjectionMatrix();}
   cam.updateMatrixWorld();
  }
  if(fxCam.exposureDelta)gl.toneMappingExposure=BASE_EXPOSURE;
 }
 // Fixed lens and downward pitch. Widen the shot by moving back along its
 // optical axis: the court lines keep their orientation throughout the rally.
 const portraitCamera={height:8.25,back:7.6,fov:78,pitch:32};
 const landscapeCamera={height:4.63,back:5.8,fov:58,pitch:21};
 const desktopCamera={height:4.11,back:5.4,fov:54,pitch:20};
 let anchorX=0,anchorZ=0,camReady=false,holdUntil=-Infinity,lift=0;

 // Camera smoothing (12-04): every camera quantity moves on a critically damped spring (position and speed carried
 // over), so serve -> rally -> point changes glide instead of snapping. w is the spring rate (higher = quicker).
 const camVel={x:0,z:0,lift:0,zoom:0};
 function spring(key,cur,target,w,dt){
  const h=Math.min(dt,.05),v=camVel[key],a=w*w*(target-cur)-2*w*v;
  camVel[key]=v+a*h;return cur+camVel[key]*h;
 }
 // Entry fly-in (user 12-29, arena gym only): the lobby's entry film ends on the hall overview from the right balcony.
 // Until the lobby shows this frame ('park-start'), the camera holds that exact pose, so the cut is invisible; then it
 // flies to our (randomly assigned) court and settles on the normal game camera. Not on resume or outside the lobby.
 const intro=gym&&window.parent!==window&&new URLSearchParams(location.search).get('shell')==='1'&&new URLSearchParams(location.search).get('online')!=='resume'?{t0:null,done:false,court:!onlineArena}:null;
 if(intro){intro.hid=true;gym.setIntro(true);}   // board title card + hidden tags from the first frame (matches the film)
 if(arenaPending){const p=arenaPending;arenaPending=null;if(p.court!=null||p.busy||p.start)arenaCourts(p);}
 // 12-29: the camera holds the overview for INTRO_HOLD s first (the lobby dissolves its last film frame into this same
 // picture meanwhile), and time advances by frame time capped at 1/30 s, so a load stall can't make it jump ahead.
 const INTRO_MS=2800,INTRO_HOLD=.6,introQ=new T.Quaternion(),introP=new T.Vector3(),introM=new T.Matrix4();
 // online: the fly also waits for the court (until then the players wait for the match on the overview)
 if(intro)addEventListener('message',e=>{if(e.origin===location.origin&&e.data?.type==='park-start')intro.shown=true;});
 function introCam(dt=1/60){
  if(!intro||intro.done)return;
  if(!intro.hid){intro.hid=true;gym.setIntro(true);}
  if(intro.t0===null&&intro.shown&&intro.court)intro.t0=0;
  if(intro.t0!==null)intro.t0+=Math.min(dt,1/30);
  const k=intro.t0===null?0:Math.min(1,Math.max(0,intro.t0-INTRO_HOLD)*1000/INTRO_MS);
  if(k>=1){intro.done=true;gym.setIntro(false);return;}
  const o=gym.overview(mobile&&cam.aspect<.95,cam.aspect),e=k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2;
  introM.lookAt(o.pos,o.look,cam.up);introQ.setFromRotationMatrix(introM);
  introP.copy(o.pos).lerp(cam.position,e);introP.y+=Math.sin(Math.PI*e)*1.2;   // a slight arc over the courts
  cam.position.copy(introP);cam.quaternion.copy(introQ.slerp(cam.quaternion,e));
  cam.fov=o.fov+(cam.fov-o.fov)*e;cam.updateProjectionMatrix();cam.updateMatrixWorld();
 }
 function chase(p,b,dt,s){
  const m=mobile?(cam.aspect<.95?portraitCamera:landscapeCamera):desktopCamera;
  const mate=s.settings.singles?null:s.players[1];
  // Leave room in the centre to move independently of the camera. In front/back
  // formation the rear player's baseline remains visible when the lead player advances.
  const midX=mate?(p.x+mate.x)*.5:p.x;
  // Singles: one player covers the whole width, so the frame follows them sooner (dead zone 0.5 m, not 0.8 m).
  const x=Math.sign(midX)*Math.max(0,Math.abs(midX)-(mate?.8:.5))*(mate?.7:.78);
  const rearY=mate?Math.min(p.y,mate.y):p.y;
  const z=-rearY;
  if(camReady){anchorX=spring('x',anchorX,x,3.6,dt);anchorZ=spring('z',anchorZ,z,3.6,dt);}
  else{anchorX=x;anchorZ=z;camVel.x=camVel.z=0;}

  const pitch=T.MathUtils.degToRad(m.pitch),sin=Math.sin(pitch),cos=Math.cos(pitch);
  const vertical=Math.tan(T.MathUtils.degToRad(m.fov)*.5),horizontal=vertical*cam.aspect;
  const baseZ=anchorZ+m.back;
  const shot=s.lastShot;
  if(s.phase!=='rally')holdUntil=-Infinity;
  else if(shot){
   const defence=shot.id<2?['clear','lift','long'].includes(shot.type):['smash','drive','push'].includes(shot.type);
   if(defence)holdUntil=s.time+.32;
  }
  const holding=s.time<holdUntil;
  // Raise the rig with the same pitch before dollying out. A high clear can
  // then fit without making both defenders tiny for the whole next exchange.
  let rise=0;
  if(b){
   const t=T.MathUtils.clamp(b.vz/9.81,0,.25);
   const dy=b.z+b.vz*t-4.905*t*t-m.height,dz=-b.y-b.vy*t-baseZ;
   const top=vertical*.84;
   rise=T.MathUtils.clamp((dy*cos-dz*sin+top*(dy*sin+dz*cos))/(cos+top*sin),0,2.4);
  }
  if(holding)rise=Math.max(lift,rise);
  if(camReady)lift=Math.max(0,spring('lift',lift,rise,rise>lift?5:2.2,dt));else{lift=rise;camVel.lift=0;}
  const rigHeight=m.height+lift;
  // For a fixed orientation, retreating by d adds exactly d to a point's
  // camera depth without changing its camera-space x or y.
  function retreat(x,height,y,margin){
   const dy=height-rigHeight,dz=-y-baseZ;
   const depth=-dy*sin-dz*cos,up=dy*cos-dz*sin;
   return Math.max(0,Math.abs(x-anchorX)/(horizontal*margin)-depth,Math.abs(up)/(vertical*margin)-depth);
  }
  function fitPlayer(q){
   const feet=q.jump||0,head=feet+1.95;
   return Math.max(retreat(q.x-.4,feet,q.y,.88),retreat(q.x+.4,feet,q.y,.88),
    retreat(q.x-.4,head,q.y,.88),retreat(q.x+.4,head,q.y,.88));
  }
  let needed=Math.max(fitPlayer(p),mate?fitPlayer(mate):0);
  let wanted=needed;
  if(b){
   needed=Math.max(needed,retreat(b.x,b.z,b.y,.96));
   wanted=Math.max(needed,retreat(b.x,b.z,b.y,.84));
   if(b.vz>0){
    const t=Math.min(.25,b.vz/9.81);
    wanted=Math.max(wanted,retreat(b.x+b.vx*t,b.z+b.vz*t-4.905*t*t,b.y+b.vy*t,.84));
   }
  }
  // While defending, keep the distance already gained on the lift. A wider
  // frame is still allowed when a player or the shuttle approaches the edge.
  if(holding)wanted=Math.max(zoom,wanted);
  // Pull back quickly when something is about to leave the frame (needed), smoothly otherwise - no hard jump.
  if(camReady){const target=Math.max(wanted,needed),w=zoom<needed?9:target>zoom?5.5:2;zoom=Math.max(0,spring('zoom',zoom,target,w,dt));}
  else{zoom=Math.max(wanted,needed);camVel.zoom=0;}
  camReady=true;
  cam.position.set(anchorX,rigHeight+sin*zoom,baseZ+cos*zoom);
  cam.rotation.set(-pitch,0,0,'YXZ');
  if(cam.fov!==m.fov){cam.fov=m.fov;cam.updateProjectionMatrix();}
  cam.updateMatrixWorld();
 }
 // Shuttles on the floor (12-04, user): a shuttle that comes down keeps sliding a little, further the faster it
 // came in, then lies there until the next serve (in a lesson: the coach's next feed). 12-07 (user): lessons no longer
 // keep every shuttle on the floor. Drawn instanced from the lightweight copy of the BWF goose shuttle.
 const grounded=[],SLIDE_DECEL=7,MAX_GROUND=8;const lastAirBuf={x:0,y:0,z:0,vx:0,vy:0};let hasLastAir=false,groundClock=performance.now(),groundDirty=false;
 // 12-24 user: a shuttle caught by the net falls from the tape to the floor on the hitter's side (it used to vanish at
 // the net and appear lying at its foot). Drawn only - the point is already decided.
 let netFall=null;
 const groundParts=[];liteShuttle.updateMatrixWorld(true);
 liteShuttle.traverse(o=>{if(!o.isMesh)return;const im=new T.InstancedMesh(o.geometry,o.material,MAX_GROUND);im.count=0;im.castShadow=false;im.frustumCulled=false;
  im.instanceMatrix.setUsage(T.DynamicDrawUsage);im.userData.local=o.matrixWorld.clone();scene.add(im);groundParts.push(im);});
 const groundM=new T.Matrix4(),groundP=new T.Matrix4();
 function drawGrounded(){
  groundDirty=false;
  grounded.forEach((g,k)=>{groundM.compose(g.pos,g.quat,shuttle.scale);for(const im of groundParts){groundP.multiplyMatrices(groundM,im.userData.local);im.setMatrixAt(k,groundP);}});
  for(const im of groundParts){im.count=grounded.length;im.instanceMatrix.needsUpdate=true;}
 }
 function groundShuttles(s,b){
  const now=performance.now(),dt=Math.min(.1,(now-groundClock)/1000);groundClock=now;
  if(b){lastAirBuf.x=b.x;lastAirBuf.y=b.y;lastAirBuf.z=b.z;lastAirBuf.vx=b.vx;lastAirBuf.vy=b.vy;hasLastAir=true;}
  else if(hasLastAir){
   const a=lastAirBuf;hasLastAir=false;
   const vh=Math.hypot(a.vx,a.vy),dir=vh>1e-3?{x:a.vx/vh,y:a.vy/vh}:{x:0,y:1};
   // Down on the floor: slide in its travel direction; caught by the net: falls down the net (netFall), then lies at its foot.
   const floor=a.z<.6,quat=new T.Quaternion().setFromUnitVectors(UP,shuttleVelTmp.set(-dir.x,.12,dir.y).normalize());
   if(floor){grounded.push({pos:V(a.x,.03,-a.y),quat,v:Math.min(5,vh*.32),dir});while(grounded.length>MAX_GROUND)grounded.shift();groundDirty=true;}
   else{const back=-Math.sign(a.vy||1);netFall={x:a.x,y:back*.06,z:Math.min(a.z,1.52),vx:a.vx*.04,vy:back*.5,vz:0,drag:.22,quat,dir};}
  }
  if(netFall){
   const n=netFall;if(b){netFall=null;}
   else{integrate(n,dt);if(n.z<=.03){grounded.push({pos:V(n.x,.03,-(n.y)),quat:n.quat,v:0,dir:n.dir});while(grounded.length>MAX_GROUND)grounded.shift();groundDirty=true;netFall=null;}
    else{shuttle.visible=shadow.visible=true;shuttle.position.set(n.x,n.z,-n.y);aimShuttle(n,dt);shadow.position.set(n.x,.012,-n.y);}}
  }
  if((s.phase==='serve'||s.phase==='feed')&&grounded.length)clearGrounded();
  for(const g of grounded){
   if(g.v<=0)continue;const step=Math.min(g.v*dt,g.v*g.v/(2*SLIDE_DECEL));
   g.pos.x+=g.dir.x*step;g.pos.z-=g.dir.y*step;g.v=Math.max(0,g.v-SLIDE_DECEL*dt);groundDirty=true;
  }
  if(groundDirty)drawGrounded();
 }
 function clearGrounded(){grounded.length=0;drawGrounded();}
 function showLanding(s){
  const b=s.ball,L=s.landing,on=s.phase==='rally'&&b&&L;landing.visible=Boolean(on);
  if(!on)return;
  // Pulse quickens in the last 0.9 m of the fall.
  landing.position.set(L.x,.014,-L.y);landRing.material.opacity=.62+.3*Math.sin(s.time*(b.z<.9?16:6))**2;
 }
 // Rackets never touch the floor (user 12-07, motion lab): when the lowest point of the head would come within
 // FLOOR_CLEAR of the floor, the racket tips up about its grip. Head outline in the racket's own units.
 const UP=V(0,1,0);
 const FLOOR_CLEAR=.05,headRing=L=>Array.from({length:16},(_,i)=>V(.205*L*Math.sin(i*Math.PI/8),L+.26*L*Math.cos(i*Math.PI/8),0));
 const ownRing=headRing(stringBedHeight),aiRing=ownRing;
 ownRing.reach=1.27*stringBedHeight;   // farthest head point from the grip, racket units
 const lowP=V(),gripW=V(),toLow=V(),tipAxis=V(),tipQ=new T.Quaternion(),worldQ=new T.Quaternion(),parentQ=new T.Quaternion();
 // Body A: the controller's output places the figure (root on the court, turned to its heading) and the racket - the
 // string-bed centre on the pose's racket head, the grip back along the shaft.
 const reachTmp=V(),footA=V(),footB=V(),rkH=V(),rkA=V(),rkN=V(),rkX=V(),rkQ=new T.Quaternion(),rkBasis=new T.Matrix4(),lookW=V();
 function placeReach(f,o,ball){
  f.root.position.set(o.x,o.z,-o.y);f.root.rotation.set(0,o.heading,0);f.root.updateMatrixWorld(true);
  poseReachFigure(f,o.pose,ball?lookW.set(ball.x,ball.z,-ball.y):lookW.set(0,1.5,0));
 }
 // The racket in the hand as deployed (user 12-15): every racket model is built from its grip (origin) along +y, the
 // string bed RS x stringBedHeight away - the same racket the study swings with (reach-swings.js RACKET_M).
 function racketWorld(f,o,outPos,outQ){
  // standing hairpin (user 12-15): the hand holds higher up the handle, so the racket's origin sits below it
  const P=o.pose;rkH.copy(P.hand).addScaledVector(P.axis,-(P.grip||0));f.root.localToWorld(rkH);
  rkQ.setFromAxisAngle(UP,o.heading);rkA.copy(P.axis).applyQuaternion(rkQ);rkN.copy(P.normal).applyQuaternion(rkQ);
  rkX.crossVectors(rkA,rkN);rkBasis.makeBasis(rkX,rkA,rkN);outQ.setFromRotationMatrix(rkBasis);
  outPos.copy(rkH);
 }
 function keepOffFloor(obj,ring){
  // Cheap test first: the whole head is out of reach of the floor in almost every frame. Only the racket's own world
  // matrix is refreshed here (not its mesh children); the renderer updates those once per frame anyway.
  obj.updateMatrix();obj.updateWorldMatrix(true,false);
  if(gripW.setFromMatrixPosition(obj.matrixWorld).y-ring.reach*obj.getWorldScale(toLow).x>=FLOOR_CLEAR)return;
  for(let n=0;n<3;n++){
   if(n){obj.updateMatrix();obj.updateWorldMatrix(false,false);}
   let min=Infinity;for(const point of ring){obj.localToWorld(toLow.copy(point));if(toLow.y<min){min=toLow.y;lowP.copy(toLow);}}
   if(min>=FLOOR_CLEAR)return;
   obj.getWorldPosition(gripW);toLow.subVectors(lowP,gripW);const r=toLow.length();
   tipAxis.crossVectors(toLow,UP);if(tipAxis.lengthSq()<1e-10)return;
   tipQ.setFromAxisAngle(tipAxis.normalize(),Math.asin(T.MathUtils.clamp((FLOOR_CLEAR-gripW.y)/r,-1,1))-Math.asin(T.MathUtils.clamp(toLow.y/r,-1,1)));
   obj.getWorldQuaternion(worldQ).premultiply(tipQ);obj.parent.getWorldQuaternion(parentQ);obj.quaternion.copy(parentQ.invert().multiply(worldQ));
  }
  obj.updateMatrix();obj.updateWorldMatrix(false,false);
 }
 new ResizeObserver(()=>{const w=canvas.clientWidth,h=canvas.clientHeight;if(w&&h){gl.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();}}).observe(canvas);
 // ?gputime=1 (diagnostics): GPU time of each frame's draw via EXT_disjoint_timer_query_webgl2, kept for glStats().
 const gpuTimer=(()=>{
  if(!new URLSearchParams(location.search).has('gputime'))return null;
  const g=gl.getContext(),ext=g.getExtension('EXT_disjoint_timer_query_webgl2');if(!ext)return null;
  const pending=[],done=[],slow=[];let q=null;
  return {begin(){q=g.createQuery();q.at=performance.now();g.beginQuery(ext.TIME_ELAPSED_EXT,q);},
   end(){g.endQuery(ext.TIME_ELAPSED_EXT);pending.push(q);
    while(pending.length&&g.getQueryParameter(pending[0],g.QUERY_RESULT_AVAILABLE)){const r=pending.shift();if(!g.getParameter(ext.GPU_DISJOINT_EXT)){const ms=+(g.getQueryParameter(r,g.QUERY_RESULT)/1e6).toFixed(2);done.push(ms);if(ms>6)slow.push({at:Math.round(r.at),ms});}g.deleteQuery(r);}
    if(done.length>240)done.splice(0,done.length-240);if(slow.length>200)slow.splice(0,slow.length-200);},
   get recent(){return done.slice(-12);},get slow(){return slow.slice();}};
 })();
 // 12-07 (slow-PC tests): automatic quality. Averaged over 2 s, frames slower than 21 ms (under ~48 fps) step the
 // drawing resolution down (1.5x -> 1.25x -> 1x -> 0.8x of CSS pixels); clearly fast frames (under 12.5 ms) for 8 s step
 // it back up. Pauses and tab switches (gaps over 100 ms) are ignored. ?quality=low|high pins it for testing.
 const QUALITY=[.8,1,1.25,1.5],pinned=new URLSearchParams(location.search).get('quality');
 const quality={level:pinned==='low'?0:QUALITY.length-1,last:0,sum:0,n:0,cpu:0,since:performance.now(),changed:0};
 function applyQuality(){gl.setPixelRatio(Math.min(devicePixelRatio,QUALITY[quality.level]));const w=canvas.clientWidth,h=canvas.clientHeight;if(w&&h)gl.setSize(w,h,false);quality.changed=performance.now();}
 if(pinned==='low')applyQuality();
 // Only when the frames are slow while this side's own work per frame is small - the graphics card is the bottleneck.
 // A slow CPU (measured: 4x throttled) is not helped by fewer pixels, so then the picture stays sharp.
 function adaptQuality(start){
  if(pinned)return;
  const now=performance.now(),d=now-quality.last;quality.last=now;
  if(d>0&&d<100){quality.sum+=d;quality.n++;quality.cpu+=now-start;}
  if(now-quality.since<2000)return;
  const avg=quality.n>20?quality.sum/quality.n:0,cpu=quality.n?quality.cpu/quality.n:0;quality.sum=quality.n=quality.cpu=0;quality.since=now;
  if(avg>21&&cpu<avg*.45&&quality.level>0){quality.level--;applyQuality();}
  else if(avg&&avg<12.5&&quality.level<QUALITY.length-1&&now-quality.changed>8000&&Math.min(devicePixelRatio,QUALITY[quality.level+1])>Math.min(devicePixelRatio,QUALITY[quality.level])){quality.level++;applyQuality();}
 }
 // 12-07 (live play tests: one or two 0.15-0.4 s stalls per game, mid-rally, mostly just after a smash). A Chrome
 // trace showed the GPU process blocked in a flush: Windows' Direct3D driver finishes compiling a shader the first time
 // something is actually drawn with it - typically a player turning see-through when the shuttle passes behind them
 // (figure fade switches its materials to transparent), or effects that are hidden until the first rally. So while
 // the court is still loading (behind the intro / the park's entry), everything is drawn once on the canvas itself -
 // every object shown, nothing culled - and once more with the players see-through; then everything goes back as it
 // was. (Drawn on the canvas, not an off-screen target: three.js builds different programs for a render target -
 // no tone mapping, linear output - so warming those did not help the real frames.)
 // QA-04: the static shadow map is not baked during the warm-up (everything, hidden things included, is shown then);
 // it is baked once on the last draw below, after everything went back as it was.
 gl.shadowMap.needsUpdate=false;
 try{
  const undo=[];for(const im of groundParts)im.count=1;
  scene.traverse(o=>{undo.push([o,o.visible,o.frustumCulled]);o.visible=true;o.frustumCulled=false;});
  const faded=[];for(const f of figures)for(const m of f.fadeMats)faded.push([m,m.transparent,m.depthWrite,m.opacity]);
  gl.setRenderTarget(null);
  if(gl.compileAsync)await Promise.race([gl.compileAsync(scene,cam),new Promise(r=>setTimeout(r,3000))]);
  gl.render(scene,cam);
  for(const [m] of faded){m.transparent=true;m.depthWrite=false;m.opacity=.6;m.needsUpdate=true;}
  if(gl.compileAsync)await Promise.race([gl.compileAsync(scene,cam),new Promise(r=>setTimeout(r,3000))]);
  gl.render(scene,cam);
  for(const [m,t,d,a] of faded){m.transparent=t;m.depthWrite=d;m.opacity=a;m.needsUpdate=true;}
  for(const [o,v,c] of undo){o.visible=v;o.frustumCulled=c;}
  for(const im of groundParts)im.count=grounded.length;
  gl.shadowMap.needsUpdate=true;
  gl.render(scene,cam);
 }catch(e){console.warn('shader warm-up skipped:',e.message);gl.shadowMap.needsUpdate=true;}
 return {
  glStats:()=>({gpu:gpuTimer?.recent,gpuSlow:gpuTimer?.slow,programs:gl.info.programs?.length??0,textures:gl.info.memory.textures,geometries:gl.info.memory.geometries,calls:gl.info.render.calls,triangles:gl.info.render.triangles}),
  render,actorCount:actors.length,get arena(){return gym?{home:gym.home,court:gym.number}:'stadium';},quality:()=>QUALITY[quality.level],
  // A dash just started (match.js): body A dash leap is driven by me.dash in reach-motion.js; keep dashEffect for VFX.
  dashEffect:playerFx.dash,
  dash(){},
  get handDistance(){return figures[0].hand.position.distanceTo(toyAnchor);},
  get yaw(){return mobile?0:yaw;},
  // Racket string-bed centre in court coordinates (x across, y along, z up) for the shot labels in match.js.
  // Debug (motion lab, 12-15): each figure's racket head (court metres) and its stroke.
  reachState(){return figures.map(f=>{const o=f.lastO;if(!o)return null;const h=V().copy(o.pose.hand).addScaledVector(o.pose.axis,racketLength(FIGURE)-(o.pose.grip||0)-(o.pose.hit||0));f.root.localToWorld(h);return {x:h.x,y:-h.z,z:h.y,t:o.t,w:o.w,label:o.label,decided:!!f.motion.stroke?.decided,contactAt:f.motion.stroke?.contactAt??null};});},
  ownHead(){const w=own.localToWorld(V(0,stringBedHeight,0));return {x:w.x,y:-w.z,z:w.y};},
  // String-face normal of the player's racket in match coordinates (checks only; the model's strings lie in local XY).
  ownNormal(){const n=V(0,0,1).applyQuaternion(own.getWorldQuaternion(new T.Quaternion()));return {x:n.x,y:-n.z,z:n.y};},
  // Screen-space read-out for the swing comparison (checks only): toy head centre and radius, racket head and grip, px.
  // Where a hypothetical toy racket pose (third-person racket space) would appear on screen, in head radii from the
  // toy's head centre (+x right, +y up) and the shaft's screen angle (deg, 0-180). Used to fit the swing keyframes.
  toyCamera(){
   const W=canvas.clientWidth,H=canvas.clientHeight,m=cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse);
   return {W,H,m:[...m.elements],anchor:toyAnchor.toArray(),yaw:toyYaw.toArray(),len:stringBedHeight*RS,view:this.swingView()};
  },
  toyProject(pose){
   const W=canvas.clientWidth,H=canvas.clientHeight,toPx=v=>{const q=v.clone().project(cam);return {x:(q.x+1)*W/2,y:(1-q.y)*H/2};};
   const ch=Math.cos(pose.heading),sh=Math.sin(pose.heading),ce=Math.cos(pose.elevation),se=Math.sin(pose.elevation);
   const hand=V(pose.x,pose.y,pose.z).applyQuaternion(toyYaw).add(toyAnchor);
   const tip=hand.clone().add(V(ce*sh,se,-ce*ch).applyQuaternion(toyYaw).multiplyScalar(stringBedHeight*RS));
   const f=figures[0],c=f.head.getWorldPosition(V()),right=V(1,0,0).applyQuaternion(cam.quaternion);
   const head=toPx(c),edge=toPx(c.clone().addScaledVector(right,.3*f.head.getWorldScale(V()).x)),r=Math.hypot(edge.x-head.x,edge.y-head.y);
   const a=toPx(hand),b=toPx(tip);
   return {rx:(b.x-head.x)/r,ry:-(b.y-head.y)/r,ang:((Math.atan2(-(b.y-a.y),b.x-a.x)*180/Math.PI)%180+180)%180};
  },
  swingView(){
   const W=canvas.clientWidth,H=canvas.clientHeight,toPx=v=>{const q=v.clone().project(cam);return {x:(q.x+1)*W/2,y:(1-q.y)*H/2};};
   const f=figures[0],c=f.head.getWorldPosition(V()),r=.3*f.head.getWorldScale(V()).x;
   const right=V(1,0,0).applyQuaternion(cam.quaternion),head=toPx(c),edge=toPx(c.clone().addScaledVector(right,r));
   return {head,radius:Math.hypot(edge.x-head.x,edge.y-head.y),racket:toPx(own.localToWorld(V(0,stringBedHeight,0))),grip:toPx(own.localToWorld(V(0,0,0)))};
  },
  ownShaft(){const n=V(0,1,0).applyQuaternion(own.getWorldQuaternion(new T.Quaternion()));return {x:n.x,y:-n.z,z:n.y};},swingDir(){},get pitch(){return lookPitch;},get twist(){return twist;},get windW(){return figures[0].lastO?.w??0;},get turn(){return 0;},get turnGoal(){return 0;},get zoom(){return zoom;},get lookUp(){return 0;},
  look(dx,dy){
   if(!dx&&!dy)return;
   if(turnToShuttle){targetYaw=yaw;targetPitch=lookPitch;turnToShuttle=false;}
   const rate=Math.min(.0022*settings.sensitivity,.45/Math.hypot(dx,dy));
   targetYaw=wrap(targetYaw-dx*rate);targetPitch=T.MathUtils.clamp(targetPitch-dy*rate,-1.44,1.54);
  },
  clearShuttles(){clearGrounded();hasLastAir=false;netFall=null;},get groundedCount(){return grounded.length;},
  // Online opponent/partner visual racket (12-14): applies their racket frame, grip, string colour and custom stencil.
  setPlayerRacket(localId,visual){
   const a=actors[localId-1];if(!a?.bigRacket)return;
   if(a.customRacket){
    a.bigRacket.remove(a.customRacket);
    const mats=new Set();
    a.customRacket.traverse(n=>{n.geometry?.dispose();if(n.material)for(const m of [].concat(n.material))mats.add(m);});
    for(const m of mats){m.map?.dispose();m.dispose();}
    a.customRacket=null;
   }
   wearReachShoes(figures[localId],shoeById(visual?.shoes).id);
   a.baseModel.visible=!visual;
   if(!visual)return;
   const r=racketById(visual.racket);
   const m=createRealRacketModel({bed:stringBedHeight,racket:r,grip:visual.grip||null,stringColor:visual.stringColor||null,stencil:visual.stencil||null});
   m.traverse(o=>{if(o.isMesh){o.castShadow=false;o.frustumCulled=false;}});
   a.bigRacket.add(m);a.customRacket=m;
  },
  triggerSmashVfx(effectId,contact,vel,landing,seq){
   if(!contact)return;
   const c=world(contact),v=vel?V(vel.x,vel.z,-vel.y):null;
   smashVfx.trigger({effectId,contact:c,vel:v,landing,seq,now:performance.now()/1000});
  },
  smashVfxState(){return {active:smashVfx.active,effectId:smashVfx.effectId};},
  resetView(){playerFx.reset();camReady=false;zoom=0;lift=0;holdUntil=-Infinity;previousTime=0;for(const f of figures)f.motion.reset();smashVfx.reset();twist=0;targetYaw=targetPitch=yaw=lookPitch=0;turnToShuttle=false;serviceOffset.set(0,0,0);previousPhase=null;},
  faceShuttle(p){
   const v=world(p).sub(eye.position);turnToShuttle=true;
   targetYaw=Math.atan2(-v.x,-v.z);
   targetPitch=T.MathUtils.clamp(lookPitch+Math.atan2(v.y,Math.hypot(v.x,v.z))-eye.rotation.x,-1.44,1.54);
  },
  third:true,
  // project(): the rendered camera (HUD placement). aim(): the player's own line of sight, which sets
  // the centre-distance impact rule in both views (the same game rule as first person).
  project(p){
   point.set(p.x,p.z,-p.y).applyMatrix4(cam.matrixWorldInverse);
   const ax=point.x,ay=point.y,behind=point.z>=0;
   point.applyMatrix4(cam.projectionMatrix);
   return {x:point.x,y:point.y,visible:!behind&&point.z<=1,ax,ay,behind};
  },
  aim(p){const local=eye.worldToLocal(aimTmp.set(p.x,p.z,-p.y));return {ax:local.x,ay:local.y,behind:local.z>=0};}
 };
}
