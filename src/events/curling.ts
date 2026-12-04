import { clamp, gauss } from '../util/random';

export const SHEET = { width: 4.75, hogNear: 10.06, hogFar: 32.01, tee: 38.41, back: 40.24, end: 42, release: 9 };
export const STONE_R = 0.145;
export const RINGS = [1.829, 1.219, 0.61, 0.152];
export const HOUSE_R = RINGS[0] + STONE_R;
export const PHYS = { friction: 0.1, curl: 0.0165, sweepFriction: 0.1, sweepCurl: 0.45, restitution: 0.85 };

export type Team = 'me' | 'them';
export type TaskKind = 'draw' | 'guard' | 'takeout';

export interface Stone {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  angle: number;
  team: Team;
  out: boolean;
  delivered: boolean;
}

export const TASKS: { kind: TaskKind; label: string; hint: string }[] = [
  { kind: 'draw', label: 'Draw to the button', hint: 'Open house: stop as close to the centre as you can' },
  { kind: 'draw', label: 'Draw to the button', hint: 'Try the other turn this time' },
  { kind: 'guard', label: 'Draw around the guard', hint: 'Aim beside the guard and let the curl bring it in' },
  { kind: 'guard', label: 'Draw around the guard', hint: 'Curl around the other side of the guard' },
  { kind: 'takeout', label: 'Takeout', hint: 'Knock the red stone out of the house. Bonus if yours stays in' },
  { kind: 'takeout', label: 'Takeout', hint: 'Heavy weight, hit it square' },
];

export function weightToSpeed(w: number): number {
  return w <= 0.75 ? 2.0 + 0.9 * w : 2.675 + (w - 0.75) * 6.3;
}

export function speedToWeight(v: number): number {
  return v <= 2.675 ? (v - 2.0) / 0.9 : 0.75 + (v - 2.675) / 6.3;
}

export function drawWeight(stopAt: number): number {
  return speedToWeight(Math.sqrt(2 * PHYS.friction * (stopAt - SHEET.release)));
}

export function newStone(x: number, y: number, team: Team): Stone {
  return { x, y, vx: 0, vy: 0, spin: 0, angle: 0, team, out: false, delivered: false };
}

export function setupStones(kind: TaskKind, rand: () => number = Math.random): Stone[] {
  if (kind === 'guard') return [newStone(SHEET.tee - 4 - rand() * 0.8, (rand() - 0.5) * 0.3, 'them')];
  if (kind === 'takeout') return [newStone(SHEET.tee + (rand() - 0.6) * 0.5, (rand() - 0.5) * 0.8, 'them')];
  return [];
}

export function deliver(aimY: number, weight: number, spin: number): Stone {
  const s = newStone(SHEET.release, 0, 'me');
  const speed = weightToSpeed(weight);
  const dx = SHEET.tee - SHEET.release;
  const len = Math.hypot(dx, aimY);
  s.vx = (speed * dx) / len;
  s.vy = (speed * aimY) / len;
  s.spin = spin;
  s.delivered = true;
  return s;
}

export function isMoving(stones: Stone[]): boolean {
  return stones.some((s) => !s.out && Math.hypot(s.vx, s.vy) > 0.002);
}

export function stepStones(stones: Stone[], sweep: number, dt: number): Stone[] {
  const hits: Stone[] = [];
  for (const s of stones) {
    if (s.out) continue;
    const v = Math.hypot(s.vx, s.vy);
    if (v < 0.002) {
      s.vx = 0;
      s.vy = 0;
      continue;
    }
    const swept = s.delivered ? sweep : 0;
    const decel = PHYS.friction * (1 - PHYS.sweepFriction * swept);
    const nv = Math.max(0, v - decel * dt);
    const curl = s.spin ? (PHYS.curl * s.spin * (1 - PHYS.sweepCurl * swept)) / (v + 0.4) : 0;
    const ux = s.vx / v;
    const uy = s.vy / v;
    s.vx = ux * nv - uy * curl * dt;
    s.vy = uy * nv + ux * curl * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.angle += s.spin * dt * 0.6;
    if (s.x - STONE_R > SHEET.back || Math.abs(s.y) > SHEET.width / 2 - STONE_R) {
      s.out = true;
      s.vx = 0;
      s.vy = 0;
    }
  }
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i];
      const b = stones[j];
      if (a.out || b.out) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d >= STONE_R * 2 || d === 0) continue;
      const nx = dx / d;
      const ny = dy / d;
      const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      const overlap = STONE_R * 2 - d;
      a.x -= (nx * overlap) / 2;
      a.y -= (ny * overlap) / 2;
      b.x += (nx * overlap) / 2;
      b.y += (ny * overlap) / 2;
      if (vn <= 0) continue;
      const jImpulse = ((1 + PHYS.restitution) / 2) * vn;
      a.vx -= jImpulse * nx;
      a.vy -= jImpulse * ny;
      b.vx += jImpulse * nx;
      b.vy += jImpulse * ny;
      a.spin *= 0.3;
      b.spin = 0;
      hits.push(a, b);
    }
  }
  return hits;
}

export function settle(stones: Stone[]): void {
  for (const s of stones) if (!s.out && s.x + STONE_R < SHEET.hogFar) s.out = true;
}

export function distanceToPin(s: Stone): number {
  return Math.hypot(s.x - SHEET.tee, s.y);
}

export function inHouse(s: Stone): boolean {
  return !s.out && distanceToPin(s) <= HOUSE_R;
}

export function drawPoints(s: Stone): number {
  if (!inHouse(s)) return 0;
  const d = distanceToPin(s);
  if (d <= RINGS[3] + STONE_R) return 10;
  return clamp(Math.round(10 * (1 - (d - 0.15) / 1.83)), 1, 9);
}

export function takeoutPoints(target: Stone, shooter: Stone, targetStart: number): number {
  if (!inHouse(target)) return shooter && inHouse(shooter) ? 6 + Math.max(1, Math.round(4 * (1 - distanceToPin(shooter) / HOUSE_R))) : 6;
  return distanceToPin(target) - targetStart > 0.6 ? 2 : 0;
}

export function cpuStoneScore(perf: number): number {
  return clamp(Math.round(3.2 + (perf - 84) * 0.42 + gauss() * 2), 0, 10);
}
