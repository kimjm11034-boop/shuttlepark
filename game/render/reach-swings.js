// Shuttle Park: long-reach body A (arm 2/3) swings and the distance rules, ported from the motion study
// docs/racket-head/long-reach-swing-45.html (user 12-15). Pure motion: no scene objects, three.js maths only.
// Model units: the figure is built about 1.6 tall and drawn in the match at FIGURE scale (0.88 desktop); the
// distance rules are in game metres. Lab frame: +x right, +y up, -z toward the net, origin on the floor between the feet.
import * as THREE from 'three';

const TAU=Math.PI*2,D2R=Math.PI/180,UP=new THREE.Vector3(0,1,0);
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const clamp=x=>Math.min(1,Math.max(0,x)),lerp=(a,b,t)=>a+(b-a)*t,smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const between=(t,a,b)=>smooth((t-a)/(b-a));
export const LR={head:.26,sy:.98,neckK:.91,torsoH:.5,chest:.22,waist:.185,depth:.62,hipW:.2,hipDrop:.118,thigh:.27,shin:.27,legW:.1,shinW:.066,shoe:.95,hand:.072,reach:.74*2/3,armW:.045};
// Swing keys below were first drawn for the 0.74 arm. Each hand target keeps its direction from the shoulder and its
// distance is scaled to the chosen arm (user 12-15: 체형 A, arm 2/3); the lost reach is made up with deeper steps and crouch.
const AUTHOR_ARM=.74;
const TS=[0,.1,.22,.36,.5,.62,.66,.69,.73,.76,.8,.87,.94,1];
function torsoW(t){let w=lerp(LR.waist,LR.chest,smooth(t));if(t>.8){const u=(t-.8)/.2;w*=Math.sqrt(1-u*u*.72);}return w;}
const ANKLE=.137*LR.shoe,Y0=ANKLE+(LR.thigh+LR.shin)*.975+LR.hipDrop,SHX=torsoW(.8)*.96,SHY=-.07+.8*LR.torsoH,HIPX=LR.hipW*.567,ARM=LR.reach;
// ---------- Swing data ----------
// Key: [t, hand x,y,z from the pelvis (court axes: +x right, +y up, -z toward the net), racket azimuth, elevation (deg), torso yaw (deg), optional face hint x,y,z].
// Azimuth 0 = toward the net, 90 = right, -90 = left; elevation above 90 tips the head behind the player. Contact is always t = 0.5.
const R0=[.34,.02,-.4,15,60,0],r=t=>[t,...R0];
const LEFT={
 over:[[0,[-.2,-.5,-.25]],[.2,[-.2,.55,-.4]],[.44,[-.15,.45,-.45]],[.56,[-.1,-.25,-.25]],[.8,[-.25,-.45,.05]],[1,[-.2,-.5,-.25]]],
 mid:[[0,[-.2,-.5,-.25]],[.3,[-.4,-.15,-.3]],[.5,[-.5,-.05,.2]],[.75,[-.4,-.2,0]],[1,[-.2,-.5,-.25]]],
 back:[[0,[-.2,-.5,-.25]],[.3,[.05,-.15,-.4]],[.5,[-.1,-.35,.2]],[.8,[-.15,-.45,0]],[1,[-.2,-.5,-.25]]],
 net:[[0,[-.2,-.5,-.25]],[.35,[-.45,-.1,.35]],[.65,[-.45,-.1,.35]],[1,[-.2,-.5,-.25]]]};
