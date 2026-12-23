import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,defaults,readSwing,contactQuality,smashLanding} from '../game/rules/simulation.js';
import {trace,integrate,shotVelocity} from '../game/rules/physics.js';
const stroke=(dx,dy,z,net=false)=>readSwing([{x:0,y:0,t:0},{x:dx,y:dy,t:150}],.15,z,net);
function strikeAt(type,power,error,y=-3,z=2.4,roll=.99){
 const game=createMatch({...defaults},()=>roll),s=game.s;game.start();   // .99: no mishit (12-04) - flight shapes only
 Object.assign(s.players[0],{x:0,y:y-.45});
 Object.assign(s,{phase:'rally',last:2,ball:{x:0,y,z,vx:0,vy:0,vz:0},plan:{actor:0,human:{at:.065-error}}});
 const radius=60*power;
 const points=type==='cut'?Array.from({length:25},(_,i)=>{
  const angle=Math.PI*i/24;return {x:radius*Math.sin(angle),y:radius*(1-Math.cos(angle)),t:i*6};
 }):[{x:0,y:0,t:0},{x:type==='drive'?120*power:0,y:type==='smash'||type==='drop'?120*power:type==='clear'?-120*power:0,t:144}];
 game.swing('fore',points,.144);
 for(let i=0;i<12&&!s.lastShot;i++)game.tick(1/120);
 assert.ok(s.lastShot);
 return {game,shot:s.lastShot,landing:trace(s.ball)};
}
test('player impact feedback grades contact and records just the first two metres of real flight',()=>{
 for(const [error,grade] of [[0,'PERFECT'],[.12,'PERFECT'],[.14,'GOOD'],[.31,'GOOD'],[.43,'BAD']]){
  const {game,shot}=strikeAt('smash',.8,error,-4,2.3);
  const trail=shot.trail;
  assert.equal(trail.grade,grade);
  assert.deepEqual(trail.points[0],game.s.players[0].hit);
  for(let i=0;i<120&&trail.endedAt==null;i++)game.tick(1/120);
  assert.equal(trail.distance,2);
  const arc=trail.points.slice(1).reduce((sum,p,i)=>{
   const a=trail.points[i];return sum+Math.hypot(p.x-a.x,p.y-a.y,p.z-a.z);
  },0);
  assert.ok(arc>1.99&&arc<=2+1e-7);
  const end={...trail.points.at(-1)};
  for(let i=0;i<30;i++)game.tick(1/120);
  assert.deepEqual(trail.points.at(-1),end);
 }
 const g=createMatch({...defaults});g.start();g.swing('fore',[{x:0,y:0,t:0}],.1);
 assert.equal(g.s.lastShot.trail,undefined);
});

test('a net fault stops the impact trail at the net before the distance limit',()=>{
 const {game,shot}=strikeAt('drive',.5,.32,-.4,1.1);
 const ball=game.s.ball;
 Object.assign(ball,{vx:0,vy:5,vz:0});
 for(let i=0;i<120&&game.s.phase==='rally';i++)game.tick(1/120);
 assert.ok(shot.trail.distance<2&&shot.trail.endedAt!=null);
 assert.ok(Math.abs(shot.trail.points.at(-1).y)<1e-7);
});

