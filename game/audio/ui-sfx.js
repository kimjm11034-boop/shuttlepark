// Shared lightweight Web Audio SFX for Shuttle Park (12-14):
//   doorOpen    (#4 Arcade Cozy Open)      score       (SC1 Switch Clean Bell)
//   matchEnd    (MT1 Switch Victory Brass) netHit / floorBounce (CT5 Minimal Pro Broadcast)
//   shopBuy / rankUp / click               (UI1 Cozy Wood & Gold Coin)
// Zero external asset weight; respects the player's volume setting (0..1).

export function createUiSfx() {
  let ctx = null, noiseBuf = null, lastClickAt = 0;

  function ensure() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ctx) ctx = new AC();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      if (!noiseBuf) {
        noiseBuf = ctx.createBuffer(2, ctx.sampleRate, ctx.sampleRate);
        for (let ch = 0; ch < 2; ch++) {
          const d = noiseBuf.getChannelData(ch);
          for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
      }
      return ctx;
    } catch { return null; }
  }

  function prime() { ensure(); }

  function bus(vol, scale = 0.78) {
    const v = Number.isFinite(vol) ? Math.max(0, Math.min(1, vol)) : 0.8;
    if (v <= 0.01) return null;
    const c = ensure();
    if (!c) return null;
    const g = c.createGain();
    g.gain.value = v * scale;
    g.connect(c.destination);
    return { c, g, t: c.currentTime + 0.015 };
  }

  function cleanup(g, ms) {
    setTimeout(() => { try { g.disconnect(); } catch {} }, ms);
  }

  function tone(c, out, at, { type = 'sine', f0, f1 = 0, gain = 0.18, attack = 0.004, decay = 0.18, pan = 0 }) {
    const o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner();
    o.type = type; o.frequency.setValueAtTime(f0, at);
    if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + attack + decay);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(gain, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    p.pan.value = pan;
    o.connect(g).connect(p).connect(out);
    o.start(at); o.stop(at + attack + decay + 0.03);
    o.onended = () => { o.disconnect(); g.disconnect(); p.disconnect(); };
  }

  function bell(c, out, at, f, gain = 0.16, decay = 0.42, pan = 0) {
    tone(c, out, at, { type: 'sine', f0: f, gain, decay, pan });
    tone(c, out, at, { type: 'triangle', f0: f * 2, gain: gain * 0.28, decay: decay * 0.65, pan });
    tone(c, out, at, { type: 'sine', f0: f * 3, gain: gain * 0.10, decay: decay * 0.35, pan });
  }

  function marimba(c, out, at, f, gain = 0.20, decay = 0.22, pan = 0) {
    tone(c, out, at, { type: 'sine', f0: f, gain, attack: 0.002, decay, pan });
    tone(c, out, at, { type: 'sine', f0: f * 4, gain: gain * 0.22, attack: 0.001, decay: decay * 0.25, pan });
  }

  function brass(c, out, at, f, gain = 0.14, decay = 0.38, pan = 0) {
    const o = c.createOscillator(), flt = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f, at);
    flt.type = 'lowpass'; flt.frequency.setValueAtTime(f * 1.4, at);
    flt.frequency.exponentialRampToValueAtTime(Math.min(6000, f * 4.5), at + 0.045);
    flt.frequency.exponentialRampToValueAtTime(f * 1.8, at + decay);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(gain, at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    p.pan.value = pan;
    o.connect(flt).connect(g).connect(p).connect(out);
    o.start(at); o.stop(at + decay + 0.04);
    o.onended = () => { o.disconnect(); flt.disconnect(); g.disconnect(); p.disconnect(); };
  }

  function noise(c, out, at, { filterType = 'bandpass', f0 = 1800, f1 = 0, q = 1.5, gain = 0.18, attack = 0.004, decay = 0.12, panStart = 0, panEnd = 0 }) {
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner();
    s.buffer = noiseBuf; f.type = filterType; f.Q.value = q; f.frequency.setValueAtTime(f0, at);
    if (f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + attack + decay);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(gain, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    p.pan.setValueAtTime(panStart, at);
    if (panEnd !== panStart) p.pan.linearRampToValueAtTime(panEnd, at + attack + decay);
    s.connect(f).connect(g).connect(p).connect(out);
    s.start(at); s.stop(at + attack + decay + 0.04);
    s.onended = () => { s.disconnect(); f.disconnect(); g.disconnect(); p.disconnect(); };
  }

  // #4 Arcade Cozy Open (door opening animation)
  function doorOpen(vol) {
    const b = bus(vol, 0.72); if (!b) return;
    const { c, g, t } = b;
    tone(c, g, t, { type: 'sine', f0: 620, f1: 290, gain: 0.24, attack: 0.002, decay: 0.05 });
    noise(c, g, t + 0.04, { filterType: 'bandpass', f0: 580, f1: 1850, q: 1.4, gain: 0.15, attack: 0.08, decay: 0.50, panStart: -0.3, panEnd: 0.3 });
    for (const [off, f, gn, pan] of [[0.14, 523.25, 0.16, -0.2], [0.24, 659.25, 0.16, 0], [0.34, 783.99, 0.17, 0.2], [0.46, 1046.5, 0.14, 0]]) {
      tone(c, g, t + off, { type: 'triangle', f0: f, gain: gn, attack: 0.005, decay: 0.52, pan });
      tone(c, g, t + off, { type: 'sine', f0: f * 2, gain: gn * 0.25, attack: 0.004, decay: 0.36, pan });
    }
    cleanup(g, 1300);
  }

  // SC1 Switch Clean Bell (point won / lost)
  function score(wonPoint, vol) {
    const b = bus(vol, 0.72); if (!b) return;
    const { c, g, t } = b;
    if (wonPoint) {
      bell(c, g, t, 783.99, 0.16, 0.22, -0.1);
      bell(c, g, t + 0.09, 1046.5, 0.20, 0.36, 0.1);
    } else {
      tone(c, g, t, { type: 'triangle', f0: 440, f1: 392, gain: 0.16, decay: 0.16 });
      tone(c, g, t + 0.12, { type: 'triangle', f0: 349.2, f1: 311, gain: 0.15, decay: 0.24 });
    }
    cleanup(g, 700);
  }

  // MT1 Switch Victory Brass (match win / loss fanfare)
  function matchEnd(wonMatch, vol) {
    const b = bus(vol, 0.78); if (!b) return;
    const { c, g, t } = b;
    if (wonMatch) {
      for (const [o, f, d] of [[0, 523.25, 0.16], [0.11, 659.25, 0.16], [0.22, 783.99, 0.18], [0.34, 1046.5, 0.65]]) {
        brass(c, g, t + o, f, 0.13, d + 0.15);
        bell(c, g, t + o, f * 2, 0.08, d + 0.20);
      }
      brass(c, g, t + 0.34, 523.25, 0.10, 0.72, -0.25);
      brass(c, g, t + 0.34, 659.25, 0.10, 0.72, 0.25);
    } else {
      for (const [o, f, d] of [[0, 440, 0.24], [0.20, 392, 0.24], [0.40, 349.23, 0.26], [0.62, 329.63, 0.58]]) {
        tone(c, g, t + o, { type: 'triangle', f0: f, gain: 0.15, attack: 0.015, decay: d });
      }
    }
    cleanup(g, 1600);
  }

  // CT5 Minimal Pro Broadcast (net fault & floor bounce IN/OUT)
  function netHit(vol) {
    const b = bus(vol, 0.78); if (!b) return;
    const { c, g, t } = b;
    noise(c, g, t, { filterType: 'bandpass', f0: 2400, f1: 1400, q: 2.2, gain: 0.14, attack: 0.002, decay: 0.08 });
    tone(c, g, t, { type: 'sine', f0: 160, f1: 85, gain: 0.14, decay: 0.06 });
    cleanup(g, 250);
  }

  function floorBounce(isIn, vol) {
    const b = bus(vol, 0.78); if (!b) return;
    const { c, g, t } = b;
    if (isIn) {
      tone(c, g, t, { type: 'sine', f0: 280, f1: 145, gain: 0.18, attack: 0.001, decay: 0.045 });
    } else {
      tone(c, g, t, { type: 'sine', f0: 330, f1: 294, gain: 0.14, decay: 0.14 });
    }
    cleanup(g, 300);
  }

  // UI1 Cozy Wood & Gold Coin (shop purchase, promotion, UI button click)
  function shopBuy(vol) {
    const b = bus(vol, 0.78); if (!b) return;
    const { c, g, t } = b;
    bell(c, g, t, 2093, 0.14, 0.22, -0.15);
    bell(c, g, t + 0.055, 2637, 0.16, 0.34, 0.15);
    marimba(c, g, t + 0.02, 1046.5, 0.14, 0.16);
    cleanup(g, 600);
  }

  function rankUp(vol) {
    const b = bus(vol, 0.80); if (!b) return;
    const { c, g, t } = b;
    [[0, 523.25], [0.09, 659.25], [0.18, 783.99], [0.28, 1046.5], [0.40, 1318.5]].forEach(([o, f], i) => {
      marimba(c, g, t + o, f, 0.18, i === 4 ? 0.55 : 0.24);
      bell(c, g, t + o, f, 0.11, i === 4 ? 0.78 : 0.30, (i - 2) * 0.15);
    });
    cleanup(g, 1500);
  }

  function click(vol) {
    const now = performance.now();
    if (now - lastClickAt < 45) return;
    lastClickAt = now;
    const b = bus(vol, 0.52); if (!b) return;
    const { c, g, t } = b;
    marimba(c, g, t, 680, 0.18, 0.045);
    tone(c, g, t, { type: 'sine', f0: 980, f1: 540, gain: 0.09, attack: 0.001, decay: 0.028 });
    cleanup(g, 160);
  }

  return { prime, doorOpen, score, matchEnd, netHit, floorBounce, shopBuy, rankUp, click };
}

export function bindUiClickSfx(getVol, sfx) {
  if (typeof document === 'undefined') return;
  const unlock = () => sfx.prime();
  document.addEventListener('pointerdown', unlock, { once: true, passive: true });
  document.addEventListener('keydown', unlock, { once: true, passive: true });
  document.addEventListener('click', (e) => {
    const target = e.target?.closest?.('button, [role="button"], .sign, .hit, summary');
    if (!target || target.disabled) return;
    // Skip gameplay touch controls (mobile swing/dash/jump pad) so court controls stay crisp & silent.
    if (target.closest('#pad, #stick, .touch-controls, [data-no-click-sfx]')) return;
    sfx.click(getVol());
  }, { passive: true });
}