const OVER_BODY={c:[.1,0],l:[-8,10],j:0,st:[.05,.2],sc:0};
const G=(id,name,desc,o)=>({id,name,desc,...o});
const S=(name,note,keys,fx,extra={})=>({name,note,keys,fx,...extra});
const GROUPS=[
 G('over','오버헤드 · 클리어 · 드롭 · 스매시 공통','세 타구가 같은 스윙을 씁니다. 오른쪽 위에서 타구를 바꾸면 콕이 나가는 궤적만 달라집니다. 팔이 짧아진 만큼 타점에서 몸을 위로 끝까지 펴 줍니다.',
  {face:[0,0,-1],body:OVER_BODY,left:'over',inb:[.3,1.3,-2.6],cam:{ty:1.35,d:5.0},flight:'select',items:[
  S('풀 와인드업 채찍','트로피 자세로 크게 감았다가 라켓을 등 뒤로 떨어뜨리고, 채찍처럼 펴서 머리 위 가장 높은 점에서 칩니다. 정석 스윙이라 가장 스포츠답게 보입니다.',
   [r(0),[.2,.45,.55,.12,0,120,-75],[.38,.28,.62,.16,0,235,-60],[.5,.26,1.0,-.12,0,82,8],[.64,-.1,.35,-.42,-40,-10,40],[.8,-.28,-.05,-.22,-100,-45,30],r(1)],{stop:.07,trail:.16,burst:1.2,punch:1}),
  S('점프 스매시','깊게 앉았다가 뛰어올라 공중에서 몸을 활처럼 젖히고, 몸을 접으면서 내려칩니다. 가위 스텝으로 착지하며, 히트스톱이 가장 깁니다.',
   [r(0),[.18,.45,.45,.1,0,115,-70],[.38,.3,.7,.2,0,245,-65],[.5,.3,1.05,-.2,0,72,12],[.62,-.05,.3,-.5,-20,-30,45],[.82,-.25,-.1,-.25,-90,-50,25],r(1)],{stop:.09,trail:.18,burst:1.5,punch:1.4},
   {body:{c:[.2,0],l:[-16,22],j:.38,sc:1}})]}),
 G('drive','드라이브','가슴에서 어깨 높이로 라켓이 수평에 가깝게 지나갑니다. 다섯 스윙은 백스윙 크기와 마무리 방향이 다릅니다.',
  {face:[0,0,-1],body:{c:[.1,.13],l:[0,8],j:0,st:[.4,-.1],sc:0},left:'mid',inb:[.25,.05,-2.8],cam:{ty:.95,d:4.1},flight:'drive',items:[
  S('플랫 펀치','라켓을 어깨 옆에 세워 두었다가 정면으로 찌르듯 내밉니다. 짧고 단단한 타격감입니다.',
   [r(0),[.3,.38,.3,-.12,100,40,-25],[.5,.5,.32,-.45,50,15,10],[.62,.42,.3,-.52,20,30,12],[.8,.34,.1,-.42,15,55,0],r(1)],{stop:.03,trail:.07,burst:.8,punch:.3}),
  S('와이드 스윕','라켓을 몸 뒤까지 크게 빼고 넓은 수평 호로 휩쓸어 칩니다. 테니스 포핸드처럼 시원합니다.',
   [r(0),[.28,.6,.3,.3,150,10,-60],[.5,.55,.3,-.4,70,5,10],[.68,-.2,.32,-.5,-60,15,55],[.85,-.3,.25,-.2,-110,30,30],r(1)],{stop:.05,trail:.2,burst:1.1,punch:.6}),
  S('래피드 스냅','손목만 짧게 쓰고, 맞히자마자 라켓을 다시 앞에 세웁니다. 빠른 랠리에서 연속으로 치기 좋습니다.',
   [r(0),[.36,.45,.3,-.3,95,25,-10],[.5,.5,.32,-.42,45,15,5],[.56,.47,.32,-.47,25,18,8],[.78,.34,.08,-.4,15,55,0],r(1)],{stop:.02,trail:.06,burst:.7,punch:.2}),
  S('크로스 바디','타점 뒤 라켓이 몸 앞을 가로질러 왼쪽 어깨까지 감깁니다. 끝까지 힘을 실은 마무리가 보입니다.',
   [r(0),[.3,.5,.35,.1,130,30,-50],[.5,.45,.3,-.42,50,12,10],[.66,-.15,.45,-.3,-60,40,50],[.82,-.25,.5,-.05,-110,60,40],r(1)],{stop:.04,trail:.16,burst:1,punch:.5}),
  S('점프 내려꽂기','살짝 뛰어올라 어깨 위 타점에서 평평하게 내려칩니다. 공격적인 드라이브입니다.',
   [r(0),[.3,.45,.5,.05,110,50,-40],[.5,.5,.55,-.42,50,5,10],[.64,.3,.25,-.55,20,-25,20],[.82,.34,.05,-.42,15,50,0],r(1)],{stop:.05,trail:.12,burst:1.1,punch:.7},
   {body:{j:.15,l:[0,10]}})]}),
 G('block','수비 블록','빠르게 날아오는 공 앞에 라켓 면을 먼저 세웁니다. 스윙은 거의 없고, 맞는 순간의 손 움직임과 멈춤에서 차이가 납니다.',
  {face:[0,.35,-1],body:{c:[.1,.17],l:[5,10],j:0,st:[.16,-.1],sc:0},left:'mid',inb:[.3,1.4,-2.8],cam:{ty:.8,d:4.0},flight:'block',items:[
  S('리플렉스 캐치','끝까지 준비 자세를 유지하다가, 마지막 순간에 라켓을 옆으로 순간 이동하듯 가져갑니다. 반사신경을 보여 주는 연출입니다.',
   [r(0),[.4,.34,.02,-.4,15,60,0],[.5,.5,-.12,-.42,80,10,10],[.66,.48,-.1,-.42,80,15,8],[.86,.34,.02,-.4,15,55,0],r(1)],{stop:.04,trail:.1,burst:.9,punch:.4}),
  S('다이빙 사이드 블록','점프 없이 왼발을 고정하고 오른발을 옆으로 길게 뻗어 낮게 앉으며, 팔 끝에서 받아냅니다. 짧아진 팔을 큰 스텝으로 메우는 동작입니다.',
   [r(0),[.3,.55,-.2,-.3,95,10,-15],[.5,.72,-.42,-.35,85,-5,-10],[.66,.68,-.38,-.35,85,0,-8],[.88,.34,.02,-.4,15,55,0],r(1)],{stop:.05,trail:.12,burst:1,punch:.5},
   {lunge:1,body:{c:[.18,.38],l:[10,18],st:[.75,-.08]}}),
  S('백면 바디 블록','몸 정면으로 날아온 공을 가슴 앞에서 백핸드 면으로 막습니다.',
   [r(0),[.3,.05,.1,-.42,-40,40,0],[.5,-.12,.12,-.5,-70,25,-15],[.64,-.1,.12,-.45,-65,30,-12],[.86,.34,.02,-.4,15,55,0],r(1)],{stop:.03,trail:.06,burst:.7,punch:.2})]}),
 G('under','언더','낮은 타점 아래로 라켓을 넣고 위로 퍼 올립니다. 백스윙 위치와 팔로스루 높이로 힘의 크기를 보여 줍니다.',
  {face:[0,.6,-.8],body:{c:[.17,.32],l:[10,26],j:0,st:[.18,-.7],sc:0},left:'mid',inb:[.25,1.0,-2.2],cam:{ty:.7,d:4.2},flight:'lift',items:[
  S('풀 어퍼','크게 빼고 퍼 올린 뒤 라켓이 머리 위까지 따라 올라갑니다. 높고 깊게 띄우는 느낌이 큽니다.',
   [r(0),[.25,.55,0,.25,150,-30,-50],[.5,.38,-.2,-.55,30,-10,15],[.66,.25,.95,-.25,0,95,35],[.8,.2,.9,0,0,130,25],r(1)],{stop:.05,trail:.24,burst:1.2,punch:.7}),
  S('슬라이딩 디그','다리를 크게 벌리고 바닥 가까이 내려가 낮게 퍼 올립니다. 어려운 공을 구해 내는 장면에 어울립니다.',
   [r(0),[.3,.65,-.12,-.1,110,-25,-20],[.5,.55,-.18,-.45,50,-5,5],[.68,.45,.25,-.55,30,40,15],[.88,.34,.05,-.4,15,55,0],r(1)],{stop:.05,trail:.14,burst:1,punch:.6},
   {body:{c:[.22,.4],l:[12,28],st:[.65,-.42]}}),
  S('크로스 리프트','몸 앞을 대각선으로 퍼 올려 반대쪽 깊은 곳으로 보냅니다.',
   [r(0),[.28,.55,-.15,.05,120,-20,-30],[.5,.35,-.2,-.55,20,-10,15],[.68,-.3,.45,-.45,-60,55,50],[.86,.34,.05,-.4,15,55,0],r(1)],{stop:.04,trail:.18,burst:1,punch:.5})]}),
 G('back','백핸드','오른손 그립 그대로 몸 왼쪽에서 칩니다. 세 스윙은 타점 높이가 서로 다르고, 콕 궤적도 각 스윙에 맞췄습니다.',
  {face:[0,0,-1],body:{c:[.1,.13],l:[0,8],j:0,st:[-.42,-.15],sc:0},left:'back',inb:[-.25,1.0,-2.5],cam:{ty:1.15,d:4.7},flight:'back',items:[
  S('백핸드 드라이브','가슴 높이에서 왼쪽에서 오른쪽으로 평평하게 휘두릅니다.',
   [r(0),[.3,-.1,.25,-.1,-150,15,45],[.5,-.25,.3,-.5,-60,10,25],[.66,.3,.35,-.5,40,25,-5],[.85,.34,.05,-.4,15,55,0],r(1)],{stop:.04,trail:.14,burst:.9,punch:.4},{flight:'drive'}),
  S('백 플릭','몸 앞 왼쪽에서 손목만 돌려 짧게 튕깁니다.',
   [r(0),[.36,-.15,.15,-.45,-100,30,20],[.5,-.25,.2,-.52,-45,20,20],[.6,-.22,.22,-.5,-20,50,15],[.82,.34,.05,-.4,15,55,0],r(1)],{stop:.03,trail:.07,burst:.8,punch:.2}),
  S('로우 백 리프트','왼쪽 아래로 낮게 들어가 백핸드 면으로 퍼 올립니다.',
   [r(0),[.3,-.15,-.1,-.3,-140,-20,50],[.5,-.3,-.22,-.55,-50,-8,30],[.68,-.2,.5,-.5,-20,60,15],[.86,.34,.05,-.4,15,55,0],r(1)],{stop:.04,trail:.16,burst:1,punch:.5},
   {flight:'lift',body:{c:[.18,.32],l:[10,24],st:[-.45,-.55]}})]}),
 G('cutA','공격 커트','오버헤드처럼 준비하지만 라켓 면을 비스듬히 세워 콕의 겉을 깎습니다. 마무리가 대각선으로 빠집니다.',
  {face:[0,0,-1],body:OVER_BODY,left:'over',inb:[.3,1.3,-2.6],cam:{ty:1.35,d:5.0},flight:'slice',items:[
  S('점프 커트','가볍게 떠서 높은 타점을 보여 준 뒤 몸 앞에서 비스듬히 내려 깎습니다.',
   [r(0),[.18,.45,.45,.1,0,115,-70],[.38,.3,.65,.18,0,240,-60],[.5,.3,1.02,-.18,15,78,12,-.55,0,-.85],[.62,-.1,.25,-.5,-55,-25,40,-.7,.2,-.7],[.82,-.25,-.1,-.25,-100,-50,25],r(1)],{stop:.06,trail:.16,burst:1.1,punch:.8},
   {body:{c:[.18,0],l:[-12,18],j:.3,sc:1}}),
  S('슬로 페이크 커트','스매시처럼 크게 감았다가 맞기 직전에 감속하며 얇게 깎습니다. 속도 차이로 속이는 연출입니다.',
   [r(0),[.2,.45,.55,.12,0,120,-75],[.4,.28,.62,.16,0,235,-60],[.47,.3,.92,-.08,5,95,5],[.5,.31,.98,-.14,12,82,8,-.5,0,-.85],[.6,.2,.6,-.45,-20,20,20,-.6,.2,-.75],[.8,.34,.05,-.4,15,55,0],r(1)],{stop:.02,trail:.1,burst:.7,punch:.2}),
  S('사이드암 커트','어깨 옆 높이에서 가로에 가까운 사선으로 깎아, 짧고 빠르게 떨어뜨립니다.',
   [r(0),[.3,.6,.45,.2,120,60,-60],[.5,.55,.55,-.3,60,35,10,-.5,.3,-.8],[.66,0,.05,-.5,-40,-20,40,-.6,.3,-.75],[.85,.34,.05,-.4,15,55,0],r(1)],{stop:.04,trail:.14,burst:.9,punch:.4})]}),
 G('cutD','수비 커트','낮거나 빠른 공을 받으며 라켓 면을 옆으로 비껴 속도를 흘립니다. 블록보다 맞은 뒤 라켓이 옆으로 더 크게 움직입니다.',
  {face:[0,.4,-1],body:{c:[.12,.24],l:[6,15],j:0,st:[.3,-.22],sc:0},left:'mid',inb:[.3,1.4,-2.8],cam:{ty:.8,d:4.0},flight:'softslice',items:[
  S('로우 슬라이스','한쪽 무릎을 깊게 굽히고 무릎 아래에서 낮게 쓸어 깎습니다.',
   [r(0),[.3,.55,-.2,-.1,100,-10,-20],[.5,.5,-.2,-.45,55,5,5,-.4,.6,-.7],[.66,.15,-.18,-.6,0,5,20,-.5,.6,-.6],[.86,.34,.02,-.4,15,55,0],r(1)],{stop:.04,trail:.12,burst:.8,punch:.3},
   {body:{c:[.22,.4],l:[12,24],st:[.5,-.35]}}),
  S('백면 크로스','왼쪽 몸 앞에서 백핸드 면으로 받아, 반대쪽으로 비껴 보냅니다.',
   [r(0),[.3,-.05,0,-.35,-60,20,10],[.5,-.22,-.12,-.5,-75,0,20,-.4,.5,-.75],[.66,.2,-.1,-.55,-10,10,0,.3,.5,-.8],[.86,.34,.02,-.4,15,55,0],r(1)],{stop:.03,trail:.12,burst:.8,punch:.2},{flight:'rsoft'}),
  S('블록 턴','블록처럼 면을 세워 기다리다가, 맞는 순간 면을 돌려 옆으로 흘립니다. 막는 척하는 속임 동작입니다.',
   [r(0),[.3,.32,-.05,-.48,40,25,0],[.45,.32,-.06,-.5,40,22,0],[.5,.34,-.08,-.52,30,18,0,-.6,.4,-.7],[.6,.15,-.1,-.5,-20,15,10,-.7,.4,-.6],[.85,.34,.02,-.4,15,55,0],r(1)],{stop:.03,trail:.08,burst:.7,punch:.2})]}),
 G('net','헤어핀','네트 바로 앞에서 라켓 면을 눕혀 콕을 살짝 넘깁니다. 손의 작은 움직임과 런지 자세가 핵심입니다.',
  {face:[0,1,-.3],body:{c:[.14,.28],l:[10,26],j:0,st:[.15,-.8],sc:0},left:'net',inb:[.05,.6,-1.1],cam:{ty:.7,d:3.9},flight:'net',items:[
  S('크로스 헤어핀','라켓 머리를 안쪽으로 돌려 반대쪽 네트 앞으로 보냅니다.',
   [r(0),[.3,.45,.4,-.55,50,15,0],[.5,.35,.38,-.7,20,10,8,-.3,1,-.2],[.64,.12,.42,-.72,-30,12,15,-.5,1,-.2],[.86,.34,.02,-.4,15,55,0],r(1)],{stop:.03,trail:.1,burst:.6,punch:.1}),
  S('딥 런지 터치','점프 없이 오른발을 빠르게 길게 내딛고, 왼발은 그대로 둔 채 골반을 깊게 내리고 상체를 숙여 낮은 콕까지 뻗어 넘깁니다.',
   [r(0),[.3,.4,.25,-.65,20,5,5],[.5,.38,.12,-.78,15,0,8],[.66,.38,.14,-.76,15,8,8],[.88,.34,.02,-.4,15,55,0],r(1)],{stop:.02,trail:.05,burst:.5,punch:0},
   {lunge:1,body:{c:[.22,.4],l:[12,30],st:[.18,-.95]}}),
  S('홀드 페이크','라켓을 일찍 내밀고 잠깐 기다렸다가 마지막에 톡 넘깁니다. 상대의 첫발을 늦추는 연출입니다.',
   [r(0),[.25,.35,.45,-.62,20,20,5],[.44,.36,.44,-.64,22,18,5],[.5,.35,.38,-.7,15,10,8],[.6,.33,.42,-.72,10,18,8],[.86,.34,.02,-.4,15,55,0],r(1)],{stop:.02,trail:.04,burst:.5,punch:0})]}),
 G('push','푸시','네트 위로 뜬 공을 세운 라켓으로 짧게 밀어 냅니다. 드라이브보다 백스윙이 작고 마무리도 짧습니다.',
  {face:[0,0,-1],body:{c:[.1,.17],l:[6,15],j:0,st:[.12,-.5],sc:0},left:'net',inb:[.05,.5,-1.3],cam:{ty:.9,d:4.0},flight:'push',items:[
  S('체중 압박','앞발을 딛는 순간 체중을 실어 라켓 면을 앞으로 밀어붙입니다.',
   [r(0),[.3,.4,.4,-.3,20,80,-5],[.5,.36,.4,-.66,15,50,8],[.64,.34,.3,-.74,15,25,10],[.86,.34,.02,-.4,15,55,0],r(1)],{stop:.04,trail:.08,burst:.9,punch:.4},
   {body:{c:[.13,.23],l:[10,20],st:[.12,-.62]}}),
  S('하이 누르기','라켓 머리를 높이 세워 네트 위의 콕을 잡고, 짧게 아래로 누릅니다.',
   [r(0),[.3,.35,.7,-.35,10,95,0],[.5,.33,.65,-.6,10,60,5],[.6,.32,.35,-.65,10,10,6],[.85,.34,.02,-.4,15,55,0],r(1)],{stop:.04,trail:.1,burst:.9,punch:.4}),
  S('크로스 푸시','바깥쪽을 보여 주다가 손을 몸 안쪽으로 보내 반대쪽을 찌릅니다.',
   [r(0),[.3,.5,.4,-.35,45,70,-10],[.5,.35,.42,-.62,20,55,5],[.64,0,.35,-.68,-35,40,25],[.85,.34,.02,-.4,15,55,0],r(1)],{stop:.03,trail:.1,burst:.8,punch:.3},{flight:'xpush'})]}),
 // User 12-28: semi-side open backhand serve (Concept E) with upper-middle handle grip (56% up the handle).
 // Items[0] = short serve, Items[1] = long (flick) serve from the exact same backhand setup.
 G('serve','백핸드 서브','실제 복식·단식 프로 선수 기준 세미-사이드 오픈 백핸드 서브입니다. 왼손으로 콕 깃털 끝을 쥐고 오른손은 그립 중상단을 잡아 밀어냅니다.',
  {face:[0,.25,-1],body:{c:[.11,.13],l:[10,13],j:0,st:[0,0],sc:0},left:'mid',inb:[0,.9,-1.1],cam:{ty:.95,d:4.0},flight:'short',items:[
  S('백핸드 쇼트 서브','오른어깨 28° 반측면 셋업에서 간결하게 밀어낸 뒤 네트 정면으로 열리며 3구 준비로 전환합니다.',
   [[0,.40,.20,-.16,-54,-16,-24],[.18,.40,.20,-.18,-56,-18,-28],[.38,.44,.18,-.07,-66,-21,-32],[.50,.36,.20,-.25,-52,-8,-14],[.68,.31,.25,-.34,-24,18,-2],[1,.26,.06,-.36,15,55,0]],
   {stop:.02,trail:.06,burst:.5,punch:.1},{serveMode:'short'}),
  S('백핸드 플릭(롱) 서브','쇼트 서브와 동일한 백핸드 셋업에서 임팩트 순간 손목 스냅으로 라켓 헤드를 위로 튕겨 깊게 보냅니다.',
   [[0,.40,.20,-.16,-54,-16,-24],[.18,.40,.20,-.18,-56,-18,-28],[.38,.44,.18,-.07,-68,-22,-32],[.50,.36,.21,-.26,-46,2,-12],[.68,.32,.36,-.36,-12,46,-2],[1,.26,.06,-.36,15,55,0]],
   {stop:.03,trail:.12,burst:.8,punch:.3},{serveMode:'long'})]}),
];

