import {touchLabels,touchPositions,orientationKey} from '/game/screen/touch-layout.js';
import {ready,user,currentStanding,currentRanking,refreshStanding,accountPanel,getSocialCounts,dismissFriendInvite} from './home.js';
import {queueSync} from './sync.js';
import {initSeason, destArt} from './park-season.js';
import {showMatchLoading, hideMatchLoading} from './park-vs.js';
import {RACKETS, SHOES, UNIFORMS, COSTUMES, GRIP_COLORS, RACKET_STATS, SHOE_STATS, STRINGS, STRING_STATS, SHAFT_FLEX, stringById, STRING_COLORS, STRING_COLOR_PRICE, STENCIL_PRICE, STENCIL_WIDTHS, STENCIL_COLORS, STENCIL_PRESETS, sanitizeStencil, BANNER_LOOKS, PROFILE_LOOKS, DASH_EFFECTS, SMASH_EFFECTS, RENAME_TICKET} from '/game/rules/gear.js';
import {renderStencilToContext} from '/game/render/racket-model.js';
import {cleanNickname, nicknameProblem, MASTER_NICKNAME} from '/game/rules/nickname.js';
import {catalogItem, ownsItem, benefitUnlocked} from '/game/rules/gold.js';
import {missionBoard} from '/game/rules/missions.js';
import {tiers,pointsFor} from '/game/rules/ranks.js';
import {ladderPoints,ladderMarginToPromote,seasonName,seasonOf} from '/game/rules/ladder.js';
import {createUiSfx,bindUiClickSfx} from '/game/audio/ui-sfx.js';

const $ = id => document.getElementById(id);
const wait = ms => new Promise(r => setTimeout(r, ms));
const esc = t => String(t).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ───────── 계정과 게스트 전적 ───────── */
import {previewDash} from '/game/render/dash-effects.js';
const defaultEquip = {racket:'starter',shoes:'basic',uniform:'basic',grip:GRIP_COLORS[0],string:'basic',stringColor:STRING_COLORS[0],stencil:null,head:null,face:null,banner:'basic',card:'basic',smash:'arcade',dash:'none'};
// 12-11 (user): me.tier / me.points are the public ranking tier (tournament games; profile, banners, park, rooms).
// me.single is the single-play tier (AI games), only used where the player picks AI games. Guests have no ranking
// (me.ranked = false, shown as 손님).
const me = {name:'게스트',tier:0,points:0,ranked:false,shield:0,single:{rank:0,points:0},stringState:{id:'basic',durability:100,brokenCount:0},equip:{...defaultEquip},recent:[]};
function restoreProfile(){
  const standing=currentStanding(),ranking=currentRanking();
  me.name=user?.nickname || user?.name || '게스트';
  me.single={rank:standing.rank??0,points:standing.points??0};
  me.ranked=!!ranking; me.tier=ranking?.rank??0; me.points=ranking?.points??0; me.shield=ranking?.shield??0;
  me.stringState=user?.stringState ? {...user.stringState} : {id:'basic',durability:100,brokenCount:0};
  try { me.equip={...defaultEquip,...JSON.parse(localStorage.getItem('astra-equipment')||'{}')}; } catch {}
  for (const [slot,list] of [['racket',RACKETS],['shoes',SHOES],['uniform',UNIFORMS],['banner',BANNER_LOOKS],['card',PROFILE_LOOKS],['smash',SMASH_EFFECTS],['dash',DASH_EFFECTS]]) {
    if (!list.some(item=>item.id===me.equip[slot])) me.equip[slot]=defaultEquip[slot];
  }
  me.equip.string=user ? me.stringState.id : (STRINGS.some(s=>s.id===me.equip.string)?me.equip.string:'basic');
  if(!STRING_COLORS.includes(me.equip.stringColor)) me.equip.stringColor=defaultEquip.stringColor;
  me.equip.stencil=sanitizeStencil(me.equip.stencil);
  // The player card's record is the tournament record too.
  Object.assign(me,{wins:ranking?.wins??0,losses:ranking?.losses??0,best:ranking?.best??0,recent:ranking?.recent??[]});
  flushPlayEntries().catch(()=>{});
  bind();
  const accBtn = $('account-open');
  if (touchCourt && user) { accBtn.textContent = '랭킹'; accBtn.classList.add('ranking-go'); }
  else { accBtn.textContent = user ? '계정 관리' : '로그인'; accBtn.classList.remove('ranking-go'); }
  syncPerfMode();
  if ($('ranking') && !$('ranking').hidden) loadRanking(false);
  // 12-07 (user): logging in or out in the park re-enters the live park, so everyone - me included - sees the
  // account's nickname and tier instead of the guest it joined as. 'minton-account' also fires on every account
  // refresh, so only a real change of who I am (or my standing) reconnects.
  const key=[user?.id??user?.name??'',me.name,me.tier,me.points].join('|');
  if(parkLive&&liveKey!==null&&key!==liveKey)parkLive.rejoin();
  liveKey=key;
}
let liveKey=null;
function formDate(now = Date.now()) {
  return new Date(now + 9 * 3600000).toISOString().slice(5, 10).replace('-', '.');
}
async function flushPlayEntries(){
  const owner=user;
  if(!owner)return;
  const prefix='minton-pending-play:'+owner.name+':';
  for(const key of Object.keys(localStorage).filter(k=>k.startsWith(prefix))){
    if(user!==owner)return;
    const res=await fetch('/api/account/play',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({match:key.slice(prefix.length)})});
    if(!res.ok)return;
    const {plays}=await res.json();
    localStorage.removeItem(key);
    if(user===owner)owner.plays=Math.max(owner.plays||0,plays);
  }
}
function countPlay(match){
  if(!match)return;
  const key=user?'minton-pending-play:'+user.name+':':'minton-play:guest:';
  localStorage.setItem(key+match,'1');
  if(user)flushPlayEntries().catch(()=>{});
}
function saveEquipment(){localStorage.setItem('astra-equipment',JSON.stringify(me.equip));queueSync();}
$('lab-fab').onclick=()=>{
  const notes=$('lab-notes');notes.hidden=!notes.hidden;$('lab-fab').setAttribute('aria-expanded',String(!notes.hidden));
  const entries={
    // 12-08 (user): phones and the app get touch wording (no mouse, no keys; the back button steps back).
    lobby:['배드민턴 공원',touchCourt?'간판을 눌러 입장하세요. 프로필을 누르면 선수증과 대회 현황이 열리고, 선수증을 눌러 뒤집으면 최근 다섯 경기 기록을 볼 수 있습니다. 뒤로가기 버튼으로 한 단계씩 돌아갑니다.':'간판을 눌러 입장하세요. 프로필에 마우스를 올리면 대회 현황을 보고, 선수증을 뒤집으면 최근 다섯 경기 기록을 확인할 수 있습니다.'],
    arena:['대회 신청','단식과 복식 모두 15점 단판입니다. 내 등급 정규전, 친구 방 코드, 자동 매칭 중 한 가지를 선택하세요.'],
    lesson:['민턴 아카데미','AI 연습은 초심부터 국가대표까지 선택할 수 있습니다. 헌볼 레슨은 체크한 순서로 진행하며 세 번 받아치면 다음 샷으로 넘어갑니다.'],
    shop:['라켓 상점',`장비를 누르면 내 선수에게 착용한 모습을 볼 수 있습니다. ${touchCourt?'캐릭터를 손가락으로 밀어 돌려 보세요':'드래그로 캐릭터를 돌려 보세요'}. 보유한 장비는 경기에 적용됩니다.`],
    match:['경기 화면','내 선수는 민트색, 파트너는 주황색으로 표시됩니다. 타구 판정과 경기 기록은 실제 랠리에 맞춰 표시됩니다.']
  };
  const [title,body]=entries[scene==='dest'?dest:scene];$('notes-body').innerHTML='<h4>'+title+'</h4><p>'+body+'</p>';
};
const tierName = i => tiers[i]?.name ?? '';
const myTierName = () => me.ranked ? tierName(me.tier) : '손님';   // my public tier label
// 12-06 (user): long names shrink to fit their box instead of being cut. Width in "Hangul characters".
const textWeight = t => [...String(t)].reduce((n, c) => n + (/[가-힣]/.test(c) ? 1 : c === ' ' ? .35 : .62), 0);
const fitScale = (text, room) => Math.max(.4, Math.min(1, room / Math.max(1, textWeight(text))));
const FIT_ROOM = {'card-name': 5.2, 'card-tier': 4.2};   // characters that fit at full size on the player card
let rankingChanged = false, lastRankPos = {singles: null, doubles: null}, lastRankSeason = null, rankSeenAccount = null;
function rankSeenKey(accountName, season, mode = 'singles') { return mode === 'singles' ? `minton-rank-seen:${accountName}:${season}` : `minton-rank-seen:${accountName}:${season}:${mode}`; }
function syncBadges() {
  const missionReady = user && !user.master ? (user.missions?.ready ?? 0) : 0;
  const socialAlerts = user ? (getSocialCounts?.()?.alerts ?? 0) : 0;
  const hasRankChange = !!(user && !user.master && rankingChanged);
  const fmt = n => n > 9 ? '9+' : String(n);

  const mDot = $('mission-ready-tag');
  if (mDot) { mDot.hidden = missionReady <= 0; if (missionReady > 0) mDot.textContent = fmt(missionReady); }

  const fDot = $('friends-ready-tag');
  if (fDot) { fDot.hidden = socialAlerts <= 0; if (socialAlerts > 0) fDot.textContent = fmt(socialAlerts); }

  const rDot = $('ranking-change-tag');
  if (rDot) { rDot.hidden = !hasRankChange; rDot.textContent = '!'; }

  const pDot = $('profile-rank-tag');
  if (pDot) { pDot.hidden = !(touchCourt && hasRankChange); pDot.textContent = '!'; }

  const accBtn = $('account-open');
  if (accBtn) accBtn.classList.toggle('has-rank-change', !!(touchCourt && hasRankChange));

  const outerDot = $('badge-mission-dot');
  if (outerDot) {
    const total = missionReady + socialAlerts;
    if (total > 0) {
      outerDot.hidden = false;
      outerDot.classList.remove('is-bang');
      outerDot.textContent = fmt(total);
    } else if (hasRankChange) {
      outerDot.hidden = false;
      outerDot.classList.add('is-bang');
      outerDot.textContent = '!';
    } else {
      outerDot.hidden = true;
      outerDot.classList.remove('is-bang');
    }
  }
}
function applyRankingSeen(data, acknowledge = false) {
  if (!user || user.master || !data?.me || data.me.master) {
    rankingChanged = false;
    syncBadges();
    return;
  }
  const season = data.season ?? seasonOf(Date.now());
  const mode = data.mode === 'doubles' ? 'doubles' : 'singles';
  const curVal = data.me.ranked && Number.isInteger(data.me.pos) ? String(data.me.pos) : 'unranked';
  lastRankPos[mode] = curVal;
  lastRankSeason = season;
  const key = rankSeenKey(user.name, season, mode);
  try {
    if (acknowledge) {
      localStorage.setItem(key, curVal);
      // Re-evaluate whether the other mode still has an unacknowledged change.
      const other = mode === 'doubles' ? 'singles' : 'doubles';
      const otherPrev = localStorage.getItem(rankSeenKey(user.name, season, other));
      rankingChanged = lastRankPos[other] !== null && otherPrev !== null && otherPrev !== lastRankPos[other];
    } else {
      const prev = localStorage.getItem(key);
      if (prev === null) {
        localStorage.setItem(key, curVal);
      } else if (prev !== curVal) {
        rankingChanged = true;
      }
    }
  } catch { rankingChanged = false; }
  syncBadges();
}
async function checkRankingChange() {
  if (!user || user.master) {
    rankingChanged = false;
    lastRankPos = {singles: null, doubles: null};
    rankSeenAccount = null;
    syncBadges();
    return;
  }
  try {
    const [rS, rD] = await Promise.all(['singles', 'doubles'].map(m =>
      fetch('/api/ranking/leaderboard?limit=1&mode=' + m, { cache: 'no-store', signal: AbortSignal.timeout?.(8000) }).then(r => r.ok ? r.json() : null).catch(() => null)
    ));
    const open = $('ranking') && !$('ranking').hidden;
    rankingChanged = false;
    if (rS) applyRankingSeen(rS, open && rankingMode === 'singles');
    if (rD) applyRankingSeen(rD, open && rankingMode === 'doubles');
  } catch {}
}
function bind() {
  for (const el of document.querySelectorAll('[data-bind]')) {
    const k = el.dataset.bind;
    el.textContent = k === 'name' ? me.name : k === 'tier' ? myTierName() : k === 'points' ? me.points : k === 'pct' ? me.points + '%' : k === 'coins' ? (user?.coins ?? 0).toLocaleString() : el.textContent;
    if (k === 'tier') el.dataset.tier = me.tier;   // tier colour (12-06): see .tier-fx in park.css
    for (const [cls, room] of Object.entries(FIT_ROOM)) if (el.classList.contains(cls)) el.style.setProperty('--fit', fitScale(el.textContent, room));
  }
  const coinsEl = $('live-coins');
  if (coinsEl) coinsEl.hidden = !user;
  const swEl = $('str-warn-pill'), lw = lowStringWarn();
  if (swEl) {
    swEl.hidden = !lw;
    if (lw) swEl.textContent = `🧵 줄 ${lw.dur}%`;
  }
  if (!user) { rankingChanged = false; lastRankPos = {singles: null, doubles: null}; rankSeenAccount = null; }
  else if (rankSeenAccount !== user.name) { rankSeenAccount = user.name; checkRankingChange(); }
  syncBadges();
  if ($('missions') && !$('missions').hidden) renderMissions();
}
const marginToPromote = (points=me.single.points) => Array.from({length:15},(_,i)=>i+1).find(i=>points+pointsFor(true,i)>=100);
function lowStringWarn() {
  if (!user) return null;
  const ss = me.stringState;
  if (!ss) return null;
  const spec = stringById(ss.id);
  if (!spec || spec.infinite) return null;
  const dur = Math.round(ss.durability ?? 100);
  return dur < 25 ? {name: spec.name, dur} : null;
}
$('str-warn-pill')?.addEventListener('click', () => {
  enter('shop');
  setTimeout(() => openShop('racket', 'string'), 420);
});

/* ───────── 게임 설정 저장소 (경기 화면과 같은 키) ───────── */
const incoming=new URLSearchParams(location.search);
const touchCourt=document.documentElement.dataset.device==='touch';
const STORE = touchCourt?'astra-mobile-settings':'astra-third-settings';
if(touchCourt)document.querySelector('.stage-cap span').textContent='밀어서 돌려 보기';
const KEY_ACTIONS = [['attack', '공격', '스매시 · 드라이브'], ['lift', '올리기', '클리어 · 언더'], ['place', '놓기', '드롭 · 헤어핀'], ['dash', '대쉬', ''], ['jump', '점프', ''],
  ['up', '앞', '네트 쪽'], ['down', '뒤', ''], ['left', '왼쪽', ''], ['right', '오른쪽', '']];
