import { clamp, gauss, seeded } from '../util/random';

const G = 9.81;
const DEG = Math.PI / 180;

interface Section {
  length: number;
  turn: number;
  grade: number;
  name?: string;
}

const SECTIONS: Section[] = [
  { length: 50, turn: 0, grade: 0.02 },
  { length: 70, turn: 0, grade: 0.12 },
  { length: 42, turn: 60, grade: 0.11, name: 'Curve 1' },
  { length: 45, turn: 0, grade: 0.12 },
  { length: 46, turn: -90, grade: 0.1, name: 'Curve 2' },
  { length: 34, turn: 0, grade: 0.11 },
  { length: 42, turn: 80, grade: 0.1, name: 'Curve 3' },
  { length: 80, turn: 0, grade: 0.13 },
  { length: 52, turn: -100, grade: 0.1, name: 'Curve 4' },
  { length: 30, turn: 0, grade: 0.1 },
  { length: 32, turn: 70, grade: 0.1, name: 'Labyrinth' },
  { length: 32, turn: -70, grade: 0.1, name: 'Labyrinth' },
  { length: 32, turn: 70, grade: 0.1, name: 'Labyrinth' },
  { length: 60, turn: 0, grade: 0.12 },
  { length: 150, turn: -270, grade: 0.09, name: 'Kreisel' },
  { length: 70, turn: 0, grade: 0.11 },
  { length: 54, turn: 110, grade: 0.1, name: 'Curve 10' },
  { length: 45, turn: 0, grade: 0.1 },
  { length: 48, turn: -80, grade: 0.09, name: 'Curve 11' },
  { length: 90, turn: 0, grade: 0.1 },
  { length: 52, turn: 100, grade: 0.08, name: 'Tomtekurvan' },
  { length: 55, turn: 0, grade: 0.06 },
  { length: 44, turn: -70, grade: 0.05, name: 'Curve 13' },
  { length: 70, turn: 0, grade: 0.02 },
  { length: 130, turn: 0, grade: -0.12 },
];

export const START_MARK = 50;
export const LOAD_LINE = 40;

export interface Curve {
  start: number;
  end: number;
  name: string;
  dir: 1 | -1;
}

export interface Track {
  length: number;
  total: number;
  curvature: Float32Array;
  lineCurvature: Float32Array;
  grade: Float32Array;
  elevation: Float32Array;
  heading: Float32Array;
  px: Float32Array;
  pz: Float32Array;
  curves: Curve[];
  splits: number[];
}

function smooth(src: Float32Array, half: number, lead = 0): Float32Array {
  const out = new Float32Array(src.length);
  for (let i = 0; i < src.length; i++) {
    let sum = 0;
    let n = 0;
    for (let j = i + lead - half; j <= i + lead + half; j++) {
      sum += src[clamp(j, 0, src.length - 1)];
      n++;
    }
    out[i] = sum / n;
  }
  return out;
}

export function buildTrack(): Track {
  const total = SECTIONS.reduce((a, s) => a + s.length, 0);
  const n = total + 1;
  const raw = new Float32Array(n);
  const grade = new Float32Array(n);
  const curves: Curve[] = [];
  let at = 0;
  for (const sec of SECTIONS) {
    const k = (sec.turn * DEG) / sec.length;
    for (let i = 0; i < sec.length; i++) {
      raw[at + i] = k;
      grade[at + i] = sec.grade;
    }
    if (sec.name) curves.push({ start: at, end: at + sec.length, name: sec.name, dir: sec.turn > 0 ? 1 : -1 });
    at += sec.length;
  }
  raw[n - 1] = 0;
  grade[n - 1] = grade[n - 2];
  const curvature = smooth(raw, 6);
  const lineCurvature = smooth(raw, 9, 3);
  const smoothGrade = smooth(grade, 8);
  const heading = new Float32Array(n);
  const px = new Float32Array(n);
  const pz = new Float32Array(n);
  const elevation = new Float32Array(n);
  for (let i = 1; i < n; i++) {
    heading[i] = heading[i - 1] + curvature[i - 1];
    px[i] = px[i - 1] + Math.sin(heading[i]);
    pz[i] = pz[i - 1] + Math.cos(heading[i]);
    elevation[i] = elevation[i - 1] - smoothGrade[i - 1];
  }
  const length = total - SECTIONS[SECTIONS.length - 1].length;
  return {
    length,
    total,
    curvature,
    lineCurvature,
    grade: smoothGrade,
    elevation,
    heading,
    px,
    pz,
    curves,
    splits: [START_MARK, Math.round(length * 0.36), Math.round(length * 0.7)],
  };
}

export function sampleAt(arr: Float32Array, s: number): number {
  const p = clamp(s, 0, arr.length - 1.001);
  const i = Math.floor(p);
  return arr[i] + (arr[i + 1] - arr[i]) * (p - i);
}

export function curveAt(track: Track, s: number): Curve | null {
  return track.curves.find((c) => s >= c.start - 8 && s < c.end) ?? null;
}

export const BOB = {
  mu: 0.0062,
  drag: 0.00072,
  offline: 25,
  tolerance: 0.12,
  skid: 0.35,
  centrifugal: 0.04,
  line: 0.4,
  reach: 0.5,
  settle: 0.45,
  steer: 1.3,
  steerTau: 0.2,
  bump: 0.12,
  bounce: 0.7,
  bounceTau: 0.25,
  wallMin: 0.012,
  wallPerSpeed: 0.012,
};