// Extra swings used by the distance view only (user 12-15): backhand cut for the attack cut's left zones, backhand hairpin.
// The backhand hairpin keys are drawn for a shuttle straight ahead; the distance view turns them toward the shuttle and
// turns the upper body by the drawn angle.
const EXTRA={
 bcutH:['back',S('하이 백 커트','등을 네트 쪽으로 돌리고 팔꿈치를 먼저 올린 뒤, 왼쪽 위에서 라켓 면을 비스듬히 세워 콕의 겉을 깎습니다. 공격 커트의 백핸드 쪽 공입니다.',
  [r(0),[.28,-.1,.15,-.35,-30,-110,70],[.4,-.22,.4,-.2,-30,-165,88],[.5,-.25,.85,-.3,-30,-280,80,.5,0,-.85],[.62,-.15,.62,-.42,-15,-322,70,.6,.2,-.75],[.85,.34,.02,-.4,15,-300,0],[1,.34,.02,-.4,15,-300,0]],
  {stop:.05,trail:.14,burst:1,punch:.6},{flight:'bslice',body:{st:[-.35,.3],l:[-5,5]}})],
 bhair:['net',S('백핸드 헤어핀','왼발은 뒤로 빼고 오른발은 앞쪽 왼편으로 내디디며, 엉덩이와 상체를 함께 왼쪽으로 돌려 백핸드 면으로 콕을 살짝 넘긴 뒤 준비 자세로 돌아옵니다.',
  [r(0),[.22,.1,.3,-.45,-40,35,0,-.3,1,-.2],[.42,.06,.33,-.66,-28,16,0,-.2,1,-.3],[.5,.05,.32,-.72,-22,10,0,0,1,-.3],[.6,.04,.34,-.74,-25,16,0,-.1,1,-.3],[.86,.34,.02,-.4,15,55,0],r(1)],
  {stop:.02,trail:.05,burst:.5,punch:0},{lunge:1,body:{c:[.12,.24],l:[2,4],st:[0,0]}})],
 bpush:['push',S('백핸드 푸시','백핸드 헤어핀처럼 왼발은 뒤로 빼고 오른발을 콕 방향으로 내디디며 상체를 왼쪽으로 돌리고, 세운 라켓 면을 엄지로 밀듯 짧게 앞으로 보냅니다.',
  [r(0),[.3,.06,.42,-.35,-25,75,0],[.5,.02,.42,-.66,-20,55,0],[.62,0,.36,-.72,-20,35,0],[.85,.34,.02,-.4,15,55,0],r(1)],
  {stop:.03,trail:.07,burst:.8,punch:.3},{lunge:1,flight:'bpush',body:{c:[.08,.14],l:[2,5],st:[0,0]}})]};
