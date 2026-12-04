import { clamp, gauss } from '../util/random';

export const K_POINT = 98;
export const HILL_SIZE = 109;
export const TABLE_DEG = 11;
export const GATE_LENGTH = 88;
const G = 9.81;
const DEG = Math.PI / 180;

const STEP = 0.25;
const HILL_X = 220;

function landingSlopeDeg(x: number): number {
  if (x < 8) return 6 + (x / 8) * 24;
  if (x < 30) return 30 + ((x - 8) / 22) * 6;
  if (x < 92) return 36;
  if (x < 132) return 36 * (1 - (x - 92) / 40);
  return 0;
}

const hillY = new Float32Array(HILL_X / STEP + 1);
const hillS = new Float32Array(HILL_X / STEP + 1);
{
  hillY[0] = -3;
  for (let i = 1; i < hillY.length; i++) {
    const a = landingSlopeDeg((i - 0.5) * STEP) * DEG;
    hillY[i] = hillY[i - 1] - Math.tan(a) * STEP;
    hillS[i] = hillS[i - 1] + STEP / Math.cos(a);
  }
}

function sample(arr: Float32Array, x: number): number {
  const p = clamp(x / STEP, 0, arr.length - 1.001);
  const i = Math.floor(p);
  return arr[i] + (arr[i + 1] - arr[i]) * (p - i);
}

export function groundAt(x: number): number {
  return x < 0 ? 0 : sample(hillY, x);
}

export function groundSlope(x: number): number {
  return landingSlopeDeg(Math.max(0, x)) * DEG;
}

export function distanceAt(x: number): number {
  return sample(hillS, x);
}

export function xAtDistance(d: number): number {
  let lo = 0;
  let hi = hillS.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (hillS[mid] < d) lo = mid;
    else hi = mid;
  }
  return lo * STEP;
}

interface InrunPoint {
  x: number;
  y: number;
  angle: number;
}

const INRUN_STEP = 0.5;
const inrun: InrunPoint[] = [];
{
  const back: InrunPoint[] = [{ x: 0, y: 0, angle: TABLE_DEG * DEG }];
  for (let s = INRUN_STEP; s <= GATE_LENGTH + 1e-6; s += INRUN_STEP) {
    const deg = s < 6.5 ? TABLE_DEG : s < 31.5 ? TABLE_DEG + ((s - 6.5) / 25) * (35 - TABLE_DEG) : 35;
    const a = deg * DEG;
    const prev = back[back.length - 1];
    back.push({ x: prev.x - Math.cos(a) * INRUN_STEP, y: prev.y + Math.sin(a) * INRUN_STEP, angle: a });
  }
  inrun.push(...back.reverse());
}

export function inrunAt(s: number): InrunPoint {
  const p = clamp(s / INRUN_STEP, 0, inrun.length - 1.001);
  const i = Math.floor(p);
  const f = p - i;
  const a = inrun[i];
  const b = inrun[i + 1];
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, angle: a.angle + (b.angle - a.angle) * f };
}

export const INRUN = { mu: 0.025, drag: 0.0031 };

export function stepInrun(st: { s: number; v: number }, dt: number): void {
  const a = inrunAt(st.s).angle;
  st.v += (G * Math.sin(a) - INRUN.mu * G * Math.cos(a) - INRUN.drag * st.v * st.v) * dt;
  st.s += st.v * dt;
}

export interface Flight {
  x: number;
  y: number;
  vx: number;
  vy: number;
  theta: number;
  omega: number;
  t: number;
  thetaSum: number;
  landingReady: boolean;
}

export const AERO = { lift: 0.003, drag: 0.0036, windLift: 0.06 };
export const BALANCE = { instability: 1.7, damping: 1.1, control: 95, gust: 34 };

export function takeoff(speed: number, quality: number, rand: () => number = Math.random): Flight {
  const a = -TABLE_DEG * DEG;
  const jump = 0.1 + 2.9 * quality;
  return {
    x: 0,
    y: 0,
    vx: speed * Math.cos(a) + jump * Math.sin(TABLE_DEG * DEG),
    vy: speed * Math.sin(a) + jump * Math.cos(TABLE_DEG * DEG),
    theta: (1 - quality) * 20 * (rand() < 0.5 ? -1 : 1) + (rand() - 0.5) * 6,
    omega: 0,
    t: 0,
    thetaSum: 0,
    landingReady: false,
  };
}

export function posture(theta: number): number {
  return Math.max(0, 1 - (theta / 28) ** 2);
}

export function stepFlight(f: Flight, control: number, wind: number, gust: number, dt: number): void {
  const p = posture(f.theta);
  const liftK = AERO.lift * (0.25 + 0.75 * p) * (1 + AERO.windLift * wind) * (f.landingReady ? 0.55 : 1);
  const dragK = AERO.drag * (1.4 - 0.4 * p) * (f.landingReady ? 1.2 : 1);
  const ax = f.vx + wind;
  const ay = f.vy;
  const va = Math.hypot(ax, ay);
  f.vx += (-dragK * va * ax + liftK * va * -ay) * dt;
  f.vy += (-dragK * va * ay + liftK * va * ax - G) * dt;
  f.x += f.vx * dt;
  f.y += f.vy * dt;

  const alpha = BALANCE.instability * f.theta - BALANCE.damping * f.omega + BALANCE.control * control + BALANCE.gust * gust;
  f.omega += alpha * dt;
  f.theta = clamp(f.theta + f.omega * dt, -60, 60);
  f.t += dt;
  f.thetaSum += Math.abs(f.theta) * dt;
}

export function gustAt(t: number, seed: number): number {
  return Math.sin(t * 1.7 + seed) * 0.6 + Math.sin(t * 3.3 + seed * 2.1) * 0.4;
}

export function heightAboveGround(f: Flight): number {
  return f.y - groundAt(f.x);
}

export function distancePoints(distance: number): number {
  return Math.max(0, 60 + 2 * (distance - K_POINT));
}

export type Landing = 'telemark' | 'early' | 'flat' | 'fall';

export function judgeScores(takeoffQuality: number, averageTheta: number, landing: Landing, rand: () => number = Math.random): number[] {
  let base = 19.5 - Math.min(3.5, averageTheta / 7) - (1 - takeoffQuality) * 1.5;
  if (landing === 'early') base -= 0.8;
  if (landing === 'flat') base -= 2;
  if (landing === 'fall') base = 9.5 - Math.min(2, averageTheta / 10);
  return Array.from({ length: 5 }, () => clamp(Math.round((base + gauss(rand) * 0.45) * 2) / 2, 0, 20));
}

export function styleTotal(scores: number[]): number {
  const sorted = [...scores].sort((a, b) => a - b);
  return sorted[1] + sorted[2] + sorted[3];
}

export interface JumpResult {
  distance: number;
  judges: number[];
  points: number;
  landing: Landing;
}

export function cpuJump(perf: number): JumpResult {
  const distance = Math.floor((K_POINT + (perf - 92) * 1.3 + gauss() * 2.2) * 2) / 2;
  const fell = Math.random() < 0.02;
  const quality = clamp(0.82 + (perf - 88) * 0.02 + gauss() * 0.04, 0.5, 1);
  const judges = judgeScores(quality, Math.max(0, 9 - (perf - 85) * 0.55 + gauss() * 1.5), fell ? 'fall' : 'telemark');
  return { distance, judges, landing: fell ? 'fall' : 'telemark', points: distancePoints(distance) + styleTotal(judges) };
}
