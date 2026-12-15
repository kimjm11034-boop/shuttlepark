// Lag proxy (12-15): a TCP relay that holds every chunk for a one-way delay (+ jitter, order kept) in both directions,
// so a local Worker behaves like one far away - HTTP and WebSocket alike. Measured Korea Telecom -> Cloudflare: the edge
// is LAX, room round trip 160 ms (room near LAX) or ~300 ms (room in Seoul).
//   node tools/lag-proxy.mjs --listen 8798 --target 127.0.0.1:8797 --rtt 300 [--jitter 30]
// then point the dev server at it: MWG_WORKER=http://127.0.0.1:8798 node dev-server.mjs
// Change it while running with --control <port>: GET http://127.0.0.1:<port>/?rtt=160&jitter=20.
import net from 'node:net';
import http from 'node:http';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const LISTEN = +arg('listen', 8798), [TH, TP] = arg('target', '127.0.0.1:8797').split(':'), CONTROL = +arg('control', 0);
let rtt = +arg('rtt', 300), jitter = +arg('jitter', 0);
const oneWay = () => Math.max(0, rtt / 2 + (Math.random() * 2 - 1) * jitter);
function pipeLagged(from, to) {
  // One ordered queue per direction (separate timers can fire out of order within a millisecond and corrupt frames).
  const queue = []; let timer = null, ended = false;
  const pump = () => {
    timer = null;
    while (queue.length && queue[0].at <= Date.now()) { const {chunk} = queue.shift(); if (!to.destroyed) to.write(chunk); }
    if (queue.length) timer = setTimeout(pump, Math.max(0, queue[0].at - Date.now()));
    else if (ended) to.end();
  };
  from.on('data', chunk => {
    const at = Math.max(queue.length ? queue[queue.length - 1].at : 0, Date.now() + oneWay());
    queue.push({at, chunk}); if (!timer) timer = setTimeout(pump, Math.max(0, at - Date.now()));
  });
  from.on('end', () => { ended = true; if (!timer) pump(); });
  from.on('error', () => to.destroy());
}
net.createServer(client => {
  const server = net.connect(+TP, TH);
  pipeLagged(client, server); pipeLagged(server, client);
  server.on('error', () => client.destroy());
}).listen(LISTEN, () => console.log(`lag proxy :${LISTEN} -> ${TH}:${TP}, rtt ${rtt} ms, jitter ±${jitter} ms`));
if (CONTROL) http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.searchParams.has('rtt')) rtt = +u.searchParams.get('rtt');
  if (u.searchParams.has('jitter')) jitter = +u.searchParams.get('jitter');
  res.end(JSON.stringify({rtt, jitter}));
}).listen(CONTROL);