export const PUSH = { stroke: 0.6, runMax: 11.5, mu: 0.012 };

export interface Sled {
  s: number;
  v: number;
  u: number;
  du: number;
  bounce: number;
  steer: number;
  loaded: boolean;
  topSpeed: number;
  wallHits: number;
}

export function newSled(): Sled {
  return { s: 0, v: 0, u: 0, du: 0, bounce: 0, steer: 0, loaded: false, topSpeed: 0, wallHits: 0 };
}

export function naturalLine(curvature: number, v: number): number {
  return -BOB.centrifugal * v * v * curvature;
}

export function idealLine(track: Track, s: number, v: number): number {
  const natural = naturalLine(sampleAt(track.lineCurvature, s), v);
  const height = Math.max(Math.abs(natural) * BOB.line, Math.abs(natural) - BOB.reach);
  return Math.sign(natural) * Math.min(0.85, height);
}

export function pushStroke(sled: Sled, quality = 1): void {
  sled.v += PUSH.stroke * quality * Math.max(0, 1 - sled.v / PUSH.runMax);
}

export function bumpAt(s: number, seed: number): number {
  return BOB.bump * (Math.sin(s * 0.29 + seed) * 0.6 + Math.sin(s * 0.71 + seed * 1.7) * 0.4);
}

export function stepSled(track: Track, sled: Sled, steerInput: number, seed: number, dt: number): number {
  const k = sampleAt(track.curvature, sled.s);
  const gr = sampleAt(track.grade, sled.s);
  const v = sled.v;
  if (!sled.loaded) {
    sled.v = Math.max(0, v + (G * gr - PUSH.mu * G) * dt);
    sled.s += sled.v * dt;
    return 0;
  }
  sled.steer += (steerInput - sled.steer) * Math.min(1, dt / BOB.steerTau);
  const off = sled.u - idealLine(track, sled.s, v);
  const normal = G + v * v * Math.abs(k);
  const miss = Math.max(0, Math.abs(off) - BOB.tolerance);
  const mu = BOB.mu * (1 + BOB.offline * miss * miss + BOB.skid * Math.abs(sled.steer));
  sled.v = Math.max(0.5, v + (G * gr - mu * normal - BOB.drag * v * v) * dt);
  sled.s += sled.v * dt;
  sled.topSpeed = Math.max(sled.topSpeed, sled.v);

  sled.bounce *= Math.exp(-dt / BOB.bounceTau);
  sled.du = (naturalLine(k, v) - sled.u) / BOB.settle + BOB.steer * sled.steer + bumpAt(sled.s, seed) + sled.bounce;
  sled.u += sled.du * dt;
  if (Math.abs(sled.u) < 1) return 0;
  const impact = Math.abs(sled.du);
  const side = Math.sign(sled.u);
  sled.u = side * 0.985;
  sled.bounce = -side * BOB.bounce * Math.min(2, 0.5 + impact * 0.5);
  sled.v *= 1 - Math.min(0.05, BOB.wallMin + BOB.wallPerSpeed * impact);
  sled.wallHits++;
  return impact;
}

export function botSteer(track: Track, sled: Sled, skill: number, rand: () => number = Math.random): number {
  const look = sled.s + sled.v * (0.15 + (1 - skill) * 0.25);
  const err = idealLine(track, look, sled.v) - sled.u + (1 - skill) * gauss(rand) * 0.12;
  const dead = 0.03 + (1 - skill) * 0.12;
  return err > dead ? 1 : err < -dead ? -1 : 0;
}

export interface RunResult {
  time: number;
  start: number;
  splits: number[];
  top: number;
  wallHits: number;
}

export function simulateRun(track: Track, skill: number, seed = 1): RunResult {
  const rand = seeded(seed * 97 + 13);
  const sled = newSled();
  const dt = 1 / 120;
  const strokeEvery = 1 / (5 + 4 * skill);
  let t = 0;
  let nextStroke = 0;
  let start = 0;
  const splits: number[] = [];
  let steer = 0;
  let nextDecision = 0;
  while (sled.s < track.length && t < 200) {
    if (!sled.loaded) {
      if (t >= nextStroke) {
        pushStroke(sled);
        nextStroke += strokeEvery;
      }
      if (sled.s >= LOAD_LINE - 3 + (1 - skill) * 2) {
        sled.loaded = true;
        sled.v *= 0.99;
      }
    } else if (t >= nextDecision) {
      steer = botSteer(track, sled, skill, rand);
      nextDecision = t + 0.05 + (1 - skill) * 0.12;
    }
    stepSled(track, sled, steer, seed, dt);
    t += dt;
    for (const mark of track.splits) {
      if (splits.length < track.splits.length && mark === track.splits[splits.length] && sled.s >= mark) splits.push(t);
    }
    if (!start && sled.s >= START_MARK) start = t;
  }
  return { time: t, start, splits, top: sled.topSpeed, wallHits: sled.wallHits };
}

export function cpuRunTime(reference: number, perf: number): number {
  return reference * (1 + (96 - perf) * 0.0025) + gauss() * 0.12;
}

export function cpuStartTime(reference: number, perf: number): number {
  return reference * (1 + (96 - perf) * 0.006) + gauss() * 0.04;
}
