// Net probe (12-15, user: "멀티에서 공·선수 속도가 싱글만큼 안 나옴, 다른 컴퓨터·폰 기준으로 계속 검토"):
// plays a real singles friend room against the running server and measures what a player feels.
//   host:  node tools/net-probe.mjs [--base https://shuttlepark.vercel.app] [--seconds 60] [--label pc]
//          (creates the room, prints CODE=xxxxx, waits for one other player - another machine, a phone browser, a CI
//          runner - or with --solo also joins a second bot itself)
//   join:  node tools/net-probe.mjs --join CODE [--base ...] [--label ci-us]
// Reports per client: RTT (ping/pong), snapshot gaps, and the server's game clock rate: s.time advances by
// pace (.72) per real second when the room keeps up - below that, the ball and players really are slower than in
// single play. Also counts clock stalls (a gap where s.time did not move although real time did).
// Node 22+ built-ins only; guests only (nothing written to accounts).
const arg = (name, d) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : d; };
const flag = name => process.argv.includes('--' + name);
const BASE = arg('base', 'https://shuttlepark.vercel.app'), ORIGIN = arg('origin', new URL(BASE).origin);
const SECONDS = +arg('seconds', 60), LABEL = arg('label', 'probe'), JOIN = arg('join', null), SOLO = flag('solo');
const DELTA = !flag('full'), PACE = .72;
const post = async (path, body) => {
  const r = await fetch(BASE + path, {method: 'POST', headers: {'content-type': 'application/json', Origin: ORIGIN}, body: JSON.stringify(body)});
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(path + ' ' + r.status + ' ' + JSON.stringify(j)); return j;
};
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? +s[Math.min(s.length - 1, Math.floor(s.length * p))].toFixed(1) : null; };

function client(ticket, label) {
  return new Promise((ok, bad) => {
    const ws = new WebSocket(ticket.ws + '?t=' + encodeURIComponent(ticket.ticket));
    const gaps = [], rtts = [], rates = [], stalls = [];
    let last = 0, started = 0, ended = 0, first = null, prev = null, bytes = 0, states = 0, seat = null, s = null, timer = null, pinger = null;
    const finish = reason => {
      clearInterval(timer); clearInterval(pinger); try { ws.close(); } catch {}
      const wall = (ended || performance.now()) - (started || performance.now());
      const rate = first && prev ? (prev.time - first.time) / ((prev.at - first.at) / 1000) : null;
      ok({label, reason, seat, playedS: +(wall / 1000).toFixed(1), states, kbps: +(bytes * 8 / Math.max(1, wall)).toFixed(0),
        rttMs: {p50: pct(rtts, .5), p95: pct(rtts, .95), max: pct(rtts, 1)},
        gapMs: {p50: pct(gaps, .5), p95: pct(gaps, .95), p99: pct(gaps, .99), max: pct(gaps, 1), over100: gaps.filter(g => g > 100).length},
        clock: {rate: rate && +(rate / PACE).toFixed(3), perSecondMin: pct(rates, 0), perSecondP05: pct(rates, .05), stalls: stalls.length, worstStallMs: stalls.length ? Math.max(...stalls) : 0}});
    };
    ws.onopen = () => {
      if (DELTA) ws.send(JSON.stringify({t: 'caps', delta: 1}));
      ws.send(JSON.stringify({t: 'ready'}));
      pinger = setInterval(() => ws.readyState === 1 && ws.send(JSON.stringify({t: 'ping', c: performance.now()})), 1000);
    };
    let window1 = null;
    ws.onmessage = m => {
      const d = JSON.parse(m.data), now = performance.now();
      if (d.t === 'hello') seat = d.seat;
      if (d.t === 'pong' && typeof d.c === 'number') rtts.push(now - d.c);
      if (d.t === 'sping') ws.send(JSON.stringify({t: 'spong', c: d.c}));
      if (d.t === 'start') {
        started = now;
        // A plain bot: walk toward the shuttle, swing when it is close. Enough for real rallies and server load.
        timer = setInterval(() => {
          if (!s?.ball || seat == null) return;
          const me = s.players?.[seat]; if (!me) return;
          const b = s.ball, dx = b.x - me.x, dy = b.y - me.y, dist = Math.hypot(dx, dy);
          ws.send(JSON.stringify({t: 'input', x: Math.max(-1, Math.min(1, dx)), y: Math.max(-1, Math.min(1, dy)), boost: 1, px: me.x, py: me.y}));
          if (dist < 1.2 && b.z < 2.6 && b.z > .3 && Math.random() < .5)
            ws.send(JSON.stringify({t: 'swing', hand: dx > 0 ? 'fore' : 'back', points: [{x: 0, y: 0, t: 0}], seconds: .1, at: s.time, force: {type: b.z > 1.8 ? 'smash' : 'clear', power: .8, aim: 0}}));
        }, 33);
        setTimeout(() => { ended = performance.now(); finish('time'); }, SECONDS * 1000);
      }
      if (d.t === 'state' || d.t === 'delta') {
        s = d.t === 'state' ? d.s : {...s, ...d.s};
        if (last) gaps.push(now - last); last = now; states++; bytes += m.data.length;
        if (typeof s.time === 'number' && started) {
          const point = {time: s.time, at: now};
          if (!first) first = point;
          if (prev && now - prev.at > 60 && s.time === prev.time && s.phase === 'rally') stalls.push(Math.round(now - prev.at));
          if (!window1) window1 = point;
          else if (now - window1.at >= 1000) { rates.push(+((s.time - window1.time) / ((now - window1.at) / 1000) / PACE).toFixed(3)); window1 = point; }
          prev = point;
        }
      }
      if (d.t === 'over') { ended = now; finish('over'); }
    };
    ws.onerror = () => bad(new Error(label + ' ws error'));
    ws.onclose = e => { if (!ended) { ended = performance.now(); finish('closed ' + e.code); } };
  });
}

const t0 = Date.now();
if (JOIN) {
  const t = await post('/api/room/join', {code: JOIN, name: '측정' + LABEL.slice(0, 6)});
  console.log(JSON.stringify(await client(t, LABEL)));
} else {
  const made = await post('/api/room/create', {target: 21, doubles: false, name: '측정' + LABEL.slice(0, 6), edge: arg('edge', null)});   // --edge LAX: place the room as a browser at that edge would
  console.log('CODE=' + made.code);
  const runs = [client(made, LABEL)];
  if (SOLO) runs.push(post('/api/room/join', {code: made.code, name: '측정봇'}).then(t => client(t, LABEL + '-2')));
  for (const r of await Promise.all(runs)) console.log(JSON.stringify(r));
}
console.error('done in', ((Date.now() - t0) / 1000).toFixed(1), 's');