const DEFAULT_KEYS = {lift: 'KeyQ', attack: 'KeyW', place: 'KeyE', dash: 'ShiftLeft', jump: 'Space', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight'};
const KEY_NAMES = {Space: 'SPACE', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: 'L-SHIFT', ShiftRight: 'R-SHIFT', Tab: 'TAB', CapsLock: 'CAPS', Enter: 'ENTER',
  Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`'};
const keyLabel = code => KEY_NAMES[code] ?? (/^(?:Key|Digit)(.)$/.exec(code)?.[1]) ?? code.replace(/^Numpad/, 'NUM ');
function readSettings() { try { return JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch { return {}; } }
function writeSettings(patch) { try { localStorage.setItem(STORE, JSON.stringify({...readSettings(), ...patch, v: 5})); syncPerfMode(); queueSync(); } catch {} }
const isLitePerf = () => !!readSettings().perfMode || matchMedia('(prefers-reduced-motion:reduce)').matches;
function syncPerfMode() {
  document.documentElement.dataset.perf = isLitePerf() ? 'lite' : 'full';
}
syncPerfMode();
// 12-06 (user): the keyboard is the only desktop control - the mouse-swing scheme is gone.
const control = () => 'keyboard';
const keymap = () => ({...DEFAULT_KEYS, ...(readSettings().keys || {})});
const shotKeys = () => ({...DEFAULT_KEYS, ...(readSettings().keys || {})});

/* ───────── 장면 전환 ───────── */
const scenes = {lobby: $('lobby'), dest: $('dest'), match: $('match')};
let scene = 'lobby';
function syncLobbyPause() {
  const paused = scene !== 'lobby' || scenes.lobby.classList.contains('entering')
    || !!document.querySelector('.overlay:not([hidden]), dialog[open]');
  document.body.classList.toggle('lobby-paused', paused);
}
// P0 (12-13): automatically pause background 3D park & snow loops whenever any overlay or modal dialog is open.
{
  const pauseObs = new MutationObserver(syncLobbyPause);
  for (const el of document.querySelectorAll('.overlay, #account-panel')) {
    pauseObs.observe(el, {attributes: true, attributeFilter: ['hidden', 'open']});
  }
  $('account-panel')?.addEventListener('close', syncLobbyPause);
}
function setScene(name) { $('lab-notes').hidden=true;$('lab-fab').setAttribute('aria-expanded','false');scene = name; for (const [k, el] of Object.entries(scenes)){el.classList.toggle('is-on', k === name);el.inert=k!==name;} syncLobbyPause(); }
function toast(text, ms = 2200) { const t = $('toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), ms); }

/* ───────── 1. 공원 로비 ───────── */
const park = $('park'), parkCam = $('park-cam');
const LAMPS = [[148, 302], [268, 468], [553, 380], [700, 440], [742, 358], [858, 290], [925, 500], [971, 300], [1025, 395], [1097, 500], [1185, 440], [1216, 522], [1385, 215], [1408, 262], [90, 290], [826, 140], [1304, 497]];
document.querySelector('.lamps').innerHTML = LAMPS.map(([x, y], i) => `<i style="left:${x / 15.68}%;top:${y / 5.49}%;animation-delay:${-(i * .37) % 3.2}s;animation-duration:${2.6 + (i % 4) * .4}s"></i>`).join('');
document.querySelector('.petals').innerHTML = Array.from({length: 26}, (_, i) => {
  const left = i % 2 ? 84 + Math.random() * 16 : Math.random() * 14, d = 8 + Math.random() * 7;
  return `<i style="left:${left}%;--d:${d}s;--delay:${-Math.random() * d}s;--s1:${(Math.random() * 6 - 3).toFixed(1)}cqw;--s2:${(Math.random() * 8 - 6).toFixed(1)}cqw;--s3:${(Math.random() * 14 - 9).toFixed(1)}cqw"></i>`;
}).join('');
// 12-07 (user): 지금 달로 공원 풍경·날씨를 바꾼다 (park-season.js).
initSeason({lobby: $('lobby'), img: document.querySelector('.park-img')});
// 간판·클릭 영역은 기존 1568 × 549 좌표에 고정하고 풍경만 아래로 이어 그린다.
const parkView = $('park-view'), PW = 1568, PH = 549, ART_HEIGHT = 1100;
const parkPan = {t: .55, w: 0, h: 0, portrait: false};
function layoutPark() {
  const W = innerWidth, H = innerHeight;
  const scale = Math.max(W / PW, H / ART_HEIGHT, W / H < .95 ? H * .62 / PH : 0);
  parkPan.w = PW * scale; parkPan.h = PH * scale;
  parkPan.portrait = parkPan.w > W + 1;
  park.style.width = parkPan.w + 'px'; park.style.height = parkPan.h + 'px';
  parkView.classList.toggle('portrait', parkPan.portrait);
  if (parkPan.portrait) parkView.scrollLeft = .3 * parkPan.w - W / 2;

}
function panPark() {}
addEventListener('resize', layoutPark);
// 12-07 (user): the park stays still - no parallax following the mouse.
layoutPark();
for (const b of document.querySelectorAll('[data-go]')) b.addEventListener('click', () => enter(b.dataset.go));
// 간판 하나에 강조가 한 가지만: 간판 글자·테두리 빛·말풍선이 같은 'hot' 상태로 함께 켜지고 꺼진다.
function hotSign(k) { for (const el of document.querySelectorAll('.sign-text,.sign-halo,.sign')) el.classList.toggle('hot', el.dataset.for === k || el.dataset.go === k && el.classList.contains('sign')); }
for (const s of document.querySelectorAll('.sign,.hit')) { s.addEventListener('pointerenter', () => hotSign(s.dataset.go)); s.addEventListener('pointerleave', () => hotSign(null)); s.addEventListener('focus', () => hotSign(s.dataset.go)); s.addEventListener('blur', () => hotSign(null)); }
let statusAt=0;
async function refreshLobbyStatus(){
  if(Date.now()-statusAt<5000)return;
  statusAt=Date.now();
  try{
    const res=await fetch('/api/lobby/status',{cache:'no-store'});
    if(!res.ok)throw Error();
    const data=await res.json();$('live-q').textContent=data.waiting;$('live-courts').textContent=data.courts;
  }catch{$('live-q').textContent=$('live-courts').textContent='—';}
}
const badgeWrap = $('badge-wrap');
function setBadgeDrawer(open) {
  badgeWrap.classList.toggle('open', open);
  $('badge').setAttribute('aria-expanded', String(open));
  if (open) refreshLobbyStatus();
}
for(const event of ['pointerenter','focusin']) badgeWrap.addEventListener(event, refreshLobbyStatus);
$('badge').onclick = e => {
  e.stopPropagation();
  // Mobile (1-tap dropdown drawer): tap opens profile / mission / gold / status drawer; PC opens profile directly.
  if (touchCourt) setBadgeDrawer(!badgeWrap.classList.contains('open'));
  else openProfile();
};
$('badge-profile-open').onclick = e => { e.stopPropagation(); setBadgeDrawer(false); openProfile(); };
$('mission-open').onclick = e => { e.stopPropagation(); setBadgeDrawer(false); openMissions(); };
$('ranking-open').onclick = e => { e.stopPropagation(); setBadgeDrawer(false); openRanking(); };
$('friends-open').onclick = e => { e.stopPropagation(); setBadgeDrawer(false); accountPanel('friends'); };
document.addEventListener('click', e => { if (badgeWrap.classList.contains('open') && !badgeWrap.contains(e.target)) setBadgeDrawer(false); });
$('gear-btn').onclick = () => { setBadgeDrawer(false); openSettings(); };

const ORIGIN = {arena: [30, 40], lesson: [70, 32], shop: [83.5, 56]};
const DEST = {
  arena: {kicker: 'SHUTTLE PARK ARENA', title: '대회 체육관'},
  lesson: {kicker: 'MINTON ACADEMY', title: '민턴 아카데미 · 레슨장'},
  shop: {kicker: 'RACKET SHOP', title: '라켓 상점'},
};
let busy = false, dest = null;
const film = $('film'), inside = $('inside'), cam = $('cam');
let visit = 0, cancelDoor = null;
// 12-07: pointing at a building starts fetching its door picture (this season's), so the door shows at once.
// QA-13: preload via Image() cache instead of <link rel="prefetch"> so clicking right after hover does not trigger a
// second parallel download of the same 400+ KB door poster.
const prefetched=new Map();
function prefetchImage(src){
  if(!src||prefetched.has(src)||navigator.connection?.saveData)return;
  const img=new Image();img.decoding='async';img.src=src;
  img.decode?.().catch(()=>{});
  prefetched.set(src,img);
}
function prefetchDoor(k){
  if(!k)return;
  const a=destArt(k);
  prefetchImage(a.poster);
  prefetchImage(a.inside);
}
// P1 (12-13): pre-decode profile pass artwork during idle so opening the Profile medal never stalls on first frame.
{const idle=window.requestIdleCallback||(fn=>setTimeout(fn,1200));idle(()=>prefetchImage('/lobby/park/pass.webp'));}
for(const el of document.querySelectorAll('.sign,.hit,.portrait-park [data-go]'))for(const ev of ['pointerenter','focus','touchstart'])el.addEventListener(ev,()=>prefetchDoor(el.dataset.go),{passive:true});
let doorFilmSrc='';
function prepareDoor(k) {
  film.pause();
  inside.classList.remove('on');
  // P1 (12-13): set only poster & inside image before the park zoom; defer heavy MP4 src binding until after the zoom
  // finishes so hardware H.264 decoder init never stutters the park zoom animation.
  const art = destArt(k);
  doorFilmSrc = art.film;
  film.poster = art.poster;
  inside.src = art.inside;
}
function bindDoorFilm() {
  if (!doorFilmSrc || isLitePerf()) return;
  if (!film.getAttribute('src') || !film.src.endsWith(doorFilmSrc)) film.src = doorFilmSrc;
}
const uiSfx = createUiSfx();
const lobbyVol = () => { const v = readSettings().volume; return Number.isFinite(v) ? v : 0.8; };
bindUiClickSfx(lobbyVol, uiSfx);

async function enter(k) {
  if (busy) return;
  uiSfx.prime();
  busy = true;
  const ticket = ++visit;
  cancelDoor?.();
  prepareDoor(k);
  const lobby = $('lobby');
  if (scene === 'lobby') {
    const [ox, oy] = ORIGIN[k];
    parkCam.style.setProperty('--ox', ox + '%');
    parkCam.style.setProperty('--oy', oy + '%');
    lobby.classList.add('entering');
    syncLobbyPause();
    parkCam.style.setProperty('--zoom', isLitePerf() ? 1.12 : 1.28);
    await wait(isLitePerf() ? 180 : 360);
    if (ticket !== visit) return;
  }
  closeOverlays(); showDest(k, ticket); setScene('dest');
  await wait(isLitePerf() ? 220 : 520);
  if (ticket !== visit) return;
  lobby.classList.remove('entering'); parkCam.style.setProperty('--zoom', 1.02);
  syncLobbyPause();
  busy = false;
}
function toPark() {
  const wasMatch = scene === 'match';
  ++visit; cancelDoor?.(); film.pause(); busy = false;
  stopMatch(); closeOverlays(); closeShop();
  const lobby = $('lobby');
  lobby.classList.remove('entering');
  parkCam.style.setProperty('--zoom', 1.02);
  setScene('lobby'); dest = null; $('vs').hidden=true;restoreProfile();
  if (wasMatch && user) { refreshStanding().catch(()=>{}); checkRankingChange(); }
}

/* ───────── 2. 목적지 ───────── */
// 12-07 (3G tests: the court's models only started downloading after the form and the door - 10 s of waiting on a slow
// line): at the gym or the academy, while the player fills in the form, fetch what the court will need. /game/assets is
// cached for a day (vercel.json), so the court then takes these from the browser cache. Phones get their own page but
// the same models. Skipped when the browser asks to save data.
let courtPrefetched=false;
function prefetchCourt(){
  if(courtPrefetched||navigator.connection?.saveData)return;courtPrefetched=true;
  for(const f of ['player.meshopt.glb','shuttle.glb','shuttle-lite.glb','racket.glb','clip-contacts.json','audio/touch.wav','audio/drive.wav','audio/power.wav','audio/smash-perfect.wav','audio/smash-good.wav','audio/drive-perfect.wav','audio/drop.wav','audio/hairpin.wav','audio/push.wav'])
    fetch('/game/assets/'+f,{priority:'low'}).catch(()=>{});
}
function showDest(k, ticket) {
  dest = k; const d = DEST[k];
  $('dest').classList.remove('boarding');
  cam.style.setProperty('--cz', 1);
  $('hotspots').innerHTML = ''; $('board-wrap').innerHTML = ''; closeShop();
  $('dest-title').innerHTML = `<small>${d.kicker}</small>${d.title}`; $('dest-title').classList.add('on');
  $('back').querySelector('span').textContent = '공원으로';
  // P1 (12-13): stagger heavy court prefetch & MP4 binding until after the entrance zoom + 3D board-in settle.
  if (k !== 'shop') {
    setTimeout(() => {
      if (ticket !== visit || scene !== 'dest') return;
      bindDoorFilm();
      const idle = window.requestIdleCallback || (fn => setTimeout(fn, 150));
      idle(() => { if (scene === 'dest') prefetchCourt(); });
    }, isLitePerf() ? 450 : 1200);
  }
  setTimeout(async () => {
    if (ticket !== visit || scene !== 'dest') return;
    if (k === 'shop') {
      toast('상점 문이 열립니다');
      if (await openDoor() && ticket === visit) openShop();
    } else {
      $('dest').classList.add('boarding');
      if (k === 'arena') arenaBoard();else lessonBoard();
      // 12-06 live park / 12-12 friend invite: opens the friend room (null = make one, else join that code).
      if(k==='arena' && parkChallenge){
        const c=parkChallenge;parkChallenge=null;initialEntry=false;pendingInvite=c.code;
        pickArena('fmt', c.doubles ? 'doubles' : 'singles');pickArena('mode','multi');pickArena('multi','friend');
      }
      if(initialEntry){
        initialEntry=false;
        const fmt=(incoming.get('format')||incoming.get('play'))==='doubles'?'doubles':'singles';
        if(k==='arena' && (pendingInvite||incoming.has('online')||incoming.has('play'))){
          pickArena('fmt',fmt);pickArena('mode',pendingInvite||incoming.has('online')?'multi':'single');
          if(form.mode==='multi')pickArena('multi',incoming.get('online')==='quick'?'tour':'friend');
        }
        if(k==='lesson' && ['practice','tutorial'].includes(incoming.get('mode'))){
          const ai=incoming.get('mode')==='practice';pickLesson('kind',ai?'ai':'feed');
          if(ai){pickLesson('fmt',fmt);const rank=Number(incoming.get('rank'));if(incoming.has('rank')&&tiers[rank])pickLesson('tier',rank);}
          else for(const id of new Set((incoming.get('shots')||incoming.get('shot')||'').split(',')))if(LESSON_SHOTS.some(s=>s[0]===id))toggleShot(id);
        }
      }
    }
  }, 540);
}
// 정상 재생 시 실제 마지막 프레임을 유지한다. 영상 오류나 장시간 정지는 실내 원화로 연결한다.
function openDoor() {
  uiSfx.doorOpen(lobbyVol());
  if (isLitePerf()) {
    return new Promise(resolve => {
      $('dest-title').classList.remove('on');
      inside.classList.add('on');
      const t = setTimeout(() => { cancelDoor = null; resolve(true); }, 260);
      cancelDoor = () => { clearTimeout(t); cancelDoor = null; resolve(false); };
    });
  }
  return new Promise(resolve => {
    const events = new AbortController();
    const opts = {signal: events.signal};
    let timer;
    const finish = (entered, fallback = false) => {
      if (events.signal.aborted) return;
      events.abort(); clearTimeout(timer); cancelDoor = null;
      if (fallback) { film.pause(); inside.classList.add('on'); }
      resolve(entered);
    };
    const onStall = () => finish(true, true);
    // 12-07 (slow connections): if the film stops moving for 1.5 s (still downloading), go straight to the inside picture
    // instead of standing at a frozen door for up to 12 s.
    const armWatchdog = () => {
      clearTimeout(timer);
      timer = setTimeout(onStall, 1500);
    };
    cancelDoor = () => finish(false);
    $('dest-title').classList.remove('on');
    bindDoorFilm();
    film.addEventListener('ended', () => finish(true), opts);
    film.addEventListener('error', onStall, opts);
    film.addEventListener('timeupdate', armWatchdog, opts);
    armWatchdog();
    film.play().catch(onStall);
  });
}
// 12-08: turning a phone swaps the door/inside pictures between the upright (-portrait) and the wide versions.
matchMedia('(orientation:portrait)').addEventListener?.('change', () => {
  if (scene !== 'dest' || !dest || document.documentElement.dataset.device !== 'touch') return;
  if (film.paused && !film.currentTime) prepareDoor(dest);
  else if (film.paused || film.ended) { inside.src = destArt(dest).inside; inside.classList.add('on'); }
});
$('back').onclick = () => backOne();
function backOne() {
  if ($('promo-stage') && !$('promo-stage').hidden) return closePromoSpotlight();
  if (!$('result').hidden) return toPark();
  if (closeOverlays()) return;
  if (scene === 'match') return toPark();
  if (scene === 'dest') return toPark();
}

function mobileBack() {
  const dialog = [...document.querySelectorAll('dialog[open]')].pop();
  if (dialog) { dialog.requestClose ? dialog.requestClose() : dialog.close(); return true; }
  const invBanner = document.querySelector('.invite-banner');
  if (invBanner) { invBanner.remove(); return true; }
  if (!$('result').hidden) { toPark(); return true; }
  if (closeOverlays()) return true;
  if (scene === 'match' && courtFrame) {
    courtFrame.contentWindow.postMessage({type:'park-back'}, location.origin);
    return true;
  }
  if (scene !== 'lobby' || busy) { toPark(); return true; }
  return false;
}

const nativeApp = window.Capacitor?.isNativePlatform?.() ? window.Capacitor : null;
if (nativeApp) {
  let exitArmed = 0;
  nativeApp.addListener('App', 'backButton', () => {
    if (mobileBack()) { exitArmed = 0; return; }
    if (Date.now() - exitArmed < 2000) return nativeApp.nativeCallback('App', 'exitApp', {});
    exitArmed = Date.now(); toast('한 번 더 누르면 앱을 닫습니다.', 2000);
  });
  addEventListener('offline', () => toast('인터넷 연결이 끊겼습니다. 다시 연결되면 이어서 할 수 있어요.', 4000));
  addEventListener('online', () => toast('인터넷에 다시 연결되었습니다.', 1800));
} else if (touchCourt) {
  // Create the entry during a real interaction so browser Back does not skip it.
  const armBack = () => {
    if (!history.state?.parkScreen) history.pushState({...history.state, parkScreen:true}, '');
  };
  document.addEventListener('click', armBack, {capture:true});
  addEventListener('popstate', event => {
    if (event.state?.parkScreen || !mobileBack()) return;
    if (scene !== 'lobby' || document.querySelector('.overlay:not([hidden]),dialog[open]')) armBack();
  });
}

/* 신청서 공통 */
const typeState = {token: 0};
async function typeInto(el, html) {
  // Only when the summary line itself is out of view (12-07: scrolling on every pick moved the next checkbox away
  // from under the cursor; the submit button now stays pinned at the bottom of the paper).
  const paper = el.closest('.paper');
  if (paper) setTimeout(() => { const p = paper.getBoundingClientRect(), r = el.getBoundingClientRect(); if (r.bottom > p.bottom - 70 && !paper.matches(':hover')) el.scrollIntoView({block: 'nearest'}); }, 60);
  // html은 글자와 <b>…</b>만 쓴다: 조각마다 한 글자씩 쳐 나간다.
  const token = ++typeState.token;
  el.innerHTML = ''; el.classList.remove('idle');
  const caret = document.createElement('span'); caret.className = 'caret';
  for (const part of html.split(/(<b>.*?<\/b>)/).filter(Boolean)) {
    const bold = part.startsWith('<b>'), text = bold ? part.slice(3, -4) : part;
    const target = bold ? document.createElement('b') : document.createTextNode('');
    el.append(target);
    for (let i = 1; i <= text.length; i++) {
      if (token !== typeState.token) return;
      target.textContent = text.slice(0, i); el.append(caret); await wait(16);
    }
  }
}
function optHtml({key, val, title, sub, kbd, icon = ''}) {
  return `<button class="opt" role="radio" aria-checked="false" data-k="${key}" data-v="${val}">${kbd ? `<kbd>${kbd}</kbd>` : ''}<strong>${icon}${title}</strong>${sub ? `<small>${sub}</small>` : ''}</button>`;
}
function paperHead(title, sub, no) {
  return `<div class="paper-head"><span class="emblem"><svg class="ico"><use href="#i-shuttle"/></svg></span><div><small>${sub}</small><h2>${title}</h2></div><span class="no">${no}</span></div>`;
}
function stampApplication() {
  const board = $('board'), stamp = $('stamp');
  board.inert = true;
  if (touchCourt) board.append(stamp);
  stamp.classList.add('on');
  board.classList.add('thump');
  return board;
}
function setChecked(root, key, val) { for (const b of root.querySelectorAll(`.opt[data-k="${key}"]`)) b.setAttribute('aria-checked', String(b.dataset.v === String(val))); }

/* 대회 신청서 */
const form = {fmt: null, mode: null, multi: null, joined: false, matched: false, code: ''};
function arenaBoard() {
  Object.assign(form, {fmt: null, mode: null, multi: null, joined: false, matched: false, code: ''});
  const lw = lowStringWarn();
  const strBanner = lw ? `<div class="arena-str-warn"><span>⚠️ 장착 중인 <b>${esc(lw.name)}</b> 내구도가 <b>${lw.dur}%</b>입니다. 경기 중 끊어질 수 있어요!</span><button type="button" data-go-string>줄 교체하기</button></div>` : '';
  $('board-wrap').innerHTML = `<div class="board" id="board"><div class="clip"></div><div class="paper">
    ${paperHead('대회 참가 신청서', 'SHUTTLE PARK OPEN', formDate())}${strBanner}
    <div class="field"><h3><i>1</i>종목</h3><div class="opts" role="radiogroup" aria-label="종목">
      ${optHtml({key: 'fmt', val: 'singles', title: '단식', sub: '코트 전체를 혼자', kbd: '1', icon: '<span class="mini-court"></span>'})}
      ${optHtml({key: 'fmt', val: 'doubles', title: '복식', sub: '파트너와 둘이서', kbd: '2', icon: '<span class="mini-court dbl"></span>'})}</div></div>
    <div class="field"><h3><i>2</i>점수<span>모든 경기 통일</span></h3><div class="fixed-pill"><b>15점</b><small>단판 · 2점 차 · 최대 21점</small><span class="lock">고정</span></div></div>
    <div class="field"><h3><i>3</i>참가 방식</h3><div class="opts" role="radiogroup" aria-label="참가 방식">
      ${optHtml({key: 'mode', val: 'single', title: '싱글 플레이', sub: '본인의 조를 승급하세요!', kbd: '3'})}
      ${optHtml({key: 'mode', val: 'multi', title: '멀티 플레이', sub: '다른 사람들과 붙어 승리하여 등급을 올리세요!', kbd: '4'})}</div>
      <div class="detail" id="detail"><div id="detail-in"></div></div></div>
    <div class="summary idle" id="summary">항목을 고르면 신청 내용이 여기에 적힙니다.</div>
    <div class="paper-foot"><div class="sign-line">신청인<b>${esc(me.name)}</b></div><button class="submit" id="submit" disabled>신청서 제출 <kbd>Enter</kbd></button></div>
    <div class="stamp" id="stamp">접수 완료</div></div></div>`;
  const board = $('board');
  board.querySelector('[data-go-string]')?.addEventListener('click', () => {
    enter('shop');
    setTimeout(() => openShop('racket', 'string'), 420);
  });
  board.addEventListener('click', e => {
    const o = e.target.closest('.opt'); if (!o) return;
    pickArena(o.dataset.k, o.dataset.v);
  });
  $('submit').onclick = submitArena;
}
function pickArena(k, v) {
  if (!$('board') || $('board').inert) return;
  if (k === 'multi' && form.mode !== 'multi') return;
  if(['mode','multi','fmt'].includes(k)){stopMatch();roomState=null;}
  form[k] = v; setChecked($('board'), k, v);
  if (k === 'mode') { form.multi = null; form.joined = form.matched = false; renderArenaDetail(); }
  if (k === 'multi') { form.joined = form.matched = false; renderMultiDetail(); }
  if (k === 'fmt' && form.mode) { form.joined = false; renderArenaDetail(true); }
  updateArena();
}
function renderArenaDetail(keepMulti) {
  const d = $('detail'), box = $('detail-in');
  if (!form.mode) { d.classList.remove('open'); return; }
  const t = tierName(me.single.rank), dbl = form.fmt === 'doubles', sp = me.single.points;
  if (form.mode === 'single') {
    const g = pointsFor(true,8);
    box.innerHTML = `<div class="detail-inner"><div class="tier-card"><span class="tier-medal" data-tier="${me.single.rank}" style="--fit:${fitScale(t, 2.3)}">${t}</span><div class="tier-copy">
      <strong>${t} 정규전</strong><small>${dbl ? `파트너 ${t} AI와 함께 · 상대 ${t} AI 2명` : `상대 ${t} AI 1명`} · 내 조로 자동 배정</small>
      <div class="tier-gauge" style="--p:${sp}%;--g:${Math.min(100 - sp, g)}%"><i></i><em></em></div>
      <div class="tier-foot"><span>싱글 급수 <b>${sp}</b>/100P</span><span>${me.single.rank===7?'최고 등급':marginToPromote()===undefined?'승리 시 승급 포인트 적립':Math.max(1,marginToPromote())+'점 차 이상 승리면 즉시 승급'}</span></div></div></div></div>`;
  } else {
    box.innerHTML = `<div class="detail-inner"><div class="opts" role="radiogroup" aria-label="멀티 방식">
      ${optHtml({key: 'multi', val: 'friend', title: '친구 대전', sub: '방 코드 하나로 친구와 바로 한 판! (랭킹 포인트 없음)', kbd: '5'})}
      ${optHtml({key: 'multi', val: 'tour', title: '대회 출전', sub: '자동 매칭 · 랭킹 급수 포인트 · 승급/강등 반영!', kbd: '6'})}</div><div id="multi-in"></div></div>`;
    if (keepMulti && form.multi) { setChecked(box, 'multi', form.multi); renderMultiDetail(); }
  }
  d.classList.add('open');
}
let roomState=null, pendingRoomMode=null;
function renderMultiDetail() {
  const box=$('multi-in'); if(!box)return;
  stopMatch(); roomState=null; form.code='';
  if (!form.fmt) {box.textContent='먼저 단식 또는 복식을 선택하세요.';return;}
  if(form.multi==='friend'){
    box.innerHTML='<div class="room"><div class="room-code"><div><small>내 방 코드</small><b id="room-code">…</b></div><div class="act"><button data-copy><svg class="ico" aria-hidden="true"><use href="#i-copy"/></svg>복사</button><button data-share><svg class="ico" aria-hidden="true"><use href="#i-share"/></svg>링크</button>'+(user?'<button data-friend-invite class="invite-act">친구 초대</button>':'')+'</div></div><div id="teams" class="teams"></div><form class="join"><input maxlength="5" minlength="5" required pattern="[A-Za-z0-9]{5}" placeholder="코드" aria-label="친구 방 코드"><button>코드로 입장</button></form><small id="room-status" role="status"></small></div>';
    box.querySelector('[data-copy]').onclick=()=>copyInvite(false);
    box.querySelector('[data-share]').onclick=()=>copyInvite(true);
    box.querySelector('[data-friend-invite]')?.addEventListener('click',()=>accountPanel('friends'));
    box.querySelector('form').onsubmit=e=>{e.preventDefault();prepareRoom(box.querySelector('input').value.toUpperCase());};
    prepareRoom(pendingInvite || 'create');pendingInvite=null;
  }else{
    box.innerHTML='<div class="room"><div class="radar" style="grid-column:1/-1"><span class="radar-scope"><i style="left:62%;top:28%"></i><i style="left:30%;top:60%;animation-delay:.5s"></i><i style="left:70%;top:66%;animation-delay:1s"></i></span><div class="radar-copy"><strong id="room-status">상대 찾는 중…</strong><div class="chips"><span>'+ (form.fmt==='doubles'?'복식':'단식') +'</span><span>15점</span><span>대회 출전</span></div><div id="teams" class="teams"></div></div></div></div>';
    prepareRoom('quick');
  }
}
async function copyInvite(link){
  if(!form.code)return;
  try{await navigator.clipboard.writeText(link?location.origin+'/?room='+form.code:form.code);toast('복사했습니다');}catch{toast('방 코드 '+form.code);}
}
function prepareRoom(mode){
  pendingRoomMode=mode;
  roomState=null;form.code='';if($('room-code'))$('room-code').textContent='…';
  mountCourt({mode:'multi',fmt:form.fmt,multi:form.multi},mode);
  updateArena();
}
function arenaReady(){return form.fmt && (form.mode==='single' || form.mode==='multi'&&roomState?.players?.some(p=>(p.seat>>1)!==(roomState.seat>>1)));}
function updateArena() {
  const sub = $('submit'); if (!sub) return; sub.disabled = !arenaReady();
  const t = tierName(me.single.rank), fmt = form.fmt === 'doubles' ? '복식' : form.fmt === 'singles' ? '단식' : null, s = $('summary');
  let html = '';
  if (!fmt && !form.mode) { s.classList.add('idle'); s.textContent = '항목을 고르면 신청 내용이 여기에 적힙니다.'; return; }
  if (form.mode === 'single') html = `<b>${t} 정규전</b> · ${fmt ?? '종목 선택'} 15점 — ${form.fmt === 'doubles' ? '파트너와 함께 ' : ''}${t} AI를 이기면 점수 차만큼 승급 포인트가 쌓입니다.`;
  else if (form.mode === 'multi' && form.multi) {
    const modeRank = form.fmt === 'doubles' ? user?.ranking?.doubles : user?.ranking?.singles;
    const modeLabel = form.fmt === 'doubles' ? '복식 랭킹' : '단식 랭킹';
    const tourPrefix = form.multi === 'tour'
      ? (me.ranked ? `<b>${modeLabel} ${tierName(modeRank?.rank ?? me.tier)} ${Math.floor(modeRank?.points ?? me.points)}P · MMR ${modeRank?.mmr ?? 1000}</b> · ` : '<b>손님</b> · 로그인하면 단식·복식 랭킹이 따로 기록됩니다 · ')
      : '';
    html = tourPrefix + (arenaReady() ? '상대가 입장했습니다. 신청서를 제출하세요.' : '상대 선수의 입장을 기다립니다.') + (form.multi === 'friend' && form.fmt === 'doubles' ? ' 복식은 4명이 모두 준비하면 시작하며, 2~3명이면 방장이 지금 시작할 수 있습니다.' : '');
  }
  else if (form.mode === 'multi') html = '<b>멀티 플레이</b> — 친구 대전 또는 대회 출전을 고르세요.';
  else html = `<b>${fmt}</b> · 15점 — 참가 방식을 고르세요.`;
  typeInto(s, html);
}
async function submitArena() {
  if (!arenaReady() || busy) return; busy = true;
  const ticket = visit;
  const cfg = {fmt: form.fmt, mode: form.mode === 'single' ? 'single' : 'multi', multi: form.multi};
  if(cfg.mode==='single')mountCourt(cfg);
  const board = stampApplication();
  await wait(900); if (ticket !== visit) return;
  board.classList.add('out'); $('dest').classList.remove('boarding');
  await wait(500); if (ticket !== visit) return;
  $('board-wrap').innerHTML = '';
  // 12-06 (user): a multiplayer game shows the match loading screen (medals, VS, real loading gauge) first, and only
  // walks through the arena door once the server, the court and every player are ready.
  if (cfg.mode === 'multi') {
    const ok = await matchLoading(cfg, ticket); if (ticket !== visit) return;
    if (!ok) { busy = false; hideMatchLoading($('vs')); toast('연결이 불안정해 입장하지 못했습니다. 다시 신청해 주세요.', 2600); toPark(); return; }
    hideMatchLoading($('vs'));
  }
  if (!await openDoor() || ticket !== visit) return;
  busy = false;
  if (ticket !== visit) return;
  startMatch(cfg);
}

/* 레슨장 */
const LESSON_SHOTS = [['smash', '스매시', 'attack', '높은 공을 내리꽂기'], ['clear', '클리어', 'lift', '코트 끝까지 높고 길게'], ['drop', '드롭', 'place', '네트 앞에 살짝'],
  ['cut', '커트', 'place', '빠르고 짧게 깎아 치기'], ['drive', '드라이브', 'attack', '가슴 높이 수평으로'], ['hairpin', '헤어핀', 'place', '네트 앞 낮은 공 넘기기'],
  ['under', '언더', 'lift', '앞쪽 낮은 공 높이 올리기'], ['defence', '수비', 'lift', '스매시 받아 올리기']];
const lesson = {kind: null, fmt: 'singles', tier: 1, shots: []};
function lessonBoard() {
  Object.assign(lesson, {kind: null, fmt: 'singles', tier: me.single.rank, shots: []});
  $('board-wrap').innerHTML = `<div class="board lesson-board" id="board"><div class="clip"></div><div class="paper">
    ${paperHead('레슨 접수', 'MINTON ACADEMY', formDate())}
    <div class="field"><h3><i>1</i>레슨 방식</h3><div class="opts" role="radiogroup" aria-label="레슨 방식">
      ${optHtml({key: 'kind', val: 'ai', title: 'AI 연습', sub: '조를 골라 AI와 실전처럼 연습하세요!', kbd: '1'})}
      ${optHtml({key: 'kind', val: 'feed', title: '헌볼 레슨', sub: '코치가 띄워 주는 공으로 샷을 완성하세요!', kbd: '2'})}</div>
      <div class="detail" id="detail"><div id="detail-in"></div></div></div>
    <div class="summary idle" id="summary">레슨 방식을 고르세요.</div>
    <div class="paper-foot"><div class="sign-line">수강생<b>${esc(me.name)}</b></div><button class="submit" id="submit" disabled>레슨 시작 <kbd>Enter</kbd></button></div>
    <div class="stamp" id="stamp">레슨 접수</div></div></div>`;
  $('board').addEventListener('click', e => {
    const o = e.target.closest('.opt'); if (o) return pickLesson(o.dataset.k, o.dataset.v);
    const c = e.target.closest('.ck'); if (c) return toggleShot(c.dataset.shot);
    if (e.target.closest('[data-all]')) { lesson.shots = LESSON_SHOTS.map(s => s[0]); paintChecks(); updateLesson(); }
    if (e.target.closest('[data-clear]')) { lesson.shots = []; paintChecks(); updateLesson(); }
  });
  $('submit').onclick = submitLesson;
}
// AI 연습 조별 한 줄 멘트 (12-04 3차)
const TIER_LINES = [
  'AI는 느긋하게 받아 줍니다. 셔틀이 오가는 감각부터 익혀 보세요!',
  'AI가 기본 리턴은 다 넘깁니다. 빈 곳으로 보내는 연습을 해 보세요!',
  'AI가 빈 곳을 노리기 시작합니다. 앞뒤로 흔드는 랠리를 버텨 보세요!',
  'AI가 스매시를 섞어 옵니다. 수비에서 공격으로 바꾸는 타이밍을 잡아 보세요!',
  'AI의 결정구가 빨라집니다. 첫 공격을 먼저 잡는 쪽이 이깁니다!',
  'AI가 거의 실수하지 않습니다. 코스 하나하나를 끝까지 버텨 보세요!',
  'AI가 프로처럼 발이 빠릅니다. 좌우로 크게 흔들어야 빈틈이 생깁니다!',
  'AI가 거의 모든 공을 받아 냅니다. PERFECT 타이밍만이 답입니다!',
];
function pickLesson(k, v) {
  if (k === 'tier') v = Number(v);
  lesson[k] = v; setChecked($('board'), k, v);
  if (k === 'kind') renderLessonDetail();
  if (k === 'tier') $('tier-blurb').textContent = tiers[v].blurb;
  updateLesson();
}
function renderLessonDetail() {
  const box = $('detail-in'), K = shotKeys();
  if (lesson.kind === 'ai') {
    box.innerHTML = `<div class="detail-inner">
      <div class="opts fmt-row" role="radiogroup" aria-label="종목" style="--n:3">${optHtml({key: 'fmt', val: 'singles', title: '단식', kbd: '3'})}${optHtml({key: 'fmt', val: 'doubles', title: '복식', kbd: '4'})}
        <div class="fixed-pill" style="padding:8px 12px"><b style="font-size:18px">15점</b><span class="lock">고정</span></div></div>
      <div class="tiers" role="radiogroup" aria-label="AI 난이도">${tiers.map((t, i) => `<button class="opt${i === me.single.rank ? ' mine' : ''}" role="radio" aria-checked="false" data-k="tier" data-v="${i}"><strong>${t.name}</strong><small>${['입문', '기초', '중급', '중상', '상급', '최상급', '프로', '최강'][i]}</small></button>`).join('')}</div>
      <p class="tier-blurb" id="tier-blurb">${tiers[lesson.tier].blurb}</p></div>`;
    setChecked(box, 'fmt', lesson.fmt); setChecked(box, 'tier', lesson.tier);
  } else {
    box.innerHTML = `<div class="detail-inner" style="background:none;border:0;padding:6px 0 0"><div class="checklist" role="group" aria-label="연습할 샷">
      ${LESSON_SHOTS.map(([id, name, key, how]) => `<button class="ck" role="checkbox" aria-checked="false" data-shot="${id}">
        <span class="box"><svg viewBox="0 0 36 36"><path class="frame" d="M7 8.5c7-.8 15-.6 22-.2.6 6.6.4 13.4.1 20-7 .4-14.5.5-21.6-.1-.5-6.5-.6-13.2-.5-19.7z"/><path class="tick" d="M9 17.5c2.5 2.2 4.4 4.6 6.2 7.4 4-7.3 9.6-13.9 16.4-19.4"/></svg></span>
        <span class="name">${name}<kbd class="k">${keyLabel(K[key])}</kbd><small>${how}</small></span><span class="order"></span></button>`).join('')}</div>
      <div class="ck-tools"><span>체크한 순서대로 진행합니다</span><span><button data-all>전체 체크</button> <button data-clear>지우기</button></span></div></div>`;
    paintChecks();
  }
  $('detail').classList.add('open');
}
function toggleShot(id) {
  const i = lesson.shots.indexOf(id); i >= 0 ? lesson.shots.splice(i, 1) : lesson.shots.push(id);
  paintChecks(); updateLesson();
}
function paintChecks() {
  for (const c of document.querySelectorAll('.ck')) {
    const n = lesson.shots.indexOf(c.dataset.shot); c.setAttribute('aria-checked', String(n >= 0)); c.querySelector('.order').textContent = n >= 0 ? n + 1 : '';
  }
}
function updateLesson() {
  const sub = $('submit'), s = $('summary');
  const ready = lesson.kind === 'ai' || (lesson.kind === 'feed' && lesson.shots.length);
  sub.disabled = !ready;
  if (!lesson.kind) return;
  const names = lesson.shots.map(id => LESSON_SHOTS.find(x => x[0] === id)[1]);
  typeInto(s, lesson.kind === 'ai'
    ? `<b>AI 연습</b> · ${lesson.fmt === 'doubles' ? '복식' : '단식'} 15점 — ${tiers[lesson.tier].name} ${TIER_LINES[lesson.tier]}`
    : names.length ? `<b>헌볼 레슨</b> · ${names.join(' → ')} — 코치가 공을 계속 띄워 줍니다.` : '<b>헌볼 레슨</b> — 연습할 샷을 체크하세요.');
}
async function submitLesson() {
  if ($('submit').disabled || busy) return; busy = true;
  const ticket = visit;
  const config=lesson.kind === 'ai' ? {fmt: lesson.fmt, mode: 'practice', tier: lesson.tier} : {fmt: 'singles', mode: 'lesson', shots: [...lesson.shots]};
  mountCourt(config);
  stampApplication();
  await wait(900); if (ticket !== visit) return;
  $('board').classList.add('out'); $('dest').classList.remove('boarding');
  await wait(500); if (ticket !== visit) return;
  $('board-wrap').innerHTML = '';
  if (!await openDoor() || ticket !== visit) return;
  busy = false;
  startMatch(config);
}

/* 상점 — 실제 3D 게임 아이템(racket-real.js / shoe-real.js / uniforms-real.js / accessories-real.js) 기준 1:1 재구성 */
const RACKET_THUMB = {
  school100:    {base:'#1d4fb0', band:'#f4f6f8', acc:'#f4f6f8', shaft0:'#c3c8cf', shaft1:'#eef1f4', cone:'#1b1c1f', grip:'#1a1a1c', str:'#f4f2ea', style:'band'},
  flare300:     {base:'#121214', band:'#d4161e', acc:'#ff4a3a', shaft0:'#141416', shaft1:'#1c1c1f', cone:'#141416', grip:'#dc2a2e', str:'#f2f2ee', style:'flare'},
  spark330:     {base:'#111214', band:'#e3272c', acc:'#d8b36a', shaft0:'#121315', shaft1:'#1a1b1e', cone:'#111214', grip:'#151517', str:'#f6f6f2', style:'shards'},
  airstream200: {base:'#0b0c0f', band:'#1f5fe0', acc:'#d9b35b', shaft0:'#0d0e11', shaft1:'#151922', cone:'#0d0e11', grip:'#121214', str:'#f6f6f2', style:'shards'},
  petal5u:      {base:'#f6f5f2', band:'#f3b6cb', acc:'#b48ae6', shaft0:'#f2f1ee', shaft1:'#ffffff', cone:'#f2f1ee', grip:'#f5f5f3', str:'#fbfbf8', style:'top'},
  blaze800:     {base:'#131315', band:'#d0161c', acc:'#caa24a', shaft0:'#d21d1f', shaft1:'#151517', cone:'#cf1d1f', grip:'#2a2b2f', str:'#f6f6f2', style:'blaze'},
  mintguard70:  {base:'#0f1113', band:'#5fe0c8', acc:'#8a6ad8', shaft0:'#101214', shaft1:'#15181b', cone:'#f2f3f2', grip:'#f3f4f3', str:'#f6f6f2', style:'mid'},
  novapro99:    {base:'#1b2430', band:'#ff5a7a', acc:'#9cf05a', shaft0:'#e8331f', shaft1:'#ff7a1a', cone:'#d92a1d', grip:'#141518', str:'#f6f6f2', style:'nova'},
  carbonx:      {base:'#16171a', band:'#3a3c42', acc:'#d6b25e', shaft0:'#16171a', shaft1:'#2a2c32', cone:'#141518', grip:'#0f1012', str:'#26272b', style:'carbon'},
  aurora:       {base:'#f3f1ec', band:'#cfe6ff', acc:'#d4ae5a', shaft0:'#f1efe9', shaft1:'#f7f5f0', cone:'#c9a24e', grip:'#f6f4ef', str:'#f7f3e6', style:'aurora'},
};
const svgRacket = (r, gripOverride = null, strOverride = null) => {
  const id = r?.id || 'starter';
  const preset = RACKET_THUMB[id];
  const base = preset?.base || r?.frame || '#f3f4f1';
  const acc = preset?.acc || (r?.accent === base ? '#9aa3ae' : (r?.accent || '#d4a017'));
  const band = preset?.band || acc;
  const sh0 = preset?.shaft0 || base, sh1 = preset?.shaft1 || base;
  const cone = preset?.cone || base;
  const grip = gripOverride || preset?.grip || (id === 'starter' ? '#f4f4f0' : '#1b1d22');
  const strCol = strOverride || preset?.str || (base === '#f3f4f1' || base === '#f2f4f7' ? '#cbd5e1' : r?.accent || '#f4f4f0');
  const style = preset?.style || (/공격/.test(r?.type) ? 'top' : /수비/.test(r?.type) ? 'mid' : /스피드/.test(r?.type) ? 'shards' : /컨트롤/.test(r?.type) ? 'ctrl' : /올라운드/.test(r?.type) ? 'band' : 'clean');
  const uid = `rk-${id}`;
  const headPath = 'M40 8 C56 8 64 23 64 42 C64 59 55 71 44 74 L36 74 C25 71 16 59 16 42 C16 23 24 8 40 8 Z';
  let deco = '';
  if (style === 'top' || style === 'flare') {
    deco = `<path d="M18 32 C20 15 29 8 40 8 C51 8 60 15 62 32" fill="none" stroke="${band}" stroke-width="5.2" stroke-linecap="round"/>
      <path d="M17 45 C18 54 22 62 28 67 M63 45 C62 54 58 62 52 67" fill="none" stroke="${acc}" stroke-width="3.2" stroke-linecap="round"/>`;
  } else if (style === 'blaze') {
    deco = `<path d="M19 28 C22 14 30 8 40 8 C50 8 58 14 61 28" fill="none" stroke="#d0161c" stroke-width="5.2" stroke-linecap="round"/>
      <path d="M16.5 34 C16 44 17 51 20 57 M63.5 34 C64 44 63 51 60 57" fill="none" stroke="#caa24a" stroke-width="4.4" stroke-linecap="round"/>`;
  } else if (style === 'nova') {
    deco = `<path d="M19 28 C22 14 30 8 40 8 C50 8 58 14 61 28" fill="none" stroke="url(#${uid}-nv)" stroke-width="5.2" stroke-linecap="round"/>
      <path d="M16.5 38 L17.5 47 M63.5 38 L62.5 47" stroke="#9cf05a" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M21 56 L26 64 M59 56 L54 64" stroke="#ff4f8b" stroke-width="3.2" stroke-linecap="round"/>`;
  } else if (style === 'shards') {
    deco = `<path d="M18 28 L21 20 M62 28 L59 20 M16.5 43 L17.5 35 M63.5 43 L62.5 35 M20 58 L25 65 M60 58 L55 65" stroke="${band}" stroke-width="4.2" stroke-linecap="round"/>
      <path d="M23 18 L27 13 M57 18 L53 13 M17 51 L19 56 M63 51 L61 56" stroke="${acc}" stroke-width="3" stroke-linecap="round"/>`;
  } else if (style === 'mid' || style === 'band') {
    deco = `<path d="M16.5 31 C16 41 16.5 49 19 56 M63.5 31 C64 41 63.5 49 61 56" fill="none" stroke="${band}" stroke-width="4.6" stroke-linecap="round"/>
      <path d="M26 11 C31 9 35 8 40 8 C45 8 49 9 54 11" fill="none" stroke="${acc}" stroke-width="2.2" stroke-linecap="round" opacity=".85"/>`;
  } else if (style === 'ctrl') {
    deco = `<path d="M16.8 36 C16.8 44 18 52 21 58 M63.2 36 C63.2 44 62 52 59 58" fill="none" stroke="${acc}" stroke-width="3" stroke-linecap="round"/>
      <path d="M25 14 L30 11 M55 14 L50 11" stroke="${acc}" stroke-width="2.4" stroke-linecap="round"/>`;
  } else if (style === 'carbon') {
    deco = `<path d="${headPath}" fill="none" stroke="url(#${uid}-cb)" stroke-width="4.4" stroke-dasharray="3.5 2.5"/>
      <path d="M16.5 34 C16.5 44 18 53 22 60 M63.5 34 C63.5 44 62 53 58 60" fill="none" stroke="#d6b25e" stroke-width="1.6"/>`;
  } else if (style === 'aurora') {
    deco = `<path d="M18 32 C20 17 28 9 40 8 C52 9 60 17 62 32" fill="none" stroke="url(#${uid}-au)" stroke-width="4.8" stroke-linecap="round"/>
      <path d="M16.5 42 C17 52 22 62 29 68 M63.5 42 C63 52 58 62 51 68" fill="none" stroke="#d4ae5a" stroke-width="2" stroke-linecap="round"/>`;
  }
  const mains = Array.from({length: 9}, (_, i) => {
    const x = 22 + i * 4.5, dx = Math.abs(x - 40) / 21, dy = Math.sqrt(Math.max(0, 1 - dx * dx)) * 28.5;
    return `<line x1="${x.toFixed(1)}" y1="${(41 - dy).toFixed(1)}" x2="${x.toFixed(1)}" y2="${(41 + dy * .96).toFixed(1)}"/>`;
  }).join('');
  const crosses = Array.from({length: 11}, (_, i) => {
    const y = 16 + i * 5, dy = (y - 41) / 30, dx = Math.sqrt(Math.max(0, 1 - dy * dy)) * 21.5;
    return `<line x1="${(40 - dx).toFixed(1)}" y1="${y}" x2="${(40 + dx).toFixed(1)}" y2="${y}"/>`;
  }).join('');
  return `<svg viewBox="0 0 80 160" aria-hidden="true">
    <defs>
      <linearGradient id="${uid}-sh" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${sh0}"/><stop offset="1" stop-color="${sh1}"/></linearGradient>
      <linearGradient id="${uid}-nv" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff7a2a"/><stop offset="1" stop-color="#ff4f8b"/></linearGradient>
      <linearGradient id="${uid}-cb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#484b52"/><stop offset=".5" stop-color="#1d1e22"/><stop offset="1" stop-color="#5a5d66"/></linearGradient>
      <linearGradient id="${uid}-au" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#a5d8ff"/><stop offset=".5" stop-color="#f6c7eb"/><stop offset="1" stop-color="#d8c4ff"/></linearGradient>
    </defs>
    <g stroke="${strCol}" stroke-width=".75" opacity=".88">${mains}${crosses}</g>
    <path d="${headPath}" fill="none" stroke="${base}" stroke-width="5.2" stroke-linejoin="round"/>
    ${deco}
    <path d="M23 19 C28 12 34 9.5 40 9.5" fill="none" stroke="#fff" stroke-width="1.2" opacity=".42" stroke-linecap="round"/>
    <path d="M35.5 72.5 Q40 76 44.5 72.5 L42.5 81 L37.5 81 Z" fill="${base}" stroke="rgba(0,0,0,.22)" stroke-width=".6"/>
    <rect x="38.2" y="80" width="3.6" height="40" rx="1.6" fill="url(#${uid}-sh)"/>
    <rect x="38.2" y="84" width="3.6" height="2" fill="${acc}" opacity=".9"/>
    <rect x="38.2" y="102" width="3.6" height="6" fill="${acc}" opacity=".85"/>
    <path d="M37.4 118 L42.6 118 L44.4 127 L35.6 127 Z" fill="${cone}" stroke="rgba(0,0,0,.24)" stroke-width=".6"/>
    <rect x="35.6" y="125.5" width="8.8" height="2" fill="${acc}"/>
    <rect x="35.2" y="127.5" width="9.6" height="25.5" rx="2.2" fill="${grip}" stroke="rgba(0,0,0,.28)" stroke-width=".8"/>
    <path d="M35.6 132 L44.4 135.5 M35.6 137.5 L44.4 141 M35.6 143 L44.4 146.5 M35.6 148.5 L44.4 152" stroke="rgba(0,0,0,.22)" stroke-width="1.1"/>
    <rect x="34.8" y="152" width="10.4" height="4.2" rx="1.4" fill="${cone}" stroke="rgba(0,0,0,.25)" stroke-width=".6"/>
  </svg>`;
};
const svgShoe = (c, a, id = 'basic') => `<svg viewBox="0 0 132 82" aria-hidden="true">
  <defs><linearGradient id="sh-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${c}" stop-opacity=".86"/></linearGradient></defs>
  <ellipse cx="66" cy="73" rx="52" ry="4.5" fill="rgba(0,0,0,.14)"/>
  <path d="M16 55 C15 41 18 25 27 20 C33 17 38 24 46 25 C54 26 60 17 69 20 C83 25 97 35 112 44 C118 48 119 55 113 59 L20 59 C16 59 16 57 16 55 Z" fill="url(#sh-${id})" stroke="rgba(0,0,0,.28)" stroke-width="1.4"/>
  <path d="M16 55 C16 42 19 30 27 24 L36 33 C33 42 32 50 32 58 L20 58 C17 58 16 57 16 55 Z" fill="${a}" opacity=".88"/>
  <path d="M40 48 C56 44 72 37 89 34 C81 42 66 49 46 53 Z" fill="${a}"/>
  <path d="M14 58 L116 58 C119 58 120 64 115 66 L18 66 C13 66 12 61 14 58 Z" fill="#f5f5f2" stroke="rgba(0,0,0,.22)" stroke-width="1.2"/>
  <path d="M16 66 L115 66 C116 69 114 71 110 71 L20 71 C16 71 15 69 16 66 Z" fill="#c98b42" stroke="rgba(0,0,0,.28)" stroke-width="1"/>
</svg>`;
// 12-28: the shoe icons are snapshots of the real 3D shoes (game/render/shoe-real.js); the flat icon shows until one is ready.
const shoeThumbs = {};
const shoePic = x => shoeThumbs[x.id] ? `<img src="${shoeThumbs[x.id]}" alt="">` : svgShoe(x.color, x.accent, x.id);
function fillShoeThumbs(root) {
  const els = [...root.querySelectorAll('[data-shoe-thumb]')].filter(el => !shoeThumbs[el.dataset.shoeThumb]);
  if (!els.length) return;
  import('/game/render/shoe-real.js').then(({realShoeThumb}) => {
    for (const el of els) realShoeThumb(el.dataset.shoeThumb).then(url => { shoeThumbs[el.dataset.shoeThumb] = url; if (el.isConnected) el.innerHTML = `<img src="${url}" alt="">`; }).catch(() => {});
  }).catch(() => {});
}
const svgShirt = u => {
  const j = u.jersey, t = u.trim, s = u.shorts, p = u.pattern, uid = `sh-${u.id}`;
  const bodyPath = 'M35 10 L10 26 L20 45 L30 39 L30 82 L80 82 L80 39 L90 45 L100 26 L75 10 C70 17 62 20 55 20 C48 20 40 17 35 10 Z';
  const art = p === 'taegeuk'
    ? `<path d="M30 52 Q55 38 80 30 L80 43 Q55 51 30 65 Z" fill="#e11d48"/><path d="M30 65 Q55 53 80 45 L80 56 Q55 64 30 75 Z" fill="#2563eb"/><path d="M40 12 L55 27 L70 12" fill="none" stroke="#f8fafc" stroke-width="4.2"/><text x="66" y="34" font-size="8.5" font-weight="900" font-style="italic" fill="#fbbf24">SP</text>`
    : p === 'thunder'
    ? `<polygon points="32,47 58,32 52,46 78,37 49,62 55,49" fill="#a3e635"/><path d="M30 63 L80 48 L80 53 L30 68 Z" fill="#22d3ee"/><path d="M40 12 L55 26 L70 12" fill="none" stroke="#a3e635" stroke-width="3.8"/>`
    : p === 'sakura'
    ? `<path d="${bodyPath}" fill="url(#${uid}-g)"/><ellipse cx="46" cy="40" rx="5.2" ry="2.6" transform="rotate(25 46 40)" fill="#fff"/><ellipse cx="64" cy="48" rx="5.2" ry="2.6" transform="rotate(-25 64 48)" fill="#fff"/><ellipse cx="52" cy="60" rx="4.6" ry="2.3" transform="rotate(15 52 60)" fill="#fff"/><ellipse cx="67" cy="64" rx="4" ry="2" transform="rotate(-18 67 64)" fill="#fff"/><path d="M40 12 L55 26 L70 12" fill="none" stroke="#be185d" stroke-width="3.8"/>`
    : p === 'blaze'
    ? `<path d="M10 26 L35 10 L42 18 L20 45 Z M100 26 L75 10 L68 18 L90 45 Z" fill="#18181b" opacity=".82"/><path d="M30 37 L55 54 L80 37 L80 45 L55 62 L30 45 Z" fill="#f97316"/><path d="M30 51 L55 68 L80 51 L80 59 L55 76 L30 59 Z" fill="#fbbf24"/><path d="M40 12 L55 26 L70 12" fill="none" stroke="#111827" stroke-width="4.2"/>`
    : p === 'aqua'
    ? `<path d="${bodyPath}" fill="url(#${uid}-g)"/><polygon points="30,33 80,52 80,64 30,45" fill="#f8fafc"/><polygon points="30,45 80,64 80,68 30,49" fill="#0f172a"/><path d="M40 12 L55 26 L70 12" fill="none" stroke="#0f172a" stroke-width="3.8"/>`
    : p === 'champgold'
    ? `<path d="M31 38 L55 58 L79 38" fill="none" stroke="#fde68a" stroke-width="4.6"/><path d="M31 49 L55 69 L79 49" fill="none" stroke="#ca8a04" stroke-width="2.6"/><path d="M15 35 L25 41 M95 35 L85 41" stroke="#fde68a" stroke-width="2.6"/><path d="M40 12 L55 26 L70 12" fill="none" stroke="#d4af5a" stroke-width="3.8"/>`
    : p === 'clubpolo'
    ? `<rect x="30" y="44" width="50" height="7.5" fill="#fbf7ec"/><rect x="30" y="53.5" width="50" height="3.5" fill="#f59e0b"/><path d="M38 11 L55 26 L72 11 L66 23 L55 20 L44 23 Z" fill="#fbf7ec"/><rect x="51" y="20" width="8" height="16" rx="1.5" fill="#fbf7ec"/><circle cx="55" cy="25" r="1.4" fill="#124e41"/><circle cx="55" cy="31" r="1.4" fill="#124e41"/>`
    : p === 'aurora'
    ? `<path d="M30 37 Q55 27 80 37 L80 45 Q55 35 30 45 Z" fill="#a5f3fc" opacity=".88"/><path d="M30 46 Q55 56 80 46 L80 54 Q55 64 30 54 Z" fill="#c4b5fd" opacity=".88"/><path d="M30 56 Q55 46 80 56 L80 64 Q55 54 30 64 Z" fill="#fbcfe8" opacity=".88"/><path d="M40 12 L55 26 L70 12" fill="none" stroke="#c9a24e" stroke-width="3.8"/>`
    : /* 실제 3D 아바타 단색 유니폼의 가슴 2줄 평행 가로 스트라이프 + 넥라인 립 */
      `<rect x="30" y="46" width="50" height="4.8" fill="${t}" opacity="${j === t ? '.22' : '1'}"/><rect x="30" y="54.5" width="50" height="4.8" fill="${t}" opacity="${j === t ? '.22' : '1'}"/><path d="M41 11 C45 17 50 19 55 19 C60 19 65 17 69 11" stroke="${t}" stroke-width="3.2" fill="none" opacity="${j === t ? '.35' : '1'}"/>`;
  const defs = p === 'sakura'
    ? `<linearGradient id="${uid}-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff7fb"/><stop offset=".55" stop-color="#fbcfe8"/><stop offset="1" stop-color="#f472b6"/></linearGradient>`
    : p === 'aqua'
    ? `<linearGradient id="${uid}-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0284c7"/><stop offset="1" stop-color="#2dd4bf"/></linearGradient>`
    : '';
  return `<svg viewBox="0 0 110 126" aria-hidden="true">
    <defs>${defs}<linearGradient id="${uid}-sh" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".14"/><stop offset=".25" stop-color="#fff" stop-opacity=".08"/><stop offset=".75" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></linearGradient><clipPath id="${uid}-c"><path d="${bodyPath}"/></clipPath></defs>
    <!-- 상의 저지 -->
    <path d="${bodyPath}" fill="${j}"/>
    <g clip-path="url(#${uid}-c)">${art}<path d="${bodyPath}" fill="url(#${uid}-sh)"/></g>
    <path d="${bodyPath}" fill="none" stroke="rgba(0,0,0,.24)" stroke-width="1.3"/>
    <!-- 하의 경기 반바지 + 사이드 포인트 -->
    <path d="M32 85 H78 L80 118 H60 L55 101 L50 118 H30 Z" fill="${s}" stroke="rgba(0,0,0,.26)" stroke-width="1.3"/>
    <path d="M33 88 H77" stroke="rgba(255,255,255,.22)" stroke-width="2"/>
    <path d="M33 93 L31 116 M77 93 L79 116" stroke="${t}" stroke-width="2" opacity=".75"/>
  </svg>`;
};
const svgCostume = id => ({
  cap: '<path d="M18 58c0-22 14-34 31-34s31 12 31 34z" fill="#1d448a" stroke="#132f66" stroke-width="2"/><path d="M49 24v34M33 28c-4 10-6 20-6 30M65 28c4 10 6 20 6 30" stroke="rgba(219,234,254,.45)" stroke-width="1.3" stroke-dasharray="3 2" fill="none"/><circle cx="49" cy="23" r="3.2" fill="#f59e0b"/><path d="M46 57h46c1 7-6 10-16 10H46z" fill="#16356e" stroke="#f59e0b" stroke-width="1.8"/><rect x="38" y="38" width="22" height="13" rx="2" fill="#102854" stroke="#f59e0b" stroke-width="1.5"/><text x="49" y="48" text-anchor="middle" font-size="9" font-weight="900" font-style="italic" fill="#fff">SP</text>',
  beanie: '<path d="M22 62c0-25 12-38 28-38s28 13 28 38z" fill="#d9463e" stroke="#a82c26" stroke-width="2"/><path d="M32 28v32M41 25v35M50 24v36M59 25v35M68 28v32" stroke="#a82c26" stroke-width="1.8" opacity=".6"/><rect x="18" y="55" width="64" height="16" rx="7" fill="#c83932" stroke="#8f221d" stroke-width="2"/><rect x="30" y="59" width="16" height="9" rx="1.5" fill="#f5f0e4" stroke="#1f2937" stroke-width="1.2"/><text x="38" y="66" text-anchor="middle" font-size="6.5" font-weight="900" fill="#1f2937">SP</text><circle cx="50" cy="20" r="8" fill="#f5f2ea" stroke="#d6d3cb" stroke-width="1.5"/>',
  headband: '<rect x="14" y="38" width="72" height="20" rx="9" fill="#e11d48" stroke="#9f1239" stroke-width="2"/><path d="M17 42h66M17 54h66" stroke="#fff" stroke-width="2.2"/><text x="50" y="51.5" text-anchor="middle" font-size="11" font-weight="900" font-style="italic" fill="#fef08a">SP</text>',
  visor: '<path d="M18 46h64v13H18z" fill="#f8fafc" stroke="#0f172a" stroke-width="2"/><path d="M18 57h64" stroke="#10b981" stroke-width="3"/><rect x="34" y="48" width="32" height="9" rx="2" fill="#0f172a"/><text x="50" y="55" text-anchor="middle" font-size="6.8" font-weight="900" font-style="italic" fill="#5eead4">SP PRO</text><path d="M36 59h56c0 7-7 10-16 10H36z" fill="#e2e8f0" stroke="#10b981" stroke-width="2"/>',
  bucket: '<path d="M29 54l5-26h32l5 26z" fill="#d4c09c" stroke="#9f8964" stroke-width="2"/><rect x="28" y="48" width="44" height="6" fill="#2f4b3c"/><circle cx="38" cy="39" r="2.2" fill="#d4a64a"/><circle cx="62" cy="39" r="2.2" fill="#d4a64a"/><path d="M12 58c8-5 24-6 38-6s30 1 38 6c-6 7-18 11-38 11S18 65 12 58z" fill="#cbb58e" stroke="#9f8964" stroke-width="2"/><path d="M18 60c10 4 21 5 32 5s22-1 32-5" fill="none" stroke="#8c7550" stroke-width="1.2" stroke-dasharray="3 2"/>',
  crown: '<path d="M24 62c0-18 12-26 26-26s26 8 26 26z" fill="#881337"/><path d="M17 66l5-34 14 15 14-23 14 23 14-15 5 34z" fill="#f5c542" stroke="#b8871b" stroke-width="2.2" stroke-linejoin="round"/><circle cx="22" cy="30" r="3" fill="#fde68a"/><circle cx="50" cy="22" r="3.5" fill="#fde68a"/><circle cx="78" cy="30" r="3" fill="#fde68a"/><circle cx="50" cy="54" r="4.2" fill="#ef4444" stroke="#fde68a" stroke-width="1.5"/><circle cx="34" cy="55" r="3.4" fill="#3b82f6" stroke="#fde68a" stroke-width="1.2"/><circle cx="66" cy="55" r="3.4" fill="#10b981" stroke="#fde68a" stroke-width="1.2"/>',
  bandana: '<path d="M14 42h62v15H14z" rx="7" fill="#13213d" stroke="#fb7185" stroke-width="2"/><path d="M16 45h58M16 54h58" stroke="#fbbf24" stroke-width="1.3"/><text x="43" y="53" text-anchor="middle" font-size="10" font-weight="900" font-style="italic" fill="#fff">SP</text><circle cx="76" cy="49" r="6" fill="#13213d"/><path d="M78 51l14 10-4 7-13-11zM77 53l10 18-6 4-9-18z" fill="#1d3768" stroke="#fb7185" stroke-width="1.3"/>',
  headphones: '<path d="M22 52c0-18 12-30 28-30s28 12 28 30" fill="none" stroke="#181a20" stroke-width="7" stroke-linecap="round"/><path d="M27 52c0-14 10-24 23-24s23 10 23 24" fill="none" stroke="#d9b566" stroke-width="2.5"/><rect x="14" y="45" width="14" height="26" rx="7" fill="#181a20" stroke="#d9b566" stroke-width="2"/><rect x="72" y="45" width="14" height="26" rx="7" fill="#181a20" stroke="#d9b566" stroke-width="2"/><circle cx="21" cy="58" r="4" fill="none" stroke="#38bdf8" stroke-width="2"/><circle cx="79" cy="58" r="4" fill="none" stroke="#38bdf8" stroke-width="2"/>',
  round: '<circle cx="32" cy="48" r="14" fill="rgba(186,230,253,.38)" stroke="#d4af5a" stroke-width="3.2"/><circle cx="68" cy="48" r="14" fill="rgba(186,230,253,.38)" stroke="#d4af5a" stroke-width="3.2"/><path d="M46 47q4-5 8 0" fill="none" stroke="#d4af5a" stroke-width="3"/><path d="M26 42l5-4M62 42l5-4" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".7"/>',
  sunglasses: '<path d="M14 38h32c0 15-4 22-16 22S14 52 14 38zM54 38h32c0 15-4 22-16 22S54 52 54 38z" fill="#0f172a" stroke="#111" stroke-width="3.2"/><path d="M46 43h8" stroke="#111" stroke-width="4.5"/><path d="M20 44l10 10M60 44l10 10" stroke="#38bdf8" stroke-width="2.2" opacity=".45" stroke-linecap="round"/><circle cx="19" cy="41" r="1.6" fill="#e2e8f0"/><circle cx="81" cy="41" r="1.6" fill="#e2e8f0"/>',
  goggles: '<defs><linearGradient id="gi" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0ea5e9"/><stop offset=".5" stop-color="#6366f1"/><stop offset="1" stop-color="#f59e0b"/></linearGradient></defs><path d="M14 40c12-5 60-5 72 0l-4 20c-10 4-20 2-26-5h-12c-6 7-16 9-26 5z" fill="url(#gi)" stroke="#14171f" stroke-width="3"/><path d="M15 38c12-4 58-4 70 0" fill="none" stroke="#bef264" stroke-width="3" stroke-linecap="round"/>',
  browline: '<circle cx="32" cy="49" r="13" fill="rgba(219,234,254,.35)" stroke="#d4af5a" stroke-width="2.2"/><circle cx="68" cy="49" r="13" fill="rgba(219,234,254,.35)" stroke="#d4af5a" stroke-width="2.2"/><path d="M18 44c3-7 10-10 15-10s12 3 14 9M53 43c2-6 9-9 14-9s12 3 15 10" fill="none" stroke="#2b1b12" stroke-width="4.5" stroke-linecap="round"/><path d="M45 45q5-4 10 0" fill="none" stroke="#d4af5a" stroke-width="2.6"/>',
}[id] ?? '');
const svgSmashFx = (id, accent) => ({
  arcade: '<g><circle cx="50" cy="45" r="26" fill="none" stroke="#ff4f87" stroke-width="3.5" opacity=".85"/><circle cx="50" cy="45" r="19" fill="none" stroke="#fbbf24" stroke-width="4"/><polygon points="50,11 56,37 82,45 56,53 50,79 44,53 18,45 44,37" fill="#fff8d6" stroke="#fbbf24" stroke-width="2"/><polygon points="50,22 54,41 72,45 54,49 50,68 46,49 28,45 46,41" fill="#fff"/></g>',
  sonic:  '<g><ellipse cx="50" cy="45" rx="34" ry="18" fill="none" stroke="#5eead4" stroke-width="3" opacity=".8"/><ellipse cx="50" cy="45" rx="22" ry="11" fill="none" stroke="#fff" stroke-width="3.2"/><path d="M18 58 Q46 22 82 32" fill="none" stroke="#99f6e4" stroke-width="4" stroke-linecap="round"/><circle cx="50" cy="45" r="5" fill="#fff"/></g>',
  comic:  '<g><polygon points="50,12 58,28 76,20 68,38 86,46 68,54 74,72 56,64 48,80 40,64 22,70 30,52 14,44 32,36 26,18 44,28" fill="#fef08a" stroke="#111827" stroke-width="3.5"/><text x="50" y="50" text-anchor="middle" font-size="13" font-weight="900" font-style="italic" fill="#111827">SMASH!</text></g>',
  paint:  '<g><circle cx="48" cy="46" r="22" fill="#ff3b7f"/><circle cx="64" cy="36" r="12" fill="#fde047"/><circle cx="32" cy="34" r="9" fill="#38bdf8"/><circle cx="24" cy="56" r="6" fill="#ff3b7f"/><circle cx="76" cy="58" r="7" fill="#38bdf8"/><circle cx="58" cy="68" r="5" fill="#fde047"/></g>',
  volt:   '<g><circle cx="50" cy="45" r="26" fill="none" stroke="#38bdf8" stroke-width="3" stroke-dasharray="6 4"/><polygon points="56,12 30,48 48,48 42,78 72,40 53,40" fill="#fef08a" stroke="#0284c7" stroke-width="3" stroke-linejoin="round"/></g>',
  prism:  '<g><polygon points="50,12 72,45 50,78 28,45" fill="#a5f3fc" stroke="#fff" stroke-width="2.5"/><polygon points="50,12 72,45 50,45" fill="#f0abfc" opacity=".75"/><polygon points="50,45 72,45 50,78" fill="#fde68a" opacity=".75"/><polygon points="22,26 28,34 22,42 16,34" fill="#fff"/><polygon points="80,54 85,61 80,68 75,61" fill="#a5f3fc"/></g>',
  laser:  '<g><polygon points="50,15 76,30 76,60 50,75 24,60 24,30" fill="none" stroke="#22d3ee" stroke-width="3.5"/><polygon points="50,24 68,34 68,56 50,66 32,56 32,34" fill="none" stroke="#e879f9" stroke-width="2.8"/><line x1="12" y1="68" x2="88" y2="22" stroke="#e879f9" stroke-width="8" stroke-linecap="round" opacity=".7"/><line x1="12" y1="68" x2="88" y2="22" stroke="#fff" stroke-width="3" stroke-linecap="round"/></g>',
  ink:    '<g><circle cx="50" cy="45" r="24" fill="none" stroke="#111827" stroke-width="4.5"/><path d="M16 64 Q48 24 86 24 Q52 48 16 64 Z" fill="#111827" stroke="#e11d48" stroke-width="2.5"/><path d="M26 56 Q50 36 74 30" fill="none" stroke="#fde047" stroke-width="2.5" stroke-linecap="round"/><circle cx="74" cy="60" r="4" fill="#111827"/><circle cx="24" cy="28" r="3.5" fill="#e11d48"/></g>',
  blaze:  '<g><circle cx="50" cy="48" r="25" fill="#ef4444" opacity=".28"/><path d="M50 12 C64 28 74 40 70 58 C67 70 59 76 50 76 C37 76 28 66 30 52 C32 38 42 30 50 12 Z" fill="#f97316" stroke="#b91c1c" stroke-width="2.5"/><path d="M50 30 C58 42 62 50 58 62 C55 68 52 70 50 70 C43 70 39 63 41 53 C43 45 47 38 50 30 Z" fill="#fde047"/></g>',
  meteor: '<g><circle cx="50" cy="45" r="28" fill="none" stroke="#a855f7" stroke-width="3" opacity=".55"/><circle cx="50" cy="45" r="19" fill="none" stroke="#fde047" stroke-width="2.5"/><circle cx="34" cy="54" r="9" fill="#c084fc" opacity=".45"/><circle cx="44" cy="48" r="10" fill="#a855f7" opacity=".72"/><circle cx="56" cy="41" r="11" fill="#fff" stroke="#a855f7" stroke-width="3"/></g>',
}[id] ?? `<circle cx="50" cy="45" r="22" fill="${accent}"/>`);
// 실제 배드민턴 거트 릴(스풀) SVG (user 12-14): 투명 케이스 + 감긴 컬러 거트 + 중앙 다크 게이지 라벨
const REEL_SPEC = {
  basic:    {coil: '#e9ecef', coilDk: '#adb5bd', tag: 'STANDARD', gauge: 'STD', pill: '#64748b'},
  durable:  {coil: '#f5c542', coilDk: '#b88212', tag: 'DURABILITY', gauge: '70', pill: '#eab308'},
  allround: {coil: '#d4f632', coilDk: '#7da311', tag: 'MEDIUM FEEL', gauge: '68', pill: '#22c55e'},
  control:  {coil: '#a855f7', coilDk: '#5b21b6', tag: 'HIGH CONTROL', gauge: '66', pill: '#a855f7'},
  speed:    {coil: '#2563eb', coilDk: '#1e3a8a', tag: 'QUICK SPEED', gauge: '63', pill: '#38bdf8'},
  power:    {coil: '#ff4f93', coilDk: '#b81d5c', tag: 'REPULSION', gauge: '61', pill: '#fb7185'},
};
const svgString = (_col, id = 'basic') => {
  const m = REEL_SPEC[id] || REEL_SPEC.basic;
  return `<svg viewBox="0 0 100 100" aria-hidden="true">
    <defs>
      <radialGradient id="rg-${id}" cx="35%" cy="28%" r="72%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity=".95"/>
        <stop offset="70%" stop-color="#e4ebf2" stop-opacity=".68"/>
        <stop offset="100%" stop-color="#9fb0c2" stop-opacity=".42"/>
      </radialGradient>
      <radialGradient id="cl-${id}" cx="40%" cy="35%" r="65%">
        <stop offset="0%" stop-color="${m.coil}"/>
        <stop offset="72%" stop-color="${m.coil}"/>
        <stop offset="100%" stop-color="${m.coilDk}"/>
      </radialGradient>
    </defs>
    <!-- 투명 외곽 플라스틱 릴 케이스 -->
    <circle cx="50" cy="50" r="46" fill="url(#rg-${id})" stroke="rgba(255,255,255,.85)" stroke-width="1.6"/>
    <circle cx="50" cy="50" r="43" fill="none" stroke="rgba(120,140,165,.32)" stroke-width="1"/>
    <!-- 릴 안쪽에 감긴 컬러 거트 코일 + 풀린 끝단 -->
    <circle cx="50" cy="50" r="36.5" fill="url(#cl-${id})" stroke="${m.coilDk}" stroke-width="1.4"/>
    <circle cx="50" cy="50" r="34.2" fill="none" stroke="rgba(255,255,255,.32)" stroke-width=".9"/>
    <circle cx="50" cy="50" r="31.5" fill="none" stroke="${m.coilDk}" stroke-width=".85" opacity=".55"/>
    <circle cx="50" cy="50" r="28.8" fill="none" stroke="rgba(255,255,255,.28)" stroke-width=".8"/>
    <path d="M84 36 C91 46 89 64 78 76" fill="none" stroke="${m.coilDk}" stroke-width="1.2" opacity=".75"/>
    <!-- 중앙 다크 스펙 라벨 (셔틀파크 오리지널) -->
    <circle cx="50" cy="50" r="25.5" fill="#12151c" stroke="#d9e2ec" stroke-width="2.2"/>
    <circle cx="50" cy="50" r="23.4" fill="none" stroke="rgba(255,255,255,.16)" stroke-width=".7"/>
    <rect x="33" y="34.5" width="34" height="5.4" rx="2.7" fill="${m.pill}"/>
    <text x="50" y="38.6" text-anchor="middle" font-size="3.9" font-weight="900" fill="#06141a" letter-spacing=".04em">${m.tag}</text>
    <text x="37" y="53" text-anchor="middle" font-size="5.3" font-weight="800" fill="#cbd5e1">SP</text>
    <text x="58" y="55" text-anchor="middle" font-size="13.5" font-weight="900" fill="#ffffff" letter-spacing="-.04em">${m.gauge}</text>
    <text x="64" y="61" text-anchor="middle" font-size="4.4" font-weight="800" fill="${m.pill}">PRO</text>
    <text x="50" y="68" text-anchor="middle" font-size="3.6" font-weight="700" fill="#94a3b8">SHUTTLE PARK</text>
    <!-- 중앙 구멍 링 -->
    <circle cx="48" cy="50" r="3.4" fill="#1e293b" stroke="rgba(255,255,255,.25)" stroke-width=".8" opacity=".4"/>
    <!-- 투명 케이스 상단 광택 하이라이트 -->
    <path d="M22 22 A38 38 0 0 1 76 20" fill="none" stroke="rgba(255,255,255,.65)" stroke-width="2.5" stroke-linecap="round"/>
  </svg>`;
};
// 상점 (12-04 2차, 12-14 라켓 줄·줄 색·스텐실 스튜디오): 왼쪽은 내 캐릭터 3D, 오른쪽은 라켓·옷·신발·기타 칸.
let shopTab = 'racket', shopSub = 'racket', shopFilter = 'all', racketWeightFilter = 'all', avatar = null, fitting = {}, pendingBuy = null, pendingString = null, buying = false;
let stencilDraft = null, stencilInk = STENCIL_COLORS[0], stencilTool = 'pen', stencilWidth = 2, stencilSaving = false;
const STENCIL_TOOLS = [['pen', '자유선'], ['line', '직선'], ['circle', '원'], ['rect', '사각형'], ['tri', '삼각형']];
const SHOP_TABS = [['racket', '라켓', [['racket', '라켓'], ['string', '라켓 줄'], ['stringColor', '줄 색'], ['stencil', '스텐실'], ['grip', '그립 색'], ['smash', '스매시 연출']]], ['wear', '옷', [['uniform', '유니폼'], ['costume', '악세사리']]], ['shoes', '신발', [['shoes', '신발']]],
  ['etc', '기타', [['banner', '배너 꾸미기'], ['rename', '닉네임 변경권'], ['card', '프로필 꾸미기'], ['dash', '대쉬 효과']]]];
