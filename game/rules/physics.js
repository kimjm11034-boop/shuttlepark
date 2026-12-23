// 월드는 미터 단위의 (x, y, z). y=0은 네트, 플레이어는 y<0에 위치합니다.
export const COURT = { halfWidth: 2.59, halfLength: 6.7, net: 1.524, drag: .22, gravity: 9.81 };
export const DT = 1 / 240;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function integrate(b, dt = DT) {
  // Evaluate gravity and quadratic drag at the midpoint of the step.
  // Forecasts and live play can then use different tick rates with the same flight.
  const half = dt / 2, k = b.drag ?? COURT.drag, u0 = b.dive ? b.y*(b.dir||0) - b.diveAt : 0;
  const initialDrag = k * Math.hypot(b.vx,b.vy,b.vz);
  const mx = b.vx * (1-initialDrag*half), my = b.vy * (1-initialDrag*half);
  const mz = b.vz * (1-initialDrag*half) - COURT.gravity*half;
  const drag = k * Math.hypot(mx,my,mz);
  b.x += mx*dt; b.y += my*dt; b.z += mz*dt;
  b.vx -= drag*mx*dt; b.vy -= drag*my*dt; b.vz -= (COURT.gravity+drag*mz)*dt;
  // 12-24 (user: "a smash is a straight line - only the last part comes down, gradually, never a sudden drop"):
  // a smash flies light and straight, then from diveAt (m along its flight, b.y*dir) a downward pull grows in
  // step with the distance past that point - dive per metre - so it bends over smoothly instead of stalling.
  if (b.dive) { const u = u0 + my*(b.dir||0)*half; if (u > 0) { const a = b.dive*u; b.z -= a*half*dt; b.vz -= a*dt; } }
  // 12-24 (user: "the shuttle hits an invisible wall and drops - a shot never drops like that"): the
  // brake used to switch on past the net in a single tick and kill the forward speed in mid-air. Most
  // strokes now fly on gravity and drag alone (a short one with more drag, see impactFlight). Only a
  // cut struck from below the tape keeps a brake (user's drawing: a long, low rise that peaks just past
  // the net, then a round fall), and it fades in smoothly along the flight - from nothing TURN.before m
  // short of the net to full TURN.after m past it - so the arc rounds over its top instead of stopping.
  if (b.brake) { const f = Math.exp(-b.brake*smooth((b.y*(b.dir||0)+TURN.before)/(TURN.before+TURN.after))*Math.hypot(b.vx,b.vy)*dt); b.vx *= f; b.vy *= f; }
  return b;
}
// Where a cut's brake fades in (m before and after the net along its flight).
export const TURN = {before: 2, after: 1};
const smooth = u => u <= 0 ? 0 : u >= 1 ? 1 : u*u*(3-2*u);
// Most drag a stroke may fly with to come down short (a sliced, tumbling shuttle); falls at about 4 m/s.
export const DRAG_MAX = .6;
// Steepest a smash may come into the floor when it bends over at the end of its straight line (12-24).
export const FALL_MAX = 40;
// A drop's base pace (m/s) and the most it may climb off the racket (degrees) - 12-24 user: drops off sharply. Level (0)
// was tried: 0.58 s from the back and the AI returned only 53% of drops (98% before); 4 degrees: 0.7 s, 86%.
export const DROP_PACE = [8, 30], DROP_RISE = 4;
// How far before the net an attacking cut starts to bend down (m, 12-24 user drawing: a round fall).
export const CUT_BEND = 1;
// A cut struck below the tape: air drag (light shuttle) and the most brake it may take - more would bend its
// fall sharply again, so a cut that would need more lands a little deeper (user 12-24 drawing).
export const CUT_DRAG = .05, CUT_BRAKE = 1.2;
// Most drag for a drop: it leaves flat from the contact (its highest point); a soft one that would still
// land long rises a little instead (user 12-24).
export const DROP_DRAG = .3;
export const DRIVE_TOP = 2.2;   // 12-24 user: a rising drive peaks no higher than this
export function trace(initial, dt = DT, maxTime = 7) {
  const b = { ...initial }; let netHeight = null, apex = b.z, t = 0, intercept = null;
  for (; t < maxTime && b.z > 0; t += dt) {
    const x=b.x,y=b.y,z=b.z;
    integrate(b, dt); apex = Math.max(apex, b.z);
    if (y * b.y <= 0 && y !== b.y) {
      const f = -y / (b.y - y); netHeight = z + (b.z - z) * f;
    }
    if (!intercept && b.vz < 0 && b.z <= 2.65) intercept = { x:b.x, y:b.y, z:b.z, time:t };
    if (b.z <= 0) {
      const f = z / (z - b.z); b.x = x + (b.x-x)*f; b.y = y + (b.y-y)*f; b.z = 0;
    }
  }
  return { ...b, time:t, netHeight, apex, intercept };
}
export function predictIntercept(ball, side, player = {x:0,y:side*3.2}) {
  const b = { ...ball }; let best = null, bestSlack = -Infinity;
  for (let t = 0; t < 5 && b.z > .12; t += 1/120) {
    integrate(b, 1/120);
    if (b.y*side > .3 && b.vz < 0 && b.z <= 2.7 && b.z > .4) {
      // 첫 교차점이 너무 빠르면 낮은 타점까지 기다립니다. 이동 가능 시간과 라켓 리치를 함께 계산합니다.
      const reachTime=.12+.08+Math.max(0,Math.hypot(b.x-player.x,b.y-player.y)-.85)/4.7;
      const slack=t-reachTime;
      if(slack>bestSlack){best={x:b.x,y:b.y,z:b.z,time:t};bestSlack=slack;}
      if(slack>=0)break;
    }
  }
  return best || {x:clamp(b.x,-2.7,2.7),y:clamp(b.y*side,.5,6.8)*side,z:1,time:1};
}
export function gestureMetrics(points, duration, sensitivity = 1) {
  if (!points.length) return {dx:0,dy:0,distance:0,speed:0,peak:0,duration,power:.25};
  const first=points[0],last=points.at(-1); let distance=0,peak=0;
  for(let i=1;i<points.length;i++) {
    const d=Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y);
    distance+=d; peak=Math.max(peak,d/Math.max(.012,(points[i].t-points[i-1].t)/1000));
  }
  // 마지막 120ms의 손목 가속을 사용. 전체 평균만 쓰면 긴 준비 동작과 빠른 릴리스를 구분할 수 없습니다.
  const recent=points.find(p=>last.t-p.t<=120)||first;
  const speed=Math.hypot(last.x-recent.x,last.y-recent.y)/Math.max(.025,(last.t-recent.t)/1000)*sensitivity;
  return { dx:(last.x-first.x)*sensitivity,dy:(last.y-first.y)*sensitivity,distance:distance*sensitivity,
    speed,peak:peak*sensitivity,duration,power:clamp(.2+speed/2400+distance*sensitivity/650,.18,1) };
}
export const SHOTS = {
  smash:{name:'스매시',label:'SMASH!',icon:'↑',color:'#c3ff7c'},
  clear:{name:'하이 클리어',label:'HIGH CLEAR',icon:'⤴',color:'#a7b5ff'},
  drive:{name:'드라이브',label:'DRIVE',icon:'↑',color:'#8eeaf1'},
  drop:{name:'드롭',label:'DROP SHOT',icon:'↓',color:'#e4c1ff'},
  slice:{name:'슬라이스 드롭',label:'SLICE!',icon:'↔',color:'#f3b5df'},
  lift:{name:'언더 클리어',label:'LIFT',icon:'⤴',color:'#a7b5ff'},
  net:{name:'헤어핀',label:'NET SHOT',icon:'⌒',color:'#e4c1ff'}
};
export function classify(g, z, y, context={}) {
  // 위=수비, 아래=공격. 준비 시간만으로 클리어를 선택하지 않습니다.
  const tap=g.distance<4,up=g.dy < -5&&-g.dy>Math.abs(g.dx)*.28,down=g.dy>3&&g.dy>Math.abs(g.dx)*.28;
  const lateral=Math.abs(g.dx)>6&&!up&&!down;
  if(context.defending){if(tap)return 'block';if(Math.abs(g.dx)>24&&Math.abs(g.dx)>Math.abs(g.dy)*.7)return 'drive';if(up)return 'lift';return down&&z>1.55?'push':'block';}
  if(Math.abs(y)<2.15){if(tap)return 'drive';if(lateral)return 'net';if(up)return 'lift';if(down)return z>1.5?'push':'net';return 'net';}
  if(tap)return 'drive';
  if(up&&!lateral)return z<1.4?'lift':'clear';
  if(down&&!lateral){
    const long=Math.hypot(g.dx,g.dy)>=72;
    if(context.highReturn&&g.duration>=.45&&z>2.4)return long?'jump':'jumpDrop';
    if(z>2.1&&long)return 'smash';
    return z<1.3?'block':'drop';
  }
  return 'drive';
}
export function timingRadius(error){return clamp(20+error*22,2,34);}
export function judgeTiming(error){
 const difference=Math.abs(timingRadius(error)-20);
 return difference<=1.8?'PERFECT':difference<=5.5?'GOOD':'BAD';
}
export function predictContactTime(ball,side,height=2.15){
 const b={...ball};for(let t=0;t<6&&b.z>0;t+=DT){if(b.y*side>.2&&b.vz<0&&b.z<=height)return t;integrate(b,DT);}return 0;
}
Object.assign(SHOTS,{
 jumpDrop:{name:'점프 드롭',label:'JUMP DROP',icon:'↙',color:'#c8dcff'},
 jump:{name:'점프 스매시',label:'JUMP SMASH!',icon:'↓',color:'#ffcb77'},
 push:{name:'푸시',label:'PUSH',icon:'↓',color:'#9eedd3'},
 block:{name:'수비 커트 / 블록',label:'SOFT BLOCK',icon:'·',color:'#c3e2ff'}
});
// 커서의 절대 위치는 사용하지 않습니다. 직선은 접촉점 x, 사선의 수평/수직 비율은 코스를 정합니다.
export function strokeTarget(g,pos,type){
 const ratio=g.distance<4?0:clamp(g.dx/Math.max(8,Math.abs(g.dy)),-1.5,1.5);
 const power=g.power??.5;
 const depth=['drop','jumpDrop','net','block'].includes(type)?.7+power*.85:
   ['smash','jump'].includes(type)?2.1+power*1.8:['drive','push'].includes(type)?3.3+power*1.7:5+power*.9;
 return {x:clamp(pos.x+ratio*2.1,-2.3,2.3),y:depth};
}
export function serviceTarget(g,layout){
 const long=g.duration>=.35,ratio=clamp((g.dx||0)/100,-1,1),sign=Math.sign(layout.receiver.x);
 const depth=(long?5.9:2.35)+clamp(-(g.dy||0)/160,-1,1)*(long?.3:.2);
 return {x:clamp(layout.receiver.x+ratio*.85,sign>0?.25:-2.3,sign>0?2.3:-.25),y:-layout.side*depth,type:long?'serveLong':'serveShort'};
}
export function serviceLayout(server,points){
 const side=server===0?-1:1,x=(points%2?-1:1)*-side*1.25;
 return {serverIndex:server,side,parity:points%2?'LEFT':'RIGHT',server:{x,y:side*3.1},receiver:{x:-x,y:-side*4.2}};
}
export function validServiceLanding(ball,layout){return ball.y*layout.side<=-1.98&&ball.y*layout.side>=-6.72&&ball.x*layout.receiver.x>=0&&Math.abs(ball.x)<=2.61;}
// Stroke shapes (user 2026-11-28). The landing distance past the net comes from power and
// impact (game/rules/simulation.js); each stroke keeps its own shape before the net and its
// drag (settle in impactFlight, 12-24: no brake) sets where it comes down - always one smooth curve:
//  smash  - straight and downward, power = pace;     clear - apex 4.2-5 m (12-24 user, was 6-8), natural flight;
//  drop   - contact is the highest point, skims the tape and dies (a soft one from deep rises 0.15-0.3 m, 12-24);
//  drive  - hard and flat; below the tape it rises to 1.55-2.0 m at the net, peaks past it;
//  cut    - below the tape a long, low rise peaking 0.2-0.7 m past the net, then a round fall (12-24 user
//           drawing; was: braked to the floor 0.5-0.7 m past it); above the tape
//           the attacking cut leaves nearly straight and about 20% faster than a drop (user 12-04).
function impactFlight(pos,target,type,power,{quality,error,soft=false,netted=false,crisp=false,grade='PERFECT'}){
  const dx=target.x-pos.x,dy=target.y-pos.y,distance=Math.hypot(dx,dy)||1;
  const side=Math.sign(dy)||1,land=Math.abs(target.y),miss=1-quality;
  const below=pos.z<COURT.net+.05,cut=type==='slice'||type==='block';
  function launch(angle,speed,drag=COURT.drag,brake=0,early=false){
    const radians=angle*Math.PI/180,h=speed*Math.cos(radians);
    return {vx:h*dx/distance,vy:h*dy/distance,vz:speed*Math.sin(radians),speed,angle,drag,brake,early,dir:side};
  }
  // Net-crossing height, highest point and landing, as distances past the net.
  function fly(shot){
    const b={...pos,vx:shot.vx,vy:shot.vy,vz:shot.vz,drag:shot.drag,brake:shot.brake,early:shot.early,dive:shot.dive||0,diveAt:shot.diveAt||0,dir:side};
    let net=-1,top=b.z,apex=b.y*side;
    let floor=0;
    for(let i=0;i<840&&b.z>0;i++){
      const y=b.y,z=b.z;integrate(b,1/120);
      if(y*b.y<=0&&y!==b.y)net=z+(b.z-z)*(-y/(b.y-y));
      if(b.z>top){top=b.z;apex=b.y*side;}
      if(b.z<=0)floor=(y+(b.y-y)*z/(z-b.z))*side;
    }
    // land: after the last step (as the other strokes were tuned); floor: where it meets the floor.
    return {net,top,apex,land:b.y*side,floor,fall:Math.atan2(-b.vz,Math.hypot(b.vx,b.vy))*180/Math.PI};
  }
  // Lowest take-off at this pace that crosses the net at height h.
  function angleThrough(speed,drag,h,brake=0){
    let low=-45,high=75;
    for(let i=0;i<16;i++){const a=(low+high)/2;if(fly(launch(a,speed,drag,brake)).net<h)low=a;else high=a;}
    return high;
  }
  // Brings a stroke down at the landing distance. 12-24 (user: no stroke ever drops like that): with
  // drag, not a brake past the net. make(drag) builds the stroke's own shape at that drag; the lightest
  // drag from d0 up that lands in time is used, so a short stroke flies like a cut, tumbling shuttle -
  // it slows all the way and its curve steepens smoothly into the landing. Past DRAG_MAX it is struck
  // softer, still clearing the net - or, for a stroke whose shape must stay (keep: a drop leaves flat
  // from its highest point), it lands a little deeper.
  function settle(make,d0=COURT.drag,max=DRAG_MAX,keep=false){
    const shot=make(d0);
    if(fly(shot).land<=land)return shot;
    const heavy=make(max);
    if(fly(heavy).land<=land){
      let low=d0,high=max;
      for(let i=0;i<14;i++){const d=(low+high)/2;if(fly(make(d)).land>land)low=d;else high=d;}
      return make(high);
    }
    if(keep)return heavy;
    const soft=v=>launch(Math.max(heavy.angle,angleThrough(v,max,COURT.net+.08)),v,max,0,heavy.early);
    let low=1,high=heavy.speed;
    for(let i=0;i<16;i++){const v=(low+high)/2;if(fly(soft(v)).land>land)high=v;else low=v;}
    return soft(low);
  }
  // Slowest pace from `from` up to `max` that satisfies ok(speed).
  function slowest(from,max,ok){
    if(ok(from))return from;if(!ok(max))return max;
    let low=from,high=max;for(let i=0;i<14;i++){const v=(low+high)/2;if(ok(v))high=v;else low=v;}
    return high;
  }
  // Flat or slightly downward take-off (contact = highest point) that skims the net at h.
  function skim(h,drag,cap,early=false){
    for(let a=0;a<=40;a+=1){
      if(fly(launch(a,cap,drag)).net<h)continue;
      return launch(a,slowest(1,cap,v=>fly(launch(a,v,drag)).net>=h),drag,0,early);
    }
    return launch(angleThrough(cap,drag,h),cap,drag,0,early);
  }
  // 12-24 user: every clear peaks at 5 m at most (was 6-8 m).
  if(type==='clear')return lob(pos,target,clearTop(power));
  if(type==='drop'){
    // 12-24 user: "a drop drops off sharply instead of floating". It leaves nearly level from the contact (up to DROP_RISE),
    // skims the tape and, from the net on, a pull (dive, as a smash's) takes it down steeply to where the timing puts
    // it (simulation.js: PERFECT just over the net, GOOD nearer the short service line, the rest a little past it).
    // Pace by timing, slightly apart: PERFECT 100%, GOOD 95%, the rest 90% (lower clearance for the cleaner one);
    // a PERFECT one from the rear court (crisp) another 15% (was 15% on a pre-adjusted pace - up to 83%).
    return finish(overNet(COURT.net+(grade==='PERFECT'?.08:grade==='GOOD'?.12:.2),0,(grade==='PERFECT'?1:grade==='GOOD'?.95:.9)*(crisp?1.15:1)));
  }
  // A drop or an attacking cut: leaves nearly level (at most DROP_RISE degrees up at the base pace), skims the tape at
  // h and, from bendAt (m along its flight, 0 = the net) on, the pull (dive) brings it down to its landing. pace
  // scales the base pace (the slowest at that rise, within DROP_PACE); one that would not reach its mark even
  // without the pull is just quick enough to.
  function overNet(h,bendAt,pace){
    const line=(v,dive=0)=>{let low=-60,high=40;for(let i=0;i<16;i++){const a=(low+high)/2;if(fly({...launch(a,v,COURT.drag),dive,diveAt:bendAt}).net<h)low=a;else high=a;}return {...launch(high,v,COURT.drag),dive,diveAt:bendAt};};
    const v=slowest(DROP_PACE[0],DROP_PACE[1],u=>line(u).angle<=DROP_RISE)*pace;
    let shot=line(v);
    if(fly(shot).floor<land)shot=line(slowest(v,45,u=>fly(line(u)).floor>=land));
    else if(fly(shot).floor>land){
      let low=0,high=5000;
      for(let i=0;i<18;i++){const k=(low+high)/2;if(fly(line(v,k)).floor>land)low=k;else high=k;}
      shot=line(v,high);
    }
    return shot;
  }
  if(cut){
    const clean=(type==='slice'?.065:.10)+.10*(1-power);
    // Early contact floats; a late one graded GOOD skims the tape; BAD timing (below) nets.
    const good=judgeTiming(error)!=='BAD';
    let h=COURT.net+(error<0?Math.min(clean+1.12*miss,good?.45:9):error>0&&good?Math.max(.015,clean*(1-miss/.45)):clean);
    let shot;
    // GOOD timing never floats a cut above 2.0 m at the net (user 2026-11-28); from a high
    // contact that leaves no room to climb, so it goes nearly straight instead.
    // An attacking cut struck over the tape never climbs either (12-24 user: a BAD early one used to float 0.7 m over).
    const climb=good&&pos.z+.25>1.98||type==='slice'&&pos.z>COURT.net+.1?false:pos.z<h;
    if(good)h=Math.min(h,1.98);
    if(climb){
      // Struck below the crossing height: a slow, light flight that climbs over the net (it always
      // climbs a little, which keeps a cut from just under the tape slow instead of flat and fast).
      // 12-24 (user's drawing): a long, low rise whose highest point is just past the net - 0.2 m for
      // the shortest cut up to 0.7 m - then a round fall. The smooth brake (integrate) sets the landing,
      // up to CUT_BRAKE; a cut that would need more keeps its shape and lands a little deeper.
      h=Math.max(h,pos.z+.25);
      const turn=.2+.5*clamp((land-1)/2.5,0,1);
      // Slowest pace that peaks at turn and still reaches the landing; the brake then brings a longer one down.
      const at=brake=>{const make=v=>launch(angleThrough(v,CUT_DRAG,h,brake),v,CUT_DRAG,brake);return make(slowest(3,45,v=>{const f=fly(make(v));return f.apex>=turn&&(brake>0||f.land>=land);}));};
      shot=at(0);
      if(fly(shot).land>land){
        let low=0,high=CUT_BRAKE;
        if(fly(at(high)).land<=land)for(let i=0;i<12;i++){const k=(low+high)/2;if(fly(at(k)).land>land)low=k;else high=k;}
        shot=at(high);
      }
    }else if(type==='slice'){
      // 12-04 (user): an attacking cut is quick - about a fifth faster than a drop from the same contact.
      // 12-24 (user's drawings): it leaves nearly level - never a climb over the contact, never a float over the net
      // that then drops straight down (a BAD early one used to) - and bends round from a metre before the net into
      // its landing, which the timing sets (simulation.js). Pace as a drop's (by timing, slightly apart) x1.2; was:
      // the pace of a drop slowed by drag, so a soft cut left faster than a firm one (169 vs 124 km/h).
      shot={...overNet(COURT.net+(grade==='PERFECT'?.07:grade==='GOOD'?.12:.2),-CUT_BEND,1.2*(grade==='PERFECT'?1:grade==='GOOD'?.95:.9)),early:true};
      if(error>0&&!good)shot=launch(shot.angle-12*miss,shot.speed*(1-.16*miss),shot.drag,0,shot.early);   // BAD late still nets
      return finish(shot);
    }else shot=settle(d=>skim(h,d,30,true));   // above it: nearly straight, slowing into the landing
    if(error>0&&!good)shot=launch(shot.angle-12*miss,shot.speed*(1-.16*miss),shot.drag,0,shot.early);
    return finish(shot);
  }
  if(type==='smash'){
    // 12-24 (user drawings): a smash is a straight line. It leaves along the steepest line that clears the tape on a
    // light drag and runs straight; to come down where the timing and the distance put it (simulation.js) it bends
    // over only at the end - a dive (integrate) that starts as late as it can while the fall stays gentle (at most
    // FALL_MAX degrees at the floor), 90% of the way for a PERFECT one when the geometry allows. PERFECT: full pace,
    // 6 cm over the tape. GOOD: 8% slower, 14 cm over, bends a little sooner - very nearly straight. BAD / EARLY /
    // LATE: 22% slower, 30 cm over, heavier - a slight curve. An off-centre hit (quality) takes up to 20% more off. A netted smash (simulation.js, a small chance) is
    // struck into the tape.
    const sharp=grade==='PERFECT'?{pace:1,over:.06,drag:.14,late:.9}:grade==='GOOD'?{pace:.92,over:.14,drag:.17,late:.85}:{pace:.78,over:.3,drag:.22,late:.75};
    const v=70*(.78+.22*clamp((power-.60)/.40,0,1))*sharp.pace*(.8+.2*quality),h=COURT.net+sharp.over;
    if(netted)return finish(launch(angleThrough(v,sharp.drag,COURT.net-.12),v,sharp.drag));
    const from=pos.y*side,span=land-from;
    const line=(drag,dive=0,at=0)=>{
      const make=a=>({...launch(a,v,drag),dive,diveAt:at});
      let low=-60,high=20;for(let i=0;i<16;i++){const a=(low+high)/2;if(fly(make(a)).net<h)low=a;else high=a;}
      return make(high);
    };
    let shot=line(sharp.drag);
    if(fly(shot).floor<=land){
      // Short even without a dive (a deep landing from close in): a cleaner, lighter flight carries it.
      let low=.04,high=sharp.drag;
      for(let i=0;i<12;i++){const d=(low+high)/2;if(fly(line(d)).floor<land)high=d;else low=d;}
      return finish(line(low));
    }
    const dived=f=>{
      const at=from+f*span;let low=0,high=4000;
      for(let i=0;i<16;i++){const k=(low+high)/2;if(fly(line(sharp.drag,k,at)).floor>land)low=k;else high=k;}
      return line(sharp.drag,high,at);
    };
    for(let f=sharp.late;f>=.45;f-=.05){shot=dived(f);if(fly(shot).fall<=FALL_MAX)break;}
    return finish(shot);
  }
  // Drive: hard and flat. Up to 55 m/s (198 km/h) a longer drive is struck harder; past that a
  // cleaner, faster-travelling flight carries it instead.
  // 12-24 (user drawings, by contact height): from 1.5 m up it leaves flat (1.5-1.6 m: level, then falls late)
  // or downward (1.75 m and up: a falling line; from 2.0 m a weak drive curving down to 4-6 m); lower, it rises
  // and peaks further along its own flight - about 25% of the way from 1.4 m, 45% from 1.0 m, 50% from 0.9 m
  // and below - at roughly 1.6-2.2 m. The length comes from the timing (simulation.js: PERFECT to the back
  // line, GOOD about 5 m, off-time about 4 m); a weak one is slower and heavier and fades out of the air.
  const pace=(25+17*power)*(.6+.4*quality);
  // Netted (simulation.js: a low drive from the front court often catches the tape): it meets the net below the top.
  if(netted)return finish(launch(angleThrough(pace,COURT.drag,COURT.net-.12),pace));
  const rise=.5*clamp((1.5-pos.z)/.6,0,1)**.4,from=pos.y*side;
  let make;
  if(rise<.04){
    // Flat or downward. 12-24 user: a mistimed drive no longer floats up - it keeps the shape, only weaker and shorter.
    const attack=clamp((pos.z-COURT.net-.03)/.45,0,1);
    // 12-24 user drawing: from 1.5-1.6 m it skims the tape at about 1.55 m rather than lifting to clear it.
    make=(v,d)=>launch(Math.max(-.6-3.8*power*attack,angleThrough(v,d,COURT.net+.04)),v,d);
  }else make=(v,d)=>{
    // Lowest take-off whose highest point is `rise` of the way along the flight, still clearing the net.
    const part=a=>{const f=fly(launch(a,v,d));return (f.apex-from)/Math.max(.1,f.land-from);};
    let low=-6,high=40;
    if(part(low)<rise)for(let i=0;i<12;i++){const a=(low+high)/2;if(part(a)<rise)low=a;else high=a;}
    else high=low;
    const shot=launch(high,v,d);
    return fly(shot).net<COURT.net+.06?launch(angleThrough(v,d,COURT.net+.06),v,d):shot;
  };
  const ok=shot=>fly(shot).land>=land,ceilingOf=q=>55*(.9+.1*q);
  // 12-24 user: a rising drive peaks no higher than 2.2 m. Met low close to the net it must climb steeply to clear
  // the tape, and at drive pace that climb carries it to 2.5 m; the drawn flight is a slower, lighter one
  // (about 55-75 km/h) that lifts over the tape and turns over by 2.2 m. Lightest drag from the normal one
  // down that can do it, at the pace that carries it to the landing.
  function lowered(shot){
    if(rise<.04||fly(shot).top<=DRIVE_TOP+.05)return shot;
    for(let d=COURT.drag;d>=.08;d-=.02){
      const at=v=>launch(angleThrough(v,d,COURT.net+.04),v,d);
      let low=6,high=shot.speed;if(fly(at(high)).land<land)continue;
      for(let i=0;i<14;i++){const v=(low+high)/2;if(fly(at(v)).land<land)low=v;else high=v;}
      const best=at(high);if(fly(best).top<=DRIVE_TOP+.05)return best;
    }
    return shot;
  }
  if(soft){
    // 12-24 user: an off-time drive (BAD / EARLY / LATE) comes off weak - the slowest pace from its own, at most 30 m/s (108 km/h),
    // that carries to its landing opened from its shape by no more than 0.2 m above a high contact (or the tape),
    // so it neither floats nor flies hard. Then settled with drag.
    // A rising (low-contact) drive keeps its own shape and is only struck as hard as that shape needs.
    if(rise>=.04){const v=slowest(Math.min(pace,30),ceilingOf(quality),v=>ok(make(v,COURT.drag)));return finish(lowered(settle(d=>make(v,d))));}
    const cap=Math.max(pos.z,COURT.net+.1)+.2;
    const opened=v=>{let a=make(v,COURT.drag).angle;
      if(!ok(launch(a,v))){let low=a,high=45;for(let i=0;i<14;i++){const m=(low+high)/2;if(ok(launch(m,v)))high=m;else low=m;}a=high;}
      return launch(a,v);};
    const v=slowest(Math.min(pace,30),ceilingOf(quality),v=>fly(opened(v)).top<=cap),a=opened(v).angle;
    return finish(settle(d=>launch(a,v,d)));
  }
  // 12-24: drives now reach the back line, so many meet the 55 m/s ceiling - a less clean contact meets a lower one.
  const ceiling=ceilingOf(quality);
  let shot=make(slowest(Math.min(pace,ceiling),ceiling,v=>ok(make(v,COURT.drag))),COURT.drag);
  if(!ok(shot)){
    let low=.02,high=COURT.drag;
    for(let i=0;i<12;i++){const d=(low+high)/2;if(ok(make(shot.speed,d)))low=d;else high=d;}
    shot=make(shot.speed,low);
  }
  return finish(lowered(settle(d=>make(shot.speed,d),shot.drag)));
  function finish(shot){return {...shot,prediction:trace({...pos,vx:shot.vx,vy:shot.vy,vz:shot.vz,drag:shot.drag,brake:shot.brake,early:shot.early,dive:shot.dive||0,diveAt:shot.diveAt||0,dir:side},1/120)};}
}
// Clears - overhead, underarm (lift) and the long serve (12-24 user): the highest point is never above 5 m.
// Power raises it from 4.2 m to 5 m. The steepest flight that peaks within that height and carries to the
// target, on the normal drag: the lowest pace for each angle (the old angle table could pick a 70 degree,
// 247 km/h underarm clear peaking at 9.3 m when a mistimed one fell short of its range at the usual angles).
export const CLEAR_TOP = 5;
const clearTop = power => CLEAR_TOP - .8*(1-clamp(power,0,1));
function lob(pos,target,height){
  const dx=target.x-pos.x,dy=target.y-pos.y,distance=Math.hypot(dx,dy)||1,side=Math.sign(dy)||1;
  const launch=(a,v)=>{const r=a*Math.PI/180,h=v*Math.cos(r);return {vx:h*dx/distance,vy:h*dy/distance,vz:v*Math.sin(r),speed:v,angle:a,drag:COURT.drag,brake:0,early:false,dir:side};};
  const fly=s=>{const b={...pos,vx:s.vx,vy:s.vy,vz:s.vz,drag:COURT.drag,brake:0,dir:side};let top=b.z;
    for(let i=0;i<1200&&b.z>0;i++){integrate(b,1/120);if(b.z>top)top=b.z;}return {top,reach:Math.hypot(b.x-pos.x,b.y-pos.y)};};
  const speedFor=a=>{let lo=2,hi=90;for(let i=0;i<16;i++){const v=(lo+hi)/2;if(fly(launch(a,v)).reach<distance)lo=v;else hi=v;}return hi;};
  let lo=0,hi=80;
  for(let i=0;i<14;i++){const a=(lo+hi)/2;if(fly(launch(a,speedFor(a))).top<=height)lo=a;else hi=a;}
  const shot=launch(lo,speedFor(lo));
  return {...shot,prediction:trace({...pos,vx:shot.vx,vy:shot.vy,vz:shot.vz,drag:shot.drag,brake:0,dir:side},1/120)};
}
export function shotVelocity(pos, target, type, power = .7, impact = null) {
  // The ball handed in may still carry the last smash's end bend (dive) - a new stroke starts without it.
  if (pos.dive) pos = {...pos, dive: 0, diveAt: 0};
  type=({jump:'smash',jumpDrop:'drop',serveShort:'net',serveLong:'lift'})[type]||type;
  if(impact && ['smash','drive','slice','block','drop','clear'].includes(type))
    return impactFlight(pos,target,type,clamp(power,0,1),impact);
  if(type==='clear'||type==='lift')return lob(pos,target,clearTop(power));
  if(type==='net'&&impact?.hairpin)return hairpinFlight(pos,target,impact);
  // 같은 항력 적분기로 사전 궤적을 계산합니다. 단순 직선 에임으로 인한 상시 네트/아웃을 방지하며,
  // 도달 거리와 네트 여유를 함께 평가합니다. 파워는 목표 깊이와 출발 속도/각도 선택에 반영합니다.
  const dx=target.x-pos.x,dy=target.y-pos.y,distance=Math.hypot(dx,dy);
  const loft = 34 + 18*clamp(power,0,1);
  const angles={smash:[-22,-16,-12,-8,-4,0],clear:[loft,loft-6,loft-12,26],drive:[-2,0,1,2],drop:[-18,-12,-8,-4,0,4,8,12,16,20,26,32,40],slice:[-8,-4,0],lift:[50,58,65,70],net:[30,40,50,60],push:[-25,-18,-12,-8,-4],block:[8,16,25,35,45]};
  let best=null;
  for(const deg of angles[type]||angles.clear) {
    const angle=deg*Math.PI/180; let lo=2,hi=type==='smash'?83:75;
    for(let j=0;j<13;j++) {
      const speed=(lo+hi)/2,h=Math.cos(angle)*speed;
      const result=trace({...pos,vx:dx/distance*h,vy:dy/distance*h,vz:Math.sin(angle)*speed},1/120);
      const range=Math.hypot(result.x-pos.x,result.y-pos.y);
      if(range<distance)lo=speed;else hi=speed;
    }
    const speed=(lo+hi)/2,h=Math.cos(angle)*speed;
    const velocity={vx:dx/distance*h,vy:dy/distance*h,vz:Math.sin(angle)*speed};
    const result=trace({...pos,...velocity});
    const clearance=(result.netHeight??-10)-COURT.net;
    const error=Math.hypot(result.x-target.x,result.y-target.y);
    const preferred=type==='clear'?loft:type==='lift'?60:type==='drive'?0:type==='push'?-12:20;
    const shape=type==='drop'?Math.abs(clearance-.15)*3:type==='smash'?result.time*5:Math.abs(deg-preferred)*.015;
    const score=error*20+(clearance<.06?100+Math.abs(clearance)*100:0)+shape;
    if(type==='drop' && error<.05 && clearance>=.06 && clearance<=.27)return {...velocity,speed,score,prediction:result,angle:deg};
    if(type==='clear' && error<.05 && clearance>.1)return {...velocity,speed,score,prediction:result,angle:deg};
    if(!best||score<best.score) best={...velocity,speed,score,prediction:result,angle:deg};
  }
  return best;
}
// 12-24 user: a hairpin by timing. PERFECT hugs the tape (3 cm over) and drops off it; GOOD stays close (10 cm); BAD /
// EARLY / LATE float a little (22 cm) - from low down (simulation.js HAIRPIN_LOW) and struck hard (power over 0.6),
// high (45 cm). It crosses at the top of its arc - the lowest take-off that clears that height - at the slowest pace
// that still reaches its landing (power sets that, 0.8-1.5 m; unchanged).
export const HAIRPIN_OVER = {PERFECT: .03, GOOD: .10, rest: .22, high: .45};
function hairpinFlight(pos, target, {grade='PERFECT', power=.5, low=false}) {
  const dx=target.x-pos.x,dy=target.y-pos.y,distance=Math.hypot(dx,dy)||1,side=Math.sign(dy)||1,land=Math.abs(target.y);
  const over=grade==='PERFECT'?HAIRPIN_OVER.PERFECT:grade==='GOOD'?HAIRPIN_OVER.GOOD:low&&power>.6?HAIRPIN_OVER.high:HAIRPIN_OVER.rest;
  const h=COURT.net+over;
  const make=(a,v,dive=0)=>{const r=a*Math.PI/180,hz=v*Math.cos(r);return {vx:hz*dx/distance,vy:hz*dy/distance,vz:v*Math.sin(r),speed:v,angle:a,drag:COURT.drag,brake:0,early:false,dive,diveAt:0,dir:side};};
  const fly=s=>{const b={...pos,...s};let net=-1,floor=0;
    for(let i=0;i<1200&&b.z>0;i++){const y=b.y,z=b.z;integrate(b,1/120);if(y*b.y<=0&&y!==b.y)net=z+(b.z-z)*(-y/(b.y-y));if(b.z<=0)floor=(y+(b.y-y)*z/(z-b.z))*side;}
    return {net,floor};};
  const through=(v,dive=0)=>{let lo=-30,hi=85;for(let i=0;i<18;i++){const a=(lo+hi)/2;if(fly(make(a,v,dive)).net<h)lo=a;else hi=a;}return make(hi,v,dive);};
  let lo=1,hi=20;for(let i=0;i<18;i++){const v=(lo+hi)/2;if(fly(through(v)).floor<land)lo=v;else hi=v;}
  let shot=through(hi);
  // Still deep at its slowest (over the tape from low down): it drops off the tape (dive from the net) - not a quicker
  // take-off on more drag, which would make a soft one leave faster than a firm one.
  if(fly(shot).floor>land+.03){let a=0,b=400;for(let i=0;i<16;i++){const k=(a+b)/2;if(fly(through(hi,k)).floor>land)a=k;else b=k;}shot=through(hi,b);}
  return {...shot,prediction:trace({...pos,...shot},1/120)};
}
export function groundWinner(ball, lastHit) {
  const inside=Math.abs(ball.x)<=COURT.halfWidth+.02 && Math.abs(ball.y)<=COURT.halfLength+.02;
  return inside ? (ball.y<0?1:0) : 1-lastHit;
}
export function matchWon(scores, target) { return Math.max(...scores)>=target && Math.abs(scores[0]-scores[1])>=2 || Math.max(...scores)>=target+9; }