for(const [id,v] of Object.values(EXTRA))(GROUPS.find(x=>x.id===id).extra??=[]).push(v);
const allOf=g=>[...g.items,...(g.extra||[])];

// ---------- Motion ----------
function sample(keys,t){
 let i=0;while(i<keys.length-2&&t>keys[i+1][0])i++;
 const [ta,a]=keys[i],[tb,b]=keys[i+1],dt=tb-ta,u=clamp((t-ta)/dt);
 const slope=(j,k)=>{if(j===0||j===keys.length-1)return 0;const [t0,v0]=keys[j-1],[t1,v1]=keys[j],[t2,v2]=keys[j+1];
  const l=(v1[k]-v0[k])/(t1-t0),rr=(v2[k]-v1[k])/(t2-t1);return l*rr>0?2*l*rr/(l+rr):0;};
 return a.map((x,k)=>lerp(x,b[k],smooth(u))+dt*u*(1-u)*((1-u)*slope(i,k)-u*slope(i+1,k)));
}
for(const g of GROUPS){g.LK=LEFT[g.left];
 for(const v of allOf(g)){v.LK=LEFT[v.left||g.left];
  v.K=v.keys.map(([t,...k])=>[t,[...k.slice(0,6),...(k.length>6?k.slice(6,9):g.face)]]);
  const b=v.B={...g.body,...(v.body||{})};
  v.BK=[[0,[0,0]],[.25,[b.c[0],b.l[0]]],[.5,[b.c[1],b.l[1]]],[.72,[b.c[1]*.6,b.l[1]*.5]],[.95,[0,0]],[1,[0,0]]];
 }}
