import { judgePush } from '../src/race/physics';
import { RACE_LENGTH, applyStroke, newSkater, requiredLean, segmentAt, stepSkater, strokeCycle, cpuSkatingTime } from '../src/events/skating';

function race(quality: number, reaction: number, leanSkill: number): { time: number; top: number; split100: number } {
  const st = newSkater();
  const dt = 1 / 240;
  let t = 0;
  let phase = -reaction / strokeCycle(0);
  let lastBeat = -99;
  let top = 0;
  let split100 = 0;
  let hold = false;
  while (st.s < RACE_LENGTH) {
    const before = phase;
    phase += dt / strokeCycle(st.v);
    if (phase >= 0 && Math.floor(before * 2) !== Math.floor(phase * 2)) {
      const half = Math.floor(phase * 2);
      const j = judgePush(half / 2, half % 2 === 0 ? 'L' : 'R', lastBeat);
      lastBeat = j.beat;
      applyStroke(st, quality);
    }
    const seg = segmentAt(st.s);
    const need = requiredLean(st.v, seg.radius);
    if (seg.radius) hold = st.lean < need + (leanSkill > 0.5 ? 0 : 6) - 2 * leanSkill;
    else hold = false;
    stepSkater(st, hold, dt);
    t += dt;
    top = Math.max(top, st.v);
    if (!split100 && st.s >= 100) split100 = t;
  }
  return { time: t, top: top * 3.6, split100 };
}

for (const [label, q, reaction, lean] of [
  ['perfect', 1, 0.18, 1],
  ['great', 0.95, 0.25, 0.8],
  ['good', 0.88, 0.3, 0.6],
  ['ok', 0.8, 0.4, 0.3],
] as [string, number, number, number][]) {
  const r = race(q, reaction, lean);
  console.log(`${label.padEnd(8)} ${r.time.toFixed(2)} s  100 m ${r.split100.toFixed(2)}  top ${r.top.toFixed(1)} km/h`);
}
for (const p of [86, 90, 94, 96, 98]) console.log(`cpu ${p}: ${cpuSkatingTime(p).toFixed(2)}`);
