import { buildCourse, simulateRun } from '../src/events/slalom';

for (const seed of [11, 22, 33, 44, 55]) {
  const c = buildCourse(seed);
  const best = simulateRun(c, 1);
  const mid = simulateRun(c, 0.8);
  const weak = simulateRun(c, 0.6);
  console.log(`seed ${seed} length ${c.length.toFixed(0)} m · bot ${best.time.toFixed(2)} (${best.missed} missed) · 0.8: ${mid.time.toFixed(2)} (${mid.missed}) · 0.6: ${weak.time.toFixed(2)} (${weak.missed})`);
}