const axisOf=(a,e)=>{a*=D2R;e*=D2R;return V(Math.sin(a)*Math.cos(e),Math.sin(e),-Math.cos(a)*Math.cos(e));};
const ONE=V(1,1,1),LFOOT0=V(-.2,0,.06);
function clampTo(p,c,len){const d=p.clone().sub(c),L=d.length();if(L>len)p.copy(c).addScaledVector(d,len/L);return p;}
const NO={bend:0,shift:null,drop:0,rise:0,hop:0,turn:0,dir:0,yaw:0,tilt:0,tdir:null,foot:null,hy:0,drag:null,lfoot:null,reach:1,stand:0,el:0,choke:0,hit:0};
const ZAX=V(0,0,1),YAX=V(0,1,0),XAX=V(1,0,0);
// Overhead contact (user sketch 12-15): the upper arm goes almost straight up from the shoulder with the elbow a little
// outside it, the forearm stands vertical above the elbow, and the racket tips slightly toward the head.
const OVER_UP=V(.32,.95,-.04).normalize(),OVER_FORE=V(0,1,-.07).normalize();
const OVER_HAND=OVER_UP.clone().add(OVER_FORE).multiplyScalar(ARM/2),OVER_AXIS=V(-.2,1,-.24).normalize();
// o: bend = waist side bend to the left (deg, upper-left contacts), shift/drop/rise/hop = pelvis moved toward a distant shuttle
// (rise straightens the knees with the feet down, hop leaves the floor), turn = body turned after contact (cross shots),
// dir = whole swing turned toward the shuttle (deg, + left), yaw = extra turn of the upper body, tilt/tdir = upper body
// leaning toward the shuttle, foot = where the right foot lands in a lunge, hy = hand raised or lowered (lunges),
// drag = how far the back foot is dragged along at the very edge of the reach, lfoot = where the back foot steps to,
// reach = how far the hand reaches out from the pelvis (1 = as drawn), stand = how much of the step is left out (1 = none at all, shuttle right at the player),
// el = racket tipped up (+) or down (-) this many degrees at contact (a shuttle closer than hand + racket).
function frameAt(v,g,t,o){
 const k=sample(v.K,t),b=v.B,st=v.B.st.map(x=>x*(1-o.stand)),L=v.lunge;
 let [crouch,lean]=sample(v.BK,t);
 // standing (very close shuttle, user 12-15): the knees stay as in the ready pose, no dip and bounce through the swing
 if(o.stand){const c0=sample(v.BK,0)[0];crouch=c0+(crouch-c0)*(1-o.stand);}
 // lunges (user 12-15): the front foot shoots out early, the back foot stays planted and the body never leaves the floor
 const s=L?between(t,.06,.3)*(1-between(t,.72,.96)):between(t,.1,.44)*(1-between(t,.7,.95)),air=b.j*Math.sin(Math.PI*clamp((t-.3)/.42));
 const s2=L?s:between(t,.06,.46)*(1-between(t,.66,.95)),hop=(L?0:o.hop)*Math.sin(Math.PI*clamp((t-.26)/.48)),rise=L?0:o.rise;
 const bend=o.bend*D2R*between(t,.12,.44)*(1-between(t,.62,.9)),turn=o.turn*D2R*between(t,.48,.7)*(1-between(t,.88,.99));
 const sY=L?s:between(t,.08,.4)*(1-between(t,.7,.95));
 const E=new THREE.Quaternion();
 if(o.tilt&&o.tdir)E.setFromAxisAngle(V(o.tdir.z,0,-o.tdir.x).normalize(),o.tilt*D2R*s2);
 E.multiply(new THREE.Quaternion().setFromAxisAngle(ZAX,bend)).multiply(new THREE.Quaternion().setFromAxisAngle(YAX,turn+o.dir*D2R*sY));
 const pelvis=V(st[0]*.45*s+Math.sin(bend)*.1,Y0-crouch+air+hop+(rise-o.drop)*s2,st[1]*.45*s);
 if(o.shift)pelvis.addScaledVector(o.shift,s2);
 const q=E.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-lean*D2R,(k[5]+o.yaw*sY)*D2R,0,'YXZ')));
 const sc=b.sc?between(t,.42,.6)*(1-between(t,.75,.95)):0;
 const LEG=(LR.thigh+LR.shin)*.99,cap=LEG*.93;
 let feet;
 if(L){const lf=o.lfoot?LFOOT0.clone().lerp(o.lfoot,s):LFOOT0.clone();feet=[o.drag?lf.addScaledVector(o.drag,s):lf,V(.2,0,.02).lerp(o.foot||V(.2+st[0],0,.02+st[1]),s)];
  // the planted foot holds the pelvis back
  const hip=V(-HIPX,-LR.hipDrop,0).applyQuaternion(q).add(pelvis),dx=feet[0].x-hip.x,dz=feet[0].z+.02-hip.z,hz=Math.hypot(dx,dz);
  if(hz>cap){pelvis.x+=dx*(1-cap/hz);pelvis.z+=dz*(1-cap/hz);}}
 else{const R=o.shift?o.shift.clone().multiplyScalar(s2):V(),fx=R.x>=0?[.7,1.15]:[1.15,.7];
  feet=[V(-.2+st[0]*.15*s+R.x*fx[0],air*.75+hop*.7,.06+st[1]*.1*s+.25*sc+R.z*.7),V(.2+st[0]*s+R.x*fx[1],air*.75+hop*.7,.02+st[1]*s-.3*sc+R.z*1.15)];}
 // Legs never stretch past their length: a foot out of reach sideways slides in, and the pelvis sinks into the lunge.
 [-1,1].forEach((side,i)=>{const hip=V(side*HIPX,-LR.hipDrop,0).applyQuaternion(q).add(pelvis),ft=feet[i],ank=V(ft.x,ft.y+ANKLE,ft.z+.02);
  const dx=ank.x-hip.x,dz=ank.z-hip.z,hz=Math.hypot(dx,dz);
  if(hz>cap){ft.x-=dx*(1-cap/hz);ft.z-=dz*(1-cap/hz);}
  const top=ank.y+Math.sqrt(LEG*LEG-Math.min(hz,cap)**2);if(hip.y>top)pelvis.y-=hip.y-top;});
 const m=new THREE.Matrix4().compose(pelvis,q,ONE);
 const shR=V(SHX,SHY,0).applyMatrix4(m),shL=V(-SHX,SHY,0).applyMatrix4(m);
 const rc=1+(o.reach-1)*s2,want=clampTo(V(k[0]*rc,k[1]+o.hy*s2,k[2]*rc).applyQuaternion(E).add(pelvis),shR,AUTHOR_ARM*.995).sub(shR).multiplyScalar(ARM/AUTHOR_ARM);
 return {k,b,s,s2,air,hop,E,pelvis,q,m,shR,shL,want,feet,axis:axisOf(k[3],k[4]+o.el*s2).applyQuaternion(E)};
}
// Semi-side open backhand serve (user 12-28, Concept E): grip sits at 56% up the handle (between butt cap and cone)
// regardless of figure scale (0.88 PC / 0.97 mobile), left hand pinches the shuttle feathers right in front of the
// backhand string bed during setup/backswing and releases cleanly at impact.
const SERVE_GRIP_M=.168;
const SERVE_FEET=[V(-.24,0,.28),V(.16,0,-.28)],SERVE_ELBOW=V(.95,.08,.25),SERVE_REL=V(-.24,-.12,.18);
const SERVE_WS=[[0,[-.02]],[.35,[-.04]],[.55,[.03]],[.75,[.05]],[1,[0]]];
const SERVE_CR=[[0,[.11,10]],[.18,[.12,12]],[.38,[.13,13]],[.50,[.12,13]],[.68,[.09,9]],[1,[.06,4]]];
function serveCore(v,t,grip){
 const k=sample(v.K,t),[crouch,lean]=sample(SERVE_CR,t),[ws]=sample(SERVE_WS,t);
 const pelvis=V(0,Y0-crouch,-ws),E=new THREE.Quaternion();
 const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(-lean*D2R,k[5]*D2R,0,'YXZ'));
 const feet=[SERVE_FEET[0].clone(),SERVE_FEET[1].clone()],LEG=(LR.thigh+LR.shin)*.99,cap=LEG*.93;
 [-1,1].forEach((side,i)=>{const hip=V(side*HIPX,-LR.hipDrop,0).applyQuaternion(q).add(pelvis),ft=feet[i],ank=V(ft.x,ft.y+ANKLE,ft.z+.02);
  const dx=ank.x-hip.x,dz=ank.z-hip.z,hz=Math.hypot(dx,dz);if(hz>cap){ft.x-=dx*(1-cap/hz);ft.z-=dz*(1-cap/hz);}
  const top=ank.y+Math.sqrt(LEG*LEG-Math.min(hz,cap)**2);if(hip.y>top)pelvis.y-=hip.y-top;});
 const m=new THREE.Matrix4().compose(pelvis,q,ONE),shR=V(SHX,SHY,0).applyMatrix4(m),shL=V(-SHX,SHY,0).applyMatrix4(m);
 const hand=clampTo(V(k[0],k[1],k[2]).add(pelvis),shR,ARM*.98),axis=axisOf(k[3],k[4]).normalize();
 const hint=V(0,.25,-1).normalize(),normal=hint.clone().addScaledVector(axis,-hint.dot(axis)).normalize();
 const bed=hand.clone().addScaledVector(axis,RL-grip);
 return {pelvis,q,m,E,shR,shL,hand,axis,normal,feet,twist:k[5],air:0,ow:0,grip,hit:0,elbowBias:SERVE_ELBOW.clone(),bed};
}
function servePoseAt(v,t,o,scale){
 const gScale=scale||GAME0;setScale(gScale);
 const grip=o?.choke>0?o.choke:SERVE_GRIP_M/gScale;
 const P=serveCore(v,t,grip),Pc=serveCore(v,.5,grip);
 const lhHold=clampTo(Pc.bed.clone().add(V(.01,.11,-.02)),P.shL,ARM*.97);
 const lhRel=clampTo(lhHold.clone().add(SERVE_REL),P.shL,ARM*.98);
 const lhReady=clampTo(P.shL.clone().add(V(-.18,-.28,-.18)),P.shL,ARM*.98);
 const relW=smooth((t-.45)/.14),recW=smooth((t-.72)/.26);
 P.lh=lhHold.clone().lerp(lhRel,relW).lerp(lhReady,recW);
 return P;
}
function poseAt(v,g,t,o=NO,scale=null){
 if(g.id==='serve')return servePoseAt(v,t,o,scale);
 if(scale)setScale(scale);
 const F=frameAt(v,g,t,o),{k,E,pelvis,q,m,shR,shL,feet,air,hop}=F;
 let want=F.want,axis=F.axis;
 // The sketch shape is reached exactly at contact. Only the offset from the drawn keys is blended in, so the hand keeps
 // its speed through the hit and the before/after phases stay the original swing.
 const ow=v.overArm?between(t,.32,.5)*(1-between(t,.5,.68)):0;
 if(ow>0){const C=frameAt(v,g,.5,o);
  want=clampTo(want.clone().addScaledVector(OVER_HAND.clone().applyQuaternion(C.E).sub(C.want),ow),V(),ARM*.995);
  if(g.id==='over'){const R=new THREE.Quaternion().setFromUnitVectors(C.axis,OVER_AXIS.clone().applyAxisAngle(XAX,(o.el||0)*D2R).applyQuaternion(C.E));axis=axis.clone().applyQuaternion(new THREE.Quaternion().slerp(R,ow));}}
 const hand=shR.clone().add(want);
 // the match racket is long (user 12-15): a racket pointing down is lifted so the frame never goes through the floor
 {const lim=(HEAD_FLOOR-hand.y)/(RL-(o.choke||0)+RACKET_HALF);if(axis.y<lim){const ny=Math.max(-1,Math.min(1,lim)),hz=Math.hypot(axis.x,axis.z)||1,kk=Math.sqrt(Math.max(0,1-ny*ny))/hz;axis=V(axis.x*kk,ny,axis.z*kk);}}
 const hint=V(k[6],k[7],k[8]).applyQuaternion(E);
 let n=hint.clone().addScaledVector(axis,-hint.dot(axis));if(n.lengthSq()<1e-4)n=V(0,1,0).addScaledVector(axis,-axis.y);n.normalize();
 const lh=shL.clone().addScaledVector(clampTo(V(...sample(v.LK,t)),V(),AUTHOR_ARM*.995).applyQuaternion(E),ARM/AUTHOR_ARM);
 return {pelvis,q,m,E,shR,shL,hand,axis,normal:n,lh,feet,twist:k[5],air:air+hop,ow,grip:o.choke||0,hit:o.hit||0};
}
// The match racket (user 12-15: as deployed): MATCH_RACKET_SCALE 1.9 x STRING_BED_HEIGHT 0.455 m from the grip
// (the hand) to the string-bed centre. In model units that is RACKET_M / the figure's scale (0.88 desktop, 0.97 mobile).
const RACKET_SCALE=1.9,RACKET_BED=.455,RACKET_M=RACKET_SCALE*RACKET_BED,GAME0=.88;
const HEAD_FLOOR=.03;
let RL=RACKET_M/GAME0,LONG=RL-.528,RACKET_HALF=.26*RACKET_BED*RACKET_SCALE/GAME0;
function setScale(GAME){RL=RACKET_M/GAME;LONG=RL-.528;RACKET_HALF=.26*RACKET_BED*RACKET_SCALE/GAME;}
// where the racket meets the shuttle: the string-bed centre, less how far up the handle the hand holds (grip) and how
// far below the centre the strings meet it (hit) - both 0 except for the standing hairpin (user 12-15)
const headPos=(P,d=RL)=>P.hand.clone().addScaledVector(P.axis,d-(P.grip||0)-(P.hit||0));
for(const g of GROUPS)for(const v of allOf(g)){v.overArm=(g.id==='over'||g.id==='cutA')&&sample(v.K,.5)[1]>.6;v.contact=headPos(poseAt(v,g,.5));}
// ---------- Distance-based swing choice (user 12-15, second round) ----------
// Distances are in game metres on the court floor, from the player to the contact point (figures are drawn at 0.88).
// Behind the player counts 1.5x (turning and stepping back is slower than stepping forward or to the side).
// a = direction of the shuttle in degrees from straight ahead (+ right / forehand, - left / backhand).
const GAME=.88,ZONE={near:.9,mid:1.25,far:1.6,def:1.95};
// attack cut, user drawings 4 and 5 (game m): upper-left far balls and left-side/behind-left balls go to the backhand cut;
// further behind on the left nothing can be hit
const cutBndA=f=>f<=.35?-.83:f<=.79?-.83+(f-.35)/.44*.45:-.38-(f-.79)/.67*.2;
const behindL=c=>c.f<0&&c.x<0?{beta:Math.atan2(-c.f,-c.x)/D2R,r:Math.hypot(c.x,c.f)}:null;
const inCutA=c=>c.f>=0&&c.x<cutBndA(c.f);
const inCutB=c=>{const b=behindL(c);return !!b&&b.beta<=36&&b.r>=.66;};
const inCutNo=c=>{const b=behindL(c);return !!b&&b.beta>36&&b.r>=.45;};
// backhand hairpin, user drawing 1: right foot to 1 / 2 / 3 turns the upper body 135° / 70° / 45° from facing the net
const bhYaw=A=>A<=5?45:A<=22?45+25*(A-5)/17:A<=50?70+65*(A-22)/28:135;
// rows: [id, when, pick, example, kind]; pick = item index of this group, 'group:index', 'x:extra' or null.
// kind: 'bh' = hit with the backhand, 'no' = cannot be hit, 'turn' = same swing, body turns after the hit
const DCFG={
 over:{h:1.81,hr:[1.4,2.6],high:2.3,rows:[['1-1','기본',0,{x:.17,f:.13}],['1-2','높은 공 · 점프해서 칠 때 (2.3 m 이상)',1,{x:.16,f:.2,h:2.4}],
  ['1-3','왼쪽 위 · 허리를 기울여서',0,{x:-.35,f:.13,h:1.75}]],
  rule:c=>c.high?1:c.x<-.05?2:0},
 drive:{h:.95,hr:[.6,1.7],cross:1,bh:[.05,1.6],rows:[['2-1','가까울 때 (0.9 m 이하)',0,{x:.75,f:.45}],['2-1','가까울 때 · 크로스',3,{x:.75,f:.45,cross:1}],
  ['2-2','멀 때 (1.25~1.6 m)',1,{x:1.35,f:.35}],['2-3','백핸드 쪽 (빨간 곡선 왼쪽)','back:0',{x:-.65,f:.45,h:.92},'bh'],
  ['2-4','조금 거리 · 옆·뒤 (0.9~1.25 m)',2,{x:1.1,f:-.1}],['2-5','조금 거리 · 앞 (0.9~1.25 m)',4,{x:.45,f:1.05,h:1.15}]],
  rule:c=>c.backhand?3:c.zone==='near'?(c.cross?1:0):c.zone==='far'?2:c.dir==='front'?5:4},
 block:{h:.7,hr:[.2,1.5],cross:1,def:1,max:1.5,bh:[.05,1.5],rows:[['3-1','기본',0,{x:.6,f:.4}],['3-2','백핸드 쪽 (빨간 곡선 왼쪽)',2,{x:-.4,f:.45,h:.85},'bh'],
  ['3-3','거리 0.9~1.5 m · 점프 없이 옆으로 다리를 길게 뻗음',1,{x:1.15,f:.2,h:.35}],['3-4','크로스 · 같은 스윙, 끝에 몸이 크로스 방향',null,{x:.6,f:.4,cross:1},'turn']],
  rule:c=>c.backhand?1:c.zone!=='near'?2:0},
 under:{h:.3,hr:[.1,.9],cross:1,rows:[['4-1','기본',0,{x:.45,f:.7}],['4-2','거리 있을 때',1,{x:.9,f:.85}],['4-3','크로스',2,{x:.45,f:.7,cross:1}],['4-4','왼쪽 앞 · 백핸드 언더 리프트 (그림 3)','back:2',{x:-.6,f:.75},'bh'],
  ['4-5','선수 옆선보다 뒤 (그림 6)',null,{x:.5,f:-.35},'no']],
  rule:c=>c.f<0?4:c.x<0?3:c.cross?2:c.zone!=='near'?1:0},
 back:{h:.92,hr:[.15,1.6],sub:1,rows:[['5-1','백핸드 드라이브',0,{x:-.65,f:.45,h:.92,sub:0}],['5-2','백 커트',1,{x:-.55,f:.55,h:.94,sub:1}],
  ['5-3','백핸드 언더 리프트',2,{x:-.6,f:.75,h:.3,sub:2}]],
  rule:c=>c.sub},
 cutA:{h:1.83,hr:[.9,2.4],high:2.0,rows:[['6-1','기본',1,{x:.28,f:.1}],['6-2','옆·앞·뒤로 거리',2,{x:.95,f:.3,h:1.35}],['6-3','콕이 선수 위로 떴을 때',0,{x:.27,f:.15,h:2.05}],
  ['6-4','왼쪽 위 먼 공 (그림 4)','x:bcutH',{x:-1.0,f:.6,h:1.75},'bh'],['6-5','왼쪽 옆·뒤 · 높은 공 (그림 5)','x:bcutH',{x:-.95,f:-.2,h:1.75},'bh'],
  ['6-6','왼쪽 구역 · 옆으로 오는 낮은 공 (1.3 m 미만)','back:1',{x:-.95,f:-.2,h:1.1},'bh'],['6-7','왼쪽 뒤 아래쪽 (그림 5 바깥)',null,{x:-.55,f:-.8},'no']],
  rule:c=>inCutA(c)?(c.h<1.3?5:3):inCutB(c)?(c.h<1.3?5:4):inCutNo(c)?6:c.high?2:c.zone!=='near'?1:0},
 cutD:{h:.55,hr:[.15,1.2],def:1,bh:[.15,1.95],rows:[['7-1','기본',2,{x:.55,f:.6,h:.65}],['7-2','백핸드 쪽 (빨간 곡선 왼쪽)',1,{x:-.4,f:.5,h:.5},'bh'],['7-3','거리 있을 때',0,{x:1.1,f:.6,h:.35}]],
  rule:c=>c.backhand?1:c.zone!=='near'?2:0},
 net:{h:.83,hr:[.4,1.3],cross:1,max:1.5,rows:[['8-1','기본',2,{x:.4,f:.8}],['8-2','크로스 헤어핀',0,{x:.4,f:.8,cross:1}],['8-3','멀 때 (1.25~1.5 m) · 점프 없이 빠르게 런지',1,{x:.4,f:1.38,h:.5}],
  ['8-4','백핸드 · 그림 1번 (상체 135°)','x:bhair',{x:-.95,f:.8},'bh'],['8-5','백핸드 · 그림 2번 (상체 70°)','x:bhair',{x:-.45,f:.95},'bh'],
  ['8-6','백핸드 · 그림 3번 (상체 45°)','x:bhair',{x:-.1,f:1.0},'bh'],['8-7','옆·뒤 (그림 3)',null,{x:.95,f:.05},'no'],
  ['8-8','0.3 m 이내 · 제자리에서',2,{x:.12,f:.22}],['8-9','0.3 m 이내 · 백핸드 쪽 제자리에서','x:bhair',{x:-.14,f:.2},'bh']],
  rule:c=>Math.abs(c.a)>80?6:c.d<=STAND_D?(c.a<-5?8:7):c.a<-5?(bhYaw(-c.a)>=100?3:bhYaw(-c.a)>=57?4:5):c.zone==='far'?2:c.cross?1:0},
 push:{h:1.2,hr:[.9,2.0],cross:1,high:1.4,rows:[['9-1','기본',0,{x:.4,f:.75}],['9-2','크로스 푸시',2,{x:.4,f:.75,cross:1}],['9-3','공이 선수 위에 있을 때',1,{x:.35,f:.7,h:1.5}],['9-4','왼쪽 앞 · 백핸드 푸시 (그림 8)','x:bpush',{x:-.35,f:.7},'bh'],
  ['9-5','정면 ±40° 밖 (그림 2)',null,{x:.85,f:.3},'no']],
  rule:c=>Math.abs(c.a)>40?4:c.x<-.03?3:c.high?2:c.cross?1:0},
 serve:{h:1.05,hr:[.6,1.5],sub:1,max:2.5,rows:[['10-1','백핸드 쇼트 서브',0,{x:0,f:.6,h:1.05,sub:0}],['10-2','백핸드 플릭(롱) 서브',1,{x:0,f:.6,h:1.05,sub:1}]],
  rule:c=>c.sub?1:0},
};
// backhand edge for drive / block / defensive cut (user 12-15): a curve that passes x0 beside the player and bends back to
// about x -0.2 at the far front and back of the reach; left of it is played with the backhand
// Standing hairpin (user 12-15: no step back, racket stood up): when the arm fit above stops short, search the arm
// directly - racket tip (el), hand height (hy), reach and direction - by coordinate descent from three starts (as
// fitted, head down with the hand high, head up with the hand low). Feet and pelvis stay put.
function standFit(v,g,o,T){
 // small costs keep the racket stood up and the hand in front of the body when several poses meet the shuttle
 const miss=oo=>{const P=poseAt(v,g,.5,oo);return headPos(P).distanceTo(T)+.012*(1-Math.abs(P.axis.y))+.03*Math.max(0,-oo.reach);};
 const lim={el:[-120,120],hy:[-.45,1.2],reach:[-.6,1.35],dir:[o.dir-90,o.dir+90]},step0={el:20,hy:.2,reach:.25,dir:20};
 let best={o:{...o},m:miss(o)};
 for(const seed of [{},{el:-90,hy:1,reach:.12},{el:60,hy:-.4,reach:.12}]){
  const oo={...o,...seed,elSign:null};if(oo.bhYaw!=null)oo.yaw=oo.bhYaw-oo.dir;let m=miss(oo);
  for(let k=1;k>=1/16;k/=2)for(let it=0;it<12;it++){let moved=false;
   for(const key of ['el','hy','reach','dir'])for(const sg of [1,-1]){const tr={...oo,[key]:Math.max(lim[key][0],Math.min(lim[key][1],oo[key]+sg*step0[key]*k))};
    if(tr.bhYaw!=null)tr.yaw=tr.bhYaw-tr.dir;const mm=miss(tr);if(mm<m-1e-5){Object.assign(oo,tr);m=mm;moved=true;}}
   if(!moved)break;}
  if(m<best.m)best={o:{...oo},m};}
 Object.assign(o,best.o);
}
// The long match racket: a shuttle closer than the racket can be bent to is met by moving the weight back (the
// pelvis, and the feet with it, up to 0.9 back from the shuttle, the smallest move that meets it) rather than
// missing it. Used by the standing hairpin and by the 0.3 to 0.6 m blend toward it.
function weightBack(v,g,o,T){
 const m0=headPos(poseAt(v,g,.5,o)).distanceTo(T);if(m0<=.03)return;
 const away=V(-T.x,0,-T.z).normalize(),o0={...o},s0=o0.shift?o0.shift.clone():V(0,0,0);let best={o:{...o},m:m0};
 for(let b=.05;b<=.9001;b+=.05){const oo={...o0,shift:s0.clone().addScaledVector(away,b),reach:1,hy:0,el:0,dir:o0.bhYaw!=null?o0.dir:0,elSign:null};if(o0.bhYaw!=null)oo.yaw=oo.bhYaw-oo.dir;
  if(v.lunge){oo.foot=(o0.foot||V(.2,0,.02)).clone().addScaledVector(away,b);oo.lfoot=(o0.lfoot||LFOOT0).clone().addScaledVector(away,b);}
  armFit(v,g,oo,T,.2);const m=headPos(poseAt(v,g,.5,oo)).distanceTo(T)+b*.05;if(m<best.m-1e-4)best={o:oo,m};if(m<.03)break;}
 Object.assign(o,best.o);
}
const STAND_D=.3,STAND_END=.6;   // user 12-15: standing hairpins only within 0.3 m (was 0.5)
// standing hairpin (user 12-15): no step back - the hand slides up the handle (CHOKE m) and the shuttle meets the
// lower strings (HIT m below the centre), with the racket stood up; blended in over the 0.3 to 0.6 m band.
// The handle reaches 0.156 m above the deployed grip point; the strings 0.21 m below their centre.
const CHOKE=.15,HIT=.19;
const bhEdge=(cfg,f)=>{const [x0,top]=cfg.bh,bot=top/1.5;return f>=0?x0-(x0+.2)*(f/top)**2:x0-(x0+.19)*(f/bot)**2;};
function classify(cfg,x,f,h,cross=false,sub=0){
 const d=Math.hypot(x,f<0?f*1.5:f),max=cfg.max??(cfg.def?ZONE.def:ZONE.far),a=Math.atan2(x,f)/D2R,ang=Math.abs(a);
 return {x,f,h,a,d,max,out:d>max,zone:d<=ZONE.near?'near':d<=ZONE.mid?'mid':'far',dir:ang<=40?'front':ang>=110?'back':'side',
  backhand:cfg.bh?x<bhEdge(cfg,f):x<-.15,high:cfg.high?h>=cfg.high:false,cross:!!(cfg.cross&&cross),sub};
}
function pickOf(cfg,gid,row){const pk=cfg.rows[row][2],own=GROUPS.find(x=>x.id===gid);
 if(pk==null)return null;if(typeof pk==='number')return {g:own,v:own.items[pk],label:String(pk+1).padStart(2,'0')+' '+own.items[pk].name};
 const [a,b]=pk.split(':');if(a==='x'){const [id,v]=EXTRA[b];return {g:GROUPS.find(x=>x.id===id),v,label:'새 동작 · '+v.name};}
 const G=GROUPS.find(x=>x.id===a);return {g:G,v:G.items[+b],label:G.name.split(' · ')[0]+' · '+String(+b+1).padStart(2,'0')+' '+G.items[+b].name};}