const FITTING_SLOTS = ['racket', 'grip', 'stringColor', 'uniform', 'head', 'face', 'shoes', 'banner', 'card', 'smash', 'dash'];
function hasPreviewChanges() {
  return FITTING_SLOTS.some(k => (fitting[k] ?? null) !== (me.equip[k] ?? null)) || Boolean(pendingString && pendingString !== (me.stringState?.id ?? 'basic'));
}
function resetShopPreview() {
  fitting = {...me.equip, stencil: me.equip.stencil ? structuredClone(me.equip.stencil) : null};
  pendingBuy = null; pendingString = null;
  avatar?.update(fitting);
  renderShop();
  toast('현재 장착 상태로 초기화했습니다', 1400);
}
$('shop-reset-fit')?.addEventListener('click', resetShopPreview);
const lookClass = (prefix, id) => id && id !== 'basic' ? prefix + id : '';
function setLook(el, prefix, id) { for (const c of [...el.classList]) if (c.startsWith(prefix)) el.classList.remove(c); if (lookClass(prefix, id)) el.classList.add(lookClass(prefix, id)); }
async function openShop(initialTab = null, initialSub = null) {
  if (initialTab) shopTab = initialTab;
  if (initialSub) shopSub = initialSub;
  shopFilter = 'all'; racketWeightFilter = 'all';
  fitting={...me.equip, stencil: me.equip.stencil ? structuredClone(me.equip.stencil) : null};
  stencilDraft = fitting.stencil ? structuredClone(fitting.stencil) : {color: STENCIL_COLORS[0], strokes: []};
  stencilInk = stencilDraft.color || STENCIL_COLORS[0];
  pendingBuy = null; pendingString = null;
  $('shop-ui').hidden = false; $('dest').classList.add('shopping');
  renderShop();
  if (!avatar) {
    try {
      const {createAvatar} = await import('./park-avatar.js');
      if (scene !== 'dest' || dest !== 'shop') return;
      avatar = createAvatar($('avatar'));
    }
    catch (e) { console.error(e); $('avatar').replaceWith(Object.assign(document.createElement('p'), {className: 'stage-err', textContent: '3D 미리보기를 불러오지 못했습니다'})); return; }
  } else avatar.start();
  avatar.update(fitting); avatar.resize();
  updateShopStagePreview();
}
function updateShopStagePreview() {
  const stage = $('shop-stage'), box = $('shop-preview');
  if (!stage || !box) return;
  const isBanner = shopTab === 'etc' && shopSub === 'banner';
  const isCard = shopTab === 'etc' && shopSub === 'card';
  const isRacketOnly = shopTab === 'racket' && shopSub !== 'smash';
  const isDash = shopTab === 'etc' && shopSub === 'dash';
  if (!isBanner && !isCard && !isDash) {
    const wasPreview = stage.classList.contains('preview-mode');
    stage.classList.remove('preview-mode');
    box.hidden = true;
    box.innerHTML = '';
    const camMode = isRacketOnly ? (shopSub === 'stencil' ? 'stencil' : 'racket')
      : shopSub === 'costume' ? 'head'
      : shopSub === 'uniform' ? 'upper'
      : shopSub === 'shoes' ? 'shoes'
      : 'character';
    avatar?.setMode?.(camMode);
    const resetBtn = $('shop-reset-fit');
    if (resetBtn) resetBtn.hidden = !hasPreviewChanges();
    const capB = stage.querySelector('.stage-cap b'), capSpan = stage.querySelector('.stage-cap span');
    const rSpec = RACKETS.find(r => r.id === (fitting.racket || me.equip.racket)) ?? RACKETS[0];
    if (capB) capB.textContent = isRacketOnly ? rSpec.name : me.name;
    if (capSpan) {
      capSpan.textContent = shopSub === 'stencil'
        ? '실시간 스텐실 · 드래그로 회전'
        : isRacketOnly && rSpec.spec
          ? `${rSpec.spec.weight} · ${rSpec.spec.balance} · ${rSpec.spec.material}`
          : shopSub === 'costume' ? '얼굴 클로즈업 · 드래그해서 회전'
          : shopSub === 'uniform' ? '상반신 클로즈업 · 드래그해서 회전'
          : shopSub === 'shoes' ? '신발 클로즈업 · 드래그해서 회전'
          : '드래그해서 돌려 보기';
    }
    if (wasPreview && !$('shop-ui').hidden) { avatar?.start(); requestAnimationFrame(() => avatar?.resize()); }
    return;
  }
  const resetBtn = $('shop-reset-fit');
  if (resetBtn) resetBtn.hidden = !hasPreviewChanges();
  stage.classList.add('preview-mode');
  box.hidden = false;
  avatar?.stop();
  if (isDash) {
    const fx = DASH_EFFECTS.find(item => item.id === fitting.dash) ?? DASH_EFFECTS[0];
    box.innerHTML = `<div class="shop-preview-head">대쉬 효과 <em>${fx.id === me.equip.dash ? '장착 중' : '미리보기'}</em></div>
      <canvas class="dash-preview" width="640" height="320" aria-label="${fx.name} 대쉬 시안"></canvas>
      <div class="shop-preview-cap"><b>${fx.name}</b><span>${fx.note}</span></div>`;
    previewDash(box.querySelector('canvas'), fx.id);
    return;
  }
  if (isBanner) {
    const curId = fitting.banner ?? me.equip.banner ?? 'basic';
    const look = BANNER_LOOKS.find(x => x.id === curId) ?? BANNER_LOOKS[0];
    const eq = curId === me.equip.banner;
    box.innerHTML = `
      <div class="shop-preview-head">배너<span class="shop-preview-ext"> 미리보기</span> <em class="${eq ? 'eq' : ''}">${eq ? '장착 중' : '미리보기'}</em></div>
      <div class="shop-banner-stage">
        <div class="shop-banner-live ${lookClass('bdeco-', curId)}"><b>${esc(me.name)}</b><i>/</i><span class="tier-fx" data-tier="${me.tier}">${myTierName()}</span></div>
        <span class="shop-banner-hint">경기 시작 시 캐릭터 위에 표시되는 실제 배너 모습입니다</span>
      </div>
      <div class="shop-preview-cap"><b>${esc(look.name)}</b><span>${esc(look.note)}</span></div>`;
  } else {
    const curId = fitting.card ?? me.equip.card ?? 'basic';
    const look = PROFILE_LOOKS.find(x => x.id === curId) ?? PROFILE_LOOKS[0];
    const eq = curId === me.equip.card;
    const tierTxt = myTierName();
    box.innerHTML = `
      <div class="shop-preview-head">프로필<span class="shop-preview-ext"> 메달</span> <em class="${eq ? 'eq' : ''}">${eq ? '장착 중' : '미리보기'}</em></div>
      <div class="shop-medal-wrap">
        <div class="id-card shop-medal-card ${lookClass('pdeco-', curId)}" id="shop-medal-card">
          <div class="lanyard" aria-hidden="true"></div>
          <div class="face front">
            <img src="/lobby/park/pass.webp" alt="" draggable="false" decoding="async">
            <div class="holo"></div><div class="glare"></div>
            <b class="card-name" style="--fit:${fitScale(me.name, FIT_ROOM['card-name'])}">${esc(me.name)}</b>
            <span class="card-tier tier-text" data-tier="${me.tier}" style="--fit:${fitScale(tierTxt, FIT_ROOM['card-tier'])}">${esc(tierTxt)}</span>
          </div>
        </div>
      </div>
      <div class="shop-preview-cap"><b>${esc(look.name)}</b><span>${esc(look.note)} · 마우스·터치로 기울여 보기</span></div>`;
    const card = $('shop-medal-card');
    if (card) {
      card.addEventListener('pointermove', e => {
        const r = card.getBoundingClientRect();
        const nx = ((e.clientX - r.left) / r.width - 0.5) * 2;
        const ny = ((e.clientY - r.top) / r.height - 0.5) * 2;
        card.style.setProperty('--ry', (nx * 14).toFixed(1) + 'deg');
        card.style.setProperty('--rx', (-ny * 10).toFixed(1) + 'deg');
      });
      card.addEventListener('pointerleave', () => {
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
      });
    }
  }
}

