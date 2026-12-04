import {
  BALANCE,
  cpuJump,
  distanceAt,
  distancePoints,
  gustAt,
  heightAboveGround,
  inrunAt,
  GATE_LENGTH,
  posture,
  stepFlight,
  stepInrun,
  takeoff,
} from '../src/events/skijump';

const dt = 1 / 240;
const inrun = { s: 0, v: 0 };
let t = 0;
while (inrun.s < GATE_LENGTH) {
  stepInrun(inrun, dt);
  t += dt;
}
console.log(`inrun ${t.toFixed(2)} s, takeoff ${(inrun.v * 3.6).toFixed(1)} km/h, start angle ${(inrunAt(0).angle * 57.3).toFixed(0)}`);

function jump(q: number, gain: number, reaction: number, wind: number, seed: number): { d: number; avg: number; t: number; minP: number } {
  const f = takeoff(inrun.v, q, () => 0.7);
  let minP = 1;
  const history: number[] = [];
  while (heightAboveGround(f) > 0 && f.t < 8) {
    history.push(f.theta);
    const seen = history[Math.max(0, history.length - 1 - Math.round(reaction / dt))];
    const control = gain === 0 ? 0 : Math.abs(seen) < 3 ? 0 : -Math.sign(seen + f.omega * 0.25);
    stepFlight(f, control, wind, gustAt(f.t, seed), dt);
    minP = Math.min(minP, posture(f.theta));
  }
  return { d: distanceAt(f.x), avg: f.thetaSum / f.t, t: f.t, minP };
}

for (const [label, q, reaction] of [
  ['perfect', 1, 0.05],
  ['great', 0.95, 0.12],
  ['good', 0.85, 0.2],
  ['ok', 0.7, 0.28],
  ['weak', 0.5, 0.35],
] as [string, number, number][]) {
  const runs = [1, 2, 3, 4, 5, 6].map((seed) => jump(q, 1, reaction, 0, seed));
  const avg = (k: 'd' | 'avg' | 't') => runs.reduce((a, r) => a + r[k], 0) / runs.length;
  console.log(`${label.padEnd(8)} dist ${avg('d').toFixed(1)} m  avgθ ${avg('avg').toFixed(1)}°  flight ${avg('t').toFixed(2)} s  points ${distancePoints(avg('d')).toFixed(1)}`);
}
console.log('no control', jump(1, 0, 0, 0, 1));
console.log('headwind 2', jump(1, 1, 0.05, 2, 1).d.toFixed(1), 'tailwind 2', jump(1, 1, 0.05, -2, 1).d.toFixed(1));
console.log('balance', BALANCE);
for (const p of [86, 90, 94, 97, 99]) {
  const r = Array.from({ length: 400 }, () => cpuJump(p));
  const avgPts = r.reduce((a, b) => a + b.points, 0) / r.length;
  const avgD = r.reduce((a, b) => a + b.distance, 0) / r.length;
  console.log(`cpu perf ${p}: ${avgD.toFixed(1)} m, ${avgPts.toFixed(1)} pts per jump`);
}
