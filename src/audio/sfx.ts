let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;

function audio(): { ctx: AudioContext; out: GainNode } | null {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
  return { ctx, out: master! };
}

export function unlockAudio(): void {
  audio();
}

export function toggleMute(): boolean {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted(): boolean {
  return muted;
}

function tone(freq: number, duration: number, type: OscillatorType, volume: number, delay = 0, slideTo?: number) {
  const a = audio();
  if (!a) return;
  const t0 = a.ctx.currentTime + delay;
  const osc = a.ctx.createOscillator();
  const gain = a.ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain).connect(a.out);
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

function noise(duration: number, volume: number, filterFreq: number, q = 1, delay = 0) {
  const a = audio();
  if (!a) return;
  const t0 = a.ctx.currentTime + delay;
  const len = Math.floor(a.ctx.sampleRate * duration);
  const buffer = a.ctx.createBuffer(1, len, a.ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
  const src = a.ctx.createBufferSource();
  src.buffer = buffer;
  const filter = a.ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  filter.Q.value = q;
  const gain = a.ctx.createGain();
  gain.gain.value = volume;
  src.connect(filter).connect(gain).connect(a.out);
  src.start(t0);
}

export const sfx = {
  click: () => tone(660, 0.06, 'triangle', 0.15),
  beep: () => tone(880, 0.18, 'square', 0.12),
  go: () => tone(1320, 0.45, 'square', 0.14),
  push: (quality: number) => noise(0.08, 0.05 + quality * 0.07, 2500 + quality * 1500, 0.7),
  stumble: () => tone(180, 0.18, 'sawtooth', 0.12, 0, 90),
  shot: () => {
    noise(0.25, 0.9, 900, 0.6);
    tone(110, 0.12, 'sine', 0.4, 0, 50);
  },
  hit: () => {
    tone(1900, 0.5, 'sine', 0.18, 0.06);
    tone(2860, 0.35, 'sine', 0.08, 0.06);
  },
  miss: () => noise(0.12, 0.25, 300, 1, 0.06),
  heartbeat: (volume: number) => {
    tone(58, 0.12, 'sine', volume);
    tone(52, 0.12, 'sine', volume * 0.7, 0.16);
  },
  cheer: () => {
    for (let i = 0; i < 6; i++) noise(1.4, 0.08, 1200 + i * 300, 0.4, i * 0.12);
  },
  fanfare: () => {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', 0.15, i * 0.14));
  },
};
