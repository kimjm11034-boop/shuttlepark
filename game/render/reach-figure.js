// Shuttle Park: long-reach body A (arm 2/3) figure, ported from docs/racket-head/long-reach-swing-45.html
// (same build as character-body-10.html). Each figure owns its materials so team colours and see-through fading
// stay per player. No racket here: the match places its own racket models from the pose.
import * as THREE from 'three';
import {LR,ANKLE,HIPX,ARM,TS,torsoW,V,D2R,smooth} from './reach-swings.js';
import {applyCylUV,getJerseyTextures} from './uniforms-real.js';
import {createRealShoePair} from './shoe-real.js';
const TAU=Math.PI*2,UP=new THREE.Vector3(0,1,0);

const std=(hex,rough,double)=>new THREE.MeshStandardMaterial({color:hex,roughness:rough,metalness:0,side:double?THREE.DoubleSide:THREE.FrontSide});
// One set per figure; the names are the roles paintReach() colours (shop uniform and shoes).
function materials(jersey='#3158b7'){
 const M={jersey:std(jersey,.62),trim:std('#fbfaf4',.57),shorts:std('#191e29',.73),skin:std('#efd0ad',.54),hair:std('#2b2420',.49,true),
  shoe:std('#f5f4ec',.53),shoeAccent:std('#dddfd8',.68),eye:std('#261d1d',.21)};
 for(const [k,m] of Object.entries(M))m.name=k;
 return M;
}
// Geometry is the same for every figure: built once.
function surfaceGeo(rings,seg,bands,capB=true,capT=true){
 const pos=[],byMat=new Map(),R=rings.length,push=(m,...t)=>{if(!byMat.has(m))byMat.set(m,[]);byMat.get(m).push(...t);};
 for(const f of rings)for(let i=0;i<seg;i++)pos.push(...f(i/seg*TAU));
 for(let r=0;r<R-1;r++){const m=bands?bands[Math.min(r,bands.length-1)]:0;
  for(let i=0;i<seg;i++){const a=r*seg+i,b=r*seg+(i+1)%seg,c=(r+1)*seg+(i+1)%seg,d=(r+1)*seg+i;push(m,a,b,c,a,c,d);}}
 const cap=(base,m,top)=>{let cx=0,cy=0,cz=0;for(let i=0;i<seg;i++){cx+=pos[(base+i)*3];cy+=pos[(base+i)*3+1];cz+=pos[(base+i)*3+2];}
  const ci=pos.length/3;pos.push(cx/seg,cy/seg,cz/seg);for(let i=0;i<seg;i++)top?push(m,ci,base+i,base+(i+1)%seg):push(m,ci,base+(i+1)%seg,base+i);};
 if(capB)cap(0,bands?bands[0]:0,false);if(capT)cap((R-1)*seg,bands?bands[bands.length-1]:0,true);
 const geo=new THREE.BufferGeometry(),idx=[];let start=0;
 for(const [m,arr] of [...byMat].sort((x,y)=>x[0]-y[0])){geo.addGroup(start,arr.length,m);for(const v of arr)idx.push(v);start+=arr.length;}
 geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setIndex(idx);geo.computeVertexNormals();return geo;}
