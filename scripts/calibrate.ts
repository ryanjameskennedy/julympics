import { SKI_TIME_SCALE } from '../src/config';
import { LAP_COURSE, LAP_LENGTH } from '../src/race/course';
import { PHYS, applyPush, cycleSeconds, newSkier, stepSkier } from '../src/race/physics';

interface Policy {
  name: string;
  quality: number;
  sprint: (grade: number, energy: number) => boolean;
  tuck: (grade: number, v: number) => boolean;
}

function simulate(policy: Policy, laps: number) {
  const st = newSkier();
  const dt = 1 / 60;
  let phase = 0;
  let lastBeat = -1;
  let t = 0;
  const lapTimes: number[] = [];
  const energies: number[] = [];
  const hrs: number[] = [];
  let lapStart = 0;
  let minV = 99;
  let maxV = 0;
  while (st.s < laps * LAP_LENGTH) {
    const grade = LAP_COURSE.gradeAt(st.s);
    const tuck = policy.tuck(grade, st.v);
    const sprint = !tuck && policy.sprint(grade, st.energy) && st.energy > PHYS.sprintMinEnergy;
    phase += dt / cycleSeconds(grade, sprint);
    const beat = Math.floor(phase * 2);
    if (beat !== lastBeat) {
      lastBeat = beat;
      if (!tuck) applyPush(st, policy.quality, sprint);
    }
    stepSkier(st, grade, tuck, sprint, dt, SKI_TIME_SCALE);
    t += dt;
    if (st.s > 300) {
      minV = Math.min(minV, st.v);
      maxV = Math.max(maxV, st.v);
    }
    if (st.s >= (lapTimes.length + 1) * LAP_LENGTH) {
      lapTimes.push((t - lapStart) * SKI_TIME_SCALE);
      energies.push(Math.round(st.energy));
      hrs.push(Math.round(st.hr));
      lapStart = t;
    }
  }
  return {
    name: policy.name,
    lapTimes: lapTimes.map((x) => x.toFixed(0)).join(' '),
    realPerLap: (t / laps).toFixed(1),
    energies: energies.join(' '),
    hrs: hrs.join(' '),
    v: `${(minV * 3.6).toFixed(0)}-${(maxV * 3.6).toFixed(0)} km/h`,
  };
}

const tuckDown = (grade: number) => grade < -0.035;
const policies: Policy[] = [
  { name: 'perfect cruise', quality: 1, sprint: () => false, tuck: tuckDown },
  { name: 'perfect, sprint uphills', quality: 1, sprint: (g, e) => g > 0.04 && e > 30, tuck: tuckDown },
  { name: 'perfect, sprint steep e>50', quality: 1, sprint: (g, e) => g > 0.065 && e > 50, tuck: tuckDown },
  { name: 'perfect, sprint always', quality: 1, sprint: () => true, tuck: tuckDown },
  { name: 'good (0.92) cruise', quality: 0.92, sprint: () => false, tuck: tuckDown },
  { name: 'good, sprint uphills', quality: 0.92, sprint: (g, e) => g > 0.04 && e > 30, tuck: tuckDown },
  { name: 'sloppy (0.7) no tuck', quality: 0.7, sprint: () => false, tuck: () => false },
];

for (const p of policies) console.log(simulate(p, 3));