function closeShop() {
  pendingBuy = null; pendingString = null;
  $('shop-ui').hidden = true;
  $('shop-ui').classList.remove('catalog-expanded');
  $('shop-stage')?.classList.remove('preview-mode');
  if ($('shop-preview')) { $('shop-preview').hidden = true; $('shop-preview').innerHTML = ''; }
  $('dest').classList.remove('shopping');
  avatar?.stop();
}
const shopPanel = $('shop-panel');
let catalogDrag = null, catalogMoved = false;
function expandCatalog(expanded) {
  $('shop-ui').classList.toggle('catalog-expanded', expanded);
  const grip = shopPanel.querySelector('.catalog-grip');
  grip.setAttribute('aria-expanded', String(expanded));
  grip.setAttribute('aria-label', expanded ? '상품 목록 접기' : '상품 목록 펼치기');
  requestAnimationFrame(() => avatar?.resize());
}
shopPanel.addEventListener('pointerdown', event => {
  const grip = event.target.closest('.catalog-grip');
  if (!grip || !event.isPrimary || event.button !== 0) return;
  catalogMoved = false;
  catalogDrag = {id:event.pointerId, y:event.clientY};
  grip.setPointerCapture(event.pointerId);
});
shopPanel.addEventListener('pointerup', event => {
  if (catalogDrag?.id !== event.pointerId) return;
  const delta = event.clientY - catalogDrag.y;
  catalogDrag = null;
  catalogMoved = Math.abs(delta) >= 20;
  if (catalogMoved) expandCatalog(delta < 0);
});
shopPanel.addEventListener('pointercancel', () => { catalogDrag = null; });
shopPanel.addEventListener('click', event => {
  if (!event.target.closest('.catalog-grip')) return;
  if (!catalogMoved || event.detail === 0) expandCatalog(!$('shop-ui').classList.contains('catalog-expanded'));
  catalogMoved = false;
});
function renderShop() {
  const panel = $('shop-panel'), tab = SHOP_TABS.find(t => t[0] === shopTab);
  if (!tab[2].some(x => x[0] === shopSub)) shopSub = tab[2][0][0];
  const statBars = (stats, defs, baseStats = null) => `<div class="stats">${defs.map(([k, n]) => {
    const d = baseStats ? Math.round((stats[k] ?? 0) - (baseStats[k] ?? 0)) : 0;
    const delta = d > 0 ? `<em class="st-d up">+${d}</em>` : d < 0 ? `<em class="st-d dn">${d}</em>` : '';
    return `<span class="stat">${n}<i style="--v:${stats[k]}%"></i>${delta}</span>`;
  }).join('')}</div>`;
  // 금화 (12-09): owned items (user.owned from the server, free starters, tier-benefit unlocks, everything for a master)
  // show 보유 or 혜택; the rest show their price, or the tier they need.
  const peakTier = Math.max(me.tier, me.best ?? 0, user?.ranking?.peak ?? 0);
  const owns = key => ownsItem(user?.owned, key, !!user?.master, peakTier);
  const filterByOwn = (list, keyOf) => {
    if (shopFilter === 'owned') return list.filter(it => owns(keyOf(it)));
    if (shopFilter === 'unowned') return list.filter(it => !owns(keyOf(it)));
    return list;
  };
  const emptyFilterHtml = () => `<div class="shop-empty"><span>조건에 맞는 상품이 없습니다.</span><button type="button" data-reset-filter>필터 초기화</button></div>`;
  const price = (it, key) => {
    if (!key) return `<span class="price">${user?.master ? '<em>보유</em>' : '🪙 ' + it.price.toLocaleString()}<span>${it.type ?? ''}</span></span>`;
    if (owns(key)) {
      const viaBenefit = !user?.master && !user?.owned?.includes(key) && benefitUnlocked(key, peakTier);
      return `<span class="price">${viaBenefit ? '<em class="benefit">🎁 ' + tierName(it.unlockTier) + ' 혜택</em>' : '<em>' + (it.price === 0 && !it.benefitOnly ? '기본 보유' : '보유') + '</em>'}<span>${it.type ?? ''}</span></span>`;
    }
    if (it.benefitOnly) return `<span class="price"><em class="benefit-lock">🔒 ${tierName(it.unlockTier)} 혜택</em><span>전용</span></span>`;
    if ((it.minTier ?? 0) > peakTier) return `<span class="price">🔒 ${tierName(it.minTier)}부터<span>${it.type ?? ''}</span></span>`;
    const sub = it.unlockTier ? tierName(it.unlockTier) + ' 무료 혜택' : (it.type ?? '');
    return `<span class="price">🪙 ${it.price.toLocaleString()}<span>${sub}</span></span>`;
  };
  const FLEX_POS = {xstiff: 0, stiff: 24, medium: 52, flexible: 100};
  const svgShaftFlex = key => {
    const k = key in FLEX_POS ? key : 'medium';
    const f = SHAFT_FLEX[k] ?? SHAFT_FLEX.medium;
    const dots = Object.entries(FLEX_POS).map(([fk, pct]) =>
      `<i class="rk-dot${fk === k ? ' on' : ''}" style="left:${pct}%"></i>`
    ).join('');
    return `<div class="rk-flex-card" title="샤프트 강도: ${f.label}">
      <div class="rk-flex-hd"><span>샤프트 강도</span><b>${f.label}</b></div>
      <div class="rk-flex-pill">
        <em>Stiff</em>
        <div class="rk-flex-track" aria-hidden="true"><span class="rk-line"></span>${dots}</div>
        <em>Flexible</em>
      </div>
    </div>`;
  };
  const cur = RACKETS.find(r => r.id === me.equip.racket) ?? RACKETS[0];
  const curShoe = SHOES.find(x => x.id === me.equip.shoes) ?? SHOES[0];
  const curStrSpec = stringById(me.stringState?.id ?? 'basic');
  const FILTERABLE_SUBS = ['racket', 'smash', 'uniform', 'costume', 'shoes', 'banner', 'card', 'dash'];
  const showFilters = FILTERABLE_SUBS.includes(shopSub);
  const filterBar = showFilters ? `<div class="shop-filters">
    <div class="sf-group" role="group" aria-label="보유 필터">${[['all', '전체'], ['owned', '보유'], ['unowned', '미보유']].map(([k, n]) => `<button type="button" data-sf="${k}" aria-pressed="${shopFilter === k}">${n}</button>`).join('')}</div>
    ${shopSub === 'racket' ? `<div class="sf-group" role="group" aria-label="무게 필터">${[['all', '무게 전체'], ['3U', '3U'], ['4U', '4U'], ['5U', '5U']].map(([k, n]) => `<button type="button" data-rwf="${k}" aria-pressed="${racketWeightFilter === k}">${n}</button>`).join('')}</div>` : ''}
    ${hasPreviewChanges() ? '<button type="button" class="sf-reset-fit" data-reset-fit-inline>↺ 초기화</button>' : ''}
  </div>` : '';
  let body = '';
  if (shopSub === 'racket') {
    let list = filterByOwn(RACKETS, r => 'racket:' + r.id);
    if (racketWeightFilter !== 'all') list = list.filter(r => r.spec?.weight?.includes(racketWeightFilter));
    body = list.length ? `<div class="items">${list.map(r => `<button class="item rk-item${me.equip.racket === r.id ? ' equipped' : ''}" data-eq="racket:${r.id}"><span class="pic rk">${svgRacket(r)}</span><strong>${r.name}</strong>${r.note ? `<small class="rk-note">${esc(r.note)}</small>` : ''}${r.spec ? `<div class="rk-meta"><span>${r.spec.weight}</span><span>${r.spec.balance}</span></div><div class="rk-mat">${esc(r.spec.material)}</div>${svgShaftFlex(r.spec.flex)}` : ''}${statBars(r.stats, RACKET_STATS, me.equip.racket === r.id ? null : cur.stats)}${price(r, 'racket:' + r.id)}</button>`).join('')}</div>` : emptyFilterHtml();
  }
  if (shopSub === 'string') {
    const ss = me.stringState ?? {id: 'basic', durability: 100, brokenCount: 0};
    const activeSpec = stringById(ss.id);
    const dur = activeSpec.infinite ? 100 : Math.round(ss.durability ?? 100);
    const durCls = !activeSpec.infinite && dur < 25 ? ' danger' : !activeSpec.infinite && dur < 50 ? ' warn' : '';
    const durNote = activeSpec.infinite ? '무제한 (끊어지지 않음)' : dur < 25 ? `내구도 ${dur}% · ⚠️ 곧 끊어질 수 있어요!` : `내구도 ${dur}% · 대회·싱글 EARLY/LATE 시 마모`;
    body = `<div class="str-status${durCls}">
        <div class="str-status-head"><b>장착 중: ${esc(activeSpec.name)}</b><span>${activeSpec.infinite ? '∞' : dur + '%'}</span></div>
        <div class="str-bar"><i style="width:${dur}%"></i></div>
        <small>${durNote}</small>
      </div>
      <div class="items">${STRINGS.map(s => {
        const isEq = ss.id === s.id;
        const isSel = pendingString === s.id;
        const pLabel = s.price === 0 ? '<em>무료 · 무제한</em>' : (user?.master ? '<em>마스터 무료</em>' : `🪙 ${s.price.toLocaleString()}`);
        return `<button class="item${isEq ? ' equipped' : ''}${isSel && !isEq ? ' previewing' : ''}" data-str="${s.id}"><span class="pic reel-pic">${svgString(fitting.stringColor || cur.accent, s.id)}</span><strong>${s.name}</strong><small>${s.note}</small>${statBars(s.stats, STRING_STATS, isEq ? null : curStrSpec.stats)}<span class="price">${pLabel}<span>${s.type}</span></span></button>`;
      }).join('')}</div>
      <p class="shop-note">대회·싱글 정규전에서 <b>EARLY / LATE / 빗맞음</b>이 누적되면 내구도가 닳고 경기 종료 시 줄이 끊어집니다. 줄이 끊어져도 내 커스텀 스텐실 도안은 그대로 보존됩니다.</p>`;
  }
  if (shopSub === 'stringColor') body = `<div class="swatches">${STRING_COLORS.map(c => `<button style="background:${c}" aria-label="줄 색 ${c}" aria-pressed="${(fitting.stringColor || STRING_COLORS[0]) === c}" data-strcol="${c}"></button>`).join('')}</div><p class="shop-note">${cur.name}에 매는 <b>라켓 줄 색상</b>입니다. 첫 색은 무료, 다른 색은 🪙 ${STRING_COLOR_PRICE} (1회 영구 해금)입니다.</p>`;
  if (shopSub === 'stencil') {
    const cleanDraft = sanitizeStencil(stencilDraft);
    const sameAsSaved = JSON.stringify(cleanDraft) === JSON.stringify(sanitizeStencil(me.equip.stencil));
    const cost = !cleanDraft || user?.master ? 0 : STENCIL_PRICE;
    const short = user && cost > (user.coins ?? 0) ? cost - (user.coins ?? 0) : 0;
    const saveText = stencilSaving ? '적용 중…'
      : sameAsSaved ? '현재 적용 중'
      : !cleanDraft ? '스텐실 비우기 (무료)'
      : !user ? '로그인 후 적용'
      : short > 0 ? `${short.toLocaleString()}금화 부족`
      : cost > 0 ? `🪙 ${cost.toLocaleString()} 라켓에 적용` : '라켓에 적용 (무료)';
    body = `<div class="stencil-studio">
      <div class="stencil-canvas-wrap">
        <canvas id="stencil-canvas" width="220" height="260" aria-label="라켓 스텐실 그리기 캔버스"></canvas>
        <small>도구·굵기·색상을 골라 나만의 스텐실을 그려 보세요 (최대 16개)</small>
      </div>
      <div class="stencil-tools">
        <div class="stencil-sec"><b>그리기 도구</b><div class="stencil-presets">${STENCIL_TOOLS.map(([k, n]) => `<button type="button" aria-pressed="${stencilTool === k}" data-stool="${k}">${n}</button>`).join('')}</div></div>
        <div class="stencil-sec"><b>선 굵기</b><div class="stencil-presets">${STENCIL_WIDTHS.map(w => `<button type="button" aria-pressed="${stencilWidth === w.id}" data-swidth="${w.id}"><i class="sw-dot s${w.id}"></i>${w.name}</button>`).join('')}</div></div>
        <div class="stencil-sec"><b>잉크 색상</b><div class="stencil-inks">${STENCIL_COLORS.map(c => `<button type="button" style="background:${c}" aria-pressed="${stencilInk === c}" data-sink="${c}" aria-label="잉크 ${c}"></button>`).join('')}</div></div>
        <div class="stencil-sec"><b>빠른 도장</b><div class="stencil-presets">${STENCIL_PRESETS.map(p => `<button type="button" data-spreset="${p.id}">${p.name}</button>`).join('')}</div></div>
        <div class="stencil-acts">
          <button type="button" data-sact="undo">되돌리기</button>
          <button type="button" data-sact="clear">지우기</button>
          <button type="button" class="primary" data-sact="save" ${(sameAsSaved || stencilSaving || (user && short > 0)) ? 'disabled' : ''}>${saveText}</button>
        </div>
        <p class="shop-note">편집·미리보기는 무료이며, 새 도안 적용 시 🪙 ${STENCIL_PRICE.toLocaleString()}이 사용됩니다. 적용한 도안은 <b>줄이 끊어지거나 새 줄로 교체해도 그대로 유지</b>됩니다.</p>
      </div>
    </div>`;
  }
  if (shopSub === 'grip') body = `<div class="swatches">${GRIP_COLORS.map(c => `<button style="background:${c}" aria-label="그립 ${c}" aria-pressed="${me.equip.grip === c}" data-grip="${c}"></button>`).join('')}</div><p class="shop-note">${cur.name}에 감는 그립 색입니다. 디자인만 바뀝니다. 첫 색은 무료, 다른 색은 🪙 ${catalogItem('grip:' + GRIP_COLORS[1]).price}입니다.</p>`;
  if (shopSub === 'dash') {
    const list = filterByOwn(DASH_EFFECTS, fx => 'dash:' + fx.id);
    body = list.length ? `<div class="items">${list.map(fx => `<button class="item" data-eq="dash:${fx.id}"><span class="pic dash-icon" style="--fx:${fx.accent}" aria-hidden="true">${fx.mark}</span><strong>${fx.name}</strong><small>${fx.note}</small>${price(fx, 'dash:' + fx.id)}</button>`).join('')}</div>` : emptyFilterHtml();
  }
  if (shopSub === 'smash') {
    const list = filterByOwn(SMASH_EFFECTS, fx => 'smash:' + fx.id);
    body = (list.length ? `<div class="items">${list.map(fx => `<button class="item${me.equip.smash === fx.id ? ' equipped' : ''}" data-eq="smash:${fx.id}"><span class="pic smash-pic" style="--fx:${fx.accent}"><svg viewBox="0 0 100 90">${svgSmashFx(fx.id, fx.accent)}</svg></span><strong>${fx.name}</strong><small>${fx.note}</small>${price(fx, 'smash:' + fx.id)}</button>`).join('')}</div>` : emptyFilterHtml()) + `<p class="shop-note">경기에서 <b>PERFECT 스매시</b>를 때릴 때 발동합니다. 아케이드 펀치는 기본 무료이며, 상점 5종(등급 1~3)은 금화로 구매하고 4종은 A조·자강조·실업·국가대표 달성 전용 혜택으로 자동 해금됩니다.</p>`;
  }
  if (shopSub === 'shoes') {
    const list = filterByOwn(SHOES, x => 'shoes:' + x.id);
    body = list.length ? `<div class="items">${list.map(x => `<button class="item${me.equip.shoes === x.id ? ' equipped' : ''}" data-eq="shoes:${x.id}"><span class="pic shoe-pic" data-shoe-thumb="${x.id}">${shoePic(x)}</span><strong>${x.name}</strong><small>${x.type}</small>${statBars(x.stats, SHOE_STATS, me.equip.shoes === x.id ? null : curShoe.stats)}${price(x, 'shoes:' + x.id)}</button>`).join('')}</div>` : emptyFilterHtml();
  }
  if (shopSub === 'uniform') {
    const list = filterByOwn(UNIFORMS, u => 'uniform:' + u.id);
    body = list.length ? `<div class="items">${list.map(u => `<button class="item${me.equip.uniform === u.id ? ' equipped' : ''}" data-eq="uniform:${u.id}"><span class="pic">${svgShirt(u)}</span><strong>${u.name}</strong><small>${u.note || '디자인만 바뀝니다'}</small>${price(u, 'uniform:' + u.id)}</button>`).join('')}</div>` : emptyFilterHtml();
  }
  if (shopSub === 'banner') {
    const list = filterByOwn(BANNER_LOOKS, b => 'banner:' + b.id);
    body = (list.length ? `<div class="items">${list.map(b => `<button class="item${me.equip.banner === b.id ? ' equipped' : ''}" data-eq="banner:${b.id}"><span class="pic"><span class="mini-banner ${lookClass('bdeco-', b.id)}"><b>${esc(me.name)}</b><i>/</i><span class="tier-fx" data-tier="${me.tier}">${myTierName()}</span></span></span><strong>${b.name}</strong><small>${b.note}</small>${price(b, 'banner:' + b.id)}</button>`).join('')}</div>` : emptyFilterHtml()) + `<p class="shop-note">경기 시작 때 보이는 내 배너에 적용됩니다.</p>`;
  }
  if (shopSub === 'card') {
    const list = filterByOwn(PROFILE_LOOKS, c => 'card:' + c.id);
    body = (list.length ? `<div class="items">${list.map(c => `<button class="item${me.equip.card === c.id ? ' equipped' : ''}" data-eq="card:${c.id}"><span class="pic"><span class="mini-card ${lookClass('pdeco-', c.id)}"><img src="/lobby/park/pass.webp" alt="" decoding="async"><i></i></span></span><strong>${c.name}</strong><small>${c.note}</small>${price(c, 'card:' + c.id)}</button>`).join('')}</div>` : emptyFilterHtml()) + `<p class="shop-note">프로필(선수 카드)에 적용됩니다.</p>`;
  }
  if (shopSub === 'rename') body = `<div class="items one"><button class="item" data-rename><span class="pic"><svg viewBox="0 0 120 80"><rect x="6" y="14" width="108" height="52" rx="10" fill="#ffe3a5" stroke="#b8871b" stroke-width="3"/><path d="M34 14v52" stroke="#b8871b" stroke-width="3" stroke-dasharray="5 4"/><text x="76" y="47" text-anchor="middle" font-size="18" font-weight="900" fill="#3a2508">NAME</text></svg></span><strong>${RENAME_TICKET.name}</strong><small>지금 닉네임: ${esc(me.name)}</small>${price(RENAME_TICKET)}</button></div>
    <form class="rename" id="rename-form" hidden><label>새 닉네임<input name="nickname" maxlength="12" autocomplete="off" placeholder="한글·영문·숫자·밑줄 2~12자"></label><button type="button" data-check>중복 확인</button><p class="rename-note" role="status"></p><button type="submit" disabled>닉네임 바꾸기</button></form>`;
  if (shopSub === 'costume') {
    const list = filterByOwn(COSTUMES, c => c.slot + ':' + c.id);
    body = list.length ? `<div class="items">${list.map(c => `<button class="item${me.equip[c.slot] === c.id ? ' equipped' : ''}" data-eq="${c.slot}:${c.id}"><span class="pic"><svg viewBox="0 0 100 90">${svgCostume(c.id)}</svg></span><strong>${c.name}</strong><small>${c.slot === 'head' ? '머리 · 다시 누르면 벗기' : '얼굴 · 다시 누르면 벗기'}</small>${price(c, c.slot + ':' + c.id)}</button>`).join('')}</div>` : emptyFilterHtml();
  }
  const expanded = $('shop-ui').classList.contains('catalog-expanded');
  panel.innerHTML = `<button type="button" class="catalog-grip" aria-label="${expanded ? '상품 목록 접기' : '상품 목록 펼치기'}" aria-expanded="${expanded}"></button>
    <header><div><small>RACKET SHOP</small><h2>라켓 상점</h2></div><span class="coins">🪙 ${(user?.coins ?? 0).toLocaleString()}</span></header>
    <div class="shop-tabs" role="tablist">${SHOP_TABS.map(([k, n]) => `<button role="tab" aria-selected="${k === shopTab}" data-tab="${k}">${n}</button>`).join('')}</div>
    ${tab[2].length > 1 ? `<div class="shop-sub">${tab[2].map(([k, n]) => `<button aria-pressed="${k === shopSub}" data-sub="${k}">${n}</button>`).join('')}</div>` : ''}${filterBar}${body}${buyBar()}`;
  for (const t of panel.querySelectorAll('[data-tab]')) t.onclick = () => { shopTab = t.dataset.tab; shopSub = ''; shopFilter = 'all'; racketWeightFilter = 'all'; renderShop(); };
  for (const b of panel.querySelectorAll('[data-sf]')) b.onclick = () => { shopFilter = b.dataset.sf; renderShop(); };
  for (const b of panel.querySelectorAll('[data-rwf]')) b.onclick = () => { racketWeightFilter = b.dataset.rwf; renderShop(); };
  panel.querySelector('[data-reset-filter]')?.addEventListener('click', () => { shopFilter = 'all'; racketWeightFilter = 'all'; renderShop(); });
  panel.querySelector('[data-reset-fit-inline]')?.addEventListener('click', resetShopPreview);
  panel.querySelector('[data-buy]')?.addEventListener('click', () => user ? buyItem() : accountPanel('login'));
  panel.querySelector('[data-buy-string]')?.addEventListener('click', () => user ? buyStringItem() : accountPanel('login'));
  for (const t of panel.querySelectorAll('[data-sub]')) t.onclick = () => { shopSub = t.dataset.sub; pendingBuy = null; pendingString = null; renderShop(); };
  fillShoeThumbs(panel);
  for (const sBtn of panel.querySelectorAll('[data-str]')) {
    sBtn.onclick = () => {
      pendingString = sBtn.dataset.str;
      pendingBuy = null;
      const scroll = panel.querySelector('.items')?.scrollTop || 0;
      renderShop();
      if (panel.querySelector('.items')) panel.querySelector('.items').scrollTop = scroll;
    };
  }
  for (const sc of panel.querySelectorAll('[data-strcol]')) {
    const color = sc.dataset.strcol;
    sc.setAttribute('aria-pressed', String(color === (fitting.stringColor || STRING_COLORS[0])));
    sc.onclick = () => tryItem('stringColor', color, owns('stringColor:' + color), '줄 색 ' + color);
  }
  if (shopSub === 'stencil') initStencilStudio(panel);
  updateShopStagePreview();
  function tryItem(slot,id,owned,label){
    const current=fitting[slot];
    fitting[slot]=(slot==='head'||slot==='face')&&current===id?null:id;
    if(owned){me.equip[slot]=fitting[slot];saveEquipment();}
    // Not owned: it stays a preview, and the bar at the bottom offers it for gold.
    pendingBuy=!owned&&fitting[slot]!==null?{slot,id,label,key:slot+':'+id}:null;
    const scroll=panel.querySelector('.items')?.scrollTop||0;
    renderShop();if(panel.querySelector('.items'))panel.querySelector('.items').scrollTop=scroll;
    if(slot!=='banner'&&slot!=='card'&&slot!=='dash')avatar?.update(fitting);
    if(slot==='smash')avatar?.previewSmash?.(id);toast((owned?'장착 · ':'미리보기 · ')+label,1400);
  }
  for(const it of panel.querySelectorAll('[data-eq]')){
    const [slot,id]=it.dataset.eq.split(':');
    const owned=owns(slot+':'+id);
    it.title=owned?'장착':(slot==='dash'?'대쉬 시안 재생':slot==='banner'?'배너 미리보기':slot==='card'?'프로필 메달 미리보기':'캐릭터에 미리보기');
    // QA-10: only owned items show '장착 중'; unowned previews get a distinct '미리보기' badge.
    it.classList.toggle('equipped',owned&&me.equip[slot]===id);
    it.classList.toggle('previewing',!owned&&fitting[slot]===id);
    it.onclick=()=>tryItem(slot,id,owned,it.querySelector('strong').textContent);
  }
  const ticket=panel.querySelector('[data-rename]');
  if(ticket)ticket.onclick=()=>{
    // 12-09: 1,000금화, charged when the new nickname is saved (masters free).
    if(!user){toast('로그인한 계정만 닉네임을 바꿀 수 있습니다.',2200);return;}
    if(!user.master&&(user.coins??0)<RENAME_TICKET.price){toast('금화가 부족합니다 · '+(RENAME_TICKET.price-(user.coins??0)).toLocaleString()+'금화 더 필요',2200);return;}
    const form=$('rename-form');form.hidden=false;form.nickname.focus();renameForm(form);
  };
  for(const g of panel.querySelectorAll('[data-grip]')){
    const color=g.dataset.grip;g.setAttribute('aria-pressed',String(color===fitting.grip));
    g.onclick=()=>tryItem('grip',color,owns('grip:'+color),'그립 '+color);
  }
}
// 금화 (12-09) + 라켓 줄 리거팅 바 (12-14): the bar under the shelf for the item being previewed or string being chosen.
function buyBar(){
  if(pendingString){
    const spec=stringById(pendingString), ss=me.stringState ?? {id:'basic', durability:100};
    const same=ss.id===spec.id && (spec.infinite || (ss.durability ?? 100) >= 100);
    if(same) return `<div class="buy-bar"><span><b>${esc(spec.name)}</b><small>이미 최상 상태(100%)로 장착 중입니다</small></span><button type="button" disabled>장착 중</button></div>`;
    const cost=user?.master ? 0 : spec.price;
    const coins=user?.coins ?? 0, short=cost - coins;
    const label=!user?'로그인 후 장착':buying?'장착 중…':short>0?short.toLocaleString()+'금화 부족':cost===0?'무료 장착':ss.id===spec.id?'새 줄로 다시 매기':'새 줄 매기';
    const note=cost===0?'무료 · 끊어지지 않는 기본 거트':`🪙 ${cost.toLocaleString()} · 내구도 100% 새 줄로 교체`;
    return `<div class="buy-bar"><span><b>${esc(spec.name)}</b><small>${note}</small></span><button type="button" data-buy-string ${user&&(short>0||buying)?'disabled':''}>${label}</button></div>`;
  }
  if(!pendingBuy)return '';
  const peakTier=Math.max(me.tier,me.best??0,user?.ranking?.peak??0);
  const it=catalogItem(pendingBuy.key);if(!it||ownsItem(user?.owned,it.item,!!user?.master,peakTier)){pendingBuy=null;return '';}
  if(it.benefitOnly){
    const need=tierName(it.unlockTier);
    return `<div class="buy-bar"><span><b>${esc(pendingBuy.label)}</b><small>🎁 ${need} 달성 시 자동 해금 · 미리보기 중</small></span><button type="button" disabled>${need} 혜택 전용</button></div>`;
  }
  const coins=user?.coins??0,short=it.price-coins,locked=it.minTier>peakTier;
  const label=!user?'로그인 후 구매':locked?tierName(it.minTier)+'부터 구매':short>0?short.toLocaleString()+'금화 부족':buying?'구매 중…':'구매';
  const note=it.unlockTier?`🪙 ${it.price.toLocaleString()} · 또는 ${tierName(it.unlockTier)} 달성 무료 혜택`:`🪙 ${it.price.toLocaleString()} · 지금 미리보기 중`;
  return `<div class="buy-bar"><span><b>${esc(pendingBuy.label)}</b><small>${note}</small></span><button type="button" data-buy ${user&&(locked||short>0||buying)?'disabled':''}>${label}</button></div>`;
}
async function buyStringItem(overrideId = null){
  const id = overrideId || pendingString; if(!id || buying) return false;
  buying = true; if(!$('shop-ui').hidden) renderShop();
  try{
    const res = await fetch('/api/account/string', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id})});
    const data = await res.json().catch(()=>({})); if(!res.ok) throw Error(data.error || '줄을 교체하지 못했습니다.');
    await refreshStanding();
    me.equip.string = data.stringState?.id ?? id;
    fitting.string = me.equip.string;
    saveEquipment();
    pendingString = null;
    toast(`라켓 줄 교체 완료 · ${stringById(me.equip.string).name} (100%)`, 2000);
    return true;
  }catch(err){ toast(err.message, 2400); return false; }
  finally{ buying = false; if(!$('shop-ui').hidden) renderShop(); }
}
function initStencilStudio(panel) {
  const cv = panel.querySelector('#stencil-canvas'); if (!cv) return;
  const ctx = cv.getContext('2d');
  if (!stencilDraft) stencilDraft = {color: stencilInk, strokes: []};
  let previewItem = null;
  const refreshSaveBtn = () => {
    const btn = panel.querySelector('[data-sact=save]'); if (!btn) return;
    const clean = sanitizeStencil(stencilDraft);
    const same = JSON.stringify(clean) === JSON.stringify(sanitizeStencil(me.equip.stencil));
    const cost = !clean || user?.master ? 0 : STENCIL_PRICE;
    const short = user && cost > (user.coins ?? 0) ? cost - (user.coins ?? 0) : 0;
    btn.disabled = same || stencilSaving || (!!user && short > 0);
    btn.textContent = stencilSaving ? '적용 중…'
      : same ? '현재 적용 중'
      : !clean ? '스텐실 비우기 (무료)'
      : !user ? '로그인 후 적용'
      : short > 0 ? `${short.toLocaleString()}금화 부족`
      : cost > 0 ? `🪙 ${cost.toLocaleString()} 라켓에 적용` : '라켓에 적용 (무료)';
  };
  const drawEditor = () => {
    const w = cv.width, h = cv.height;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath(); ctx.ellipse(w/2, h/2, w*0.41, h*0.44, 0, 0, Math.PI*2);
    ctx.fillStyle = 'rgba(10,24,36,0.92)'; ctx.fill();
    ctx.clip();
    ctx.strokeStyle = fitting.stringColor || '#3fe0e0';
    ctx.globalAlpha = 0.36; ctx.lineWidth = 1;
    for (let x = 22; x < w - 18; x += 14) { ctx.beginPath(); ctx.moveTo(x, 10); ctx.lineTo(x, h - 10); ctx.stroke(); }
    for (let y = 18; y < h - 14; y += 14) { ctx.beginPath(); ctx.moveTo(12, y); ctx.lineTo(w - 12, y); ctx.stroke(); }
    ctx.globalAlpha = 1;
    const combined = previewItem ? {color: stencilInk, strokes: [...stencilDraft.strokes, previewItem]} : stencilDraft;
    renderStencilToContext(ctx, w, h, combined);
    ctx.restore();
    ctx.beginPath(); ctx.ellipse(w/2, h/2, w*0.41, h*0.44, 0, 0, Math.PI*2);
    ctx.strokeStyle = '#e8c47a'; ctx.lineWidth = 4; ctx.stroke();
  };
  const syncLivePreview = () => {
    const clean = sanitizeStencil(stencilDraft);
    fitting.stencil = clean;
    avatar?.update(fitting);
    refreshSaveBtn();
  };
  const buildShape = (tool, p0, p1) => {
    const x0 = p0[0], y0 = p0[1], x1 = p1[0], y1 = p1[1];
    if (tool === 'line') return {c: stencilInk, w: stencilWidth, p: [[x0, y0], [x1, y1]]};
    if (tool === 'circle') {
      const cx = Math.round((x0 + x1) / 2), cy = Math.round((y0 + y1) / 2);
      const rx = Math.max(4, Math.round(Math.abs(x1 - x0) / 2)), ry = Math.max(4, Math.round(Math.abs(y1 - y0) / 2));
      return {t: 'circle', c: stencilInk, w: stencilWidth, cx, cy, rx, ry};
    }
    if (tool === 'rect') {
      return {c: stencilInk, w: stencilWidth, p: [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]};
    }
    if (tool === 'tri') {
      const mx = Math.round((x0 + x1) / 2);
      return {c: stencilInk, w: stencilWidth, p: [[mx, y0], [x1, y1], [x0, y1], [mx, y0]]};
    }
    return null;
  };
  let activeStroke = null, dragStart = null;
  const toNorm = e => {
    const r = cv.getBoundingClientRect();
    return [Math.max(4, Math.min(96, Math.round(((e.clientX - r.left) / r.width) * 100))),
            Math.max(4, Math.min(96, Math.round(((e.clientY - r.top) / r.height) * 100)))];
  };
  cv.onpointerdown = e => {
    if (stencilDraft.strokes.length >= 16) { toast('최대 16개 요소까지 추가할 수 있습니다. 되돌리기 또는 지우기를 눌러 주세요.', 2000); return; }
    cv.setPointerCapture(e.pointerId);
    const p = toNorm(e);
    if (stencilTool === 'pen') {
      activeStroke = {c: stencilInk, w: stencilWidth, p: [p, [Math.min(96, p[0] + 1), p[1]]]};
      stencilDraft.strokes.push(activeStroke);
    } else {
      dragStart = p;
      previewItem = buildShape(stencilTool, p, [Math.min(96, p[0] + 4), Math.min(96, p[1] + 4)]);
    }
    drawEditor();
  };
  cv.onpointermove = e => {
    const p = toNorm(e);
    if (activeStroke) {
      if (activeStroke.p.length >= 40) return;
      const last = activeStroke.p[activeStroke.p.length - 1];
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 2.0) return;
      activeStroke.p.push(p);
      drawEditor();
    } else if (dragStart) {
      previewItem = buildShape(stencilTool, dragStart, p);
      drawEditor();
    }
  };
  const endStroke = () => {
    if (activeStroke) { activeStroke = null; drawEditor(); syncLivePreview(); return; }
    if (dragStart) {
      if (previewItem) stencilDraft.strokes.push(previewItem);
      dragStart = null; previewItem = null;
      drawEditor(); syncLivePreview();
    }
  };
  cv.onpointerup = endStroke; cv.onpointercancel = endStroke;
  for (const b of panel.querySelectorAll('[data-stool]')) {
    b.onclick = () => {
      stencilTool = b.dataset.stool;
      for (const x of panel.querySelectorAll('[data-stool]')) x.setAttribute('aria-pressed', String(x.dataset.stool === stencilTool));
    };
  }
  for (const b of panel.querySelectorAll('[data-swidth]')) {
    b.onclick = () => {
      stencilWidth = Number(b.dataset.swidth) || 2;
      for (const x of panel.querySelectorAll('[data-swidth]')) x.setAttribute('aria-pressed', String(Number(x.dataset.swidth) === stencilWidth));
    };
  }
  for (const b of panel.querySelectorAll('[data-sink]')) {
    b.onclick = () => {
      stencilInk = b.dataset.sink;
      stencilDraft.color = stencilInk;
      for (const x of panel.querySelectorAll('[data-sink]')) x.setAttribute('aria-pressed', String(x.dataset.sink === stencilInk));
      drawEditor();
    };
  }
  for (const b of panel.querySelectorAll('[data-spreset]')) {
    b.onclick = () => {
      const p = STENCIL_PRESETS.find(x => x.id === b.dataset.spreset);
      const stamped = (p?.strokes || []).map(pts => ({c: stencilInk, w: stencilWidth, p: structuredClone(pts)}));
      stencilDraft = {color: stencilInk, strokes: stamped};
      drawEditor(); syncLivePreview();
    };
  }
  panel.querySelector('[data-sact=undo]')?.addEventListener('click', () => {
    stencilDraft.strokes.pop(); drawEditor(); syncLivePreview();
  });
  panel.querySelector('[data-sact=clear]')?.addEventListener('click', () => {
    stencilDraft = {color: stencilInk, strokes: []}; drawEditor(); syncLivePreview();
  });
  panel.querySelector('[data-sact=save]')?.addEventListener('click', async () => {
    const clean = sanitizeStencil(stencilDraft);
    if (clean && !user) { accountPanel('login'); return; }
    if (stencilSaving) return;
    stencilSaving = true; refreshSaveBtn();
    try {
      if (user) {
        const res = await fetch('/api/account/stencil', {
          method: 'POST', headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({stencil: clean}),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw Error(data.error || '스텐실을 적용하지 못했습니다.');
        await refreshStanding();
        me.equip.stencil = data.stencil ?? null;
        fitting.stencil = me.equip.stencil;
        saveEquipment(); avatar?.update(fitting);
        toast(clean ? `커스텀 스텐실 적용 완료!${data.paid ? ' · 🪙 ' + data.paid.toLocaleString() + ' 사용' : ''}` : '라켓 스텐실을 비웠습니다.', 2200);
      } else {
        me.equip.stencil = null; fitting.stencil = null;
        saveEquipment(); avatar?.update(fitting);
        toast('라켓 스텐실을 비웠습니다.', 1800);
      }
    } catch (err) {
      toast(err.message, 2400);
    } finally {
      stencilSaving = false;
      if (!$('shop-ui').hidden) renderShop();
    }
  });
  drawEditor();
  refreshSaveBtn();
}
async function buyItem(){
  const want=pendingBuy;if(!want||buying)return;buying=true;renderShop();
  try{
    const res=await fetch('/api/account/buy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({item:want.key})});
    const data=await res.json().catch(()=>({}));if(!res.ok)throw Error(data.error||'구매하지 못했습니다.');
    await refreshStanding();
    if(fitting[want.slot]===want.id){me.equip[want.slot]=want.id;saveEquipment();}
    uiSfx.shopBuy(lobbyVol());
    pendingBuy=null;toast('구매 완료 · '+want.label+' 장착',1800);
  }catch(err){toast(err.message,2400);}
  finally{buying=false;if(!$('shop-ui').hidden)renderShop();}
}

// 닉네임 변경권 (12-06): same 중복 확인 as sign-up, then POST /api/account/nickname.
function renameForm(form){
  const note=form.querySelector('.rename-note'),go=form.querySelector('[type=submit]');let checked='';
  const say=(text,ok)=>{note.textContent=text;note.className='rename-note '+(ok?'ok':'bad');};
  form.nickname.oninput=()=>{checked='';go.disabled=true;say('',true);};
  form.querySelector('[data-check]').onclick=async()=>{
    const nick=cleanNickname(form.nickname.value);
    if(nick===MASTER_NICKNAME&&user?.master){checked=nick;go.disabled=false;say('마스터 닉네임으로 되돌립니다.',true);return;}
    const problem=nicknameProblem(nick);if(problem){say(problem,false);return;}
    try{const r=await(await fetch('/api/account/nickname?name='+encodeURIComponent(nick),{cache:'no-store'})).json();
      if(cleanNickname(form.nickname.value)!==nick)return;checked=r.available?nick:'';go.disabled=!checked;say(r.message,r.available);}
    catch{say('지금은 확인할 수 없습니다.',false);}
  };
  form.onsubmit=async e=>{
    e.preventDefault();if(!checked)return;go.disabled=true;
    try{
      const res=await fetch('/api/account/nickname',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nickname:checked})});
      const data=await res.json();if(!res.ok)throw Error(data.error||'바꾸지 못했습니다.');
      await refreshStanding();restoreProfile();renderShop();uiSfx.shopBuy(lobbyVol());toast('닉네임을 '+me.name+'(으)로 바꿨습니다.'+(user?.master?'':' · '+RENAME_TICKET.price.toLocaleString()+'금화 사용'),2000);
    }catch(err){say(err.message,false);go.disabled=false;}
  };
}

