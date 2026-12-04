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

export const LAP_SEGMENTS = SEGMENTS.slice(1);
const LAP_LENGTH = LAP_SEGMENTS.reduce((a, seg) => a + seg.end - seg.start, 0);

export function lapPosition(s: number): { index: number; fraction: number } {
  let d = (((s - LAP_SEGMENTS[0].start) % LAP_LENGTH) + LAP_LENGTH) % LAP_LENGTH;
  for (const [index, seg] of LAP_SEGMENTS.entries()) {
    const length = seg.end - seg.start;
    if (d < length) return { index, fraction: d / length };
    d -= length;
  }
  return { index: 0, fraction: 0 };
}

export const SKATE = {
  mass: 62,
  mu: 0.0055,
  drag: 0.0036,
  impulse: 1640,
  tau: 0.32,
  maxForce: 330,
  leanTau: 0.25,
  leanMargin: 3,
  leanStraight: 30,
};

const CURVE_LOOKAHEAD = 10;
const EXIT_GRACE = 6;
const WIDE_LIMIT = 8;
const UPRIGHT_LIMIT = 10;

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

export function curveAhead(s: number): TrackSegment | null {
  const here = segmentAt(s);
  if (here.radius) return here;
  const next = segmentAt(s + CURVE_LOOKAHEAD);
  return next.radius ? next : null;
}

function leanTarget(st: SkaterState, holding: boolean): number {
  if (!holding) return 0;
  const curve = curveAhead(st.s);
  return curve ? requiredLean(st.v, curve.radius) + SKATE.leanMargin : SKATE.leanStraight;
}

export type LeanState = 'ok' | 'wide' | 'upright';

export function leanError(st: SkaterState): number {
  const seg = segmentAt(st.s);
  if (seg.radius) return Math.max(0, requiredLean(st.v, seg.radius) - st.lean - WIDE_LIMIT);
  const nearCurve = curveAhead(st.s) || segmentAt(st.s - EXIT_GRACE).radius;
  return nearCurve ? 0 : Math.max(0, st.lean - UPRIGHT_LIMIT);
}

export function leanState(st: SkaterState): LeanState {
  if (leanError(st) === 0) return 'ok';
  return segmentAt(st.s).radius ? 'wide' : 'upright';
}

export function applyStroke(st: SkaterState, quality: number): void {
  st.power += SKATE.impulse * quality * (segmentAt(st.s).radius ? 0.94 : 1);
}

export function stepSkater(st: SkaterState, holdingLean: boolean, dt: number): void {
  st.power *= Math.exp(-dt / SKATE.tau);
  st.lean += (leanTarget(st, holdingLean) - st.lean) * (1 - Math.exp(-dt / SKATE.leanTau));
  let a = Math.min(st.power / (SKATE.mass * Math.max(st.v, 1.2)), SKATE.maxForce / SKATE.mass);
  a -= SKATE.mu * G + SKATE.drag * st.v * st.v;
  a -= (segmentAt(st.s).radius ? 0.1 : 0.06) * leanError(st);
  st.v = Math.max(0, st.v + a * dt);
  st.s += st.v * dt;
}

export function cpuSkatingTime(perf: number): number {
  return 37.0 + (96 - perf) * 0.21 + gauss() * 0.15;
}
