import { SKI_TIME_SCALE } from '../config';
import type { Course } from './course';
import { applyPush, cycleSeconds, newSkier, stepSkier } from './physics';

const STEP = 5;

interface LapPace {
  fractions: Float32Array;
  seconds: number;
}

function buildLapPace(course: Course): LapPace {
  const st = newSkier();
  st.v = 6;
  const dt = 1 / 60;
  let phase = 0;
  let lastBeat = -1;
  let t = 0;
  const times = new Float32Array(Math.floor(course.length / STEP) + 1);
  let next = 1;
  while (next < times.length) {
    const grade = course.gradeAt(st.s);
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
  return { fractions: times, seconds: t * SKI_TIME_SCALE };
}

const cache = new Map<Course, LapPace>();

function paceFor(course: Course): LapPace {
  let pace = cache.get(course);
  if (!pace) {
    pace = buildLapPace(course);
    cache.set(course, pace);
  }
  return pace;
}

export function referenceLapSeconds(course: Course): number {
  return paceFor(course).seconds;
}

export function lapDistanceAt(course: Course, fraction: number): number {
  const pace = paceFor(course).fractions;
  const f = Math.min(1, Math.max(0, fraction));
  let lo = 0;
  let hi = pace.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (pace[mid] <= f) lo = mid;
    else hi = mid;
  }
  const span = pace[hi] - pace[lo] || 1;
  return (lo + (f - pace[lo]) / span) * STEP;
}