/* ───────── 프로필 카드 · VS ───────── */
function closeOverlays() {
  let closed = false;
  if ($('promo-stage') && !$('promo-stage').hidden) { closePromoSpotlight(); closed = true; }
  if (badgeWrap?.classList.contains('open')) { setBadgeDrawer(false); closed = true; }
  stopRankingPoll();
  if(scene==='match' && !$('settings').hidden && courtFrame){
    courtFrame.contentWindow.postMessage({type:'park-settings-close'},location.origin);courtFrame.focus();
  }
  for (const o of document.querySelectorAll('.overlay')) if (!o.hidden && o.id !== 'vs') { o.hidden = true; closed = true; }
  return closed;
}

/* ───────── 일일·주간 미션 기록표 (12-12, 딥 틸 클립보드 + 크림 종이 + 빨간 도장) ───────── */
let missionTab = 'daily', claimingMission = false;
const freshMissionClaims = new Set();
function formatRemain(ms) {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  if (d > 0) return `${d}일 ${h}시간 남음`;
  return h > 0 ? `${h}시간 ${m}분 남음` : `${Math.max(1, m)}분 남음`;
}
function currentMissionBoard() {
  return user?.missions ?? missionBoard([], 'guest', Date.now());
}
function openMissions() {
  closeOverlays();
  freshMissionClaims.clear();
  $('mission-wrap').innerHTML = '';
  $('missions').hidden = false;
  renderMissions();
  if (user) refreshStanding().catch(() => {});
}
async function claimMission(ref) {
  if (!user) { accountPanel('login'); return; }
  if (user.master) { toast('마스터 계정은 금화가 고정이라 미션 보상이 없습니다.', 2200); return; }
  if (claimingMission) return;
  claimingMission = true;
  const before = currentMissionBoard();
  renderMissions();
  try {
    const res = await fetch('/api/account/mission', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ref})});
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Error(data.error || '미션 보상을 받지 못했습니다.');
    freshMissionClaims.clear();
    if (ref === 'all') {
      for (const part of [before.daily, before.weekly]) {
        for (const m of part.list) if (m.done && !m.claimed) freshMissionClaims.add(m.ref);
        if (part.bonus.done && !part.bonus.claimed) freshMissionClaims.add(part.bonus.ref);
      }
    } else freshMissionClaims.add(ref);
    await refreshStanding();
    toast(`도장 쾅! +${(data.gold ?? 0).toLocaleString()} 금화 수령`, 2000);
  } catch (err) {
    toast(err.message, 2400);
  } finally {
    claimingMission = false;
    if (!$('missions').hidden) renderMissions();
  }
}
function missionCardHtml(m, isGuest, isMasterUser) {
  const pct = Math.min(100, Math.round((m.count / Math.max(1, m.goal)) * 100));
  const cls = m.claimed ? 'claimed' : m.done ? 'ready' : '';
  const fresh = freshMissionClaims.has(m.ref) ? ' fresh' : '';
  let right;
  if (m.claimed) right = `<span class="m-stamp${fresh}">수령 완료</span>`;
  else if (m.done && !isGuest && !isMasterUser) right = `<button type="button" class="m-btn claim" data-mclaim="${esc(m.ref)}" ${claimingMission ? 'disabled' : ''}>🪙 +${m.gold}<br>받기</button>`;
  else if (m.done && isGuest) right = `<button type="button" class="m-btn progress" data-mlogin>🪙 +${m.gold}<br>로그인</button>`;
  else right = `<span class="m-btn progress">🪙 +${m.gold}<br>${isMasterUser && m.done ? '달성' : '진행 중'}</span>`;
  return `<div class="m-card ${cls}"><div><div class="m-title">${esc(m.name)}</div><div class="m-sub">${esc(m.detail)}</div><div class="m-gauge-row"><div class="m-gauge"><i style="width:${pct}%"></i></div><span class="m-count">${m.count}/${m.goal}</span></div></div>${right}</div>`;
}
function missionBonusHtml(kind, part, isGuest, isMasterUser) {
  const doneCount = part.list.filter(m => m.done).length;
  const title = kind === 'daily' ? '오늘의 올클리어 보너스' : '주간 올클리어 보너스';
  const fresh = freshMissionClaims.has(part.bonus.ref) ? ' fresh' : '';
  let right;
  if (part.bonus.claimed) right = `<span class="m-stamp${fresh}">지급 완료</span>`;
  else if (part.bonus.done && !isGuest && !isMasterUser) right = `<button type="button" class="m-btn claim" data-mclaim="${esc(part.bonus.ref)}" ${claimingMission ? 'disabled' : ''}>🪙 +${part.bonus.gold}<br>받기</button>`;
  else right = `<span class="m-btn progress">🪙 +${part.bonus.gold}<br>${doneCount}/3</span>`;
  return `<div class="m-bonus"><div><b>${title}</b><small>3개 모두 달성 시 추가 금화 (${doneCount}/3)</small></div>${right}</div>`;
}
function renderMissions() {
  const wrap = $('mission-wrap'); if (!wrap) return;
  const board = currentMissionBoard(), now = Date.now(), isGuest = !user, isMasterUser = !!user?.master;
  const partStats = p => {
    const done = p.list.filter(m => m.done).length;
    const ready = p.list.filter(m => m.done && !m.claimed).length + (p.bonus.done && !p.bonus.claimed ? 1 : 0);
    const gold = p.list.filter(m => m.done && !m.claimed).reduce((s, m) => s + m.gold, 0) + (p.bonus.done && !p.bonus.claimed ? p.bonus.gold : 0);
    return {done, ready, gold};
  };
  const ds = partStats(board.daily), ws = partStats(board.weekly);
  const totalReady = isGuest || isMasterUser ? 0 : ds.ready + ws.ready;
  const totalGold = isGuest || isMasterUser ? 0 : ds.gold + ws.gold;
  const todayLabel = formDate(now);
  const guestNote = isGuest ? `<div class="m-guest-note"><span>로그인하면 경기·레슨 기록이 쌓이고 완료 도장을 찍어 금화를 받을 수 있어요.</span><button type="button" data-mlogin>로그인하기</button></div>`
    : isMasterUser ? `<div class="m-guest-note"><span>마스터 계정은 금화가 9,999로 고정되어 있어 진행도만 확인할 수 있어요.</span></div>` : '';
  const colHtml = (num, kind, label, reset, part, st) => `<section class="m-col"><div class="m-field-head"><span class="num-dot">${num}</span><h3>${label} (${st.done}/3)</h3><span class="hand-note">${reset} · ${formatRemain(part.ends - now)}</span></div>${part.list.map(m => missionCardHtml(m, isGuest, isMasterUser)).join('')}${missionBonusHtml(kind, part, isGuest, isMasterUser)}</section>`;
  const mobilePart = board[missionTab], mobileSt = missionTab === 'daily' ? ds : ws;
  const body = touchCourt
    ? `<div class="m-tabs" role="tablist">
        <button type="button" role="tab" aria-selected="${missionTab === 'daily'}" data-mtab="daily">일일 미션${!isGuest && !isMasterUser && ds.ready ? `<em class="tab-dot">${ds.ready}</em>` : ''}</button>
        <button type="button" role="tab" aria-selected="${missionTab === 'weekly'}" data-mtab="weekly">주간 미션${!isGuest && !isMasterUser && ws.ready ? `<em class="tab-dot">${ws.ready}</em>` : ''}</button>
      </div>
      <div class="m-meta"><span>${missionTab === 'daily' ? '매일 00:00 KST 초기화' : '매주 월요일 00:00 초기화'}</span><span class="hand">${formatRemain(mobilePart.ends - now)}</span></div>
      <div class="m-col">${mobilePart.list.map(m => missionCardHtml(m, isGuest, isMasterUser)).join('')}${missionBonusHtml(missionTab, mobilePart, isGuest, isMasterUser)}</div>
      <div class="m-foot mobile"><button type="button" class="submit" data-mclaim="all" ${!totalReady || claimingMission ? 'disabled' : ''}>${totalReady ? `받을 보상 ${totalReady}개 모두 받기 (+${totalGold.toLocaleString()})` : '받을 미션 보상이 없습니다'}</button></div>`
    : `<div class="m-cols">${colHtml(1, 'daily', '일일 미션', '매일 00시', board.daily, ds)}${colHtml(2, 'weekly', '주간 미션', '월요일 00시', board.weekly, ws)}</div>
      <div class="paper-foot m-foot"><div class="sign-line">확인 선수 <b>${esc(me.name)}</b></div><button type="button" class="submit" data-mclaim="all" ${!totalReady || claimingMission ? 'disabled' : ''}>${totalReady ? `모두 받기 (+${totalGold.toLocaleString()} 금화)` : '받을 보상 없음'}</button></div>`;
  // Reuse the mounted .mission-board shell so switching tabs (일일 ↔ 주간) swaps content instantly with zero entrance animation.
  let boardEl = wrap.querySelector('.mission-board');
  if (!boardEl) {
    wrap.innerHTML = `<div class="board mission-board"><div class="clip"></div><div class="paper"><header class="paper-head"><div class="emblem"><svg class="ico" aria-hidden="true"><use href="#i-shuttle"/></svg></div><div class="m-head-title"><small>${touchCourt ? 'CLUB MISSION' : 'SHUTTLE PARK · CLUB MISSION LOG'}</small><h2 id="mission-title">${touchCourt ? '미션 기록표' : '일일 · 주간 미션 기록표'}</h2></div><div class="m-head-meta"><span class="no" id="mission-date"></span><span class="m-gold-pill" id="mission-gold"></span><button type="button" class="m-x" data-close aria-label="닫기"><svg class="ico" aria-hidden="true"><use href="#i-x"/></svg></button></div></header><div id="mission-guest-slot"></div><div id="mission-body"></div></div></div>`;
    wrap.querySelector('[data-close]').onclick = () => closeOverlays();
  }
  const dateEl = $('mission-date'), goldEl = $('mission-gold'), guestEl = $('mission-guest-slot'), bodyEl = $('mission-body');
  if (dateEl) dateEl.textContent = todayLabel;
  if (goldEl) goldEl.textContent = `🪙 ${(user?.coins ?? 0).toLocaleString()}`;
  if (guestEl) guestEl.innerHTML = guestNote;
  if (bodyEl) bodyEl.innerHTML = body;
  for (const b of wrap.querySelectorAll('[data-mclaim]')) b.onclick = () => claimMission(b.dataset.mclaim);
  for (const b of wrap.querySelectorAll('[data-mlogin]')) b.onclick = () => { closeOverlays(); accountPanel('login'); };
  for (const b of wrap.querySelectorAll('[data-mtab]')) b.onclick = () => {
    if (missionTab === b.dataset.mtab) return;
    missionTab = b.dataset.mtab;
    freshMissionClaims.clear();
    renderMissions();
  };
}
$('missions').addEventListener('click', e => { if (e.target === $('missions')) closeOverlays(); });