const LFOOT=LFOOT0;
// Backhand hairpin (user 12-15): the left foot steps back along the drawn foot line and the right foot goes forward
// (far away the left foot stays planted), the pelvis stays between the feet and turns with the chest, and the arm
// (direction, reach and height) finds the shuttle, so the hips never stick out behind.
// The pelvis stays where it is; the arm turns toward the shuttle and reaches out or in and up or down until the racket
// head meets it.
function armFit(v,g,o,T,lo=.4){
 // close in, try the racket head tipped up and tipped down; keep the natural one (up for chest height, down for a low
 // shuttle) unless the other meets the shuttle clearly better
 if(lo<.4&&o.elSign==null){const nat=T.y<.75?-1:1,res=[nat,-nat].map(sg=>{const oo={...o,elSign:sg,el:0};armFit(v,g,oo,T,lo);
   return {oo,miss:headPos(poseAt(v,g,.5,oo)).distanceTo(T)};});
  Object.assign(o,res[1].miss<res[0].miss-.02?res[1].oo:res[0].oo);return;}
 // standing: once the hand is drawn in all the way, a shuttle still inside the racket's length is met by raising the head
 for(let i=0;i<(lo<.4?16:10);i++){const P=poseAt(v,g,.5,o),h=headPos(P),pv=P.pelvis;
  let dd=(Math.atan2(-(T.x-pv.x),-(T.z-pv.z))-Math.atan2(-(h.x-pv.x),-(h.z-pv.z)))/D2R;dd=((dd+540)%360)-180;
  o.dir+=dd;if(o.bhYaw!=null)o.yaw=o.bhYaw-o.dir;
  o.reach=Math.max(lo,Math.min(1.35,o.reach*Math.hypot(T.x-pv.x,T.z-pv.z)/Math.max(1e-3,Math.hypot(h.x-pv.x,h.z-pv.z))));
  // the long match racket: close in, the hand can come back past the body (reach below 0)
  if(lo<.4&&o.reach<=lo+1e-3&&Math.hypot(h.x-pv.x,h.z-pv.z)>Math.hypot(T.x-pv.x,T.z-pv.z))o.reach=Math.max(-.6,o.reach-.08);
  // standing hairpin: the hand may come up to the shoulder and the racket stand fully up (user 12-15: no step back)
  const st=o.stand>=1?1:0;
  o.hy=Math.max(-.45,Math.min(.6+.6*st,o.hy+(T.y-h.y)*1.5));
  if(lo<.4){const hd=Math.hypot(h.x-pv.x,h.z-pv.z),td=Math.hypot(T.x-pv.x,T.z-pv.z);
   // the head goes up for a shuttle at chest height, down for a low one (below the hand)
   const sg=o.elSign??(T.y<.75?-1:1),mag=Math.max(0,Math.min(85+35*st,Math.abs(o.el)+(o.reach<=lo+1e-3||hd<td?(hd-td)*110:0)));o.el=sg*mag;
   // a low shuttle the hand cannot get down to: bend the knees, feet stay put (not when fully standing: no knee bounce)
   const dcap=.15*(1-o.stand);if(o.hy<=-.45+1e-3&&h.y>T.y)o.drop=Math.min(dcap,o.drop+(h.y-T.y)*.9);else if(o.drop>0&&h.y<T.y)o.drop=Math.max(0,o.drop-(T.y-h.y)*.9);}}
}
function bhFit(v,g,o,T,c,mid=false){
 const A=Math.max(0,-c.a),Y=o.bhYaw*D2R,fd=V(Math.cos(Y),0,-Math.sin(Y));
 const w=clamp((Math.hypot(T.x,T.z)-1.0)/.7),LF0=V(0,0,.04).addScaledVector(fd,-.28).lerp(LFOOT,w);
 o.tilt=12;o.tdir=V(T.x,0,T.z).normalize();
 let best=null;
 // pelvis halfway between the feet first; very close shuttles move it back toward the left foot, far ones forward,
 // and at the very edge the left foot is dragged along (up to 0.3). mid: keep it halfway (0.3 to 0.6 m, where the step
 // is blended toward standing and the arm takes up the rest), so the pose changes smoothly with the distance
 for(const drag of mid?[0]:[0,.15,.3])for(const frac of mid?[.5]:[.5,.6,.4,.7,.3,.8,.2,.9]){
  o.lfoot=LF0.clone().addScaledVector(fd,drag);const LF=o.lfoot,d=V(T.x-LF.x,0,T.z-LF.z).length();
  o.foot=LF.clone().addScaledVector(fd,Math.min(1.1,Math.max(.3,d-.45-LONG)));
  o.shift=null;o.reach=1;o.hy=0;o.dir=A;o.yaw=o.bhYaw-o.dir;
  const P0=poseAt(v,g,.5,o).pelvis,PT=LF.clone().lerp(o.foot,frac);o.shift=V(PT.x-P0.x,0,PT.z-P0.z);
  armFit(v,g,o,T);
  const miss=headPos(poseAt(v,g,.5,o)).distanceTo(T)+drag*.05+Math.abs(frac-.5)*.02;
  if(!best||miss<best.miss)best={miss,st:{lfoot:o.lfoot.clone(),foot:o.foot.clone(),shift:o.shift.clone(),reach:o.reach,hy:o.hy,dir:o.dir,yaw:o.yaw}};
  if(best.miss<.02)break;}
 Object.assign(o,best.st);
}
// waist bend for an over-the-head contact at x (model units, + right)
function overBend(x){const P=[[.3,0],[0,14],[-.4,28],[-.8,40]];if(x>=P[0][0])return 0;
 for(let i=1;i<P.length;i++)if(x>=P[i][0]){const [x0,b0]=P[i-1],[x1,b1]=P[i];return Math.round(b0+(b1-b0)*(x0-x)/(x0-x1));}return 40;}
