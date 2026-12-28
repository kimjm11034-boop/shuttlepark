// Shuttle Park: stroke timing for the long-reach body A swings (user 12-15: the distance rules of the motion study,
// docs/racket-head/long-reach-swing-45.html, in the real match for all four players, racket path included, no hit-stop).
// One controller per player. It turns the match state into a pose of reach-swings.js plus where the figure stands:
//  - the shuttle coming within PREP_DIST of the figure (3D, user 12-15) starts the preparation for the predicted
//    contact (s.plan), chosen by where that contact is: the figure sets into the swing at once and the backswing
//    proper (lab time up to 0.5) runs over the last BACK seconds before the contact;
//  - the stroke is decided by a human swing (me.swing, contact at me.strikeAt) or by the shot itself (s.lastShot);
//    then the lab swing chosen by the distance rules plays so that its contact (t = 0.5) lands on the real contact;
//  - after the contact the follow-through runs over FOLLOW seconds and the ready stance takes over again.
// Between strokes the figure stands in the lab's ready pose with procedural steps from the player's velocity.
// Input combos (user 12-24, docs/racket-head/pro-motion-body-a.html, chosen with the B judging): on top of that
//  - a human stroke loads by itself as the shuttle comes (LOAD s, ending PRESS_HIT before the predicted contact), so
//    the shot key only has the 0.065 s whip left (strikeAt = press + 0.065) while the swing seen is 0.2 s long;
//  - the dash (me.dash, 0.3 s) is the one-step leap: the right foot steps out, both feet fly and land toward the dash;
//  - the jump (me.jump) lifts the left arm and tucks the legs, scissors them before the landing and sinks on landing;
//  - the opponent's shot sets off a small split step, and a stroke waiting for its shuttle keeps the feet ticking.
import * as THREE from 'three';
import {GROUPS,DCFG,NO,poseAt,makePlan,V,between,clamp} from './reach-swings.js';

export const PREP=.45, FOLLOW=.5, PREP_DIST=4, BACK=.6, SET=.12;
const CHEST=1.0,SERVE_D=.8;   // game metres: the figure's chest, where the 3D distance to the shuttle is measured
const HOLD_HUMAN=.4, HOLD_AI=.5, FADE=.06, ABORT=.25, REPLAN=.12;
const group=id=>GROUPS.find(g=>g.id===id);
const READY_G=group('drive'),READY_V=READY_G.items[0];
const LFOOT=[-.2,.06],RFOOT=[.2,.02];
const LOAD=.135,PRESS_HIT=.065,DASH=.3,DASH_BACK=.18,JUMP_AIR=2*3.85/9.81,LAND=.24,SPLIT=.22;   // jump: simulation.js jump()
const team=id=>id>>1;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

// The match's shot type -> the study's swing group (h = contact height above the floor, game metres).
export function groupForShot(type,h){
 switch(type){
  case 'smash':case 'clear':case 'drop':return 'over';
  case 'slice':return h>=1.4?'cutA':'cutD';
  case 'drive':return 'drive';
  case 'block':return 'block';
  case 'lift':return 'under';
  case 'long':case 'short':return 'serve';
  // a net shot met high (the match plays it up to head height): a push-style tap, not a hairpin swing
  case 'net':case 'crossNet':return h>=1.3?'push':'net';
  case 'push':return 'push';
 }
 return guessGroup(h,false);
}
// Before the shot is known: a guess from where the shuttle will be met, after the match's own choice of shot
// (simulation.js: below 1.48 m mostly a lift, above it mostly a clear, drop or cut; near the net a hairpin or a push).
export function guessGroup(h,front,overhead=null){
 if(overhead&&h>=2)return groupForShot(overhead,h);
 // near the net (user 12-15): a hairpin or a push, never an overhead that turns into a hairpin at the last moment
 if(front)return h<1.48?'net':'push';
 return h>=1.48?'over':'under';
}