test('one smash from the rear court: power scales pace, clean contact beats the same mistimed swing',()=>{
 for(const y of [-6,-5,-4]){
  const light=strikeAt('smash',.65,0,y,2.3),hard=strikeAt('smash',1,0,y,2.3),late=strikeAt('smash',1,.28,y,2.3);
  assert.equal(light.shot.type,'smash');assert.ok(light.shot.angle<0&&hard.shot.angle<0);
  assert.ok(hard.shot.speed>light.shot.speed*1.15&&hard.shot.speed>late.shot.speed);
  for(const strike of [light,hard,late])assert.ok(strike.landing.netHeight>1.524&&strike.landing.netHeight<2.01);
 }
});
// Landing past the net from every hit position the user gave (2026-11-28): power and impact
// must reach both ends of each range.
const within=(v,[a,b],why)=>assert.ok(v>=a-.06&&v<=b+.06,`${why}: ${v.toFixed(2)} not in ${a}-${b}`);
// 12-24 user: every clear - overhead, underarm, long serve, human or AI, any timing - peaks at 5 m at most, and
// a mistimed underarm clear from defence is no longer a 247 km/h shot up to 9.3 m.
// 12-24 user: a PERFECT drop from the rear court (within 1.2 m of the back line) comes off a little faster, same landing.
test('a PERFECT drop from the back of the court is a little faster and lands at the same spot',()=>{
 const drop=(error,y)=>{const game=createMatch({...defaults},()=>.99),s=game.s;game.start();Object.assign(s.players[0],{x:0,y:y-.45});
  Object.assign(s,{phase:'rally',last:2,ball:{x:0,y,z:2.4,vx:0,vy:0,vz:0},plan:{actor:0,human:{at:.065-error}}});
  game.swing('fore',[],.1,{force:{type:'drop',power:1}});for(let i=0;i<12&&!s.lastShot;i++)game.tick(1/120);
  assert.equal(s.lastShot.type,'drop');return {speed:s.lastShot.speed,landing:trace(s.ball)};};
 // The extra 15% is on the drop's own pace (it was on a pace before its slow-down - up to 83% faster).
 for(const y of [-6.3,-5.8]){
  const at=crisp=>shotVelocity({x:0,y,z:2.4},{x:0,y:.8},'drop',1,{quality:1,error:0,grade:'PERFECT',crisp});
  const fast=at(true),plain=at(false);
  assert.ok(Math.abs(fast.speed/plain.speed-1.15)<.01,`${y}: ${fast.speed} vs ${plain.speed}`);
  assert.ok(Math.abs(fast.prediction.y-plain.prediction.y)<.1&&fast.prediction.netHeight>1.54);
  const played=drop(0,y);assert.ok(Math.abs(played.speed/3.6/(shotVelocity({x:0,y,z:2.4},{x:0,y:played.landing.y},'drop',1,{quality:1,error:0,grade:'PERFECT',crisp:false}).speed)-1.15)<.03,`played ${y}`);
 }
 const mid=drop(0,-4.2);assert.ok(Math.abs(mid.speed/3.6/shotVelocity({x:0,y:-4.2,z:2.4},{x:0,y:mid.landing.y},'drop',1,{quality:1,error:0,grade:'PERFECT',crisp:false}).speed-1)<.03);   // only from the rear court
});
// 12-24 user: a drop drops off sharply (no floating) - PERFECT just over the net, GOOD nearer the short service line,
// the rest a little past it; the pace differs only slightly.
test('drops by timing: PERFECT at the net, GOOD towards the service line, the rest past it, falling steeply',()=>{
 for(const y of [-6,-4.5,-3])for(const [error,range] of [[0,[.6,1.02]],[-.15,[1.3,1.72]],[.3,[2.1,2.52]],[-.43,[2.1,2.52]]])for(const power of [.15,.55]){
  const r=strikeAt('drop',power,error,y,2.3);assert.equal(r.shot.type,'drop');
  within(r.landing.y,range,`drop ${y} ${error} ${power}`);
  assert.ok(r.landing.apex<=2.3+.15&&r.landing.netHeight>1.524&&r.landing.netHeight<1.8,`${y} ${error}: apex ${r.landing.apex} net ${r.landing.netHeight}`);
  assert.ok(r.landing.time<1.05,`quick ${y} ${error}: ${r.landing.time}`);
  if(error===0){const b={...r.game.s.ball};while(b.z>0)integrate(b,1/480);assert.ok(Math.atan2(-b.vz,Math.abs(b.vy))*180/Math.PI>=60,`steep ${y}`);}
 }
});
// 12-24 user: the shorter the clear, the likelier the smash that answers it wins.
test('a smash off a short clear has a higher kill chance than one off a clear to the back line',()=>{
 const after=(depth,type='clear')=>{const game=createMatch({...defaults},()=>.99),s=game.s;game.start();Object.assign(s.players[0],{x:0,y:-4.65});
  Object.assign(s,{phase:'rally',last:2,lastShot:{id:2,type,depth,power:1,at:0},ball:{x:0,y:-4.2,z:2.4,vx:0,vy:0,vz:0},plan:{actor:0,human:{at:.065}}});
  game.swing('fore',[],.1,{force:{type:'smash',power:1}});for(let i=0;i<12&&s.lastShot.id!==0;i++)game.tick(1/120);
  assert.equal(s.lastShot.type,'smash');return s.lastShot.kill;};
 const back=after(6.6),mid=after(5),short=after(4);
 assert.ok(back<mid&&mid<short&&short-back>.15,`${back} ${mid} ${short}`);
 assert.equal(after(4,'drive'),back);   // only a clear (overhead or underarm) counts
});
test('every clear peaks at 5 m at most and lands where it was aimed',()=>{
 for(const type of ['clear','lift','serveLong'])for(const y of [-6.5,-3.5,-1])for(const z of [.4,1.4,2.6])for(const ty of [4,6.6])for(const p of [0,1])
  for(const impact of type==='clear'?[null,{quality:.4,error:.3}]:[null]){
   const v=shotVelocity({x:0,y,z},{x:1,y:ty},type,p,impact),b={x:0,y,z,vx:v.vx,vy:v.vy,vz:v.vz,drag:v.drag??.22,brake:0,dir:1};let top=z;
   while(b.z>0){integrate(b,1/120);top=Math.max(top,b.z);}
   assert.ok(top<=5.01&&Math.abs(b.y-ty)<.25&&v.speed<70,`${type} ${y} ${z} -> ${ty} ${p}: top ${top} land ${b.y} speed ${v.speed}`);
  }
});
test('smash and clear from -6 to -4 m reach both ends of their landing ranges',()=>{
 for(const y of [-6,-5,-4]){
  // 12-24 user: a smash lands by where it is struck - PERFECT 4.75 m from the back line, closer in shorter (2 m from
  // 1.5 m); GOOD 0.9 m and off-time 1.3 m deeper, slower. Power sets the pace, not the length.
  const weak=strikeAt('smash',.6,0,y,2.3),full=strikeAt('smash',1,0,y,2.3),good=strikeAt('smash',1,-.15,y,2.3),late=strikeAt('smash',1,.3,y,2.3);
  const at=smashLanding(-y);
  within(full.landing.y,[at-.05,at+.05],`full smash ${y}`);within(weak.landing.y,[at-.05,at+.05],`weak smash ${y}`);
  within(good.landing.y,[at+.85,at+.95],`good smash ${y}`);within(late.landing.y,[Math.min(6.55,at+1.25),Math.min(6.6,at+1.35)],`late smash ${y}`);
  assert.ok(full.shot.speed>good.shot.speed&&good.shot.speed>late.shot.speed&&weak.shot.speed<full.shot.speed,`smash pace ${y}`);
  assert.ok(full.landing.netHeight>1.524&&full.landing.netHeight<1.62,`perfect smash skims the tape ${y}`);
  const short=strikeAt('clear',.1,0,y,2.25),long=strikeAt('clear',1,0,y,2.25);
  assert.equal(long.shot.type,'clear');
  // 12-24 user: clears by timing - PERFECT to the back line (power 0.1 still 6 m), GOOD 4.5-5 m, the rest within 4.5 m.
  within(short.landing.y,[6,6.1],`soft perfect clear ${y}`);within(long.landing.y,[6.5,6.6],`perfect clear ${y}`);
  within(strikeAt('clear',1,-.15,y,2.25).landing.y,[4.5,5],`good clear ${y}`);
  for(const error of [.15,.3])assert.ok(strikeAt('clear',1,error,y,2.25).landing.y<=4.5,`off clear ${y} ${error}`);
  // 12-24 user: every clear peaks at 5 m at most (was 6-8 m).
  within(short.landing.apex,[4.2,4.35],`short clear apex ${y}`);within(long.landing.apex,[4.85,5],`long clear apex ${y}`);
 }
});
// 12-24 user: a smash is a straight line - only the end bends over, gradually (no stall and drop); now and then
// even a good one catches the net.
test('a smash runs straight and bends over gently at the end; a small share are netted',()=>{
 for(const [y,z] of [[-6,2.3],[-6,2.65],[-4,2.3]]){
  const r=strikeAt('smash',1,0,y,z),b={...r.game.s.ball},slope=b.vz/b.vy,y0=b.y,z0=b.z,pts=[];
  while(b.z>0){integrate(b,1/480);pts.push({...b});}
  const end=pts.at(-1),span=end.y-y0,off=f=>{const p=pts.find(p=>p.y>=y0+f*span);return z0+slope*(p.y-y0)-p.z;};
  assert.ok(off(.5)<.08,`straight first half ${y} ${z}: ${off(.5)}`);
  const fall=Math.atan2(-end.vz,end.vy)*180/Math.PI;
  assert.ok(fall<=(y<-5?42:55),`gentle fall ${y} ${z}: ${fall}`);
  assert.ok(Math.hypot(end.vx,end.vy,end.vz)*3.6>=50,`no stall ${y} ${z}`);
 }
 const caught=strikeAt('smash',1,0,-5,2.3,.01);
 assert.ok(caught.landing.netHeight<1.524,`netted smash ${caught.landing.netHeight}`);
});
// 12-24 user: a PERFECT hairpin hugs the tape and drops off it, GOOD stays close, the rest float a little - and from low
// down struck hard, high. Its length (power) is unchanged.
test('hairpins by timing: PERFECT hugs the tape, GOOD close, the rest float (high when hard from low down)',()=>{
 const pin=(power,error,y,z)=>{const game=createMatch({...defaults},()=>.99),s=game.s;game.start();Object.assign(s.players[0],{x:0,y:y-.45});
  Object.assign(s,{phase:'rally',last:2,ball:{x:0,y,z,vx:0,vy:0,vz:0},plan:{actor:0,human:{at:.065-error}}});
  game.swing('fore',[],.1,{force:{type:'net',power}});for(let i=0;i<12&&!s.lastShot;i++)game.tick(1/120);
  assert.equal(s.lastShot.type,'net');return trace(s.ball);};
 for(const [y,z] of [[-1,1],[-1.5,.5],[-.6,1.2]])for(const power of [.2,.9]){
  const over=error=>pin(power,error,y,z).netHeight-1.524;
  const perfect=over(0),good=over(-.2),late=over(.3);
  assert.ok(perfect>.01&&perfect<.05,`perfect ${y} ${z} ${power}: ${perfect}`);
  assert.ok(good>.08&&good<.12,`good ${y} ${z} ${power}: ${good}`);
  assert.ok(late>(z<.8&&power>.6?.4:.2)&&late<(z<.8&&power>.6?.5:.25),`late ${y} ${z} ${power}: ${late}`);
  const l=pin(power,0,y,z).y;assert.ok(l>.7&&l<1.45,`length ${l}`);
 }
});
// 12-24 (user): a drive is a hard, nearly flat stroke from 3-5 m that lands from 4.5 m to the back line (was 3-6 m).
// 12-24 (user): the timing sets a drive's length from anywhere - PERFECT at full power to the back line, GOOD about
// 5 m, BAD / EARLY / LATE about 4 m. The contact height sets its shape: from 1.85 m flat or downward, lower it rises
// and peaks past the net.
test('drives: PERFECT to the back line, GOOD about 5 m, off-time about 4 m, from any position and height',()=>{
 for(const y of [-5,-3,-2])for(const z of [1.85,1.4,1.1]){
  const at=error=>strikeAt('drive',1,error,y,z);
  const perfect=at(0);within(perfect.landing.y,[6.4,6.65],`perfect ${y} ${z}`);assert.ok(perfect.shot.speed<200);
  within(at(-.15).landing.y,[4.7,5.3],`good ${y} ${z}`);
  for(const error of [.15,.3])within(at(error).landing.y,[3.8,4.4],`off ${y} ${z} ${error}`);
  const f=flightOf(perfect.game.s.ball);
  assert.ok(f.net>=1.55&&f.net<=2.0,`net ${y} ${z}: ${f.net}`);
  if(z>=1.85)assert.ok(perfect.shot.angle<=0);else assert.ok(f.apex>0,`apex ${y} ${z}: ${f.apex}`);
 }
});
// 12-24 (user drawings, front court and high contacts): from 1.57 m a drive skims the tape level; from 2.0 m a weak
// (non-smash) drive curves down to 4-6 m; met under 1.0 m within 2.5 m of the net it often catches the net.
test('drives from the front court: level from 1.57 m, 4-6 m from 2.0 m, and a low one often netted',()=>{
 // Keyboard drive key: in the front court a mouse swing reads as other strokes, the key always plays a drive.
 const key=(error,y,z,rng=.99)=>{const game=createMatch({...defaults},()=>rng),s=game.s;game.start();Object.assign(s.players[0],{x:0,y:y-.45});
  Object.assign(s,{phase:'rally',last:2,ball:{x:0,y,z,vx:0,vy:0,vz:0},plan:{actor:0,human:{at:.065-error}}});
  game.swing('fore',[],.1,{force:{type:'drive',power:1}});for(let i=0;i<12&&!s.lastShot;i++)game.tick(1/120);
  assert.equal(s.lastShot.type,'drive');return {game,landing:trace(s.ball)};};
 const level=key(0,-1,1.57),f=flightOf(level.game.s.ball);
 assert.ok(f.net>1.524&&f.net<1.6&&f.top<1.62,`level: net ${f.net} top ${f.top}`);within(level.landing.y,[6.4,6.65],'level');
 for(const error of [0,-.15,.3]){const high=key(error,-1.9,2.05);assert.ok(high.game.s.lastShot.angle<=0);within(high.landing.y,[3.8,6.05],`high ${error}`);}
 assert.ok(key(0,-2,.8,.1).landing.netHeight<1.524,'netted');const over=key(0,-2,.8,.99);assert.ok(over.landing.netHeight>1.524,'over');
 {const f=flightOf(over.game.s.ball);assert.ok(f.top<=2.3&&over.landing.y>6.3,`low front drive peaks by 2.2 m: ${f.top} -> ${over.landing.y}`);}
});
// 12-24 (user's drawings): a long, low rise whose highest point is just past the net (0.2-0.7 m), then a round fall
// that still carries the shuttle forward at least a metre - not braked to the floor right after the top.
test('cuts struck below the tape are slow, peak just past the net and come down in one round curve',()=>{
 for(const y of [-5,-4,-3])for(const z of [1.0,1.4])for(const power of [.22,.6,1]){
  const cut=strikeAt('cut',power,0,y,z),f=flightOf(cut.game.s.ball);
  // A cut loses speed all the way (its brake fades in from 2 m before the net), so it may leave up to 130 km/h.
  assert.ok(cut.shot.speed<130,`speed ${cut.shot.speed}`);
  assert.ok(f.net>=1.55&&f.net<=2.0&&f.apex>=.15&&f.apex<=.9&&f.land-f.apex>=1&&f.bend<=1.8,`${y} ${z} ${power}: net ${f.net} apex ${f.apex} land ${f.land} bend ${f.bend}`);
  within(cut.landing.y,z<1.25?[2.6,5]:[1,3.5],`cut ${y} ${z} ${power}`);
 }
});
test('an early cut graded GOOD floats but stays at or below 2.0 m over the net, even from a high contact',()=>{
 for(const y of [-5,-4,-3])for(const z of [1.1,1.8,1.95])for(const power of [.3,1]){
  const early=strikeAt('cut',power,-.2,y,z);assert.equal(early.game.grade(-.2),'GOOD');
  assert.ok(early.landing.netHeight>1.524&&early.landing.netHeight<=2.0,`${y} ${z} ${power}: ${early.landing.netHeight}`);
 }
});
test('a smash swung at a shuttle at or above 2.0 m stays a smash at a lower contact',()=>{
 const hard=[{x:0,y:0,t:0},{x:0,y:110,t:120}];
 assert.equal(readSwing(hard,.12,1.85,false,2.1).type,'smash');assert.equal(readSwing(hard,.12,1.85,false,1.95).type,'drive');
 const game=createMatch({...defaults}),s=game.s;game.start();
 Object.assign(s.players[0],{x:0,y:-5.45});
 Object.assign(s,{phase:'rally',last:2,ball:{x:0,y:-5,z:2.05,vx:0,vy:0,vz:-5},plan:{actor:0,human:{at:.065}}});
 game.swing('fore',hard,.12);for(let i=0;i<12&&!s.lastShot;i++)game.tick(1/120);
 assert.equal(s.lastShot.type,'smash');assert.ok(s.players[0].hit.z<2.0&&s.lastShot.angle<=0);
 const r=trace(s.ball);assert.ok(r.netHeight>1.524&&r.y>=3.9&&r.y<=6.1);
});
// bend: the sharpest turn of the path against gravity alone (1 = a free flight; a brake past the net bent it 3-7 times harder).
function flightOf(ball){
 const b={...ball},side=Math.sign(b.vy)||1;let net=null,top=b.z,apex=b.y*side,bend=0;
 for(let i=0;i<900&&b.z>0;i++){const y=b.y,z=b.z,vh=Math.hypot(b.vx,b.vy),vz=b.vz;integrate(b,1/120);if(y*b.y<=0&&y!==b.y)net=z+(b.z-z)*(-y/(b.y-y));if(b.z>top){top=b.z;apex=b.y*side;}
  const ah=(Math.hypot(b.vx,b.vy)-vh)*120,az=(b.vz-vz)*120;bend=Math.max(bend,Math.abs(vh*az-vz*ah)/Math.max(Math.hypot(vh,vz),.5)/9.81);}
 return {net,top,apex,land:b.y*side,bend};
}
test('drives from 2-5 m land 3.6-6.6 m past the net at any power or timing',()=>{
 for(const y of [-5,-3.5,-2])for(const z of [1.4,1.85])for(const power of [.3,.85])for(const error of [0,.28]){
  const d=strikeAt('drive',power,error,y,z);assert.equal(d.shot.type,'drive');
  assert.ok(d.landing.netHeight>1.524&&d.landing.y>=3.6&&d.landing.y<=6.65,`${y} ${z} ${power} ${error} -> ${d.landing.y}`);
 }
});
test('drive trajectory responds to impact timing, racket power and a low defensive contact',()=>{
 // Drive band 1.25-2.0 m: above the tape a clean drive leaves flat or downward.
 const clean=strikeAt('drive',.85,0,-3,1.9),mistimed=strikeAt('drive',.85,.45,-3,1.9),soft=strikeAt('drive',.3,0,-3,1.9);
 // 12-24 user: a mistimed drive does not float up - same flat shape, weaker and shorter.
 assert.ok(clean.shot.angle<=0&&mistimed.shot.angle<=0&&mistimed.landing.y<clean.landing.y-1);
 assert.ok(clean.shot.speed>mistimed.shot.speed&&clean.shot.speed>soft.shot.speed);
 const defensive=strikeAt('drive',.85,0,-3,1.1);assert.ok(defensive.shot.angle>0&&defensive.landing.netHeight>1.524);
});
test('cuts from three to five metres: attacking by timing, defensive 2.6-5 m; a defensive one can float, a late BAD one nets',()=>{
 for(const y of [-3,-4,-5])for(const z of [1.1,1.8]){
  const short=strikeAt('cut',.30,0,y,z),deep=strikeAt('cut',.85,0,y,z);
  assert.equal(short.shot.type,z<1.25?'block':'slice');
  // 12-24 (user): a defensive cut lands 2.6 m when short, 4 m usually and 5 m when long (was 1-3 m).
  // 12-24 (user): an attacking cut lands by timing - PERFECT close to the net (0.7-1.2 m), GOOD about the service
  // line (1.6-2.1 m), the rest past it (2.3-2.8 m); power within each (was 1-3.5 m by power).
  if(z<1.25)assert.ok(short.landing.y>=2.55&&deep.landing.y<=5.05&&deep.landing.y-short.landing.y>1);
  else{
   within(short.landing.y,[.65,1.25],`perfect cut ${y}`);within(deep.landing.y,[.65,1.25],`perfect cut ${y}`);assert.ok(deep.landing.y>short.landing.y+.15);
   within(strikeAt('cut',.85,-.2,y,z).landing.y,[1.55,2.15],`good cut ${y}`);
  }
  assert.ok(short.landing.netHeight>1.524&&deep.landing.netHeight>1.524);
  // Defensive cut climbs over the tape; the attacking cut (1.25-2.0 m) leaves nearly straight.
  // (12-24: the defensive cut's rise is long and low, about 10-16 degrees)
  assert.ok(z<1.25?deep.shot.angle>8:Math.abs(deep.shot.angle)<6);
  const early=strikeAt('cut',.85,-.45,y,z),late=strikeAt('cut',.85,.45,y,z);
  // A BAD early defensive cut floats; an attacking one never climbs or floats (12-24 user) - it lands past the service line.
  if(z<1.25)assert.ok(early.landing.netHeight>deep.landing.netHeight+.25);
  else{within(early.landing.y,[2.25,2.85],`bad cut ${y}`);assert.ok(early.landing.netHeight<1.524+.25&&early.landing.apex<=z+.1,`bad cut flat ${y}`);}
  // 12-04 five grades: a slightly late cut (BAD, up to 0.18 s) still clears the tape.
  for(const error of [.08,.12,.18]){const fair=strikeAt('cut',.85,error,y,z);assert.ok(fair.landing.netHeight>1.524,`${y} ${z} ${error}`);}
  const {game}=late;
  for(let i=0;i<360&&game.s.phase==='rally';i++)game.tick(1/120);
  assert.deepEqual(game.s.score,[0,1]);assert.match(game.s.feedback,/네트/);
 }
});
test('shot preview and release agree at the displayed power and height boundaries',()=>{
 // Smash only from 2.0 m; a hard downward swing between 1.55 and 2.0 m is an attacking drive.
 for(const [dy,z,expected] of [[71,2.0,'drop'],[72,2.0,'smash'],[72,1.99,'drive'],[71,1.6,'drop'],[-48,1.55,'clear'],[-47,1.54,'block'],[-48,1.54,'lift']]){
  const slow=readSwing([{x:0,y:0,t:0},{x:0,y:dy,t:900}],.9,z,false);
  assert.equal(slow.type,expected);assert.equal(stroke(0,dy,z).type,expected);
  assert.equal(slow.power,Math.abs(dy)/120);
 }
});
test('played drops skim the net and powered clears climb and land progressively deeper',()=>{
 function flight(dy){
  const game=createMatch({...defaults}),s=game.s;game.start();
  Object.assign(s.players[0],{x:0,y:-4.45});
  Object.assign(s,{phase:'rally',last:2,ball:{x:0,y:-4,z:2.25,vx:0,vy:0,vz:0},plan:{actor:0,human:{at:.065}}});
  const path=[{x:0,y:0,t:0},{x:0,y:dy,t:150}],preview=game.preview(path,.15);
  game.swing('fore',path,.15);
  for(let step=0;step<12&&!s.lastShot;step++)game.tick(1/120);
  assert.equal(s.lastShot.type,preview.type);assert.equal(s.lastShot.power,preview.power);
  const live=trace(s.ball,1/120),forecast=trace(s.ball,1/80);
  assert.ok(Math.abs(live.y-forecast.y)<.05);
  return live;
 }
 const soft=flight(24),firm=flight(65),low=flight(-30),medium=flight(-72),high=flight(-120);
 for(const drop of [soft,firm]){
  assert.ok(drop.netHeight>1.524&&drop.netHeight<1.85);
  assert.ok(drop.y>0&&drop.y<1.98);assert.ok(drop.apex<2.6);
 }
 assert.ok(soft.y<firm.y);
 assert.ok(low.y<medium.y&&medium.y<high.y&&high.y<6.7);
 assert.ok(low.apex<medium.apex&&medium.apex<high.apex);
 assert.ok(high.time>low.time&&low.time>soft.time);
});
test('doubles gestures distinguish height, net position, continuous angle and curved paths',()=>{
 assert.equal(stroke(0,0,.85).type,'drive');assert.equal(stroke(0,0,.85,true).type,'net');
 assert.equal(stroke(-80,4,1.2,true).type,'crossNet');assert.equal(stroke(-80,4,1.2).type,'drive');
 assert.equal(stroke(5,24,2.28).type,'drop');assert.equal(stroke(35,100,2.28).type,'smash');
 assert.ok(stroke(72,100,2.28).aim>stroke(35,100,2.28).aim);
 assert.equal(stroke(2,-70,2.2).type,'clear');assert.equal(stroke(1,-96,.8).type,'lift');assert.equal(stroke(1,-20,.8).type,'block');
 const arc=Array.from({length:19},(_,i)=>({x:40*Math.cos(i*Math.PI/18),y:40*Math.sin(i*Math.PI/18),t:i*15}));
 assert.equal(readSwing(arc,.27,2,false).type,'slice');assert.equal(readSwing(arc,.27,.8,false).type,'block');
 assert.notEqual(readSwing([{x:0,y:0,t:0},{x:60,y:0,t:100},{x:60,y:60,t:200}],.2,2,false).type,'slice');
});
test('an early release waits for the incoming shuttle, a late release can hit now, and a distant one still misses',()=>{
 function release(x,y,vy){
  const game=createMatch({...defaults}),s=game.s;game.start();
  Object.assign(s.players[0],{x:0,y:-3});
  Object.assign(s,{phase:'rally',last:2,ball:{x,y,z:1.7,vx:0,vy,vz:0},plan:{actor:0,human:{at:.15}}});
  const path=[{x:0,y:0,t:0},{x:65,y:6,t:120}],preview=game.preview(path,.12);
  game.swing('fore',path,.12,{distance:.15});
  for(let i=0;i<30&&!s.lastShot;i++)game.tick(1/120);
  if(s.lastShot){assert.equal(s.lastShot.type,preview.type);assert.equal(s.lastShot.power,preview.power);}
  return s.lastShot;
 }
 const early=release(0,-1,-7);
 assert.ok(early.at>.065&&early.at<=.17);
 assert.equal(release(0,-3.44,-8).at,0);
 assert.equal(release(1.31,-2.7,0).id,0);
 assert.equal(release(2.7,-1,-7),null);
});

