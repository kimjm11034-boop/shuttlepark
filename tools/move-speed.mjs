// Move-speed check (12-15, user: "멀티에서 선수 이동 속도가 싱글만큼 안 나옴"): a real headless Chrome plays /play/ and
// holds left/right in turn while we read my player as drawn (?probe=1, game/screen/match.js). The result is the median
// running speed in m/s while a key is held - for single play, and online against a bot through a lagged connection.
//   node tools/move-speed.mjs --mode single
//   node tools/move-speed.mjs --mode online [--netsync old] [--base http://localhost:5174] [--seconds 40]
// Online needs the dev server with MWG_LAG_WS (dev-server.mjs) and tools/lag-proxy.mjs for a far-away room.
import {spawn} from 'node:child_process';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const TASK = arg('task', 'move'); // move: hold left/right (speed) · rally: chase and hit the shuttle (shuttle display)
const BASE = arg('base', 'http://localhost:5174'), MODE = arg('mode', 'online'), SECONDS = +arg('seconds', 40), NETSYNC = arg('netsync', '');
const CHROME = arg('chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const post = async (path, body) => (await fetch(BASE + path, {method: 'POST', headers: {'content-type': 'application/json', Origin: new URL(BASE).origin}, body: JSON.stringify(body)})).json();

// --- the bot opponent (online): walks to the shuttle and swings, like tools/net-probe.mjs
async function bot(code) {
  const t = await post('/api/room/join', {code, name: '측정봇'});
  const ws = new WebSocket(t.ws + '?t=' + encodeURIComponent(t.ticket)); let s = null, seat = null;
  ws.onopen = () => ws.send(JSON.stringify({t: 'ready'}));
  const pinger = setInterval(() => ws.readyState === 1 && ws.send(JSON.stringify({t: 'ping', c: performance.now()})), 1000);   // a silent seat is dropped
  ws.onclose = e => console.error('bot closed', e.code, e.reason);
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.t === 'lobby' || d.t === 'start' || d.t === 'error') console.error('bot', d.t, d.t === 'lobby' ? d.players.map(p => p.seat + (p.ready ? 'R' : '')).join(',') : d.message ?? ''); if (d.t === 'hello') seat = d.seat; if (d.t === 'state') s = d.s; if (d.t === 'delta' && s) s = {...s, ...d.s}; if (d.t === 'sping') ws.send(JSON.stringify({t: 'spong', c: d.c})); };
  const timer = setInterval(() => {
    if (!s?.players || seat == null || ws.readyState !== 1) return;
    const me = s.players[seat], b = s.ball;
    if (s.phase === 'serve' && s.server === seat) ws.send(JSON.stringify({t: 'swing', hand: 'fore', points: [{x: 0, y: 0, t: 0}], seconds: .1, at: s.time, force: {type: 'long', power: .7, aim: 0}}));
    if (!b || !me) return;
    const dx = b.x - me.x, dy = b.y - me.y;
    ws.send(JSON.stringify({t: 'input', x: Math.max(-1, Math.min(1, dx)), y: Math.max(-1, Math.min(1, dy)), boost: 1}));   // 12-16: direction only - reporting the snapshot's (old) position as "mine" made the room pull the bot back every message, an artifact no real client has
    if (Math.hypot(dx, dy) < 1.3 && b.z < 2.6 && b.z > .25) ws.send(JSON.stringify({t: 'swing', hand: dx > 0 ? 'fore' : 'back', points: [{x: 0, y: 0, t: 0}], seconds: .1, at: s.time, force: {type: 'clear', power: .8, aim: 0}}));
  }, 33);
  return () => { clearInterval(timer); clearInterval(pinger); ws.close(); };
}