// A plan that can be played. The shot's group is kept when its swing reaches the contact (miss <= FIT, study units);
// otherwise the first group of the height band that does (a hairpin met at 1.8 m, a drive above the head, a serve
// held at 1.1 m), else the closest one. A contact past the longest reach is met at the edge of the reach on the same
// line (the match decided it was a hit, so a swing is always shown).
const FIT=.1;
const FALLBACK={net:['net','push','block','drive','under'],push:['push','drive','block'],   // a push never turns into a hairpin
 high:['over','cutA','push','drive'],mid:['drive','under','block','back','cutD','push'],low:['under','block','cutD','net','drive'],
 serve:['serve','under','block','back','drive','push']};
export function planFor(gid,x,f,h,cross,scale,band=null,sub=0){
 const at=(id,k=1)=>makePlan({g:id,x:x*k,f:f*k,h,cross,sub},scale);
 const edge=id=>{const c=makePlan({g:id,x,f,h,cross,sub:0},scale).c;return at(id,c.max*.97/Math.max(c.d,1e-3));};
 const first=at(gid);if(!first.none&&first.miss<=FIT)return first;
 const list=FALLBACK[band??(h>=1.4?'high':h>=.6?'mid':'low')].filter(id=>id!==gid);
 let best=first.none?null:first;
 const take=p=>{if(p.none)return false;if(!best||p.miss<best.miss)best=p;return p.miss<=FIT;};
 if(first.far&&take(edge(gid)))return best;
 for(const id of list)if(take(at(id)))return best;
 for(const id of list)if(take(edge(id)))return best;
 return best;
}

// Shots that keep their own family when the first swing does not reach (user 12-15: no overhead before a hairpin).
const bandFor=(type,h)=>type==='long'||type==='short'?'serve':type==='net'||type==='crossNet'?(h>=1.3?'push':'net'):type==='push'?'push':null;

// Pose blending (all fields of a reach-swings.js pose that the figure and the racket use).
// legW lets preparation (undecided backswing) load the upper body and racket while the feet keep running/leaping.
const VEC=['pelvis','shR','shL','hand','lh'];
function mixPose(a,b,w,out={},legW=w){
 if(w<=0&&legW<=0)return copyPose(a,out);if(w>=1&&legW>=1)return copyPose(b,out);
 for(const k of VEC)out[k]=(out[k]||V()).lerpVectors(a[k],b[k],w);
 if(legW!==w){
  // Keep pelvis horizontally over the running feet (legW) while preserving upper-body load relative to pelvis.
  const px=a.pelvis.x+(b.pelvis.x-a.pelvis.x)*legW,pz=a.pelvis.z+(b.pelvis.z-a.pelvis.z)*legW;
  const dx=px-out.pelvis.x,dz=pz-out.pelvis.z;
  out.pelvis.x=px;out.pelvis.z=pz;
  for(const k of ['shR','shL','hand','lh']){out[k].x+=dx;out[k].z+=dz;}
 }
 out.q=(out.q||new THREE.Quaternion()).slerpQuaternions(a.q,b.q,w);
 out.E=(out.E||new THREE.Quaternion()).slerpQuaternions(a.E,b.E,w);
 out.axis=(out.axis||V()).lerpVectors(a.axis,b.axis,w).normalize();
 out.normal=(out.normal||V()).lerpVectors(a.normal,b.normal,w);
 out.normal.addScaledVector(out.axis,-out.normal.dot(out.axis));if(out.normal.lengthSq()<1e-6)out.normal.copy(b.normal);out.normal.normalize();
 out.feet=[0,1].map(i=>(out.feet?.[i]||V()).lerpVectors(a.feet[i],b.feet[i],legW));
 out.twist=a.twist+(b.twist-a.twist)*w;out.air=a.air+(b.air-a.air)*legW;out.ow=a.ow+(b.ow-a.ow)*w;
 out.grip=(a.grip||0)+((b.grip||0)-(a.grip||0))*w;out.hit=(a.hit||0)+((b.hit||0)-(a.hit||0))*w;
 out.elbowBias=w>=.5&&b.elbowBias?b.elbowBias.clone():w<.5&&a.elbowBias?a.elbowBias.clone():null;
 return out;
}
function copyPose(a,out={}){
 for(const k of VEC)out[k]=(out[k]||V()).copy(a[k]);
 out.q=(out.q||new THREE.Quaternion()).copy(a.q);out.E=(out.E||new THREE.Quaternion()).copy(a.E);
 out.axis=(out.axis||V()).copy(a.axis);out.normal=(out.normal||V()).copy(a.normal);
 out.feet=[0,1].map(i=>(out.feet?.[i]||V()).copy(a.feet[i]));
 out.twist=a.twist;out.air=a.air;out.ow=a.ow;out.grip=a.grip||0;out.hit=a.hit||0;
 out.elbowBias=a.elbowBias?a.elbowBias.clone():null;return out;
}