test('defence covers either sideline against an attack and can intercept a smash during the wind-up',()=>{
 function defend(type,speed,x,y=-2.7,vy=-2){
  const game=createMatch({...defaults}),s=game.s;game.start();
  Object.assign(s.players[0],{x:0,y:-3});
  Object.assign(s,{phase:'rally',last:2,lastShot:{id:2,type,speed},serviceFlight:false,
   ball:{x,y,z:1.1,vx:0,vy,vz:-1},plan:{actor:0,human:{at:.065}}});
  game.swing(x<0?'back':'fore',[{x:0,y:0,t:0},{x:0,y:-36,t:120}],.12);
  for(let i=0;i<24&&s.last!==0;i++)game.tick(1/120);
  return s.last===0?s.lastShot:null;
 }
 for(const sign of [-1,1]){
  assert.equal(defend('smash',160,sign*1.8)?.type,'block');
  assert.equal(defend('drive',95,sign*1.8)?.type,'block');
  assert.equal(defend('drive',42,sign*1.8),null);
  assert.equal(defend('drop',80,sign*1.8),null);
  assert.equal(defend('smash',160,sign*2.05),null);
  const crossing=defend('smash',160,sign*1.85,-2,-42);
  assert.ok(crossing?.at>0&&crossing.at<.065);
 }
});

