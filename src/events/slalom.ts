import { clamp, gauss, seeded } from '../util/random';

const G = 9.81;

export interface Gate {
  x: number;
  y: number;
  half: number;
  side: 1 | -1;
}

export interface SlalomCourse {
  gates: Gate[];
  length: number;
  slopeAt(y: number): number;
}

export const PISTE_HALF = 26;
export const MISSED_GATE_SECONDS = 3;

export function buildCourse(seed: number): SlalomCourse {
  const rand = seeded(seed);
  const gates: Gate[] = [];
  let y = 45;
  let drift = 0;
  let side: 1 | -1 = rand() < 0.5 ? 1 : -1;
  for (let i = 0; i < 26; i++) {
    drift = clamp(drift + (rand() - 0.5) * 5, -6, 6);
    const offset = side * (3.5 + rand() * 3);
    gates.push({ x: clamp(drift + offset, -PISTE_HALF + 6, PISTE_HALF - 6), y, half: 3, side });
    y += 21 + rand() * 6;
    side = side === 1 ? -1 : 1;
  }
  const length = y + 18;
  const steepA = 0.25 + rand() * 0.2;
  const steepB = 0.55 + rand() * 0.2;
  const slopeAt = (yy: number) => {
    const f = yy / length;
    const deg = 15 + (f > steepA && f < steepA + 0.15 ? 5 : 0) + (f > steepB && f < steepB + 0.12 ? -4 : 0) - (f > 0.92 ? 6 : 0);
    return (deg * Math.PI) / 180;
  };
  return { gates, length, slopeAt };
}

export const SKI = {
  mu: 0.05,
  dragUp: 0.0042,
  dragTuck: 0.0024,
  rMin: 10,
  rTuck: 30,
  maxRate: 1.9,
  grip: 19,
  skid: 0.3,
  turnCost: 0.02,
  turnTau: 0.12,
};

export interface SlalomSkier {
  x: number;
  y: number;
  v: number;
  heading: number;
  rate: number;
  skid: number;
}

export function newSlalomSkier(): SlalomSkier {
  return { x: 0, y: 0, v: 4, heading: 0, rate: 0, skid: 0 };
}

export function stepSlalom(st: SlalomSkier, course: SlalomCourse, steer: number, tuck: boolean, dt: number): boolean {
  const alpha = course.slopeAt(st.y);
  const rMin = tuck ? SKI.rTuck : SKI.rMin;
  const target = clamp((steer * Math.max(st.v, 4)) / rMin, -SKI.maxRate, SKI.maxRate);
  st.rate += (target - st.rate) * (1 - Math.exp(-dt / SKI.turnTau));
  st.heading = clamp(st.heading + st.rate * dt, -1.4, 1.4);
  const lateral = st.v * Math.abs(st.rate);
  const excess = Math.max(0, lateral - SKI.grip);
  const drag = tuck ? SKI.dragTuck : SKI.dragUp;
  const a =
    G * Math.sin(alpha) * Math.cos(st.heading) -
    SKI.mu * G * Math.cos(alpha) -
    drag * st.v * st.v -
    SKI.skid * excess -
    SKI.turnCost * lateral;
  st.v = Math.max(0.6, st.v + a * dt);
  st.x += st.v * Math.sin(st.heading) * dt;
  st.y += st.v * Math.cos(st.heading) * dt;
  st.skid = Math.min(1, excess / 5);
  if (Math.abs(st.x) > PISTE_HALF) {
    st.x = Math.sign(st.x) * PISTE_HALF;
    st.heading *= -0.3;
    st.v *= 0.55;
    return true;
  }
  return false;
}

export function gateCrossed(prevY: number, y: number, gate: Gate): boolean {
  return prevY < gate.y && y >= gate.y;
}

export function insideGate(x: number, gate: Gate): boolean {
  return Math.abs(x - gate.x) <= gate.half;
}

export function botSteer(st: SlalomSkier, course: SlalomCourse, next: number, skill = 1): number {
  const gate = course.gates[next];
  const after = course.gates[next + 1];
  const aimX = gate ? gate.x - gate.side * (gate.half - 1.5) : 0;
  const aimY = gate ? gate.y : course.length;
  let desired = Math.atan2(aimX - st.x, Math.max(3, aimY - st.y));
  const lined = gate && Math.abs(st.x + Math.tan(st.heading) * (aimY - st.y) - aimX) < 0.8;
  if (gate && after && lined && aimY - st.y < 5) {
    const ax = after.x - after.side * (after.half - 1.5);
    desired = desired * 0.6 + Math.atan2(ax - st.x, Math.max(3, after.y - st.y)) * 0.4;
  }
  const err = desired - st.heading - st.rate * (0.22 / skill);
  return Math.abs(err) < 0.04 ? 0 : Math.sign(err);
}

export function simulateRun(course: SlalomCourse, skill = 1): { time: number; missed: number } {
  const st = newSlalomSkier();
  const dt = 1 / 120;
  let t = 0;
  let next = 0;
  let missed = 0;
  let decision = 0;
  let steer = 0;
  while (st.y < course.length && t < 200) {
    decision -= dt;
    if (decision <= 0) {
      steer = botSteer(st, course, next, skill);
      decision = 0.05 / skill;
    }
    const prevY = st.y;
    const straight = Math.abs(st.heading) < 0.12 && steer === 0;
    stepSlalom(st, course, steer, straight && skill > 0.9, dt);
    const gate = course.gates[next];
    if (gate && gateCrossed(prevY, st.y, gate)) {
      if (!insideGate(st.x, gate)) missed++;
      next++;
    }
    t += dt;
  }
  return { time: t + missed * MISSED_GATE_SECONDS, missed };
}

export function cpuRunTime(reference: number, perf: number): number | null {
  if (Math.random() < 0.02) return null;
  return reference * 1.04 * (1 + (95 - perf) * 0.006) + gauss() * 0.25;
}
