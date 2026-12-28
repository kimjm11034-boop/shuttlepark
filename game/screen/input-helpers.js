// Shared movement, post-shot continuation, and 8-way / diagonal dash helpers for PC keyboard and mobile touch.
// Used by game/screen/match.js and unit-tested directly across desktop and mobile scenarios.

export const SHOT_STILL_MS = 110;   // brief lock through contact (65 ms) + impact follow; never locks held keys until keyup
export const TAP_DASH_MS = 280;     // double-tap window per direction key (tap dash mode)
export const DIAG_PAIR_MS = 140;    // recent orthogonal arrow window for simultaneous diagonal double-taps
export const DASH_STEER_S = 0.08;   // early dash window (match s) where an orthogonal key upgrades straight -> diagonal

export const STICK_ARM_MAG = 0.48;  // mobile joystick return threshold to re-arm dash
export const STICK_PUSH_MAG = 0.66; // mobile joystick outer push threshold (comfortable for diagonal corners)
export const STICK_DASH_MS = 360;   // mobile double-push time window
export const STICK_DASH_DOT = 0.62; // cosine similarity for same-direction double-push (~52 deg tolerance)

const DIRS = { up: [0, 1], down: [0, -1], left: [-1, 0], right: [1, 0] };

export function heldDirection(keys, mk) {
  const on = k => mk[k].some(c => keys.has(c));
  const x = Number(on('right')) - Number(on('left'));
  const y = Number(on('up')) - Number(on('down'));
  const n = Math.hypot(x, y);
  return n ? { x: x / n, y: y / n, rawX: x, rawY: y } : null;
}

// Compute a normalized 8-way direction for a double-tapped key: combines the tapped axis with any currently held
// direction keys and any orthogonal key tapped within DIAG_PAIR_MS (so tapping ↑+→ twice together dashes diagonally).
export function tapDashDirection(action, keys, mk, recentActionAt, now) {
  const base = DIRS[action];
  if (!base) return null;
  let x = base[0], y = base[1];
  const on = k => mk[k].some(c => keys.has(c));
  if (x === 0) x = Number(on('right')) - Number(on('left'));
  if (y === 0) y = Number(on('up')) - Number(on('down'));
  if (x === 0) {
    const r = now - (recentActionAt.get('right') ?? -1e9) <= DIAG_PAIR_MS;
    const l = now - (recentActionAt.get('left') ?? -1e9) <= DIAG_PAIR_MS;
    if (r !== l) x = r ? 1 : -1;
  }
  if (y === 0) {
    const u = now - (recentActionAt.get('up') ?? -1e9) <= DIAG_PAIR_MS;
    const d = now - (recentActionAt.get('down') ?? -1e9) <= DIAG_PAIR_MS;
    if (u !== d) y = u ? 1 : -1;
  }
  const n = Math.hypot(x, y);
  return n ? { x: x / n, y: y / n } : null;
}

// Upgrade a straight dash to diagonal if an orthogonal key is added within DASH_STEER_S of dash start
// (handles pressing Shift + ↑ + → slightly out of order).
export function steerDashVector(dash, now, keys, mk) {
  if (!Number.isFinite(dash.start) || now < dash.start || now - dash.start > DASH_STEER_S) return false;
  const h = heldDirection(keys, mk);
  if (!h || !h.rawX || !h.rawY) return false;
  // Only upgrade when the held diagonal shares a component with the started dash (never reverse mid-dash).
  if (h.x * dash.x + h.y * dash.y < 0.45) return false;
  dash.x = h.x; dash.y = h.y;
  return true;
}

// Mobile joystick double-push detector: supports 360-degree / diagonal double pushes with relaxed re-arming.
export function updateStickDash(stick, x, y, now) {
  const m = Math.hypot(x, y);
  if (m < STICK_ARM_MAG) stick.armed = true;
  if (m > STICK_PUSH_MAG && stick.armed) {
    stick.armed = false;
    const d = { x: x / m, y: -y / m };
    const prev = stick.push;
    if (prev && now - prev.t < STICK_DASH_MS && d.x * prev.d.x + d.y * prev.d.y > STICK_DASH_DOT) {
      stick.push = null;
      return d;
    }
    stick.push = { t: now, d };
  }
  return null;
}