// 12-04 five grades: GOOD (early) and BAD (late) within 0.18 s keep the course (without a mishit) and most of the
// pace; EARLY / LATE beyond that are clearly weaker.
test('an 80% drive keeps its chosen lateral course 180 ms either side of contact; early (GOOD) keeps most of its pace',()=>{
 const clean=strikeAt('drive',.8,0,-4,1.9);
 // EARLY / LATE are no faster than 180 ms off (both weak, about 4 m - 12-24 user).
 for(const error of [-.3,.3])assert.ok(strikeAt('drive',.8,error,-4,1.9).shot.speed<=1.05*strikeAt('drive',.8,error>0?.18:-.18,-4,1.9).shot.speed);
 for(const error of [-.18,.18]){
  const shot=strikeAt('drive',.8,error,-4,1.9);
  assert.equal(shot.shot.power,clean.shot.power);
  // 12-24 user: GOOD keeps a fair pace (about 5 m), BAD is weak (about 4 m).
  assert.ok(shot.shot.speed>=(error<0?.80:.5)*clean.shot.speed&&shot.shot.speed<clean.shot.speed);
  assert.ok(Math.abs(shot.landing.x-clean.landing.x)<.05);
  assert.ok(shot.landing.y<clean.landing.y-1);   // 12-24 user: off the PERFECT window a drive falls well short
 }
});