// --- Chrome over CDP
const dir = mkdtempSync(join(tmpdir(), 'ms-')), port = 9600 + Math.floor(Math.random() * 300);
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--no-first-run', ...(process.argv.includes('--swiftshader') ? ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] : ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11']), '--window-size=1280,800', 'about:blank'], {stdio: 'ignore'});
let list; for (let i = 0; i < 50 && !list; i++) { try { list = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch { await sleep(200); } }
const ws = new WebSocket(list.find(p => p.type === 'page').webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const pending = new Map(); ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({id: i, method, params})); });
const js = async expr => (await send('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true})).result?.result?.value;
// Keys go straight to the court frame's window (the court listens on window; CDP key events land on the top page).
const key = (type, code, k) => js(`document.getElementById('court').contentWindow.dispatchEvent(new KeyboardEvent(${JSON.stringify(type === 'keyDown' ? 'keydown' : 'keyup')},{code:${JSON.stringify(code)},key:${JSON.stringify(k)},bubbles:true}))`);
await send('Emulation.setDeviceMetricsOverride', {width: 1280, height: 800, deviceScaleFactor: 1, mobile: false});
await send('Emulation.setFocusEmulationEnabled', {enabled: true});   // a headless page is never focused: the court would pause

let stopBot = () => {};
// The court only runs inside the park's iframe (entry=park&shell=1, game/screen/entry.js): host it in a same-origin page
// that answers the court's 'ready' with 'park-start' like lobby/park.js does.
let url = '/play/?entry=park&shell=1&play=singles&rank=3&target=21&probe=1' + (NETSYNC ? '&netsync=' + NETSYNC : '');
if (MODE === 'online') {
  const made = await post('/api/room/create', {target: 21, doubles: false, name: '측정호스트'});
  // The creator's ticket stays unused (a seat is taken only by connecting): the browser and the bot both join by code.
  url += '&online=' + made.code + '&format=singles';
  stopBot = await bot(made.code).catch(e => { console.error('bot', e.message); return () => {}; });
}
await send('Page.navigate', {url: BASE + '/privacy/'}); await sleep(1500);
await js(`(()=>{document.body.innerHTML='';const f=document.createElement('iframe');f.id='court';f.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0';
 f.src=${JSON.stringify(url)};document.body.append(f);
 let t=null;addEventListener('message',e=>{if(e.data?.type==='minton-court'&&e.data.event==='ready'){clearTimeout(t);t=setTimeout(()=>f.contentWindow.postMessage({type:'park-start'},location.origin),2500)}});return true})()`);
await sleep(8000); await js(`document.getElementById('court').focus()`);
const probe = 'document.getElementById("court").contentWindow.__mintonProbe?.()';
// My shots: when the shuttle comes near, press the lift / attack key (so the rallies include my own hits).
if (TASK === 'rally') await js(`(()=>{const w=document.getElementById('court').contentWindow,held=new Set();
 const set=(code,on)=>{if(on===held.has(code))return;on?held.add(code):held.delete(code);w.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code,key:code,bubbles:true}))};
 setInterval(()=>{const p=w.__mintonProbe?.();const go=p&&p.phase==='rally'&&p.ball&&p.ball.y<1.5;const dx=go?p.ball.x-p.x:0,dy=go?Math.max(-6.5,p.ball.y)-p.y:0;
  set('ArrowRight',dx>.25);set('ArrowLeft',dx<-.25);set('ArrowUp',dy>.35);set('ArrowDown',dy<-.35)},30);return true})()`);
await js(`(()=>{const f=document.getElementById('court'),w=f.contentWindow;let last=0;setInterval(()=>{const p=w.__mintonProbe?.();if(!p||p.phase!=='rally'||!p.ball)return;
 const d=Math.hypot(p.ball.x-p.x,p.ball.y-p.y);if(d<1.3&&p.ball.z<2.8&&p.ball.z>.3&&performance.now()-last>400&&p.shooter!==0){last=performance.now();const code=p.ball.z>1.9?'KeyW':'KeyQ';
 w.dispatchEvent(new KeyboardEvent('keydown',{code,key:code.slice(3).toLowerCase(),bubbles:true}));setTimeout(()=>w.dispatchEvent(new KeyboardEvent('keyup',{code,key:code.slice(3).toLowerCase(),bubbles:true})),60)}},20);return true})()`);
await js(`window.__samples=[];(function f(){const p=${probe};if(p)window.__samples.push({...p,t:performance.now(),k:window.__held||''});requestAnimationFrame(f)})();true`);
console.error("probe at start", JSON.stringify(await js(probe)), await js(`(()=>{const d=document.getElementById("court").contentDocument,st=d.getElementById("start");return "start=["+(st?st.textContent.trim()+" disabled="+st.disabled+" vis="+(st.offsetParent!==null):"none")+"] "+(d.body.innerText.replace(/\s+/g," ").slice(0,300))})()`));
const t0 = Date.now(); let dirKey = 'ArrowRight';
while (Date.now() - t0 < SECONDS * 1000) {
  const p = await js(probe);
  // The court pauses when it thinks it lost focus (headless): press 경기 계속.
  // Online: the park's start can arrive before the room socket is open; press the court's start (sends ready).
  if (p?.phase === 'ready') { await js(`document.getElementById('court').contentDocument.getElementById('start')?.click()`); await sleep(800); continue; }
  if (p?.menu) { await js(`[...document.getElementById('court').contentDocument.querySelectorAll('button')].find(b=>b.textContent.includes('경기 계속'))?.click()`); await sleep(300); continue; }
  if (p?.phase === 'rally' && TASK === 'rally') { await sleep(200); continue; }
  if (p?.phase === 'rally') {
    await js(`window.__held=${JSON.stringify(dirKey)}`); await key('keyDown', dirKey, dirKey);
    await sleep(650); await key('keyUp', dirKey, dirKey); await js(`window.__held=''`);
    dirKey = dirKey === 'ArrowRight' ? 'ArrowLeft' : 'ArrowRight'; await sleep(120);
  } else {
    await key('keyDown', 'KeyQ', 'q'); await sleep(60); await key('keyUp', 'KeyQ', 'q'); await sleep(250);   // serve if it is mine
  }
}
const out = await js(`(()=>{const S=window.__samples,v=[];let run=null,dist=0,time=0;
 for(const s of S){if(!s.k||s.phase!=='rally'){run=null;continue}
  if(!run||run.k!==s.k){run={k:s.k,first:s};continue}
  const held=s.t-run.first.t; if(held<200)continue;   // past the start-up
  const prev=run.last;run.last=s;if(!prev)continue;
  const dt=(s.t-prev.t)/1000; if(dt<=0)continue;
  if(Math.abs(s.x)>2.1)continue;   // near the side lines (clamped)
  v.push(Math.hypot(s.x-prev.x,s.y-prev.y)/dt);dist+=Math.hypot(s.x-prev.x,s.y-prev.y);time+=dt}
 v.sort((a,b)=>a-b);const q=p=>v.length?+v[Math.floor(v.length*p)].toFixed(2):null;
 const last=S[S.length-1],phases={};for(const x of S)phases[x.phase+(x.k?'+key':'')]=(phases[x.phase+(x.k?'+key':'')]||0)+1;const R=S.filter(x=>x.phase==='rally'&&!x.paused),fps=S.length>1?+(S.length/((S[S.length-1].t-S[0].t)/1000)).toFixed(0):null;let rate=null;if(R.length>60){let ds=0,dw=0;for(let i=1;i<R.length;i++){const w=R[i].t-R[i-1].t,g=R[i].time-R[i-1].time;if(w>0&&w<100&&g>0&&g<.2){ds+=g;dw+=w}}rate=+(ds/(dw/1000)).toFixed(3)}const J=[];let jumps=0,stalls=0,frames=0,mineJumps=0;for(let i=1;i<S.length;i++){const a=S[i-1],b=S[i];if(a.phase!=='rally'||b.phase!=='rally'||!a.ball||!b.ball||b.shot!==a.shot&&false)continue;const w=(b.t-a.t)/1000;if(w<=0||w>.05)continue;frames++;const d=Math.hypot(b.ball.x-a.ball.x,b.ball.y-a.ball.y,b.ball.z-a.ball.z),sp=d/w;J.push(sp);if(sp>70){jumps++;if(b.shooter===0||a.shooter===0)mineJumps++;(window.__jumpLog??=[]).push(a.pvs+'>'+b.pvs+' shot'+a.shot+'>'+b.shot+' d'+d.toFixed(2))}if(d<1e-4){stalls++;(window.__stallLog??=[]).push(b.pvs+' shot'+b.shot+' z'+b.ball.z.toFixed(2)+' y'+b.ball.y.toFixed(2)+' dt'+Math.round(b.t-a.t))}}
 // 12-16: what the eye catches besides jumps - sudden turns of the shuttle that are not a stroke (accel > 400 m/s2 over
 // ~50 ms windows; a smash slows at ~120), and the opponent teleporting (> 12 m/s) or turning on a dime (accel > 60 m/s2).
 let kinks=0,oppJumps=0,oppKinks=0,oppFrames=0;for(let i=6;i<S.length;i++){const a=S[i-6],b=S[i-3],c=S[i];if(S.slice(i-6,i+1).some(x=>x.phase!=='rally'))continue;const w1=(b.t-a.t)/1000,w2=(c.t-b.t)/1000;if(w1<=0||w2<=0||w1>.08||w2>.08)continue;
  if(a.ball&&b.ball&&c.ball&&a.shot===c.shot){const v1=[(b.ball.x-a.ball.x)/w1,(b.ball.y-a.ball.y)/w1,(b.ball.z-a.ball.z)/w1],v2=[(c.ball.x-b.ball.x)/w2,(c.ball.y-b.ball.y)/w2,(c.ball.z-b.ball.z)/w2];if(Math.hypot(v2[0]-v1[0],v2[1]-v1[1],v2[2]-v1[2])/w2>400)kinks++}
  if(a.opp&&b.opp&&c.opp){oppFrames++;const u1=[(b.opp.x-a.opp.x)/w1,(b.opp.y-a.opp.y)/w1],u2=[(c.opp.x-b.opp.x)/w2,(c.opp.y-b.opp.y)/w2];if(Math.hypot(...u2)>12)oppJumps++;else if(Math.hypot(u2[0]-u1[0],u2[1]-u1[1])/w2>60)oppKinks++}}
 const shots=new Set(S.filter(x=>x.shooter!=null).map(x=>x.shot)).size;
 return {phases,fps,clockPerSecond:rate,ball:{frames,jumpFrames:jumps,jumpsAfterMyHit:mineJumps,frozenFrames:stalls,jumpPer100:frames?+(jumps/frames*100).toFixed(2):null,kinks,kinksPerShot:shots?+(kinks/shots).toFixed(2):null,frozenPer100:frames?+(stalls/frames*100).toFixed(1):null,myShots:new Set(S.filter(x=>x.shooter===0).map(x=>x.shot)).size,otherShots:new Set(S.filter(x=>x.shooter!=null&&x.shooter!==0).map(x=>x.shot)).size},opp:{frames:oppFrames,jumps:oppJumps,kinks:oppKinks,kinksPer100:oppFrames?+(oppKinks/oppFrames*100).toFixed(2):null},jumpLog:window.__jumpLog||[],stallLog:(window.__stallLog||[]).slice(0,30),preview:(()=>{const by={};for(const x of S)if(x.pv!=null){const k=x.shot+'';by[k]=Math.max(by[k]||0,x.pv);by[k+'t']=x.pvType}return Object.keys(by).filter(k=>!k.endsWith('t')).map(k=>by[k+'t']+':'+by[k].toFixed(2))})(),meanSpeed:time?+(dist/time).toFixed(2):null,samples:v.length,p25:q(.25),median:q(.5),p75:q(.75),rtt:last?.rtt?Math.round(last.rtt):null,online:last?.online}})()`);
console.log(JSON.stringify({mode: MODE, netsync: NETSYNC || 'new', ...out}));
stopBot(); chrome.kill(); process.exit(0);