const rowRing=([y,rx,rz,dip=0,shift=0])=>a=>{const s=Math.sin(a),c=Math.cos(a);return [rx*s,y-dip*c*c,rz*c+shift];};
const ballPt=(R,sy,phi,a)=>[R*Math.sin(phi)*Math.sin(a),R*sy*Math.cos(phi),R*Math.sin(phi)*Math.cos(a)];
function ballGeo(R,sy,seg=36,K=20){const rings=[];for(let k=0;k<=K;k++){const phi=Math.PI*(.985-.97*k/K);rings.push(a=>ballPt(R,sy,phi,a));}return surfaceGeo(rings,seg,null);}
function hairGeo(R,sy){const Rh=R*1.045,rings=[],lim=a=>1.18+1.05*(1+Math.cos(a))/2;for(let k=0;k<=16;k++){const t=1-.985*k/16;rings.push(a=>ballPt(Rh,sy,lim(a)*t,a));}return surfaceGeo(rings,48,null,false,true);}
const tubeGeo=(rows,bands)=>surfaceGeo(rows.map(([t,r])=>rowRing([t,r,r])),24,bands);
const SHOE=[[0,.091,.135,0,-.029],[.012,.122,.159,0,-.027],[.035,.132,.172,0,-.034],[.062,.133,.173,0,-.037],[.105,.120,.158,0,-.031],[.151,.099,.111,0,-.010],[.177,.069,.073,0,0]];
export function createReachFigure({jersey}={}){
 const M=materials(jersey);
 const p=LR,root=new THREE.Group(),pelvis=new THREE.Group();root.add(pelvis);pelvis.matrixAutoUpdate=false;
 const add=(geo,mat,parent=root)=>{const m=new THREE.Mesh(geo,mat);parent.add(m);return m;};
 const f={root,pelvis,body:pelvis,mats:M,hands:[],arms:[],legs:[],feet:[]};
 // Torso uses its own jersey/trim materials so patterned pro jerseys paint cleanly on the torso while upper-arm sleeves keep solid base colour.
 const torsoJersey=M.jersey.clone(),torsoTrim=M.trim.clone();
 const torsoGeo=surfaceGeo(TS.map(t=>{const w=torsoW(t);return rowRing([-.07+t*p.torsoH,w,w*p.depth]);}),40,TS.slice(1).map((_,i)=>(i===6||i===8)?1:0));
 applyCylUV(torsoGeo);
 f.torsoMats=[torsoJersey,torsoTrim];
 add(torsoGeo,f.torsoMats,pelvis);
 const h=p.hipW,b=-(p.hipDrop+.076),dz=.68*p.depth/.66;
 add(surfaceGeo([[b,.8*h],[b+.017,.96*h],[b+.077,h],[-.038,.98*h],[-.02,.92*h]].map(([y,r])=>rowRing([y,r,r*dz])),36,null),M.shorts,pelvis);
 const top=p.torsoH-.07,cw=torsoW(1);
 const collar=add(ballGeo(1,1,24,10),M.jersey,pelvis);collar.position.set(0,top-.012,0);collar.scale.set(cw*1.05,.045,cw*1.05*p.depth*1.15);
 const headY=top+p.head*p.sy*p.neckK,nw=p.head*.33,nl=Math.max(.02,headY-top);
 const neck=add(new THREE.CylinderGeometry(nw,nw*1.08,nl+.04,20),M.skin,pelvis);neck.position.set(0,top+nl/2-.02,0);
 const head=new THREE.Group();head.position.set(0,headY,-.01);head.rotation.order='YXZ';pelvis.add(head);f.head=head;
 add(ballGeo(p.head,p.sy),M.skin,head);add(hairGeo(p.head,p.sy),M.hair,head);
 for(const side of [-1,1]){const a=Math.PI+side*.36,e=add(ballGeo(1,1,16,8),M.eye,head);e.position.set(...ballPt(p.head*.995,p.sy,Math.PI/2+.04,a));e.rotation.y=a;e.scale.set(p.head*.092,p.head*.125,p.head*.05);}
 const hg=ballGeo(1,1,24,12);for(let i=0;i<2;i++){const m=add(hg,M.skin);m.scale.set(p.hand,p.hand*1.03,p.hand*.95);f.hands.push(m);}
 const sg=surfaceGeo(SHOE.map(r=>rowRing(r.map(v=>v*p.shoe))),32,[1,1,0,0,0,0]);for(let i=0;i<2;i++)f.feet.push(add(sg,[M.shoe,M.shoeAccent]));
 const sL=Math.min(1,.19/p.thigh),w=p.legW,s=p.shinW;
 const tg=tubeGeo([[0,1.04*w],[.12,1.08*w],[sL,1.02*w],[sL+.005,.9*w],[.85,.84*w],[1,.78*w]],[0,0,0,1,1]);
 const shg=tubeGeo([[0,.85*s],[.12,s],[.45,.96*s],[.85,.8*s],[1,.76*s]],null);
 for(let i=0;i<2;i++)f.legs.push([add(tg,[M.shorts,M.skin]),add(shg,M.skin)]);
 const aw=p.armW,ug=tubeGeo([[0,.75*aw],[.07,1.15*aw],[.3,1.12*aw],[.32,.98*aw],[.6,.95*aw],[.94,.9*aw],[1,.6*aw]],[0,0,0,1,1,1]);
 const fg=tubeGeo([[0,.8*aw],[.06,.94*aw],[.4,.95*aw],[.9,.78*aw],[1,.55*aw]],null);
 for(let i=0;i<2;i++)f.arms.push([add(ug,[M.jersey,M.skin]),add(fg,M.skin)]);
 f.hand=f.hands[1];f.meshes=[];root.traverse(o=>{if(o.isMesh){o.castShadow=false;f.meshes.push(o);}});
 f.fadeMats=[...Object.values(M),...f.torsoMats];for(const m of f.fadeMats)m.userData.alpha=m.opacity;f.fade=1;
 return f;
}
// Scratch objects reused every frame to avoid per-frame GC allocations across 4 players x 60fps.
const _ax=V(),_perp=V(),_d=V(),_loc=V(),_invQ=new THREE.Quaternion();
const _high=V(),_hintR=V(),_hintL=V(),_tmpA=V(),_tmpB=V(),_hip=V(),_ank=V(),_kneeHint=V(),_ePos=V(),_kPos=V(),_look=V();
function joint(a,b,l1,l2,hint,out){
 _ax.subVectors(b,a);let d=_ax.length();_ax.divideScalar(d||1);d=Math.min(Math.max(d,1e-3),l1+l2-1e-4);
 const x=(l1*l1-l2*l2+d*d)/(2*d),h=Math.sqrt(Math.max(0,l1*l1-x*x));
 _perp.copy(hint).addScaledVector(_ax,-hint.dot(_ax)).normalize();
 return out.copy(a).addScaledVector(_ax,x).addScaledVector(_perp,h);
}
function place(m,a,b){_d.subVectors(b,a);const L=_d.length()||1e-4;m.position.copy(a);m.quaternion.setFromUnitVectors(UP,_d.divideScalar(L));m.scale.set(1,L,1);}