test('rackethand, physical reach, distinct timing speeds and jumping on a fixed return',()=>{
 function play(delay,far=false){
  const g=createMatch({...defaults}),s=g.s;g.start();const p=s.players[0];p.x=0;p.y=-3;
  Object.assign(s,{phase:'rally',last:2,ball:{x:far?2.8:.15,y:-2.55,z:1.97,vx:0,vy:-.75,vz:-.1},plan:{actor:0,human:{at:.065-delay}}});
  g.swing('fore',[{x:0,y:0,t:0}],.08);for(let i=0;i<10;i++)g.tick(1/120);
  return s;
 }
 const perfect=play(0),late=play(.3);assert.equal(perfect.last,0);assert.equal(perfect.lastShot.hand,'fore');assert.equal(perfect.lastShot.type,'drive');assert.ok(perfect.lastShot.speed>late.lastShot.speed);assert.equal(play(0,true).last,2);
 assert.ok(contactQuality(.12)>contactQuality(.13));
 const g=createMatch({...defaults});g.start();g.swing('fore',[],.1,{force:{type:'long',power:.8}});g.jump();for(let i=0;i<40;i++)g.tick(1/120);assert.ok(g.s.players[0].jump>.6);
 for(let i=0;i<80;i++)g.tick(1/120);assert.equal(g.s.players[0].jump,0);
});
test('doubles AI serves, receives, swaps service courts and honors the doubles sidelines',()=>{
 const g=createMatch({...defaults},()=>.43),s=g.s;g.start();
 assert.equal(s.players.length,4);assert.equal(s.receiver,2);g.swing('back',[{x:0,y:0,t:0}],.07);assert.equal(s.lastShot.hand,'back');
 for(let i=0;i<210&&s.last===0;i++)g.tick(1/120);assert.equal(s.last,2);
 Object.assign(s,{phase:'rally',ball:{x:2.9,y:4.6,z:.001,vx:0,vy:0,vz:-1},last:0,serviceFlight:false});g.tick(1/120);
 assert.deepEqual(s.score,[1,0]);for(let i=0;i<155;i++)g.tick(1/120);assert.equal(s.server,0);assert.ok(s.players[0].x<0);assert.equal(s.receiver,3);
 const x=s.players[0].x,initialWidth=s.settings.width;g.resize(7,15);assert.ok(Math.abs(s.players[0].x-x*7/initialWidth)<1e-8);assert.equal(s.settings.length,15);
});

