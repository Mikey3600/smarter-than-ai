// Synth SFX (no audio files) + haptics. All fake-coin feedback; respects mute flag passed in.
let ctx;
const tone = (f, t0, dur, type = 'triangle', vol = 0.06, slideTo) => {
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(ctx.destination); o.start(t0); o.stop(t0 + dur + 0.02);
};
const PATTERNS = {
  tick: (t) => tone(900, t, 0.04, 'square', 0.025),
  right: (t) => { tone(660, t, 0.16); tone(880, t + 0.1, 0.22); },
  streak: (t) => [660, 784, 988, 1175].forEach((f, i) => tone(f, t + i * 0.07, 0.2)),
  wrong: (t) => tone(260, t, 0.35, 'sawtooth', 0.06, 90),
  timeout: (t) => { tone(200, t, 0.2, 'sawtooth'); tone(140, t + 0.18, 0.3, 'sawtooth'); },
  rank: (t) => [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.11, 0.3)),
  rankdown: (t) => [392, 330, 262, 196].forEach((f, i) => tone(f, t + i * 0.13, 0.3, 'sawtooth', 0.05)),
  bust: (t) => tone(400, t, 0.9, 'sawtooth', 0.07, 50),
};
export function sfx(kind, muted) {
  if (!muted) {
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
      PATTERNS[kind]?.(ctx.currentTime);
    } catch { /* audio unavailable */ }
  }
}
const HAPTIC = { right: 25, streak: [20, 30, 20, 30, 40], wrong: [70, 40, 70], timeout: [120], rank: [30, 40, 30, 40, 80], rankdown: [100, 50, 100], bust: [200] };
export const haptic = (kind) => { try { navigator.vibrate?.(HAPTIC[kind]); } catch { /* ignore */ } };