// Team colours / the shop uniform (solid or pro-tour patterned) and shoes on one figure.
export function paintReach(f,colors={}){
 for(const [k,c] of Object.entries(colors))if(c&&f.mats[k])f.mats[k].color.set(c);
 const tex=colors.pattern?getJerseyTextures(colors.pattern):null;
 const [tj,tt]=f.torsoMats||[];
 if(!tj||!tt)return;
 if(tex){
  for(const m of [tj,tt]){m.color.set('#ffffff');m.map=tex.map;m.bumpMap=tex.bumpMap;m.bumpScale=.005;m.needsUpdate=true;}
 }else{
  for(const m of [tj,tt]){if(m.map||m.bumpMap){m.map=null;m.bumpMap=null;m.needsUpdate=true;}}
  if(colors.jersey)tj.color.set(colors.jersey);
  if(colors.trim)tt.color.set(colors.trim);
 }
}
// Real shoes (user 12-28, game/render/shoe-real.js): the shop shoe's 3D model on both feet; the round toy shoe stays as
// the feet's pose handle but is no longer drawn. Each figure owns its shoe materials so the see-through fade stays per player.
export function wearReachShoes(f,shoeId){
 if(f.shoeId===shoeId)return;
 if(f.shoes){for(const g of [f.shoes.right,f.shoes.left])g.removeFromParent();f.shoes.dispose();f.fadeMats=f.fadeMats.filter(m=>!f.shoes.materials.includes(m));}
 const p=LR.shoe,s=createRealShoePair(shoeId,{length:.4*p,width:.17*p,height:.155*p,lite:true});
 f.feet[1].add(s.right);f.feet[0].add(s.left);
 for(const m of s.materials){m.userData.alpha=m.opacity;m.opacity=m.userData.alpha*f.fade;m.transparent=f.fade<1;m.depthWrite=f.fade>=1;}
 f.fadeMats.push(...s.materials);f.mats.shoe.visible=f.mats.shoeAccent.visible=false;
 f.meshes=[];f.root.traverse(o=>{if(o.isMesh)f.meshes.push(o);});
 f.shoes=s;f.shoeId=shoeId;
}
// P: a pose from reach-swings.js poseAt() (figure units, the root's own frame). look: world point the head turns to.
export function poseReachFigure(f,P,look){
 f.pelvis.position.copy(P.pelvis);f.pelvis.quaternion.copy(P.q);f.pelvis.updateMatrix();
 f.hands[1].position.copy(P.hand);f.hands[0].position.copy(P.lh);
 // elbow direction, read in the body frame before the side bend; at an overhead contact the elbow points outward
 _invQ.copy(P.E).invert();
 _loc.subVectors(P.hand,P.pelvis).applyQuaternion(_invQ);
 const hi=smooth((_loc.y-.45)/.4),cross=smooth((.05-_loc.x)/.3);
 if(P.elbowBias){_hintR.copy(P.elbowBias).applyQuaternion(P.E);}
 else{
  _high.set(.85,.35,-.2).lerp(_tmpA.set(1,.05,-.05),P.ow);
  _hintR.set(.75,-.35,.45).lerp(_high,hi).lerp(_tmpB.set(.4,.3,-.85),cross).applyQuaternion(P.E);
 }
 joint(P.shR,P.hand,ARM/2,ARM/2,_hintR,_ePos);place(f.arms[1][0],P.shR,_ePos);place(f.arms[1][1],_ePos,P.hand);
 _hintL.set(-.75,-.35,.4).applyQuaternion(P.E);
 joint(P.shL,P.lh,ARM/2,ARM/2,_hintL,_ePos);place(f.arms[0][0],P.shL,_ePos);place(f.arms[0][1],_ePos,P.lh);
 for(let i=0;i<2;i++){
  const side=i?1:-1,ft=P.feet[i];
  f.feet[i].position.copy(ft);f.feet[i].rotation.y=-side*.15+P.twist*D2R*.3;
  _hip.set(side*HIPX,-LR.hipDrop,0).applyMatrix4(f.pelvis.matrix);
  _ank.set(ft.x,ft.y+ANKLE,ft.z+.02);
  _kneeHint.set(side*.15,0,-1);
  joint(_hip,_ank,LR.thigh,LR.shin,_kneeHint,_kPos);
  place(f.legs[i][0],_hip,_kPos);place(f.legs[i][1],_kPos,_ank);
 }
 f.root.updateMatrixWorld(true);
 // the head follows the shuttle
 if(!look)return;
 _look.copy(look);
 f.pelvis.worldToLocal(_look).sub(f.head.position);
 f.head.rotation.set(Math.max(-.5,Math.min(.6,Math.atan2(_look.y,Math.hypot(_look.x,_look.z))*.7)),Math.max(-.8,Math.min(.8,Math.atan2(-_look.x,-_look.z)*.7)),0);
}