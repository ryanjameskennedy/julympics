import { SKI_TIME_SCALE } from '../config';
import { LAP_COURSE, LAP_LENGTH } from './course';
import { applyPush, cycleSeconds, newSkier, stepSkier } from './physics';

const STEP = 5;

function buildLapPace(): Float32Array {
  const st = newSkier();
  st.v = 6;
  const dt = 1 / 60;
  let phase = 0;
  let lastBeat = -1;
  let t = 0;
  const times = new Float32Array(LAP_LENGTH / STEP + 1);
  let next = 1;
  while (next < times.length) {
    const grade = LAP_COURSE.gradeAt(st.s);
    const tuck = grade < -0.035;
    phase += dt / cycleSeconds(grade, false);
    const beat = Math.floor(phase * 2);
    if (beat !== lastBeat) {
      lastBeat = beat;
      if (!tuck) applyPush(st, 1, false);
    }
    stepSkier(st, grade, tuck, false, dt, SKI_TIME_SCALE);
    st.energy = 100;
    t += dt;
    while (next < times.length && st.s >= next * STEP) times[next++] = t;
  }
  for (let i = 0; i < times.length; i++) times[i] /= t;
  return times;
}

let lapPace: Float32Array | null = null;

export function lapDistanceAt(fraction: number): number {
  if (!lapPace) lapPace = buildLapPace();
  const f = Math.min(1, Math.max(0, fraction));
  let lo = 0;
  let hi = lapPace.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (lapPace[mid] <= f) lo = mid;
    else hi = mid;
  }
  const span = lapPace[hi] - lapPace[lo] || 1;
  return (lo + (f - lapPace[lo]) / span) * STEP;
}
