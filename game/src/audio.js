// Tiny WebAudio synth — no audio files, no network.
let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, { type = 'sine', gain = 0.12, slideTo = null, delay = 0 } = {}) {
  if (muted) return;
  const a = ac();
  if (!a) return;
  const t0 = a.currentTime + delay;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(dur, { gain = 0.1, from = 1200, to = 300, delay = 0 } = {}) {
  if (muted) return;
  const a = ac();
  if (!a) return;
  const t0 = a.currentTime + delay;
  const len = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource();
  src.buffer = buf;
  const filter = a.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(from, t0);
  filter.frequency.exponentialRampToValueAtTime(Math.max(60, to), t0 + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(a.destination);
  src.start(t0);
}

export const sfx = {
  cast()   { noise(0.35, { gain: 0.07, from: 2400, to: 500 }); },
  splash() { noise(0.28, { gain: 0.13, from: 900, to: 220 }); tone(320, 0.18, { slideTo: 140, gain: 0.05 }); },
  plip()   { tone(880, 0.12, { slideTo: 1320, gain: 0.1 }); tone(1320, 0.16, { delay: 0.09, gain: 0.09 }); },
  strike() { noise(0.16, { gain: 0.12, from: 1600, to: 400 }); tone(520, 0.14, { slideTo: 780, gain: 0.08 }); },
  reel()   { tone(1900 + Math.random() * 500, 0.03, { type: 'square', gain: 0.018 }); },
  snap()   { noise(0.12, { gain: 0.16, from: 3200, to: 900 }); tone(240, 0.3, { slideTo: 90, gain: 0.09 }); },
  escape() { tone(620, 0.35, { slideTo: 300, gain: 0.07 }); },
  coin()   { tone(1568, 0.1, { gain: 0.07 }); tone(2093, 0.22, { delay: 0.08, gain: 0.07 }); },
  catchJingle(legendary) {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, { delay: i * 0.1, gain: 0.09 }));
    if (legendary) [1319, 1568, 2093].forEach((f, i) => tone(f, 0.4, { delay: 0.42 + i * 0.11, gain: 0.08 }));
  },
  buy()    { tone(988, 0.09, { gain: 0.08 }); tone(1319, 0.18, { delay: 0.07, gain: 0.08 }); },
  denied() { tone(220, 0.16, { type: 'triangle', gain: 0.08 }); },
};