// scale: the figure's drawing scale (game metres per figure unit). netHeading: world heading facing the net.
export function createReachMotion({scale,netHeading}){
 const ready=poseAt(READY_V,READY_G,0,NO,scale);
 const base=copyPose(ready),final=copyPose(ready),from=copyPose(ready),tmp=copyPose(ready);
 const st={stroke:null,lastSwing:null,lastShot:undefined,gait:0,walk:0,fromAt:-1,heading:netHeading,
  dashAt:-9,dashOn:false,dashDir:{x:0,z:-1},airAt:-9,airOn:false,landAt:-9,splitAt:-9,
  pos:{x:0,y:0},out:{x:0,y:0,z:0,heading:netHeading,pose:final,t:0,w:0,label:''}};
 const dirOf=()=>Math.cos(netHeading)>0?1:-1;   // +1: faces +y in court coordinates (near side)
 // contact heights from the floor: the study's swings rise or jump to them by themselves (the match's own jump is drawn
// only between strokes)
const local=(p,me)=>{const d=dirOf(),dx=p.x-me.x,dy=p.y-me.y;return {x:dx*d,f:dy*d,h:p.z};};

 function plan(gid,point,me,cross,band=null,sub=0){
  const l=local(point,me);
  // Backhand serve (user 12-28): keep the server's exact court spot (doubles front, singles center) without stepping forward.
  if(band==='serve'){cross=false;const d=Math.hypot(l.x,l.f);if(d>SERVE_D){const k=SERVE_D/d;l.x*=k;l.f*=k;}}
  return planFor(gid,l.x,l.f,Math.max(.05,l.h),cross,scale,band,sub);
 }
 function lerpT(s,now){
  if(!s.decided){
   // Backhand serve holds cleanly in the ready setup pose (t = 0.22) while waiting, then draws into backswing right before contact.
   if(s.serve){
    const setup=.22*clamp((now-s.startAt)/.18);
    if(s.human)return setup;
    const draw=s.contactAt-now<=.26?.22+(.40-.22)*clamp(1-(s.contactAt-now)/.26):setup;
    return Math.min(.42,Math.max(setup,draw));
   }
   const set=SET*clamp((now-s.startAt)/.2),back=s.human?SET+(s.hold-SET)*clamp((now-(s.contactAt-PRESS_HIT-LOAD))/LOAD):.5*(1-(s.contactAt-now)/Math.max(.05,Math.min(BACK,s.contactAt-s.startAt)));
   return Math.min(s.hold,Math.max(set,back));
  }
  if(now<s.contactAt)return s.t0+(.5-s.t0)*clamp((now-s.at0)/Math.max(1e-3,s.contactAt-s.at0));
  return .5+(now-s.contactAt)/FOLLOW*.5;
 }
 function crossfade(now){copyPose(final,from);st.fromAt=now;}
 function prep(target,me,now,human,length,gid=null,serve=false){
  const front=Math.abs(target.y)<length*.18;
  gid??=guessGroup(target.z,front,st.overhead);const band=serve?'serve':front&&(gid==='net'||gid==='push')?gid:null,p=plan(gid,target,me,false,band,0);
  if(!p)return;
  st.stroke={plan:p,decided:false,gid,band,offset:null,startAt:now,contactAt:target.at,target:{...target},hold:human?HOLD_HUMAN:HOLD_AI,human,replanAt:now+REPLAN,abort:null,seenAt:now,serve};
 }
 // The stroke is known: which shot, where (point; null = a swing at nothing) and when the strings meet the shuttle.
 function decide(ev,me,now){
  const s=st.stroke,point=ev.point||s?.target||null;
  let p=null;
  const sub=ev.shot==='long'?1:0;
  if(point){
   const h=point.z,l=local(point,me);
   const cross=ev.shot==='crossNet'||(Math.abs(ev.aim||0)>.3&&Math.sign(ev.aim)!==Math.sign(l.x||1));
   p=plan(groupForShot(ev.shot,h),point,me,cross,bandFor(ev.shot,h),sub);
  }else{
   const gid=groupForShot(ev.shot,1),ex=DCFG[gid].rows[0][3],cfg=DCFG[gid];
   p=planFor(gid,ex.x,ex.f,ex.h??cfg.h,false,scale,bandFor(ev.shot,1),sub);
  }
  if(!p)return;
  const isServe=p.g.id==='serve';
  const t=s&&!s.abort?lerpT(s,now):0,same=s&&!s.abort&&(s.plan.v===p.v||(isServe&&s.plan.g.id==='serve'));
  if(!same)crossfade(now);
  // a shot that already left (AI, serve) after a backswing of the same swing that was ready for it: the contact is
  // the shot itself; another swing first blends in (FADE) and meets the shuttle where it was, just after
  const ready=same&&ev.at<=now&&t>=.45;
  const contactAt=isServe&&ev.at<=now?now+.10:(ready?ev.at:Math.max(ev.at,now+(same?.03:FADE)));
  st.stroke={plan:p,decided:true,contactAt,t0:Math.min(.48,t||(isServe?.22:.3)),at0:now,anchor:{x:me.x,y:me.y},offset:null,target:point,abort:null};
 }

 // ---- input combo motions (user 12-24), laid over the pose; decided strokes keep their own feet and arms (activeW) ----
 const ax=V(),qt=new THREE.Quaternion(),lhGoal=V(),UPPER=['pelvis','shR','shL','hand','lh'];
 // the upper body (pelvis up) moves and tilts as one: dy up, tilt rad about the horizontal axis across dir
 function upper(P,dy,tilt,dx=0,dz=0){
  if(tilt){ax.set(dz,0,-dx).normalize();qt.setFromAxisAngle(ax,tilt);
   for(const k of ['shR','shL','hand','lh'])P[k].sub(P.pelvis).applyQuaternion(qt).add(P.pelvis);
   P.axis.applyQuaternion(qt);P.normal.applyQuaternion(qt);P.q.premultiply(qt);P.E.premultiply(qt);}
  if(dy)for(const k of UPPER)P[k].y+=dy;
 }
 const arc=(u,a,b)=>u>a&&u<b?Math.sin(Math.PI*(u-a)/(b-a)):0,ramp=(u,a,b)=>clamp((u-a)/(b-a));
 function combo(P,me,s,now,k,w,heading){
  // Preparation (undecided backswing) must never cancel dash leaps, jump air/arms or split steps;
  // decided strokes own the body through contact and core follow-through (t <= 0.68), then smoothly yield to recovery combos.
  const u0=1/scale,activeW=k?.decided?w*(1-between(lerpT(k,now),.68,.88)):0,free=1-activeW;
  // edges: dash start, take-off, landing, the opponent's shot
  if(me.dash&&!st.dashOn)st.dashAt=now;st.dashOn=!!me.dash;
  const air=(me.jump||0)>0;if(air&&!st.airOn)st.airAt=now;if(!air&&st.airOn)st.landAt=now;st.airOn=air;
  const ls=s.lastShot,splitKey=ls?(ls.seq??ls.at):null;if(ls&&splitKey!==st.splitSeen){st.splitSeen=splitKey;if(team(ls.id)!==team(me.id)&&now-ls.at<.2)st.splitAt=now;}
  // dash direction in the root frame (-z = facing), from the velocity while the dash runs
  const sp=Math.hypot(me.vx||0,me.vy||0);
  if(me.dash&&sp>.6){const c=Math.cos(heading),sn=Math.sin(heading),vx=me.vx/sp,vz=-me.vy/sp;st.dashDir={x:c*vx-sn*vz,z:sn*vx+c*vz};}
  // one-step leap (pro-motion-body-a.html style 3, game dash 0.3 s): R steps out (0.03-0.11), both feet fly
  // (0.13-0.30) and land toward the dash, R ahead and L behind, then come back under the body
  const ud=now-st.dashAt;
  if(ud>=0&&ud<DASH+DASH_BACK){
   const {x:dx,z:dz}=st.dashDir,back=1-ramp(ud,DASH,DASH+DASH_BACK),m=Math.max(.35,free);
   const rOut=(ud<.13?.18*ramp(ud,.03,.11):.1+.18*ramp(ud,.13,.3))*back*u0*.88,lOut=-(ud<.13?.04*ramp(ud,0,.13):.04+.14*ramp(ud,.13,.28))*back*u0*.88;
   const rUp=(.05*arc(ud,.03,.11)+.19*arc(ud,.13,.3))*u0*.6,lUp=.15*arc(ud,.13,.28)*u0*.6;
   const [L,R]=P.feet;
   R.x+=dx*rOut*m;R.z+=dz*rOut*m;R.y+=rUp*m;L.x+=dx*lOut*m;L.z+=dz*lOut*m;L.y+=lUp*m;
   const sink=(-.03*arc(ud,0,.13)+.05*arc(ud,.13,.28)-.07*arc(ud,.26,DASH+DASH_BACK))*u0;
   upper(P,sink*m,.17*arc(ud,.06,DASH+.08)*m,dx,dz);
  }
  // jump: legs tuck and the left arm points up on the way up; legs scissor (R back -> R forward) before the landing
  if(air){
   const ua=now-st.airAt,up=ramp(ua,0,.12),sc=ramp(ua,JUMP_AIR*.55,JUMP_AIR*.85),m=free;
   const [L,R]=P.feet,tuck=.07*u0*up*(1-sc*.6)*m;
   R.y+=tuck;L.y+=tuck;R.z+=(.12-.26*sc)*u0*up*m;L.z+=(-.1+.22*sc)*u0*up*m;
   const arm=up*(1-ramp(ua,JUMP_AIR*.6,JUMP_AIR*.9))*m;
   if(arm>0){lhGoal.set(-.06,.42,-.14).applyQuaternion(P.E).add(P.shL);P.lh.lerp(lhGoal,arm);}
  }
  // landing: the body sinks and comes back up
  const ul=now-st.landAt;
  if(ul>=0&&ul<LAND)upper(P,-.075*u0*Math.sin(Math.PI*ul/LAND)*(1-activeW*.5),0);
  // split step on the opponent's shot: a small hop on the spot
  const us=now-st.splitAt;
  if(us>=0&&us<SPLIT&&!air&&!me.dash){const h=.035*u0*Math.sin(Math.PI*us/SPLIT)*free;P.feet[0].y+=h;P.feet[1].y+=h;upper(P,h*.6-.02*u0*arc(us,SPLIT*.6,SPLIT),0);}
  // waiting for the shuttle with the stroke set (human, more than 0.25 s to go): the feet keep ticking (잔발)
  if(k&&!k.decided&&!k.abort&&k.human&&!air&&!me.dash&&sp<.4&&k.contactAt-now>.25){
   const ph=now*14,fade=ramp(k.contactAt-now,.25,.4);
   P.feet[0].y+=.018*u0*Math.max(0,Math.sin(ph))*fade;P.feet[1].y+=.018*u0*Math.max(0,-Math.sin(ph))*fade;
  }
 }

 return {
  get stroke(){return st.stroke;},
  // ctx: now, dt, me (simulation player), s (match state), human, yaw (base heading for my own figure), length.
  update({now,dt,me,s,human=false,yaw=null,length=13.4}){
   const id=me.id,P=s.plan;st.overhead=P?.actor===id?P.overhead:null;
   // predicted contact for this player
   const target=(P?.humans?.[id])??(id===0?P?.human:null)??(P?.actor===id?P.target:null);
   let k=st.stroke;
   // the server: holds the semi-side backhand serve setup pose right from the start of the serve phase (both human
   // and AI) until the serve is struck, then transitions smoothly into short or flick (long) follow-through.
   if(s.phase==='serve'&&s.server===id&&s.ball){
    const ball={x:s.ball.x,y:s.ball.y,z:s.ball.z};
    if(!human&&!k)prep({...ball,at:s.deadline??now+1.5},me,now,false,length,'serve',true);
    else if(!human&&k&&!k.decided&&k.serve&&s.deadline!=null)k.contactAt=s.deadline;
    else if(human&&!k)prep({...ball,at:now+PREP},me,now,true,length,'serve',true);
    else if(human&&k&&!k.decided&&k.serve)k.contactAt=Math.max(k.contactAt,now+PREP);
   }
   const b=s.ball,near=b&&Math.hypot(b.x-me.x,b.y-me.y,b.z-CHEST-(me.jump||0))<=PREP_DIST;
   if(target&&target.at>now-.02&&(near||k&&!k.decided&&!k.abort)&&s.phase==='rally'){
    // a follow-through still playing gives way to the next stroke (a quick exchange at the net)
    if(k?.decided&&!k.abort&&Math.abs(k.contactAt-target.at)>.3&&lerpT(k,now)>.6){crossfade(now);st.stroke=k=null;}
    if(!k||k.abort&&now>k.abort+.05)prep(target,me,now,human,length);
    else if(!k.decided){
     if(Math.abs(k.contactAt-target.at)>.03)k.contactAt=target.at;
     k.target={...target};
     if(now>=k.replanAt&&lerpT(k,now)<.3){k.replanAt=now+REPLAN;const p=plan(k.gid,target,me,false,k.band);if(p){if(p.v!==k.plan.v)crossfade(now);k.plan=p;}}
    }
   }
   // a human swing: contact at strikeAt, still ahead (a shot that already left sets swing = strikeAt: see below)
   if(st.lastSwing===null)st.lastSwing=me.swing;
   else if(me.swing!==st.lastSwing){
    st.lastSwing=me.swing;
    if(now-me.swing<.3&&me.strikeAt>me.swing+1e-6)decide({shot:me.shot,point:me.hit,at:me.strikeAt,aim:me.aim},me,now);
   }
   // the shot itself (AI, serves, or a human swing seen only as its result)
   const ls=s.lastShot,lsKey=ls?(ls.seq??ls.at):null;
   if(st.lastShot===undefined)st.lastShot=lsKey;
   else if(ls&&lsKey!==st.lastShot){
    st.lastShot=lsKey;
    k=st.stroke;
    if(ls.id===id&&now-ls.at<.3&&!(k?.decided&&!k.abort&&Math.abs(k.contactAt-ls.at)<.3)){
     const b=s.ball,point=me.hit&&Math.abs(me.swing-ls.at)<.02?me.hit:k?.target&&Math.abs((k.target.at??ls.at)-ls.at)<.25?k.target:b?{x:b.x,y:b.y,z:b.z}:null;
     // the aim from where the shuttle now flies (across the body = cross: the study's cross rows, AI included)
     const aim=b&&Math.hypot(b.vx||0,b.vy||0)>.5?Math.max(-1,Math.min(1,(b.vx||0)*dirOf()/Math.max(1,Math.abs(b.vy||0))*2)):0;
     decide({shot:ls.type,point,at:ls.at,aim},me,now);
    }
   }
   // undecided preparation that nobody played (someone else took the shuttle, or a human never swung)
   k=st.stroke;
   if(k&&!k.decided&&!k.abort){
    const mine=k.serve&&s.phase==='serve'||target&&Math.abs(target.at-k.contactAt)<.2;
    if(mine)k.seenAt=now;
    if(now>k.contactAt+.2||now-(k.seenAt??now)>.1)k.abort=now;
   }
   // lab time and stroke weight
   let t=0,w=0;
   if(k){
    t=lerpT(k,now);
    const fade=k.abort?1-between(now,k.abort,k.abort+ABORT):1;
    w=between(t,0,.12)*(1-between(t,.88,1))*fade;
    if(t>=1||k.abort&&now>=k.abort+ABORT){st.stroke=k=null;t=0;w=0;}
   }
   // base: ready stance and steps from the velocity (figure units, root frame)
   const speed=Math.hypot(me.vx||0,me.vy||0),walk=Math.min(1,speed/3)*((me.jump||0)>0?0:1);
   st.gait+=dt*(5+speed*2.2)*(walk>.05?1:0);st.walk+=(walk-st.walk)*(1-Math.exp(-8*dt));
   const baseHeading=yaw??netHeading;
   const heading=baseHeading+wrap(netHeading-baseHeading)*w;
   {const c=Math.cos(heading),sn=Math.sin(heading),vx=me.vx||0,vz=-(me.vy||0);
    // world velocity -> root frame (rotate by -heading about +y)
    const lx=(c*vx-sn*vz)/(speed||1),lz=(sn*vx+c*vz)/(speed||1),W=st.walk,ph=st.gait;
    copyPose(ready,base);
    base.pelvis.y+=.025*W*Math.abs(Math.sin(ph))/scale;
    [LFOOT,RFOOT].forEach(([fx,fz],i)=>{const sw=Math.sin(ph+(i?Math.PI:0)),stride=.2/scale;
     base.feet[i].set(fx+lx*stride*sw*W,Math.max(0,sw)*.09/scale*W,fz+lz*stride*sw*W);});}
   // During undecided preparation while running, dashing or jumping, keep the feet alive (no ice-skating) while the upper body loads.
   // After a decided hit (t > 0.64), if the player starts recovering (running/dashing/jumping), release the legs smoothly into footwork.
   const dashActive=me.dash||(now-st.dashAt>=0&&now-st.dashAt<DASH+DASH_BACK);
   const recovering=st.walk>.12||dashActive||(me.jump||0)>0;
   const legW=k?(k.decided?(recovering?w*(1-between(t,.64,.82)):w):(me.jump>0||dashActive?0:w*(1-clamp(st.walk*1.4)))):0;
   if(k)mixPose(base,poseAt(k.plan.v,k.plan.g,t,k.plan.o,scale),w,final,legW);else copyPose(base,final);
   if(now<st.fromAt+FADE){copyPose(final,tmp);mixPose(from,tmp,between(now,st.fromAt,st.fromAt+FADE),final);}
   combo(final,me,s,now,k,w,heading);
   // where the figure stands: held at the stroke's start through impact (t <= 0.58), then smoothly glides to me.x/y
   // instead of snapping at t = 0.88 when the player starts recovering right after a shot.
   let x=me.x,y=me.y;
   const anchorW=k?.decided?w*(1-between(t,.58,.76)):0;
   if(k?.decided&&k.anchor){x+=(k.anchor.x-x)*anchorW;y+=(k.anchor.y-y)*anchorW;}
   if(k?.offset){x+=k.offset.x*w;y+=k.offset.y*w;}
   // Combine physical jump with the clip's own air/hop without double-jumping and without dropping to the floor during prep/swings.
   const clipAir=Math.max(0,(final.air||0)*scale);
   Object.assign(st.out,{x,y,z:Math.max(0,(me.jump||0)-clipAir),heading,pose:final,t,w,label:k?k.plan.label:''});
   return st.out;
  },
  reset(){st.stroke=null;st.lastSwing=null;st.lastShot=undefined;st.splitSeen=null;st.fromAt=-1;st.dashAt=st.airAt=st.landAt=st.splitAt=-9;st.dashOn=st.airOn=false;st.gait=st.walk=0;}
 };
}
