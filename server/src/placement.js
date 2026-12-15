import {wsBase} from './tickets.js';
// Room placement (12-15, user: "멀티가 여전히 렉"). A room's Durable Object is created once, near the locationHint given
// on its first use, and every player's WebSocket travels: device -> the Cloudflare edge the ISP routes them to -> the
// room -> back. Measured from Korea (Korea Telecom, 12-15): the edge is LAX, and the round trip to a room in Seoul (apac)
// is ~294 ms (Korea -> LA -> Seoul -> LA -> Korea), to a room near LA (wnam) ~160 ms. Players whose ISP reaches an
// Asian edge (ICN/NRT/...) get a few tens of ms from an apac room. So the room goes where the WORST player is best off.
// The edge each player enters at comes from their own direct WebSocket / request (`request.cf.colo`); Vercel-proxied
// HTTP calls enter at ICN from Vercel's Seoul servers and say nothing about the player.
const ASIA = new Set(['ICN', 'NRT', 'KIX', 'FUK', 'OKA', 'HND', 'HKG', 'TPE', 'KHH', 'SIN', 'MNL', 'BKK', 'KUL', 'CGK', 'SGN', 'HAN', 'MFM', 'CEB', 'PNH', 'RGN']);
const US_WEST = new Set(['LAX', 'SJC', 'SFO', 'SEA', 'PDX', 'LAS', 'PHX', 'DEN', 'SLC', 'SAN', 'SMF', 'HNL', 'YVR', 'OAK', 'BUR', 'ONT', 'FAT']);
// Round trip (ms) from a Korean player entering at that edge group to a room in each region (measured / estimated 12-15).
export const ROUND_TRIP = {
  asia: {apac: 40, wnam: 160},
  usWest: {apac: 300, wnam: 165},
  other: {apac: 90, wnam: 170},
};
export const edgeGroup = colo => (ASIA.has(colo) ? 'asia' : US_WEST.has(colo) ? 'usWest' : 'other');
// The region whose slowest player has the shortest round trip; apac on a tie or with nothing known.
export function regionFor(edges) {
  const known = (edges ?? []).filter(e => typeof e === 'string' && /^[A-Z]{3}$/.test(e));
  if (!known.length) return 'apac';
  let best = 'apac', bestCost = Infinity;
  for (const region of ['apac', 'wnam']) {
    const cost = Math.max(...known.map(e => ROUND_TRIP[edgeGroup(e)][region]));
    if (cost < bestCost) { best = region; bestCost = cost; }
  }
  return best;
}
export const placeRoom = edges => ({locationHint: regionFor(edges)});

// Only the operator can set this origin. Park, accounts and ranking keep their own paths.
export function matchSocketBase(requestUrl, env) {
  if (!env.SEOUL_RELAY_ORIGIN) return wsBase(requestUrl);
  const origin = new URL(env.SEOUL_RELAY_ORIGIN);
  if (origin.protocol !== 'https:' || origin.pathname !== '/' || origin.username || origin.password || origin.search || origin.hash)
    throw new Error('Invalid SEOUL_RELAY_ORIGIN');
  return wsBase(origin);
}
// 12-16: with the relay on, every match address also comes with the Worker's own address (wsDirect). A client whose
// relay connection does not open (VM down, blocked network) goes straight to the Worker instead (online.js).
export const directSocket = (requestUrl, env, path) => (env.SEOUL_RELAY_ORIGIN ? {wsDirect: wsBase(requestUrl) + path} : {});
