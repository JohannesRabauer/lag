// All sound is synthesised. An order "ticks" when sent and "tocks" when it arrives,
// so the delay can be heard as well as seen.
let ctx = null, out = null, noise = null, muted = false;

export function setMuted(m) { muted = m; if (out) out.gain.value = m ? 0 : 0.5; }

export function unlock() {
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const squash = ctx.createDynamicsCompressor();
      out = ctx.createGain();
      out.gain.value = muted ? 0 : 0.5;
      out.connect(squash).connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
  } catch { ctx = null; }
}

function tone(f, len, { type = 'triangle', vol = 0.3, to = f, at = 0 } = {}) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + len + 0.02);
}

function hiss(len, freq, vol) {
  if (!ctx || muted) return;
  const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise;
  f.type = 'lowpass';
  f.frequency.setValueAtTime(freq, t);
  f.frequency.exponentialRampToValueAtTime(80, t + len);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(f).connect(g).connect(out);
  s.start(t);
  s.stop(t + len);
}

export const play = {
  sent: (p) => { tone(p ? 700 : 880, 0.07, { vol: 0.25 }); tone(p ? 1400 : 1760, 0.04, { vol: 0.08, type: 'sine' }); },
  obey: (p) => tone(p ? 350 : 440, 0.12, { vol: 0.28, type: 'sine' }),
  launch: () => { hiss(0.35, 1800, 0.18); tone(180, 0.3, { to: 420, vol: 0.14 }); },
  swallowed: () => { tone(200, 0.16, { to: 70, vol: 0.35, type: 'sine' }); hiss(0.1, 500, 0.2); },
  stolen: () => { tone(900, 0.09, { to: 600, vol: 0.2, type: 'square' }); tone(600, 0.14, { to: 300, vol: 0.2, type: 'square', at: 0.09 }); },
  // Every further disc aboard sounds a step higher: greed you can hear.
  gem: (count) => { const f = 523 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21][Math.min(9, count - 1)] / 12); tone(f, 0.12, { vol: 0.25 }); tone(f * 1.5, 0.2, { vol: 0.2, at: 0.06 }); },
  bank: (n) => { for (let i = 0; i < Math.min(6, n + 2); i++) tone([392, 494, 587, 784, 988, 1175][i], 0.22, { vol: 0.24, at: i * 0.07 }); },
  relay: () => { tone(330, 0.12, { vol: 0.22 }); tone(660, 0.25, { vol: 0.2, at: 0.08, type: 'sine' }); },
  relayGone: () => tone(440, 0.25, { to: 220, vol: 0.12, type: 'sine' }),
  crash: () => { hiss(0.7, 2400, 0.5); tone(130, 0.5, { to: 40, vol: 0.4, type: 'sawtooth' }); },
  low: () => tone(1200, 0.05, { vol: 0.12, type: 'square' }),
  alarm: (p) => tone(p ? 820 : 980, 0.05, { vol: 0.12, type: 'square' }),
  soon: () => { for (const at of [0, 0.16]) tone(740, 0.1, { vol: 0.16, at }); },
  storm: () => { hiss(1.6, 900, 0.2); tone(110, 1.2, { to: 220, vol: 0.16, type: 'sine' }); },
  save: () => { tone(330, 0.1, { to: 660, vol: 0.28 }); tone(990, 0.28, { vol: 0.24, at: 0.1 }); tone(1320, 0.3, { vol: 0.12, at: 0.16, type: 'sine' }); },
  tapped: () => { tone(500, 0.1, { to: 760, vol: 0.2, type: 'square' }); tone(760, 0.12, { to: 420, vol: 0.18, type: 'square', at: 0.1 }); },
  spyDown: () => { hiss(0.4, 2000, 0.35); tone(200, 0.3, { to: 60, vol: 0.3 }); tone(784, 0.25, { vol: 0.22, at: 0.15 }); },
  wreck: () => { [440, 554, 659].forEach((q, i) => tone(q, 0.16, { vol: 0.22, at: i * 0.05 })); },
  extra: () => { [523, 659, 784, 1047].forEach((q, i) => tone(q, 0.2, { vol: 0.22, at: 0.4 + i * 0.09 })); },
  final: () => { for (const at of [0, 0.18, 0.36]) tone(at > 0.3 ? 880 : 587, 0.15, { vol: 0.24, at }); },
  goal: () => { [659, 784, 988].forEach((q, i) => tone(q, 0.18, { vol: 0.18, at: 0.12 + i * 0.1, type: 'sine' })); },
  shatter: () => { hiss(0.25, 3000, 0.35); tone(300, 0.12, { to: 90, vol: 0.28 }); },
  bump: () => { tone(160, 0.16, { to: 420, vol: 0.32 }); tone(420, 0.18, { to: 300, vol: 0.2, at: 0.12 }); },
  hold: () => tone(300, 0.08, { to: 240, vol: 0.16 }),
  choice: () => { [392, 523, 659, 784, 1047].forEach((q, i) => tone(q, 0.26, { vol: 0.22, at: i * 0.08 })); },
  fit: () => { tone(220, 0.06, { vol: 0.26, type: 'square' }); tone(330, 0.09, { vol: 0.22, type: 'square', at: 0.09 }); },
  over: () => { tone(392, 0.25, { vol: 0.22 }); tone(330, 0.25, { vol: 0.22, at: 0.2 }); tone(262, 0.5, { vol: 0.24, at: 0.4 }); },
};