test('the wider doubles alleys are playable on both sides and the sideline follows resizing',()=>{
 for(const width of [defaults.width,6.1]){
  for(const sign of [-1,1]){
   const game=createMatch({...defaults},()=>.5),s=game.s;
   game.start();s.server=2;s.deadline=3.5;game.resize(width,defaults.length);
   for(let i=0;i<220;i++)game.tick(1/120,{x:sign});
   assert.ok(Math.abs(s.players[0].x-sign*(width/2+.36))<1e-6);
   for(const [x,inCourt] of [[3.45,width>6.9],[width/2,true],[width/2+.06,false]]){
    Object.assign(s,{phase:'rally',last:0,serviceFlight:false,score:[0,0],
      ball:{x:sign*x,y:4,z:.001,vx:0,vy:0,vz:-1}});
    game.tick(1/120);
    assert.deepEqual(s.score,inCourt?[1,0]:[0,1]);
   }
  }
 }
});

test('opposing doubles server leaves a full preparation interval after players reset',()=>{
 const match=createMatch({...defaults},()=>.9),s=match.s;
 match.start();s.phase='point';s.server=2;s.deadline=s.time;match.tick(1/120);
 assert.equal(s.phase,'serve');
 const ready=s.time;
 for(let i=0;i<419;i++)match.tick(1/120);
 assert.equal(s.phase,'serve');assert.equal(s.ball.vz,0);
 for(let i=0;i<3;i++)match.tick(1/120);
 assert.equal(s.phase,'rally');assert.equal(s.lastShot.id,2);assert.ok(s.lastShot.at-ready>=3.5);
});
test('contact-height bands: smash from 2.0 m, attacking cut from 1.25 m',()=>{
 const arc=Array.from({length:19},(_,i)=>({x:40*Math.cos(i*Math.PI/18),y:40*Math.sin(i*Math.PI/18),t:i*15}));
 assert.equal(readSwing(arc,.27,1.25,false).type,'slice');assert.equal(readSwing(arc,.27,1.24,false).type,'block');
 assert.equal(readSwing(arc,.27,2.0,false).type,'slice');
 const hard=[{x:0,y:0,t:0},{x:0,y:110,t:120}];
 assert.equal(readSwing(hard,.12,2.5,false).type,'smash');assert.equal(readSwing(hard,.12,2.0,false).type,'smash');assert.equal(readSwing(hard,.12,1.9,false).type,'drive');
});