/* ───────── 대회 랭킹 (12-12, 12-13 단식·복식 분리 + MMR) ───────── */
let rankingData = null, rankingSeason = null, rankingMode = 'singles', rankingLoading = false, rankingError = '', rankingPollTimer = null;
let rankingSocket = null, rankingRequest = null, rankingDirty = false, rankingSignature = '';
function stopRankingPoll() {
  clearInterval(rankingPollTimer);
  rankingPollTimer = null;
  const socket = rankingSocket;
  rankingSocket = null;
  socket?.close();
  rankingRequest?.abort();
  rankingRequest = null;
  rankingDirty = false;
}
function connectRankingFeed(url) {
  if (!url || rankingSocket || document.hidden) return;
  const socket = new WebSocket(url);
  rankingSocket = socket;
  const refresh = () => {
    if (rankingSocket === socket && !document.hidden) loadRanking();
  };
  socket.onopen = refresh; // Catch changes between the initial fetch and subscription.
  socket.onmessage = event => { if (event.data === 'changed') refresh(); };
  socket.onclose = () => { if (rankingSocket === socket) rankingSocket = null; };
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !$('ranking').hidden) loadRanking();
});
function openRanking() {
  closeOverlays();
  $('ranking').hidden = false;
  rankingSeason = null;
  rankingData = null;
  rankingSignature = '';
  if (user && !user.master) {
    const s = lastRankSeason ?? seasonOf(Date.now());
    try {
      for (const m of ['singles', 'doubles']) {
        if (lastRankPos[m] !== null) localStorage.setItem(rankSeenKey(user.name, s, m), lastRankPos[m]);
      }
    } catch {}
  }
  rankingChanged = false;
  syncBadges();
  loadRanking(true);
  rankingPollTimer = setInterval(() => {
    if (!$('ranking').hidden && !document.hidden) loadRanking(false);
  }, 15000);
}
async function loadRanking(showLoading = false) {
  if ($('ranking').hidden) return;
  if (rankingRequest && !showLoading) { rankingDirty = true; return; }
  rankingRequest?.abort();
  const request = new AbortController();
  rankingRequest = request;
  rankingDirty = false;
  const timeout = setTimeout(() => request.abort(), 10000);
  if (showLoading) { rankingLoading = true; rankingError = ''; renderRanking(); }
  try {
    const params = new URLSearchParams({limit: '50', mode: rankingMode});
    if (rankingSeason != null) params.set('season', String(rankingSeason));
    const res = await fetch('/api/ranking/leaderboard?' + params.toString(), {cache: 'no-store', signal: request.signal});
    if (!res.ok) throw Error('랭킹을 불러오지 못했습니다.');
    const {updates, updatedAt, ...data} = await res.json();
    if (rankingRequest !== request) return;
    connectRankingFeed(updates);
    const signature = JSON.stringify(data);
    const changed = signature !== rankingSignature || rankingError || rankingLoading;
    rankingSignature = signature;
    rankingData = data;
    rankingError = '';
    rankingLoading = false;
    if (data.season === seasonOf(Date.now())) applyRankingSeen(data, !$('ranking').hidden);
    if (changed) renderRanking();
  } catch (err) {
    if (rankingRequest !== request) return;
    rankingError = err.message || '랭킹을 불러오지 못했습니다.';
    rankingLoading = false;
    if (!rankingData) renderRanking();
  } finally {
    clearTimeout(timeout);
    if (rankingRequest === request) {
      rankingRequest = null;
      if (rankingDirty) loadRanking();
    }
  }
}
function formatPts(v) {
  const n = Math.round((Number(v) || 0) * 10) / 10;
  return (Number.isInteger(n) ? String(n) : n.toFixed(1)) + ' P';
}
function podiumSlotHtml(pos, entry) {
  const deco = entry ? lookClass('pdeco-', entry.card) : '';
  const nick = entry ? entry.nickname : '도전 대기';
  const tierLabel = entry ? tierName(entry.tier) : '—';
  const sub = entry ? `${tierLabel} · ${formatPts(entry.points)}` : '대회 출전 대기';
  const passHtml = entry
    ? `<div class="rk-pass ${deco}" aria-label="${esc(nick)} ${esc(tierLabel)} 선수증">
        <img class="rk-pass-art" src="/lobby/park/pass.webp" alt="" draggable="false">
        <div class="rk-pass-coat" aria-hidden="true"></div>
        <span class="rk-pass-name" style="--fit:${fitScale(nick, 4.4)}">${esc(nick)}</span>
        <span class="rk-pass-tier tier-fx" data-tier="${entry.tier}">${esc(tierLabel)}</span>
      </div>`
    : `<div class="rk-pass empty" aria-label="도전 대기">
        <img class="rk-pass-art" src="/lobby/park/pass.webp" alt="" draggable="false">
        <span class="rk-pass-name">도전 대기</span>
      </div>`;
  return `<div class="rk-slot p${pos}${entry ? '' : ' vacant'}" title="${esc(nick)} (${esc(sub)})">
    <div class="rk-hero">
      <div class="rk-medal-wrap">
        <div class="rk-ribbon" aria-hidden="true"></div>
        <div class="rk-medal-glow" aria-hidden="true"></div>
        ${passHtml}
      </div>
      <div class="rk-stand-shadow" aria-hidden="true"></div>
    </div>
    <div class="rk-pedestal p${pos}">
      <div class="rk-plate${pos === 1 ? ' gold' : ''}">
        <b style="--fit:${fitScale(nick, 5.2)}">${esc(nick)}</b>
        <small>${esc(sub)}</small>
      </div>
      <span class="rk-num">${pos}</span>
    </div>
  </div>`;
}
function renderRanking() {
  const shell = $('ranking-shell'); if (!shell) return;
  const d = rankingData;
  const curSeason = d?.season ?? rankingSeason ?? seasonOf(Date.now());
  const seasons = d?.seasons?.length ? d.seasons : [{id: curSeason, label: seasonName(curSeason), current: true}];
  const entries = d?.entries ?? [];
  const top3 = [entries[1] ?? null, entries[0] ?? null, entries[2] ?? null]; // 2위, 1위, 3위 순서
  const rest = entries.slice(3);
  const myAcc = d?.me?.account ?? null;

  const modeLabel = rankingMode === 'doubles' ? '복식' : '단식';
  let listHtml;
  if (rankingLoading && !d) {
    listHtml = `<div class="rk-empty">실시간 ${modeLabel} 대회 랭킹을 불러오는 중…</div>`;
  } else if (rankingError && !d) {
    listHtml = `<div class="rk-empty">${esc(rankingError)} <button type="button" class="rk-retry" data-rk-retry>다시 시도</button></div>`;
  } else if (!entries.length) {
    listHtml = `<div class="rk-empty">아직 ${esc(seasonName(curSeason))} ${modeLabel} 대회 랭킹 기록이 없습니다.<br>${modeLabel} 대회 출전에 참가해 첫 번째 1위에 올라 보세요!</div>`;
  } else if (!rest.length) {
    listHtml = `<div class="rk-empty small">현재 ${entries.length}명이 ${modeLabel} 랭킹에 등재되어 있습니다. 대회에 출전해 상위권에 도전해 보세요!</div>`;
  } else if (touchCourt) {
    listHtml = `<div class="rk-cards">${rest.map(r => `<div class="rk-row-card${r.account === myAcc ? ' is-me' : ''}">
      <span class="rk-pos">${r.pos}</span>
      <img class="rk-ava" src="/lobby/park/podium-face.webp" alt="">
      <b class="rk-nick">${esc(r.nickname)}</b>
      <span class="rk-tier-pill tier-fx" data-tier="${r.tier}">${esc(tierName(r.tier))}</span>
      <span class="rk-pts">${formatPts(r.points)}</span>
    </div>`).join('')}</div>`;
  } else {
    listHtml = `<div class="rk-table-head"><span>순위</span><span>선수</span><span>급수</span><span>포인트</span></div>
      <div class="rk-rows">${rest.map(r => `<div class="rk-row${r.account === myAcc ? ' is-me' : ''}">
        <span class="rk-pos">${r.pos}</span>
        <span class="rk-player"><img class="rk-ava" src="/lobby/park/podium-face.webp" alt=""><b>${esc(r.nickname)}</b><small>${r.wins}승 ${r.losses}패</small></span>
        <span class="rk-tier tier-fx" data-tier="${r.tier}">${esc(tierName(r.tier))}</span>
        <span class="rk-pts">${formatPts(r.points)}</span>
      </div>`).join('')}</div>`;
  }

  let mineHtml;
  const mine = d?.me;
  const myMode = rankingMode === 'doubles' ? user?.ranking?.doubles : user?.ranking?.singles;
  if (!user) {
    mineHtml = `<div class="rk-mine guest"><span class="rk-mine-tag">내 순위</span><span class="rk-mine-msg">로그인 후 대회에 출전하면 내 순위가 표시됩니다.</span><button type="button" class="rk-login-btn" data-rk-login>로그인</button></div>`;
  } else if (mine?.master || user.master) {
    mineHtml = `<div class="rk-mine"><span class="rk-mine-tag">내 순위</span><span class="rk-mine-pos">마스터</span><span class="rk-player"><img class="rk-ava" src="/lobby/park/podium-face.webp" alt=""><b>${esc(me.name)}</b></span><span class="rk-tier-pill tier-fx" data-tier="7">국가대표</span><span class="rk-pts">순위 외</span></div>`;
  } else if (mine?.ranked) {
    mineHtml = `<div class="rk-mine"><span class="rk-mine-tag">내 순위</span><span class="rk-mine-pos">${mine.pos}${touchCourt ? '위' : ''}</span><span class="rk-player"><img class="rk-ava" src="/lobby/park/podium-face.webp" alt=""><b>${esc(mine.nickname)}</b>${!touchCourt && mine.mmr ? `<small>MMR ${mine.mmr}</small>` : ''}</span><span class="rk-tier-pill tier-fx" data-tier="${mine.tier}">${esc(tierName(mine.tier))}</span><span class="rk-pts">${formatPts(mine.points)}</span></div>`;
  } else {
    const mt = myMode?.rank ?? 0, mp = myMode?.points ?? 0;
    mineHtml = `<div class="rk-mine"><span class="rk-mine-tag">내 순위</span><span class="rk-mine-pos">—</span><span class="rk-player"><img class="rk-ava" src="/lobby/park/podium-face.webp" alt=""><b>${esc(me.name)}</b></span><span class="rk-tier-pill tier-fx" data-tier="${mt}">${esc(tierName(mt))}</span><span class="rk-pts">${formatPts(mp)}</span></div>`;
  }

  const bgArt = touchCourt ? '/lobby/park/arena-portrait-in.jpg' : '/lobby/park/arena-in.jpg';
  const listScroll = shell.querySelector('.rk-rows, .rk-cards')?.scrollTop || 0;
  const focused = shell.contains(document.activeElement) ? document.activeElement : null;
  const focusedMode = focused?.dataset?.rkMode || null;
  shell.style.setProperty('--rk-bg', `url('${bgArt}')`);
  shell.innerHTML = `<div class="rk-top">
      <button type="button" class="rk-back" data-close aria-label="뒤로"><svg class="ico" aria-hidden="true"><use href="#i-back"/></svg></button>
      <img class="rk-logo" src="/lobby/park/shuttlepark-logo.png?v=2" alt="Shuttle Park" draggable="false">
      <span class="rk-sep" aria-hidden="true"></span>
      <div class="rk-filters">
        <label class="rk-season-wrap"><select id="ranking-season" aria-label="시즌 선택">${seasons.map(s => `<option value="${s.id}" ${s.id === curSeason ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select></label>
        <div class="rk-mode-tabs" role="tablist" aria-label="종목 선택">
          <button type="button" role="tab" aria-selected="${rankingMode === 'singles'}" data-rk-mode="singles">단식</button>
          <button type="button" role="tab" aria-selected="${rankingMode === 'doubles'}" data-rk-mode="doubles">복식</button>
        </div>
      </div>
      <span class="rk-live-pill" title="실시간 대회 순위 반영"><i class="live-dot"></i>LIVE${d ? ` · ${d.total.toLocaleString()}명` : ''}</span>
    </div>
    <div class="rk-stage">
      <h2 id="ranking-title" class="rk-title"><span class="rk-laurel l" aria-hidden="true"></span>${modeLabel} 대회 랭킹<span class="rk-laurel r" aria-hidden="true"></span></h2>
      <div class="rk-podium">${podiumSlotHtml(2, top3[0])}${podiumSlotHtml(1, top3[1])}${podiumSlotHtml(3, top3[2])}</div>
      <div class="rk-panel">${listHtml}${mineHtml}</div>
    </div>`;
  const list = shell.querySelector('.rk-rows, .rk-cards');
  if (list) list.scrollTop = listScroll;
  if (focused?.id === 'ranking-season') shell.querySelector('#ranking-season').focus({preventScroll:true});
  if (focusedMode) shell.querySelector(`[data-rk-mode="${focusedMode}"]`)?.focus({preventScroll:true});
  if (focused?.hasAttribute('data-close')) shell.querySelector('[data-close]').focus({preventScroll:true});
  shell.querySelector('[data-close]').onclick = () => closeOverlays();
  shell.querySelector('#ranking-season').onchange = e => {
    const selected = Number(e.target.value);
    rankingSeason = selected === rankingData?.currentSeason ? null : selected;
    rankingData = null;
    rankingSignature = '';
    loadRanking(true);
  };
  for (const b of shell.querySelectorAll('[data-rk-mode]')) {
    b.onclick = () => {
      if (rankingMode === b.dataset.rkMode) return;
      rankingMode = b.dataset.rkMode;
      rankingData = null;
      rankingSignature = '';
      loadRanking(true);
    };
  }
  shell.querySelector('[data-rk-retry]')?.addEventListener('click', () => loadRanking(true));
  shell.querySelector('[data-rk-login]')?.addEventListener('click', () => { closeOverlays(); accountPanel('login'); });
}
$('ranking').addEventListener('click', e => { if (e.target === $('ranking')) closeOverlays(); });
function openProfile() {
  closeOverlays();
  $('flip').lastChild.textContent='기록 보기';
  const p = $('profile'), card = $('id-card');
  // P1 (12-13): finish all DOM writes before showing the overlay and freeze heavy holo/glare blend layers during swing-in.
  setLook(card, 'pdeco-', me.equip.card);
  const r = RACKETS.find(x => x.id === me.equip.racket), s = SHOES.find(x => x.id === me.equip.shoes), u = UNIFORMS.find(x => x.id === me.equip.uniform);
  const splitSub = me.ranked && user?.ranking?.singles && user?.ranking?.doubles
    ? `단식 ${tierName(user.ranking.singles.rank)} · 복식 ${tierName(user.ranking.doubles.rank)}`
    : 'Shuttle Park · 선수 카드';
  $('card-back').innerHTML = `<span class="b-ava"></span><h3>${esc(me.name)}<small class="tier-fx" data-tier="${me.tier}">${myTierName()}</small></h3><span class="b-sub">${esc(splitSub)}</span>
    <div class="b-stats"><div><b>${me.wins}</b><small>승</small></div><div><b>${me.losses}</b><small>패</small></div><div><b>${Math.round(me.wins / Math.max(1,me.wins + me.losses) * 100)}%</b><small>승률</small></div><div><b>${me.best}</b><small>최고 연승</small></div></div>
    <div class="b-gauge"><div class="tier-gauge" style="--p:${me.points}%;--g:0%"><i></i></div><div class="tier-foot"><span>${me.ranked?`랭킹 포인트 <b>${me.points}</b>/100P`:'랭킹 없음 · 로그인하면 기록'}</span><span>${!me.ranked?'':me.tier===7?'최고 등급':tierName(me.tier+1)+'까지 '+Math.round((100-me.points)*10)/10+'P'}</span></div></div>
    <div class="b-recent">최근 ${me.recent.map(x => `<span class="${x}">${x === 'w' ? '승' : '패'}</span>`).join('')}<span class="b-gear" style="background:none;width:auto;color:#c7d2e6;font-weight:600">${r.name} · ${u.name} · ${s.name}</span></div>`;
  bind();
  card.style.setProperty('--flip', '0deg');
  card.classList.remove('flipping');
  card.classList.add('is-entering');
  card.style.animation = 'none';
  p.hidden = false;
  syncLobbyPause();
  requestAnimationFrame(() => {
    if (p.hidden) return;
    card.style.animation = '';
  });
  card.onanimationend = event => {
    if (event.target === card && (event.animationName === 'swing-in' || event.animationName === 'fade')) {
      card.style.animation = 'none';
      card.classList.remove('is-entering');
    }
  };
  const flip = () => {
    // The entrance keyframes also write transform. Release them before a quick first flip.
    if (card.style.animation !== 'none') { card.style.animation = 'none'; card.classList.remove('is-entering'); void card.offsetWidth; }
    card.classList.add('flipping');
    const back = card.style.getPropertyValue('--flip') !== '180deg';
    card.style.setProperty('--flip', back ? '180deg' : '0deg');
    $('flip').lastChild.textContent = back ? '카드 앞면' : '기록 보기';
  };
  card.ontransitionend = event => {
    if (event.target === card && event.propertyName === 'transform') card.classList.remove('flipping');
  };
  $('flip').onclick = flip; card.onclick = flip;
}
{
  // P1 (12-13): rAF-batch tilt updates & cache card bounding rect to avoid per-pointermove layout thrashing.
  let cardRect = null, tiltRaf = 0, tiltX = 0, tiltY = 0;
  const stage = $('card-stage');
  stage.addEventListener('pointerenter', () => { cardRect = $('id-card').getBoundingClientRect(); });
  addEventListener('resize', () => { cardRect = null; });
  stage.addEventListener('pointermove', e => {
    if (isLitePerf()) return;
    const card = $('id-card');
    if (card.classList.contains('is-entering')) return;
    if (!cardRect || !cardRect.width) cardRect = card.getBoundingClientRect();
    tiltX = (e.clientX - cardRect.left) / cardRect.width;
    tiltY = (e.clientY - cardRect.top) / cardRect.height;
    if (tiltRaf) return;
    tiltRaf = requestAnimationFrame(() => {
      tiltRaf = 0;
      card.style.setProperty('--rx', ((.5 - tiltY) * 14).toFixed(2) + 'deg');
      card.style.setProperty('--ry', ((tiltX - .5) * 18).toFixed(2) + 'deg');
      card.style.setProperty('--hx', (tiltX * 100).toFixed(1) + '%');
      card.style.setProperty('--hy', (tiltY * 100).toFixed(1) + '%');
      card.style.setProperty('--gx', (tiltX * 100).toFixed(1) + '%');
      card.style.setProperty('--gy', (tiltY * 100).toFixed(1) + '%');
    });
  });
  stage.addEventListener('pointerleave', () => {
    cardRect = null;
    if (tiltRaf) { cancelAnimationFrame(tiltRaf); tiltRaf = 0; }
    const c = $('id-card'); c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg');
  });
}
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => closeOverlays();
for (const o of document.querySelectorAll('.overlay')) o.addEventListener('click', e => { if (e.target === o && o.id !== 'vs' && o.id !== 'result') closeOverlays(); });
function cardFace(name, tier, extra = '') {
  return `<div class="lanyard"></div><div class="face front"><img src="/lobby/park/pass.webp" alt="" decoding="async"><div class="holo"></div><b class="card-name" style="--fit:${fitScale(name, FIT_ROOM['card-name'])}">${esc(name)}</b><span class="card-tier" style="--fit:${fitScale(tier, FIT_ROOM['card-tier'])}">${esc(tier)}</span>${extra}</div>`;
}
// Match loading (12-06): who plays whom from the room, and the steps the gauge follows.
function matchLoading(cfg, ticket) {
  const room = roomState, mine = (room?.seat ?? 0) >> 1, doubles = cfg.fmt === 'doubles';
  const seats = doubles ? [0, 1, 2, 3] : [0, 2], people = room?.players ?? [];
  const known = people.map(p => Number(p.rank) || 0), avg = known.length ? Math.round(known.reduce((a, b) => a + b, 0) / known.length) : me.tier;
  const who = seat => {
    if (seat === room?.seat) return {name: me.name, tier: myTierName()};
    const p = people.find(q => q.seat === seat);
    return p ? {name: p.name, tier: p.guest ? '손님' : tierName(p.rank ?? 0)} : {name: 'AI 선수', tier: tierName(avg)};   // empty seat: AI at the average tier
  };
  const team = t => seats.filter(s => (s >> 1) === t).sort((a, b) => (b === room?.seat) - (a === room?.seat)).map(who);
  let settledFrom = null;
  const allIn = () => !!roomState && arenaReady();
  const steps = [
    {label: '서버 연결 확인', done: () => !!roomState},
    {label: '경기장 불러오는 중', done: () => courtReady},
    {label: '선수 입장 확인', done: () => !!roomState && allIn()},
    {label: '연결 안정화', done: () => { if (!(roomState && courtReady && allIn())) { settledFrom = null; return false; } settledFrom ??= performance.now(); return performance.now() - settledFrom > 900; }},
  ];
  return showMatchLoading($('vs'), {them: team(1 - mine), us: team(mine), cardFace, steps, cancelled: () => ticket !== visit || !roomState,
    kind: `${doubles ? '복식' : '단식'} · 15점 · ${cfg.multi === 'friend' ? '친구 대전' : '대회 출전'}`});
}

/* ───────── 설정 (키보드 기본 · 키 설정 · 로비/경기 공용 저장소) ───────── */
let rebinding = null, keyNote = '';
function openSettings() {
  closeOverlays(); $('settings').hidden = false; renderSettings();
}
// 12-08 (user): the touch controls in settings are shown as small looping pictures - which control (left) and what
// it does (right). Buttons sit where game/screen/touch-layout.js puts them: attack bottom right, lift above it, place
// to its left, jump between. Pure SVG + CSS (park.css .touch-help), still when the phone asks for less motion.
// 12-15 (user: "설명이 너무 조잡하고 많아"): one short line each.
const TOUCH_HELP = [['move', '이동', '원을 밀기'], ['dash', '대쉬', '같은 방향 2번'],
  ['attack', '공격', '스매시 · 드라이브'], ['lift', '올리기', '클리어 · 롱 서브'],
  ['place', '놓기', '드롭 · 숏 서브'], ['jump', '점프', '높은 콕']];
function touchArt(k) {
  const pad = k === 'move' || k === 'dash'
    ? `<circle class="base" cx="30" cy="30" r="20"/><circle class="knob" cx="30" cy="30" r="8.5"/>${k === 'dash' ? '<path class="arrow" d="M52 30h10m-4-4 4 4-4 4"/>' : ''}`
    : [['attack', 44, 43, 12], ['place', 19, 44, 10], ['lift', 44, 15, 10], ['jump', 21, 20, 8]]
      .map(([b, x, y, r]) => `<circle class="btn${b === k ? ' on' : ''}" cx="${x}" cy="${y}" r="${r}"/>${b === k ? `<circle class="ring" cx="${x}" cy="${y}" r="${r}"/>` : ''}`).join('');
  const floor = '<path class="floor" d="M4 52h72M40 52V37"/>';
  const scene = {
    move: '<path class="floor" d="M4 52h72"/><g class="runner"><circle cx="40" cy="36" r="5"/><path d="M40 41v7"/></g>',
    dash: '<path class="floor" d="M4 52h72"/><g class="dasher"><path class="speed" d="M14 34h10M10 40h12M14 46h10"/><circle cx="36" cy="36" r="5"/><path d="M36 41v7"/></g>',
    attack: floor + '<path class="trail" pathLength="1" d="M10 8L66 46"/><circle class="bird" r="3" style="offset-path:path(\'M10 8L66 46\')"/>',
    lift: floor + '<path class="trail" pathLength="1" d="M10 44Q40 -16 70 44"/><circle class="bird" r="3" style="offset-path:path(\'M10 44Q40 -16 70 44\')"/>',
    place: floor + '<path class="trail" pathLength="1" d="M10 16Q38 22 48 50"/><circle class="bird" r="3" style="offset-path:path(\'M10 16Q38 22 48 50\')"/>',
    jump: '<path class="floor" d="M4 52h72"/><g class="jumper"><circle cx="40" cy="38" r="5"/><path d="M40 43v8M40 32l8-10"/><circle class="birdy" cx="51" cy="18" r="3"/></g>',
  }[k];
  return `<span class="tc-art" aria-hidden="true"><svg class="tc-pad" viewBox="0 0 60 60">${pad}</svg><svg class="tc-scene" viewBox="0 0 80 60">${scene}</svg></span>`;
}
function renderSettings() {
  const st = readSettings(), k = keymap(), acts = KEY_ACTIONS;
  const fmtVal = (v, fmt) => fmt === 'x' ? Number(v).toFixed(2) + '×' : fmt === 's' ? Number(v).toFixed(1) + '초' : Math.round(v * 100) + '%';
  const range = (name, label, min, max, def, fmt, step = .05) => { const v = st[name] ?? def; return `<label class="range"><span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${v}" data-range="${name}" data-fmt="${fmt}"><output>${fmtVal(v, fmt)}</output></label>`; };
  // 12-08 (user): phones and the app have no keyboard - instead of the key list they get the touch controls explained
  // and the button layout editor; the storage line is said in plain words.
  const touchSec = `<section class="set-sec touch-sec"><h3>터치 조작</h3>
      <ul class="touch-help">${TOUCH_HELP.map(([k, name, text]) => `<li class="tc-${k}">${touchArt(k)}<b>${name}</b><span>${text}</span></li>`).join('')}</ul>
      <p class="touch-tip">원이 줄어 셔틀과 겹칠 때 치면 <b>Perfect</b> · 게이지가 차면 <b>파워 스매시</b></p>
      <button type="button" class="touch-edit" data-touch-edit>버튼 위치 바꾸기</button></section>`;
  // 12-15 (user): the three guide cards became one line - the key list above already names every shot.
  const pcGuideSec = `<p class="touch-tip pc-tip">샷은 셔틀 높이·위치로 자동 결정 · 원이 셔틀과 겹칠 때 치면 <b>Perfect</b> · 게이지가 차면 <b>파워 스매시</b></p>`;
  const dashMode = st.dashMode === 'tap' ? 'tap' : 'key';
  const dashRow = `<div class="dash-mode"><span>대쉬</span><div class="seg" role="group" aria-label="대쉬 방식">${[['key', `${esc(keyLabel(k.dash))} 키`], ['tap', '방향키 2번']].map(([v, t]) => `<button type="button" data-dash-mode="${v}" aria-pressed="${dashMode === v}">${t}</button>`).join('')}</div></div>`;
  const serveRow = range('serveWait', '상대 서브 대기', 1, 6, 3.5, 's', .5);
  const perfRow = `<label class="perf-toggle"><span>성능 모드<small>효과를 줄여 느린 기기에서 부드럽게</small></span><input type="checkbox" data-perf-mode ${st.perfMode ? 'checked' : ''}></label>`;
  // 12-15: online matches always run at the server's own speed, so the speed slider says it is for solo play.
  const gameSec = `<section class="set-sec"><h3>게임</h3>${range('volume', '타구 음량', 0, 1, .8, '%')}${range('pace', '게임 속도 (혼자 하기)', .6, 1, .72, '%')}${serveRow}${perfRow}</section>`;
  $('set-body').innerHTML = touchCourt ? `${touchSec}
    ${gameSec}
    <div class="set-foot"><span>로그인하면 계정에도 저장돼요</span></div>` : `
    <section class="set-sec"><h3>키 설정<small>칸을 누르고 새 키 입력</small></h3>
      <div class="keymap">${acts.map(([a, n, sub]) => `<div class="kb${['attack', 'lift', 'place'].includes(a) ? ' shot' : ''}${a === 'dash' && dashMode === 'tap' ? ' off' : ''}"><span>${n}${sub ? `<small>${sub}</small>` : ''}</span><button data-bind-key="${a}" class="${rebinding === a ? 'listening' : ''}">${rebinding === a ? '키 입력…' : esc(keyLabel(k[a]))}</button></div>`).join('')}</div>
      ${dashRow}
      ${keyNote ? `<p class="key-note warn">${keyNote}</p>` : ''}${pcGuideSec}</section>
    ${gameSec}
    <div class="set-foot"><span>로그인하면 계정에도 저장돼요</span><button data-reset>기본 키로</button></div>`;
  const links=document.createElement('nav');links.id='account-links';links.setAttribute('aria-label','계정 및 게임 정보');
  const sc = getSocialCounts?.() || { incoming: 0, alerts: 0 };
  const linkList = [...(touchCourt && user ? [['profile','계정 관리']] : []), ['achievements','도전과제'],
    ['friends', sc.incoming > 0 ? `친구 (${sc.incoming})` : '친구'],
    ['alerts', sc.alerts > 0 ? `알림 (${sc.alerts})` : '알림'],
    ['contact','문의하기'],['privacy','개인정보 처리방침'],['terms','이용약관']];
  for(const [key,label] of linkList){
    const b=document.createElement('button');b.dataset.linkKey=key;b.textContent=label;
    if((key==='alerts'&&sc.alerts>0)||(key==='friends'&&sc.incoming>0))b.classList.add('has-alert');
    b.onclick=()=>accountPanel(key);links.append(b);
  }
  if(scene==='match'){
    const more=document.createElement('button');more.textContent='경기장 · 카메라 설정';
    more.onclick=()=>{ $('settings').hidden=true;courtFrame.contentWindow.postMessage({type:'park-settings-advanced'},location.origin);courtFrame.focus();};
    links.prepend(more);
    if (matchOpponents.length) {
      const modSec = document.createElement('section');
      modSec.className = 'set-sec stencil-mod-sec';
      modSec.innerHTML = `<h3>상대 스텐실 관리<small>부적절한 그림은 즉시 숨기거나 신고할 수 있습니다</small></h3>` + renderStencilModRows();
      $('set-body').append(modSec);
      bindStencilModButtons(modSec);
    }
  }
  $('set-body').querySelector('[data-touch-edit]')?.addEventListener('click',editTouchLayout);
  $('set-body').append(links);
  for (const b of $('set-body').querySelectorAll('[data-bind-key]')) b.onclick = () => { rebinding = rebinding === b.dataset.bindKey ? null : b.dataset.bindKey; keyNote = ''; renderSettings(); };
  for (const r of $('set-body').querySelectorAll('[data-range]')) r.oninput = () => {
    writeSettings({[r.dataset.range]: Number(r.value)}); r.nextElementSibling.textContent = fmtVal(Number(r.value), r.dataset.fmt);
  };
  const perfToggle = $('set-body').querySelector('[data-perf-mode]');
  if (perfToggle) perfToggle.onchange = () => {
    writeSettings({perfMode: perfToggle.checked});
    toast(perfToggle.checked ? '성능 모드를 켰습니다 (애니메이션 간소화)' : '성능 모드를 껐습니다', 2000);
  };
  for (const b of $('set-body').querySelectorAll('[data-dash-mode]')) b.onclick = () => { writeSettings({dashMode: b.dataset.dashMode}); renderSettings(); };
  const reset = $('set-body').querySelector('[data-reset]');
  if (reset) reset.onclick = () => { writeSettings({keys: {}}); rebinding = null; keyNote = '기본 키로 되돌렸습니다.'; renderSettings(); };
}
function editTouchLayout(){
  const st0=readSettings();
  const saved=structuredClone(st0.touchLayout||{});
  let scale=Number.isFinite(saved.scale)?Math.min(1.2,Math.max(.8,saved.scale)):1;
  let opacity=Number.isFinite(st0.touchOpacity)?Math.min(1,Math.max(.4,st0.touchOpacity)):.92;
  let haptic=st0.touchHaptic!==false;
  const dialog=document.createElement('dialog');dialog.className='touch-editor';
  dialog.innerHTML=`<div class="touch-actions">
    <b>터치 버튼 편집</b>
    <small>버튼을 끌어 위치를 바꾸고 크기·투명도·진동을 조절하세요</small>
    <div class="touch-sliders">
      <label><span>크기</span><input type="range" min="0.8" max="1.2" step="0.05" value="${scale}" data-tscale><output>${Math.round(scale*100)}%</output></label>
      <label><span>투명도</span><input type="range" min="0.4" max="1" step="0.05" value="${opacity}" data-topacity><output>${Math.round(opacity*100)}%</output></label>
      <label class="th-check"><input type="checkbox" ${haptic?'checked':''} data-thaptic><span>타구 진동</span></label>
    </div>
    <div><button data-reset>기본 배치</button><button data-cancel>취소</button><button data-save>저장</button></div>
  </div>`;
  document.body.append(dialog);dialog.showModal();
  const buttons={};
  let geometry;
  function paint(){
    const w=dialog.clientWidth,h=dialog.clientHeight;
    saved.scale=scale;
    geometry=touchPositions(w,h,saved);
    for(const [id,p] of Object.entries(geometry)){
      Object.assign(buttons[id].style,{left:p.x+'px',top:p.y+'px',width:p.size+'px',height:p.size+'px',opacity:String(opacity)});
    }
  }
  for(const [id,label] of Object.entries(touchLabels)){
    const b=document.createElement('button');b.className='move-control';b.textContent=label;
    buttons[id]=b;dialog.append(b);let grab=null;
    b.onpointerdown=e=>{if(grab)return;b.setPointerCapture(e.pointerId);grab={dx:e.clientX-geometry[id].x,dy:e.clientY-geometry[id].y,id:e.pointerId};};
    b.onpointermove=e=>{
      if(grab?.id!==e.pointerId)return;
      const w=dialog.clientWidth,h=dialog.clientHeight;
      (saved[orientationKey(w,h)]??={})[id]={x:(e.clientX-grab.dx)/w,y:(e.clientY-grab.dy)/h};paint();
    };
    b.onlostpointercapture=()=>{grab=null;};
  }
  const sIn=dialog.querySelector('[data-tscale]'),oIn=dialog.querySelector('[data-topacity]'),hIn=dialog.querySelector('[data-thaptic]');
  sIn.oninput=()=>{scale=Number(sIn.value);sIn.nextElementSibling.textContent=Math.round(scale*100)+'%';paint();};
  oIn.oninput=()=>{opacity=Number(oIn.value);oIn.nextElementSibling.textContent=Math.round(opacity*100)+'%';paint();};
  hIn.onchange=()=>{haptic=hIn.checked;if(haptic){try{navigator.vibrate?.(16);}catch{}}};
  const observer=new ResizeObserver(paint);observer.observe(dialog);paint();
  dialog.querySelector('[data-reset]').onclick=()=>{delete saved[orientationKey(dialog.clientWidth,dialog.clientHeight)];scale=1;opacity=.92;haptic=true;sIn.value='1';sIn.nextElementSibling.textContent='100%';oIn.value='0.92';oIn.nextElementSibling.textContent='92%';hIn.checked=true;paint();};
  dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();
  dialog.querySelector('[data-save]').onclick=()=>{
    const points=Object.values(geometry);
    if(points.some((a,i)=>points.slice(i+1).some(b=>Math.hypot(a.x-b.x,a.y-b.y)<(a.size+b.size)*.48))){
      dialog.querySelector('small').textContent='겹친 버튼을 조금 떨어뜨려 주세요';return;
    }
    saved.scale=scale;
    writeSettings({touchLayout:saved,touchOpacity:opacity,touchHaptic:haptic});dialog.close();
  };
  dialog.onclose=()=>{observer.disconnect();dialog.remove();};
}
addEventListener('keydown', e => {
  if (!rebinding || $('settings').hidden) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (e.code === 'Escape') { rebinding = null; renderSettings(); return; }
  const store = 'keys', k = keymap(), next = {...(readSettings()[store] || {})};
  const clash = Object.entries(k).find(([a, c]) => c === e.code && a !== rebinding)?.[0];
  if (clash) { next[clash] = k[rebinding]; keyNote = `'${(KEY_ACTIONS.find(x => x[0] === clash))[1]}' 키와 서로 바꿨어요.`; } else keyNote = '';
  next[rebinding] = e.code; writeSettings({[store]: next}); rebinding = null; renderSettings();
}, true);

/* ───────── 키보드 전역 ───────── */
addEventListener('keydown', e => {
  if ($('account-panel').open) return;
  if ($('account-panel').open || e.target.matches?.('input') && e.key !== 'Escape') return;
  if (e.key === 'Escape') { e.preventDefault(); return backOne(); }
  if (!$('settings').hidden || !$('profile').hidden || !$('missions').hidden || !$('ranking').hidden) return;
  if (scene === 'lobby') {
    if (['1', '2', '3'].includes(e.key)) enter(['arena', 'lesson', 'shop'][e.key - 1]);
    if (e.key.toLowerCase() === 'p') openProfile();
    if (e.key.toLowerCase() === 'm') openMissions();
    if (e.key.toLowerCase() === 'r') openRanking();
    if (e.key.toLowerCase() === 'f') accountPanel('friends');
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const signs = [...document.querySelectorAll('.sign')], i = signs.indexOf(document.activeElement);
      signs[(i + (e.key === 'ArrowRight' ? 1 : signs.length - 1) + (i < 0 ? 1 : 0)) % signs.length].focus(); e.preventDefault();
    }
    return;
  }
  if (scene === 'dest' && dest === 'arena' && $('board')) {
    const map = {1: ['fmt', 'singles'], 2: ['fmt', 'doubles'], 3: ['mode', 'single'], 4: ['mode', 'multi'], 5: ['multi', 'friend'], 6: ['multi', 'tour']}[e.key];
    if (map) pickArena(...map);
    if (e.key === 'Enter') { e.preventDefault(); submitArena(); }
  }
  if (scene === 'dest' && dest === 'lesson' && $('board') && !$('board').inert) {
    const map = {1: ['kind', 'ai'], 2: ['kind', 'feed']}[e.key];
    if (map) pickLesson(...map);
    if (lesson.kind === 'ai' && ['3', '4'].includes(e.key)) pickLesson('fmt', e.key === '3' ? 'singles' : 'doubles');
    if (lesson.kind === 'ai' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { pickLesson('tier', clamp(lesson.tier + (e.key === 'ArrowRight' ? 1 : -1), 0, tiers.length - 1)); e.preventDefault(); }
    if (e.key === 'Enter') { e.preventDefault(); submitLesson(); }
  }
  if (scene === 'dest' && dest === 'shop' && !$('shop-ui').hidden && ['1', '2', '3', '4'].includes(e.key) && !e.target.closest?.('input')) { shopTab = SHOP_TABS[e.key - 1][0]; shopSub = ''; renderShop(); }
});


/* The real match owns its clock, player input, physics, scoring and rank writes.
   The park owns entry, overlays and the visual presentation of match events. */
let matchFormat = '';
let courtFrame = null, cfg = null, courtReady = false, launch = false, lastSequence = null;
let pendingInvite = incoming.get('room') || incoming.get('online');
let initialEntry=true;
let parkChallenge=null,parkLive=null;   // 12-06 live park (see the end of this file)
if(!/^[A-Z0-9]{5}$/.test(pendingInvite || ''))pendingInvite=null;
function stopMatch(){
  // Closing the court on purpose gives an online seat up at once (match.js mintonLeave); a reload keeps it.
  try{courtFrame?.contentWindow?.mintonLeave?.();}catch{}
  courtFrame?.remove();courtFrame=null;courtReady=false;launch=false;lastSequence=null;
  $('countdown').replaceChildren();document.body.classList.remove('match-paused');
}
function sendStart(){
  if(courtReady && launch){setScene('match');launch=false;courtFrame.contentWindow.postMessage({type:'park-start'},location.origin);renderStartNow();}
}
// QA-03 (12-11): a doubles friend room starts when all four are in and ready. The host (server/src/room.js host) waiting
// on the court with two or three in may start now - the court page sends {t:'start_now'} and the AI takes the empty
// seats. Same button on PC and phones; park.css sizes it per platform.
function renderStartNow(){
  const box=$('countdown'),m=roomState;
  box.querySelector('.start-now')?.remove();
  const cap=m?.capacity??4;
  if(scene!=='match'||cfg?.mode!=='multi'||cfg.multi!=='friend'||cfg.resume||!m?.doubles||m.started||m.host!==m.seat||!m.players||m.players.length<2||m.players.length>=cap||box.querySelector('span'))return;
  const b=document.createElement('button');b.type='button';b.className='start-now';b.disabled=!!m.startNow;
  b.textContent=m.startNow?'시작 요청함 · 모두 준비하면 시작':'지금 시작 · 빈 자리 '+(cap-m.players.length)+'곳은 AI';
  b.onclick=()=>{courtFrame?.contentWindow?.postMessage({type:'park-start-now'},location.origin);courtFrame?.focus();};
  box.append(b);
}
function mountCourt(config, onlineMode){
  stopMatch();cfg=config;
  const page=touchCourt?'/m/':'/play/';
  const url=new URL(page,location.origin);
  const options={entry:'park',shell:'1',play:config.fmt,rank:config.tier??me.single.rank,target:15};
  if(config.mode==='multi')Object.assign(options,{online:onlineMode,format:config.fmt});
  if(config.mode==='practice')Object.assign(options,{mode:'practice',mate:config.tier});
  if(config.mode==='lesson')Object.assign(options,{mode:'tutorial',shot:config.shots[0],shots:config.shots.join(',')});
  for(const [key,value] of Object.entries(options))url.searchParams.set(key,value);
  for(const k of ['gputime','quality'])if(incoming.has(k))url.searchParams.set(k,incoming.get(k));   // diagnostics passed to the court
  courtFrame=document.createElement('iframe');courtFrame.title='배드민턴 경기';courtFrame.allow='autoplay; fullscreen';courtFrame.src=url.href;
  $('court-host').replaceChildren(courtFrame);
}
function startMatch(config){
  if(config.mode!=='multi' && (!courtFrame||cfg!==config||scene==='match'))mountCourt(config);
  cfg=config;
  const frame=courtFrame;
  closeOverlays();$('result').hidden=true;
  matchFormat=(cfg.fmt==='singles'?'단식':'복식')+' · '+({lesson:'헌볼 레슨',practice:'AI 연습',multi:cfg.multi==='friend'?'친구 대전':'대회 출전',single:'싱글 플레이'})[cfg.mode]+' · 15점';
  for(const badge of badges){badge.classList.remove('on');badge.hidden=true;}
  $('countdown').textContent=config.resume?'경기로 돌아가는 중…':config.mode==='multi'?'상대 준비를 기다리는 중…':'';
  launch=true;sendStart();frame.focus();
}
function renderRoom(m){
  if(!form.multi || !m.players)return;
  roomState=m;form.code=m.code;form.fmt=m.doubles?'doubles':'singles';
  setChecked($('board-wrap'),'fmt',form.fmt);
  if($('room-code'))$('room-code').textContent=form.code;
  const box=$('teams');if(!box)return;
  const slots=m.doubles?[0,1,2,3]:[0,2];
  const seat=i=>{const p=m.players.find(p=>p.seat===(i^m.seat));return '<div class="seat '+(p?'':'wait')+'"><span class="dot"></span>'+esc(p?.name||'기다리는 중…')+'</div>';};
  box.className='teams'+(m.doubles?' dbl':'');
  box.innerHTML=['우리 팀','상대 팀'].map((label,i)=>'<div class="team"><small>'+label+'</small>'+slots.filter(v=>(v>>1)===i).map(seat).join('')+'</div>').join('<b class="team-vs">VS</b>');
  if(!$('room-status'))return;
  $('room-status').textContent=arenaReady()?'상대 입장 완료':'상대를 기다리는 중…';
  updateArena();
}
// Create each badge once: the original banner artwork (portrait, name, tier, pointer tail), as long as its text.
const badges=[$('nametag')];
for(let id=1;id<4;id++){
  const badge=badges[0].cloneNode(true);
  badge.id='court-badge-'+id;
  badge.querySelectorAll('[data-bind]').forEach(el=>el.removeAttribute('data-bind'));
  $('view').append(badge);badges.push(badge);
}
// 12-06 (user), 12-13: banners show as players walk in and hide immediately once the serve starts (max 4 s fallback).
const BADGE_SHOW=4000,BADGE_FADE=600,BADGE_SERVE_FADE=160;let badgesShownAt=0,badgesServedAt=0;
function prepareBadges(){
  badgesShownAt=performance.now();badgesServedAt=0;
  const lessonCoach=cfg.mode==='lesson',practice=cfg.mode==='practice';
  for(const [id,badge] of badges.entries()){
    const roster=cfg.mode==='multi'?roomState:null;
    const entrant=roster?.players.find(p=>p.seat===(roster.seat^id));
    // An empty seat online is the AI at the room's average tier (server/src/room.js averageRank), so its banner says so.
    const ranks=roster?.players.map(p=>Number(p.rank)||0)??[],avgRank=ranks.length?Math.round(ranks.reduce((x,y)=>x+y,0)/ranks.length):3;
    const rank=roster?(entrant?(Number(entrant.rank)||0):avgRank):(cfg.tier??me.single.rank);
    const coach=lessonCoach&&id===2;
    // 12-06 (user): in the academy the far side is the coach - 헌볼 레슨 shows just '코치님', AI 연습 '코치님 / 조'.
    const name=id===0?me.name:coach||(practice&&id>1)?'코치님':entrant?.name||(id===1?'파트너':'');
    badge.querySelector('b').textContent=name;badge.querySelector('b').hidden=!name;badge.querySelector('.nt-sep').hidden=!name;
    const tierEl=badge.querySelector('span'),tier=id===0?me.tier:rank;
    // 12-11: my banner and other people's show the public ranking tier (guests: 손님); AI players their AI tier.
    tierEl.textContent=id===0?myTierName():entrant?.guest?'손님':tierName(tier);tierEl.className='tier-fx';tierEl.dataset.tier=tier;
    badge.classList.toggle('touch',touchCourt);badge.classList.toggle('coach',coach);badge.classList.remove('flip');
    setLook(badge,'bdeco-',id===0?me.equip.banner:null);   // my banner look from the shop (12-06)
    // In a hand-fed lesson only the player and the coach are on court.
    badge.dataset.skip=lessonCoach&&(id===1||id===3)?'1':'';
    badge.classList.add('on');badge.hidden=false;badge.style.opacity='0';delete badge.dataset.side;
    badge.dataset.w=String(badge.offsetWidth);badge.dataset.h=String(badge.offsetHeight);
    badge.hidden=true;
  }
}
// Placement (user sketch 12-06, red boxes; every game): level with the player's head, just outside the body and
// racket, on the outer side (left player - left, right player - right; if that side has no room, the other side).
// With no team-mate on court (singles, lessons) the banner sits on the left, the artwork's own orientation (12-06).
// The pointer tail is the end nearest the player, so it always points at them; it never stretches.
const TAIL_Y=34.6/61;   // where the tail tip sits on the artwork's height
window.addEventListener('park-player-anchors',e=>{
  if(scene!=='match'||e.detail.frame!==courtFrame)return;
  const {players,width,height,served}=e.detail,now=performance.now(),age=now-badgesShownAt;
  if(served&&!badgesServedAt)badgesServedAt=now;
  let alpha=Math.max(0,Math.min(1,(BADGE_SHOW+BADGE_FADE-age)/BADGE_FADE));
  if(badgesServedAt)alpha=Math.min(alpha,Math.max(0,1-(now-badgesServedAt)/BADGE_SERVE_FADE));
  for(const badge of badges)if(!players.some(p=>badges[p.id]===badge))badge.hidden=true;
  for(const p of players){
    const badge=badges[p.id];if(!badge)continue;
    badge.hidden=alpha<=0||badge.dataset.skip==='1'||!p.visible||p.x<0||p.x>100||p.y<0||p.y>100;
    if(badge.hidden)continue;
    badge.style.opacity=String(alpha);
    const x=width*p.x/100,y=height*p.y/100,w=Number(badge.dataset.w)||150,h=Number(badge.dataset.h)||36;
    const radius=width*p.radius/100,gap=radius*1.1+4;
    const mate=players.find(q=>q.id===(p.id^1)&&badges[q.id]?.dataset.skip!=='1');
    // 12-06 (user): with no teammate on court (singles, 헌볼 레슨) the other side's banner sits on its left and mine on
    // my right - the same on the web and on phones. Doubles: the left player of a pair left, the right one right.
    let right=mate?x>=width*mate.x/100:p.id===0;
    if(right&&x+gap+w>width-4&&x-gap-w>=4)right=false;
    else if(!right&&x-gap-w<4&&x+gap+w<=width-4)right=true;
    if(badge.dataset.side!==(right?'right':'left')){badge.dataset.side=right?'right':'left';badge.classList.toggle('flip',right);}
    const left=clamp(right?x+gap:x-gap-w,4,width-w-4),top=clamp(y-h*TAIL_Y,4,height-h-4);
    badge.style.transform='translate3d('+left.toFixed(1)+'px,'+top.toFixed(1)+'px,0)';
  }
});
function renderScore(m){
  document.body.classList.toggle('match-paused',m.paused);
  if(m.lessonName)matchFormat='헌볼 레슨 · '+m.lessonName;
  if(m.shot && m.shot.seq!==lastSequence){
    lastSequence=m.shot.seq;
    if(m.shot.boost && m.shot.type==='smash' && m.contact?.visible){
      const fx=$('power-impact');
      fx.style.left=m.contact.x+'%';fx.style.top=m.contact.y+'%';
      for(const anim of fx.getAnimations({subtree:true}))anim.cancel();
      if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
      fx.querySelector('b').animate([{opacity:.95,transform:'scale(.22)'},{opacity:0,transform:'scale(1.15)'}],{duration:310,easing:'ease-out'});
      for(const [i,ray] of Array.from(fx.querySelectorAll('i')).entries()){
        const angle=m.contact.direction-24+i*24;
        ray.animate([{opacity:0,transform:'rotate('+angle+'deg) scaleX(.15)'},{opacity:.95,offset:.18},{opacity:0,transform:'rotate('+angle+'deg) scaleX(1)'}],{duration:360,easing:'ease-out'});
      }
    }
  }
}
// The ranked formula (game/rules/ranks.js pointsFor) split into its parts: a win is 10 + 1.5 per point of margin, a
// loss -5 - 1.2 per point, then held to 12..40 (win) / 6..30 (loss). A result outside my tier counts 0.
function pointRows(m,change){
  const margin=m.forfeit?15:Math.abs((m.score?.[0]??0)-(m.score?.[1]??0)),won=!!m.won;
  if(change===0)return [['이번 경기',0,'내 등급 경기가 아니라 포인트 변화 없음']];
  const base=won?10:-5,per=won?1.5:-1.2,byMargin=Math.round(per*Math.min(30,margin)*10)/10,expected=pointsFor(won,margin);
  if(Math.abs(expected-change)>.05)return [[won?'승리 포인트':'패배 포인트',change]];
  const rows=[[won?'승리 포인트':'패배 포인트',base],[(won?'점수 차 포인트':'점수 차 감점'),byMargin,margin+'점 차 × '+Math.abs(per)+(m.forfeit?' (기권)':'')]];
  const adjust=Math.round((change-base-byMargin)*10)/10;
  if(adjust)rows.push([won?(adjust>0?'최소 보장':'최대 한도'):(adjust>0?'최소 감점 한도':'최대 감점'),adjust,won?(adjust>0?'승리는 최소 +12P':'한 경기 최대 +40P'):(adjust>0?'패배는 최대 −30P':'패배는 최소 −6P')]);
  return rows;
}
// 랭킹 (12-11): the single-play amount for the margin, then the tier rate (higher tiers win less, lose more).
function rankingRows(m,change){
  const margin=m.forfeit?15:Math.abs((m.score?.[0]??0)-(m.score?.[1]??0)),won=!!m.won,{base,rate,delta}=ladderPoints(m.before.rank,won,margin);
  if(Math.abs(delta-change)>.05)return [[won?'승리 포인트':'패배 포인트',change]];
  const rows=[[won?'승리 포인트':'패배 포인트',base,margin+'점 차'+(m.forfeit?' (기권)':'')]],adjust=Math.round((delta-base)*10)/10;
  if(adjust)rows.push(['급수 보정',adjust,tierName(m.before.rank)+' '+(won?'승리':'패배')+' ×'+rate]);
  return rows;
}
// A number that rolls up to its value ("차르르").
function rollNumber(el,value,unit){
  const t0=performance.now(),D=520,fmt=v=>(v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(Number.isInteger(value)?0:1)+unit;
  const step=now=>{const k=Math.min(1,(now-t0)/D),e=1-(1-k)**3;el.textContent=fmt(k<1?Math.round(value*e*10)/10:value);if(k<1)requestAnimationFrame(step);else el.classList.add('done');};
  requestAnimationFrame(step);
}
function showResult(m){
  const r=$('result'),ranked=!!m.after;
  $('res-title').textContent=m.lesson?'레슨 완료':cfg.fmt==='doubles'?(m.won?'우리 팀 승리':'상대 팀 승리'):(m.won?'승리':'패배');
  $('res-title').classList.toggle('lose',!m.won&&!m.lesson);
  $('res-kind').textContent=matchFormat+(m.forfeit?' · 기권 종료':'');
  const scoreLine=r.querySelector('.res-score');
  for(const label of scoreLine.querySelectorAll('small'))label.hidden=!m.lesson;
  scoreLine.querySelector('span').textContent=m.lesson?'·':':';
  $('res-a').textContent=m.score[0];$('res-b').textContent=m.score[1];
  r.querySelector('.promo')?.remove();
  r.querySelector('.res-points').hidden=!ranked;
  if(ranked){
    const change=Number((m.after.last??0).toFixed(1));
    const promoted=m.after.rank>m.before.rank,demoted=m.after.rank<m.before.rank;
    const nextTier=tierName(m.after.rank+1);
    // 12-11: a tournament result moves the ranking tier (ladder.js), single play the single-play tier.
    const needed=m.ranking?ladderMarginToPromote(m.after):marginToPromote(m.after.points);
    $('res-now').textContent=(m.ranking?'랭킹 ':'싱글 ')+tierName(m.after.rank)+' · '+m.after.points+' / 100P';
    $('res-next').textContent=promoted?(m.ranking&&m.after.shield?'승급 보호 '+m.after.shield+'판':''):demoted?'':!nextTier?'최고 등급':needed===0?'다음 경기 승리면 '+nextTier+' 승급':needed?'다음 경기 '+needed+'점 차 이상 승리면 '+nextTier+' 승급':nextTier+'까지 '+Number((100-m.after.points).toFixed(1))+'P'+(m.ranking&&m.after.shield?' · 강등 보호 '+m.after.shield+'판':'');
    // 12-07 (user): where the points came from, as a table that rolls in line by line, then the total, then the gauge.
    const rows=m.ranking?rankingRows(m,change):pointRows(m,change),body=$('res-rows'),gain=$('res-gain');
    body.replaceChildren(...rows.map(([label,value,note])=>{
      const tr=document.createElement('tr'),th=document.createElement('th'),td=document.createElement('td');
      th.scope='row';th.textContent=label;if(note){const sm=document.createElement('small');sm.textContent=note;th.append(sm);}
      td.dataset.value=value;td.textContent='0';td.className=value<0?'minus':'plus';tr.append(th,td);return tr;}));
    gain.textContent='0P';gain.className=change<0?'minus':'plus';
    const frame=courtFrame,live=()=>frame===courtFrame&&!r.hidden,STEP=380;
    rows.forEach((row,i)=>setTimeout(()=>{if(!live())return;const tr=body.children[i];tr.classList.add('in');rollNumber(tr.lastChild,row[1],'');},180+i*STEP));
    const totalAt=180+rows.length*STEP;
    setTimeout(()=>{if(!live())return;gain.parentElement.classList.add('in');rollNumber(gain,change,'P');},totalAt);
    if(promoted||demoted)setTimeout(()=>{if(!live())return;
      if(promoted){
        uiSfx.rankUp(lobbyVol());
        showPromoSpotlight({fromRank:m.before.rank,toRank:m.after.rank,ranking:!!m.ranking});
      }
      const badge=document.createElement('div');badge.className='promo';badge.textContent=(m.ranking?'랭킹 ':'')+tierName(m.after.rank)+(promoted?' 승급!':' 강등');r.querySelector('.res-points').append(badge);},totalAt+1500);
    const bar=$('res-bar'),ghost=$('res-ghost'),end=promoted?100:demoted?0:m.after.points;
    bar.style.transition=ghost.style.transition='none';bar.style.width=m.before.points+'%';ghost.style.left=m.before.points+'%';ghost.style.width='0%';
    void bar.offsetWidth;bar.style.transition=ghost.style.transition='';
    setTimeout(()=>{if(live())ghost.style.width=Math.max(0,end-m.before.points)+'%';},totalAt+150);
    setTimeout(()=>{if(live()){bar.style.width=end+'%';ghost.style.left=end+'%';ghost.style.width='0%';}},totalAt+1100);
  }
  showResultStats(m.stats, m.lesson);
  showGold(m.gold,m.ranking&&m.guest);
  showStringReport(m.stringReport);
  renderResultStencils();
  r.hidden=false;document.body.classList.remove('match-paused');$('result').querySelector('button').focus();
  if(ranked&&m.ranking){if(user)user.ranking={...user.ranking,...m.after};Object.assign(me,{tier:m.after.rank,points:m.after.points,shield:m.after.shield??0});bind();refreshStanding().catch(()=>{});}
  else if(ranked){if(user)user.standing=m.after;me.single={rank:m.after.rank,points:m.after.points};refreshStanding().catch(()=>{});}
  else if(user)setTimeout(()=>refreshStanding().catch(()=>{}),m.lesson?600:0);
}
// 3.2 승급 축하 연출 — 시안 D (스타디움 스포트라이트)
const PROMO_TIER_BG = [
  'linear-gradient(135deg,#64748b,#334155)',
  'linear-gradient(135deg,#2dd4bf,#0f766e)',
  'linear-gradient(135deg,#38bdf8,#1d4ed8)',
  'linear-gradient(135deg,#4ade80,#15803d)',
  'linear-gradient(135deg,#fb923c,#c2410c)',
  'linear-gradient(135deg,#facc15,#b45309)',
  'linear-gradient(135deg,#a78bfa,#5b21b6)',
  'linear-gradient(135deg,#f43f5e,#1d4ed8)'
];
let promoRaf = 0;
function closePromoSpotlight() {
  cancelAnimationFrame(promoRaf); promoRaf = 0;
  const st = $('promo-stage');
  if (st) { st.hidden = true; st.classList.remove('play'); }
}
$('promo-ok')?.addEventListener('click', closePromoSpotlight);
$('promo-stage')?.addEventListener('click', e => { if (e.target === e.currentTarget) closePromoSpotlight(); });

function showPromoSpotlight({fromRank, toRank, ranking = false}) {
  const st = $('promo-stage'), cv = $('promo-canvas');
  if (!st || !cv) return;
  cancelAnimationFrame(promoRaf);
  const fromName = tierName(fromRank), toName = tierName(toRank);
  const emb = $('promo-emblem'), tierEl = $('promo-tier'), titleEl = $('promo-title'), subEl = $('promo-sub'), unlockEl = $('promo-unlock');
  emb.style.background = PROMO_TIER_BG[toRank] || PROMO_TIER_BG[4];
  tierEl.textContent = toName;
  titleEl.textContent = `${toName} 승급 축하합니다!`;
  subEl.textContent = `${ranking ? '랭킹 ' : '싱글 '}${fromName} → ${toName}`;
  const unlockedSmash = SMASH_EFFECTS.find(fx => fx.unlockTier === toRank);
  if (unlockedSmash) {
    unlockEl.hidden = false;
    unlockEl.textContent = `🎁 ${toName} 혜택 · ${unlockedSmash.name} 스매시 연출 무료 해금!`;
  } else {
    unlockEl.hidden = false;
    unlockEl.textContent = `✨ ${toName} 달성! 새로운 도전을 이어가세요`;
  }
  st.hidden = false;
  st.classList.remove('play');
  void st.offsetWidth;
  st.classList.add('play');
  $('promo-ok')?.focus();

  const ctx = cv.getContext('2d');
  if (!ctx) return;
  const dpr = Math.min(2, devicePixelRatio || 1);
  const W = st.clientWidth || innerWidth, H = st.clientHeight || innerHeight;
  cv.width = Math.max(1, Math.round(W * dpr));
  cv.height = Math.max(1, Math.round(H * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const count = isLitePerf() ? 24 : 72;
  const cols = ['#fde047', '#fb923c', '#7ce3ca', '#ffffff'];
  const sparks = Array.from({length: count}, (_, i) => ({
    x: W / 2 + (Math.random() - .5) * Math.min(W * .78, 560),
    y: H + 12 + Math.random() * 90,
    vx: (Math.random() - .5) * 1.4,
    vy: -3.2 - Math.random() * 4.8,
    size: 2 + Math.random() * 3.5,
    c: cols[i % cols.length],
    life: 1,
    decay: .006 + Math.random() * .006
  }));
  const ring = {x: W / 2, y: H / 2 - 22, r: 22, max: Math.min(W, H) * .36, a: .9};
  const step = () => {
    if (st.hidden) return;
    ctx.clearRect(0, 0, W, H);
    ring.r += (ring.max - ring.r) * .1; ring.a *= .93;
    if (ring.a > .02) {
      ctx.save(); ctx.strokeStyle = '#ffe3a5'; ctx.globalAlpha = ring.a; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    let alive = ring.a > .02;
    for (const p of sparks) {
      if (p.life <= 0) continue;
      alive = true;
      p.x += p.vx; p.y += p.vy; p.vy -= .02; p.life -= p.decay;
      ctx.save(); ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    if (alive) promoRaf = requestAnimationFrame(step);
  };
  promoRaf = requestAnimationFrame(step);
}

function showResultStats(st, isLesson = false) {
  const box = $('res-stats'); if (!box) return;
  if (isLesson || !st || !(st.total > 0)) { box.hidden = true; box.innerHTML = ''; return; }
  const perfPct = Math.round((st.perfect / st.total) * 100);
  const earlyN = st.early || 0, lateN = (st.late || 0) + (st.bad || 0);
  const habit = perfPct >= 55 ? '타이밍 정확' : earlyN > lateN + 2 ? '약간 빠른 편' : lateN > earlyN + 2 ? '약간 느린 편' : '안정적';
  box.hidden = false;
  box.innerHTML = `
    <div class="rs-chip"><span>정타율</span><b>${perfPct}%</b></div>
    <div class="rs-chip"><span>스매시</span><b>${st.smash || 0}회</b></div>
    <div class="rs-chip"><span>최장 랠리</span><b>${st.maxRally || 0}회</b></div>
    <div class="rs-chip"><span>타이밍</span><b>${habit}</b></div>`;
}
// 금화 (12-09): single play comes with the result; a tournament game's arrives a moment later as its own 'gold' event.
function showGold(g,ranking=false){
  const box=$('res-gold');box.hidden=!g;if(!g)return;
  box.classList.toggle('guest',!!g.guest);
  $('res-coin').textContent=g.guest?'로그인하면 +'+g.total.toLocaleString()+'금화':'+'+g.total.toLocaleString();
  $('res-coin-parts').textContent=g.guest?(ranking?'로그인하면 금화와 랭킹 급수가 기록됩니다.':'로그인한 계정만 금화를 받습니다.'):g.parts.map(([label,v])=>label+' '+(v<0?'−':'+')+Math.abs(v).toLocaleString()).join(' · ');
  box.querySelector('.rg-login')?.remove();
  if (g.guest) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'rg-login';
    btn.textContent = '로그인하고 받기 →';
    btn.onclick = e => { e.stopPropagation(); accountPanel('login'); };
    box.append(btn);
    box.onclick = () => accountPanel('login');
  } else {
    box.onclick = null;
  }
}
// 라켓 줄 내구도·파손 안내 (12-14): 경기 종료 후 마모·파손을 알리고 끊어졌으면 바로 재장착 또는 상점 이동 제공.
function showStringReport(rep){
  const box=$('res-string'); if(!box) return;
  if(!rep || (!rep.broken && !(rep.damage > 0))) { box.hidden = true; return; }
  box.hidden = false;
  box.className = 'res-string' + (rep.broken ? ' broken' : rep.after < 30 ? ' danger' : '');
  const misses = (rep.early || 0) + (rep.late || 0) + (rep.mishit || 0);
  if(rep.broken){
    const cost = user?.master ? 0 : (rep.price || 0);
    box.innerHTML = `<div class="rs-head"><b>💥 라켓 줄이 끊어졌습니다!</b><span>${esc(rep.name)} → 기본 거트</span></div>
      <p>이번 경기 미스/타이밍 오차 ${misses}회 누적으로 줄이 끊어져 기본 거트로 임시 교체되었습니다.</p>
      <div class="rs-acts">
        <button type="button" class="rs-restring" data-restring="${esc(rep.stringId)}">${cost > 0 ? `🪙 ${cost.toLocaleString()} 바로 다시 매기` : '무료 다시 매기'}</button>
        <button type="button" class="rs-shop" data-open-str-shop>상점에서 줄 고르기</button>
      </div>`;
    box.querySelector('[data-restring]')?.addEventListener('click', async e => {
      e.currentTarget.disabled = true;
      const ok = await buyStringItem(rep.stringId);
      if (ok) {
        box.className = 'res-string';
        box.innerHTML = `<div class="rs-head"><b>✅ ${esc(rep.name)} 새로 장착 완료 (100%)</b></div><p>다음 경기부터 새 줄이 바로 적용됩니다.</p>`;
      } else e.currentTarget.disabled = false;
    });
    box.querySelector('[data-open-str-shop]')?.addEventListener('click', () => {
      toPark();
      enter('shop');
      setTimeout(() => openShop('racket', 'string'), 420);
    });
  } else {
    const pct = Math.round(rep.after);
    box.innerHTML = `<div class="rs-head"><b>🧵 ${esc(rep.name)} 내구도 ${pct}%</b><span>−${rep.damage}%</span></div>
      <div class="str-bar"><i style="width:${pct}%"></i></div>
      <p>${pct < 30 ? '⚠️ 내구도가 낮아 다음 경기 후 끊어질 수 있습니다.' : `EARLY/LATE/빗맞음 ${misses}회 반영`}</p>`;
  }
}
// 온라인 상대 커스텀 스텐실 숨기기 / 신고 (12-14, Google Play UGC 대응)
let matchOpponents = [];
function renderStencilModRows(){
  return `<div class="stencil-mod-list">${matchOpponents.map(op => `<div class="sm-row" data-skey="${esc(op.key)}">
    <span><b>${esc(op.name)}</b><small>${op.hidden ? '스텐실 숨김 중' : '커스텀 스텐실 사용 중'}</small></span>
    <div class="sm-btns">
      <button type="button" data-shide="${esc(op.key)}" ${op.hidden ? 'disabled' : ''}>${op.hidden ? '숨김됨' : '숨기기'}</button>
      <button type="button" class="danger" data-sreport="${esc(op.key)}">신고</button>
    </div>
  </div>`).join('')}</div>`;
}
function bindStencilModButtons(root){
  for (const b of root.querySelectorAll('[data-shide]')) {
    b.onclick = () => {
      const key = b.dataset.shide;
      const op = matchOpponents.find(x => x.key === key);
      if (op) op.hidden = true;
      courtFrame?.contentWindow?.postMessage({type:'park-hide-stencil', key}, location.origin);
      b.disabled = true; b.textContent = '숨김됨';
      toast('상대의 커스텀 스텐실을 숨겼습니다.', 2000);
    };
  }
  for (const b of root.querySelectorAll('[data-sreport]')) {
    b.onclick = async () => {
      if (!user) { toast('로그인 후 신고할 수 있습니다.', 2000); return; }
      const key = b.dataset.sreport, op = matchOpponents.find(x => x.key === key);
      if (!op) return;
      b.disabled = true;
      try {
        const res = await fetch('/api/account/report-stencil', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({targetAccount: op.account, targetName: op.name, roomCode: op.roomCode, stencil: op.stencil, reason: 'inappropriate'}),
        });
        if (!res.ok) throw Error((await res.json().catch(()=>({}))).error || '신고하지 못했습니다.');
        op.hidden = true;
        courtFrame?.contentWindow?.postMessage({type:'park-hide-stencil', key}, location.origin);
        b.textContent = '신고 완료';
        toast('스텐실 신고가 접수되었고 즉시 숨김 처리했습니다.', 2400);
      } catch (err) { b.disabled = false; toast(err.message, 2200); }
    };
  }
}
function renderResultStencils(){
  const box = $('res-stencils'); if (!box) return;
  if (!matchOpponents.length) { box.hidden = true; box.innerHTML = ''; return; }
  box.hidden = false;
  box.innerHTML = `<small class="sm-head">상대 커스텀 스텐실</small>` + renderStencilModRows();
  bindStencilModButtons(box);
}
addEventListener('message',e=>{
  if(e.origin!==location.origin || !courtFrame || e.source!==courtFrame.contentWindow || e.data?.type!=='minton-court')return;
  const m=e.data;
  if(m.event==='settings' && scene==='match' && $('result').hidden){openSettings();$('settings').querySelector('[data-close]').focus();}
  if(m.event==='ready'){courtReady=true;sendStart();}
  if(m.event==='room'){roomState=m;if(scene==='dest' && $('board'))renderRoom(m);if(m.code)parkLive?.roomCode(m.code);renderStartNow();}
  if(m.event==='status' && m.failed && scene==='match'){toPark();toast(m.text);}
  if(m.event==='status' && m.failed && cfg?.resume && scene!=='match'){stopMatch();toast(m.text,2800);return;}
  if(m.event==='status' && $('room-status')){$('room-status').textContent=m.text;if(m.failed){roomState=null;if($('submit'))$('submit').disabled=true;
    const retry=document.createElement('button');retry.type='button';retry.textContent='다시 연결';
    retry.onclick=()=>prepareRoom(pendingRoomMode);$('room-status').append(' ',retry);}}
  if(m.event==='started'){
    matchOpponents=[];
    if(!m.resumed)countPlay(m.match);
    $('countdown').replaceChildren();prepareBadges();
    courtFrame.focus();
  }
  if(m.event==='opponents'){matchOpponents=m.opponents||[];if(!$('result').hidden)renderResultStencils();}
  if(m.event==='hud' && scene==='match' && $('result').hidden)renderScore(m);
  if(m.event==='result')showResult(m);
  if(m.event==='gold'){if(!$('result').hidden)showGold(m);refreshStanding().catch(()=>{});}
  if(m.event==='string'){if(!$('result').hidden)showStringReport(m);refreshStanding().catch(()=>{});}
  if(m.event==='exit')toPark();
  if(m.event==='failed'){toPark();accountPanel('unavailable');}
});
$('result').querySelector('[data-act=exit]').onclick=toPark;
$('result').querySelector('[data-act=again]').onclick=()=>{if(cfg.mode==='multi'){toPark();enter('arena');}else startMatch(cfg);};
$('account-open').onclick=()=>{ if(touchCourt && user) openRanking(); else accountPanel(user?'profile':'login'); };
window.addEventListener('minton-account',restoreProfile);
await ready;restoreProfile();
// 12-06 live park / 12-12 Track F-3 friend invite: everyone connected walks the park (lobby/park-live.js).
function friendMatch(code, doubles = false){parkChallenge={code, doubles: !!doubles};if(scene!=='lobby')toPark();enter('arena');}
window.__shuttleActiveRoom = () => (scene==='dest' && dest==='arena' && form.mode==='multi' && form.multi==='friend' && form.code ? {code: form.code, doubles: form.fmt==='doubles'} : null);
window.addEventListener('minton-friend-match', e => {
  const { code, doubles } = e.detail || {};
  if (code) friendMatch(code, !!doubles);
});
window.addEventListener('minton-toast', e => {
  if (typeof e.detail === 'string' && e.detail) toast(e.detail, 2600);
});
function showInviteBanner(inv) {
  document.querySelector('.invite-banner')?.remove();
  const box = document.createElement('div');
  box.className = 'invite-banner';
  box.setAttribute('role', 'alertdialog');
  box.innerHTML = `<div class="inv-copy"><b>${esc(inv.nickname)}님의 ${inv.doubles ? '복식' : '단식'} 대전 초대</b><small>방 코드 ${esc(inv.code)} · 바로 입장할 수 있습니다</small></div><div class="inv-acts"><button type="button" data-join>바로 입장</button><button type="button" data-no>닫기</button></div>`;
  const timer = setTimeout(() => box.remove(), 25000);
  box.querySelector('[data-join]').onclick = async () => {
    clearTimeout(timer); box.remove();
    await dismissFriendInvite(inv.id);
    friendMatch(inv.code, inv.doubles);
  };
  box.querySelector('[data-no]').onclick = async () => {
    clearTimeout(timer); box.remove();
    await dismissFriendInvite(inv.id);
  };
  document.body.append(box);
}
window.addEventListener('minton-social', e => {
  const { freshInvites } = e.detail || {};
  syncBadges();
  if (!$('settings').hidden) renderSettings();
  if (scene !== 'match' && freshInvites?.length) showInviteBanner(freshInvites[0]);
});
setInterval(() => { if (document.visibilityState === 'visible' && user && !user.master && scene !== 'match') checkRankingChange(); }, 60000);
// 12-07 (load tests on slow connections): the live park brings three.js and the walkers' model (~0.5 MB); importing it
// up front made the whole park script - signs, forms, everything - wait for it. It now loads once the park picture is
// up (or after 1.5 s), so the park is usable first and the walkers arrive a moment later.
let liveStarted=false;
function startLiveLater(){
  if(liveStarted)return;liveStarted=true;
  import('./park-live.js').then(({startLive})=>{parkLive=startLive({me:()=>me,tierName,scene:()=>scene,friendMatch,openMyProfile:openProfile,
    counter:(n,ch)=>{const c=document.getElementById('live-park');if(c)c.innerHTML=(ch>1?ch+'채널 · ':'')+'<b>'+n+'</b>명 공원 접속';}});}).catch(e=>console.warn('live park:',e.message));
}
{const art=document.querySelector('.park-img');
 if(art?.getAttribute('src')&&!art.complete)art.addEventListener('load',startLiveLater,{once:true});else setTimeout(startLiveLater,0);
 setTimeout(startLiveLater,1500);}
$('lobby').classList.add('intro');setTimeout(()=>$('lobby').classList.remove('intro'),2600);
setScene('lobby');
dispatchEvent(new Event('park-ready'));
// 12-06 (user "새로고침해도 / 탭 닫았다 열어도 경기 재접속"): an online game this browser was playing within the last ~57 s
// (the room keeps the seat 60 s) - reopen the court in resume mode and go straight onto it, without the room or the
// loading screen. Not when another open tab is still playing it (it holds the 'minton-match' lock, match.js).
function readResume(){
  let r=null;try{r=JSON.parse(localStorage.getItem('minton-resume')||'null');}catch{}
  if(!r)return null;
  if(!/^[A-Z0-9]{5}$/.test(r.code||'')||!r.key||Date.now()-(Number(r.at)||0)>57000){try{localStorage.removeItem('minton-resume');}catch{}return null;}
  return r;
}
const matchLockFree=()=>navigator.locks?navigator.locks.request('minton-match',{ifAvailable:true},lock=>!!lock).catch(()=>true):Promise.resolve(true);
function resumeOnline(r){
  const config={mode:'multi',fmt:r.doubles?'doubles':'singles',multi:r.quick?'quick':'friend',resume:true};
  form.mode='multi';form.multi=config.multi;form.fmt=config.fmt;
  mountCourt(config,'resume');startMatch(config);toast('경기로 돌아가는 중…',2600);
}
function startEntry(){
  if(['practice','tutorial'].includes(incoming.get('mode')))enter('lesson');
  else if(pendingInvite || incoming.get('entry')==='arena')enter('arena');
  else if(incoming.get('entry')==='shop')enter('shop');
}
// 12-06 (user "다른 기기에서도 재접속"): a signed-in player's running game is also kept on the server (GET
// /api/match/active, server/src/room.js /seat). If this device has no record of it: a seat whose connection dropped is
// taken back straight away; a seat still playing on another device is only taken when the player says so here.
async function checkActive(){
  if(!user)return false;
  let game=null;try{const r=await fetch('/api/match/active',{cache:'no-store',signal:AbortSignal.timeout?.(8000)});if(r.ok)({game}=await r.json());}catch{}
  if(!game||!/^[A-Z0-9]{5}$/.test(game.code||'')||!game.key)return false;
  const rec={code:game.code,key:game.key,ws:game.ws,seat:game.seat,doubles:game.doubles,target:game.target,quick:game.quick,at:Date.now()};
  // Close any open court first: its mintonLeave clears the stored record, so write the new one after.
  const go=()=>{if(scene!=='lobby')toPark();else stopMatch();try{localStorage.setItem('minton-resume',JSON.stringify(rec));}catch{}resumeOnline(rec);};
  if(game.away){go();return true;}
  askTakeOver(go);return false;
}
function askTakeOver(go){
  document.querySelector('.resume-ask')?.remove();
  const box=document.createElement('div');box.className='resume-ask';box.setAttribute('role','alertdialog');
  box.innerHTML='<b>다른 기기에서 경기 중입니다</b><p>온라인 경기를 이 기기로 가져와 이어서 할까요? 다른 기기의 경기 화면은 닫힙니다.</p><div><button type="button" data-go>이 기기에서 이어서 하기</button><button type="button" data-no>그대로 두기</button></div>';
  box.querySelector('[data-go]').onclick=()=>{box.remove();go();};
  box.querySelector('[data-no]').onclick=()=>box.remove();
  document.body.append(box);box.querySelector('[data-go]').focus();
}
const resumable=readResume();
if(resumable)matchLockFree().then(free=>{if(free)resumeOnline(resumable);else{toast('다른 창에서 경기 중입니다.',2600);startEntry();}});
else checkActive().then(found=>{if(!found)startEntry();});
