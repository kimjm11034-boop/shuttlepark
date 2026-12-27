// 온라인 넷코드 지터 측정 및 적응형 보간 버퍼 (2026-12-12, Track E-3):
//   - RFC 3550 방식의 패킷 도착 간격 지터 EWMA(ms) 계산
//   - 저지터(LAN/광랜)에서는 32ms 최소 지연을 유지하고, 고지터/우회 경로(예: LAX 160ms+ 모바일 LTE)에서는
//     보간 버퍼를 최대 110ms(실시간 TCP 스톨 구간에서는 최대 220ms)까지 부드럽게 확장해 원격 선수 끊김·순간이동을 방지한다.
//   - 이동 중에도 미세 오차(0.25~1.6m)를 완만히 수렴시켜 멈출 때 갑자기 끌리는 현상을 완화한다.

export const MIN_INTERP_SEC = 0.032;
export const MAX_INTERP_SEC = 0.110;
export const MAX_STALL_INTERP_SEC = 0.220;
export const SNAP_INTERVAL_MS = 1000 / 60; // Room SNAP_MS = 16.67ms (60Hz)

// Update RFC 3550 inter-arrival jitter EWMA (in ms) from consecutive snapshot arrival timestamps.
// Large gaps (> 250ms, e.g. tab switch or reconnect) do not poison the base EWMA, while active TCP stalls
// (100..1200ms) temporarily raise `state.stallMs` so the interpolation buffer absorbs trans-Pacific bursts cleanly.
export function updateJitter(state, arrivalMs, expectedGapMs = SNAP_INTERVAL_MS) {
  if (state.lastArrival != null) {
    const gap = arrivalMs - state.lastArrival;
    const expect = Number.isFinite(expectedGapMs) && expectedGapMs > 0 && expectedGapMs < 250 ? expectedGapMs : SNAP_INTERVAL_MS;
    if (gap > 0 && gap < 250) {
      const dev = Math.abs(gap - expect);
      state.jitter = state.jitter == null ? dev : state.jitter + (dev - state.jitter) / 16;
    }
    if (gap >= 100 && gap < 1200) {
      const boost = Math.min(110, (gap - 80) * 0.35);
      state.stallMs = Math.max(state.stallMs ?? 0, boost);
    } else if ((state.stallMs ?? 0) > 0) {
      state.stallMs = Math.max(0, state.stallMs * 0.985 - 0.15);
    }
  }
  state.lastArrival = arrivalMs;
  return state.jitter ?? 0;
}

// Compute adaptive interpolation delay in seconds from measured jitter (ms) and optional active TCP stall boost (ms).
// Clean network (jitter <= 4ms, stallMs = 0) stays pinned at MIN_INTERP_SEC (32ms); noisy links expand up to
// MAX_INTERP_SEC (110ms), and active TCP stall bursts smoothly expand up to MAX_STALL_INTERP_SEC (220ms).
export function interpDelay(jitterMs, stallMs = 0) {
  const excess = Math.max(0, (Number(jitterMs) || 0) - 4);
  const base = Math.min(MAX_INTERP_SEC, Math.max(MIN_INTERP_SEC, MIN_INTERP_SEC + (excess * 2) / 1000));
  const extra = Math.max(0, Number(stallMs) || 0) / 1000;
  return Math.min(MAX_STALL_INTERP_SEC, base + extra);
}

// Smoothly pull local predicted coordinates toward authoritative server coordinates.
// - Stopped: faster settle (rate 9/s)
// - Moving with small drift (<= 0.25m): leave local prediction untouched for crisp input feel
// - Moving with moderate drift (0.25..1.6m): gentle convergence (rate 2.5/s) to avoid hitting hard snap
export function reconcilePosition(local, auth, dt, moving) {
  const dx = auth.x - local.x, dy = auth.y - local.y;
  const dist = Math.hypot(dx, dy);
  if (!Number.isFinite(dist) || dist < 1e-4) return local;
  if (!moving) {
    const k = 1 - Math.exp(-dt * 9);
    return { x: local.x + dx * k, y: local.y + dy * k };
  }
  if (dist <= 0.25) return local;
  const k = 1 - Math.exp(-dt * 2.5);
  return { x: local.x + dx * k, y: local.y + dy * k };
}

// Lag-aware reconciliation (12-15, user: "멀티에서 선수 이동 속도가 싱글만큼 안 나옴"). The room's position for me is
// my own position from about one round trip ago, so comparing it with where I am NOW reads as "I am ahead" whenever I
// run, and pulling me back cost 21% of the speed at 160 ms and 35% at 300 ms (tests/netcode-perf.test.mjs). Compare it
// with where I was then (`past`, from my own trail) instead: the error is only real disagreement (a rejected move, a
// collision), and that is what gets corrected - slowly while moving, faster once stopped. A correction is spread over
// time (exponential), so with the error repeating until the next snapshot it never overshoots.
export const LAG_DEADZONE_MOVING = 0.2, LAG_DEADZONE_STOPPED = 0.03;
export function reconcileLagged(local, auth, past, dt, moving) {
  const ex = auth.x - past.x, ey = auth.y - past.y, err = Math.hypot(ex, ey);
  if (!Number.isFinite(err) || err <= (moving ? LAG_DEADZONE_MOVING : LAG_DEADZONE_STOPPED)) return local;
  const k = 1 - Math.exp(-dt * (moving ? 2.5 : 6));
  return {x: local.x + ex * k, y: local.y + ey * k};
}
// The local position at `when` (performance.now ms) from a trail of {t, x, y}, oldest first.
export function trailAt(trail, when) {
  if (!trail.length) return null;
  let i = trail.length - 1;
  while (i > 0 && trail[i].t > when) i--;
  return trail[i];
}