function makePlan(ds,GAME){
 setScale(GAME);   // the match racket at this figure scale (0.88 desktop, 0.97 mobile)
 const cfg=DCFG[ds.g],c=classify(cfg,ds.x,ds.f,ds.h,ds.cross,ds.sub||0),row=cfg.rule(c),pk=pickOf(cfg,ds.g,row);
 // target contact in model units; past the longest reach nothing can be hit (user 12-15)
 const T=V(ds.x/GAME,ds.h/GAME,-ds.f/GAME);
 if(!pk||c.out){const g=GROUPS.find(x=>x.id===ds.g);
  return {cfg,g,c,row,v:g.items[0],o:{...NO,still:1},T,contact:T.clone(),miss:0,none:1,far:c.out};}
 const {g,v}=pk,o={...NO};
 if(ds.g==='serve'){
  o.choke=SERVE_GRIP_M/GAME;
  const contact=headPos(poseAt(v,g,.5,o,GAME));
  return {cfg,g,c,row,v,o,T,contact,miss:0,label:pk.label};
 }
 if(ds.g==='block'&&c.cross)o.turn=T.x>=0?35:-35;
 // very close hairpins (0.3 m or less) are played standing, arm only; the backhand one turns the chest only 45°
 // 0.3 to 0.6 m blends from standing to the full step (user 12-15: no sudden change at the edge)
 const sw=ds.g==='net'?clamp((STAND_END-c.d)/(STAND_END-STAND_D)):0,stand=sw>=1;
 if(v===EXTRA.bhair[1]||v===EXTRA.bpush[1]){const A=Math.max(0,-c.a);o.bhYaw=bhYaw(A)+(45-bhYaw(A))*sw;o.dir=A;o.yaw=o.bhYaw-A;}
 // over-the-head contacts (user 12-15): the waist bends to the left more as the contact moves left, as the compare
 // view's 타점 위치 presets show it - right side 0°, centre 14°, upper left 28°, far left 40° - and the pelvis shift
 // below lines the racket up with the shuttle
 if(v.overArm)o.bend=overBend(T.x);
 const toT=()=>{const cc=headPos(poseAt(v,g,.5,o));o.shift.x+=T.x-cc.x;o.shift.z+=T.z-cc.z;};
 if(stand){
  o.stand=1;o.choke=CHOKE/GAME;o.hit=HIT/GAME;if(v.lunge)o.foot=V(.2,0,.02);armFit(v,g,o,T,.2);
  if(headPos(poseAt(v,g,.5,o)).distanceTo(T)>.03)standFit(v,g,o,T);
  weightBack(v,g,o,T);
 }else if(v.lunge&&o.bhYaw!=null){
  bhFit(v,g,o,T,c,sw>0);
 }else if(v.lunge){
  // lunge: the left foot stays planted, the right foot shoots out toward the shuttle (or along the drawn line for the
  // backhand hairpin), the pelvis sinks between the feet and the upper body leans toward the shuttle; no hop
  const to=V(T.x-LFOOT.x,0,T.z-LFOOT.z),dl=to.length();to.normalize();
  const fd=o.bhYaw!=null?V(Math.cos(o.bhYaw*D2R),0,-Math.sin(o.bhYaw*D2R)):to;
  // backhand hairpin (user 12-15): near the net the left foot steps back along the foot line and the right foot goes
  // forward, so the feet are never side by side; far away the left foot stays planted for the long lunge
  let back=LFOOT;
  if(o.bhYaw!=null){const w=clamp((Math.hypot(T.x,T.z)-1.0)/.7);o.lfoot=V(0,0,.04).addScaledVector(fd,-.28).lerp(LFOOT,w);back=o.lfoot;}
  const footL=()=>{const d=V(T.x-back.x,0,T.z-back.z).length();return Math.min(1.1,Math.max(o.bhYaw!=null?.6:.45,d-.45));};
  o.foot=back.clone().addScaledVector(fd,footL());
  const effective=()=>{const a=poseAt(v,g,.5,o).pelvis,b=poseAt(v,g,.5,{...o,shift:null}).pelvis;o.shift=V(a.x-b.x,0,a.z-b.z);};
  const fit=()=>{const c0=headPos(poseAt(v,g,.5,o));o.shift=V(T.x-c0.x,0,T.z-c0.z);for(let i=0;i<3;i++)toT();effective();
   const P5=poseAt(v,g,.5,o);o.tdir=V(T.x-P5.pelvis.x,0,T.z-P5.pelvis.z).normalize();
   // the backhand hairpin leans a little toward the shuttle with hips and chest together (no hips sticking out)
   if(o.bhYaw!=null)o.tilt=12;else{let best=0,err=1e9;for(let a=0;a<=40;a+=2){const e=headPos(poseAt(v,g,.5,{...o,tilt:a})).distanceTo(T);if(e<err-1e-4){err=e;best=a;}}o.tilt=best;}
   // the lunge sets the pelvis height, so the arm makes up the height (raised or lowered)
   for(let i=0;i<4;i++){const cc=headPos(poseAt(v,g,.5,o));o.hy=Math.max(-.45,Math.min(.6,o.hy+(T.y-cc.y)*1.5));toT();}
   effective();return headPos(poseAt(v,g,.5,o)).distanceTo(T);};
  // at the edge of the reach the back foot is dragged along (up to 0.3) instead of the body hopping
  let miss=fit();
  for(let i=0;i<3&&miss>.04;i++){o.drag=to.clone().multiplyScalar(Math.min(.3,(o.drag?o.drag.length():0)+Math.min(.15,miss)));
   o.foot=back.clone().add(o.drag).addScaledVector(fd,footL());o.hy=0;miss=fit();}
 }else{
  // the match racket is long (user 12-15): a contact below the natural one tips the racket forward (down) up to 60°
  // before the body crouches - overhead becomes a flatter stroke, a push points the racket more forward - and a
  // contact above it tips the racket up to 30° before the body rises
  // an underhand stroke met higher than it reaches (a serve or a lift at the waist) tips the racket up to 60° instead
  if(ds.g==='over'||ds.g==='cutA'||ds.g==='push'||ds.g==='under'){const y0=headPos(poseAt(v,g,.5,o)).y,dir=T.y<y0?-1:1,lim=dir<0?(ds.g==='under'?0:60):(ds.g==='under'?60:30);let best=0,err=Math.abs(y0-T.y);
   for(let e=2;e<=lim;e+=2){const d=headPos(poseAt(v,g,.5,{...o,el:dir*e})).y-T.y;if(Math.abs(d)<err-1e-4){err=Math.abs(d);best=dir*e;}if(dir*d>0)break;}o.el=best;}
  const base=headPos(poseAt(v,g,.5,o)),pel=poseAt(v,g,.5,o).pelvis.y,dy=T.y-base.y;
  o.shift=V(T.x-base.x,0,T.z-base.z);
  // higher: stand up out of the crouch first and jump only for the rest; lower: sink, keeping the pelvis off the floor
  const cr=sample(v.BK,.5)[0];o.drop=dy<0?Math.min(-dy,Math.max(0,pel-.4)):0;o.rise=dy>0?Math.min(dy,cr):0;o.hop=dy>0?Math.min(dy-o.rise,.45):0;
  if(o.hop<.04)o.hop=0;
  {const c2=headPos(poseAt(v,g,.5,o)),r=T.clone().sub(c2);o.shift.x+=r.x;o.shift.z+=r.z;if(r.y>.03)o.hop=Math.min(.45,o.hop+r.y);}
 }
 if(sw>0&&!stand){
  // only part of the step: feet, pelvis and lean are pulled back toward standing and the arm makes up the rest
  const k=1-sw;
  if(o.foot)o.foot=V(.2,0,.02).lerp(o.foot,k);if(o.lfoot)o.lfoot=LFOOT0.clone().lerp(o.lfoot,k);
  if(o.drag)o.drag.multiplyScalar(k);if(o.shift)o.shift.multiplyScalar(k);
  o.tilt*=k;o.drop*=k;o.rise*=k;o.hop*=k;o.stand=sw;o.choke=CHOKE/GAME*sw;o.hit=HIT/GAME*sw;armFit(v,g,o,T,.2);weightBack(v,g,o,T);
 }
 const contact=headPos(poseAt(v,g,.5,o));
 return {cfg,g,c,row,v,o,T,contact,miss:contact.distanceTo(T)*GAME,label:pk.label};
}

export const racketLength=scale=>RACKET_M/scale;
export {RACKET_M,RACKET_SCALE,RACKET_BED,GROUPS,EXTRA,DCFG,NO,poseAt,frameAt,headPos,sample,classify,makePlan,allOf,ANKLE,Y0,SHX,SHY,HIPX,ARM,TS,torsoW,ZONE,V,D2R,clamp,smooth,between};
