import { clamp, gauss } from '../util/random';

export const RACE_LENGTH = 500;
const G = 9.81;

export interface TrackSegment {
  start: number;
  end: number;
  radius: number;
}

export const SEGMENTS: TrackSegment[] = [
  { start: 0, end: 100, radius: 0 },
  { start: 100, end: 190, radius: 26 },
  { start: 190, end: 305, radius: 0 },
  { start: 305, end: 395, radius: 29 },
  { start: 395, end: RACE_LENGTH, radius: 0 },
];

export function segmentAt(s: number): TrackSegment {
  return SEGMENTS.find((seg) => s < seg.end) ?? SEGMENTS[SEGMENTS.length - 1];
}

export const SKATE = {
  mass: 62,
  mu: 0.0055,
  drag: 0.0036,
  impulse: 1640,
  tau: 0.32,
  maxForce: 330,
  leanTau: 0.2,
  leanHold: 52,
};

export interface SkaterState {
  s: number;
  v: number;
  power: number;
  lean: number;
}

export function newSkater(): SkaterState {
  return { s: 0, v: 0, power: 0, lean: 0 };
}

export function strokeCycle(v: number): number {
  return clamp(0.5 + v * 0.05, 0.62, 1.25);
}

export function requiredLean(v: number, radius: number): number {
  return radius ? (Math.atan((v * v) / (G * radius)) * 180) / Math.PI : 0;
}

export type LeanState = 'ok' | 'wide' | 'slip' | 'upright';

export function leanState(st: SkaterState): LeanState {
  const seg = segmentAt(st.s);
  if (!seg.radius) return st.lean > 10 ? 'upright' : 'ok';
  const e = st.lean - requiredLean(st.v, seg.radius);
  if (e < -7) return 'wide';
  if (e > 9) return 'slip';
  return 'ok';
}

export function applyStroke(st: SkaterState, quality: number): void {
  st.power += SKATE.impulse * quality * (segmentAt(st.s).radius ? 0.94 : 1);
}

export function stepSkater(st: SkaterState, holdingLean: boolean, dt: number): void {
  st.power *= Math.exp(-dt / SKATE.tau);
  const target = holdingLean ? SKATE.leanHold : 0;
  st.lean += (target - st.lean) * (1 - Math.exp(-dt / SKATE.leanTau));
  const seg = segmentAt(st.s);
  let a = Math.min(st.power / (SKATE.mass * Math.max(st.v, 1.2)), SKATE.maxForce / SKATE.mass);
  a -= SKATE.mu * G + SKATE.drag * st.v * st.v;
  if (seg.radius) {
    const e = st.lean - requiredLean(st.v, seg.radius);
    if (e < -7) a -= 0.1 * (-e - 7);
    if (e > 9) a -= 0.2 * (e - 9);
  } else if (st.lean > 10) {
    a -= 0.06 * (st.lean - 10);
  }
  st.v = Math.max(0, st.v + a * dt);
  st.s += st.v * dt;
}

export function cpuSkatingTime(perf: number): number {
  return 37.0 + (96 - perf) * 0.21 + gauss() * 0.15;
}
