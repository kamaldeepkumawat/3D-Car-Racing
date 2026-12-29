// Synthesised sound, so the project ships without audio files.
let ctx, engine, gain, muted = false;

export function initAudio() {
  if (ctx) return ctx.resume();
  ctx = new AudioContext();
  engine = ctx.createOscillator();
  engine.type = 'sawtooth';
  const filter = ctx.createBiquadFilter();
  filter.frequency.value = 600;
  gain = ctx.createGain();
  gain.gain.value = 0;
  engine.connect(filter).connect(gain).connect(ctx.destination);
  engine.start();
}

export function engineSound(speed, on) {
  if (!ctx) return;
  const gear = (Math.abs(speed) % 17) / 17;
  engine.frequency.setTargetAtTime(55 + Math.abs(speed) * 1.2 + gear * 60, ctx.currentTime, 0.05);
  gain.gain.setTargetAtTime(on && !muted ? 0.05 : 0, ctx.currentTime, 0.05);
}

export function beep(freq, duration = 0.2) {
  if (!ctx || muted) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.15, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
  o.connect(g).connect(ctx.destination);
  o.start();
  o.stop(ctx.currentTime + duration);
}

export const toggleMute = () => (muted = !muted);
