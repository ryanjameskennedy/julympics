import { buildTrack, simulateRun } from '../src/events/monobob';

const track = buildTrack();
console.log(`finish ${track.length} m, runout to ${track.total} m, drop ${(-track.elevation[track.length]).toFixed(1)} m, turn ${((track.heading[track.total] * 180) / Math.PI).toFixed(0)}°`);
for (const skill of [1, 0.85, 0.7, 0.5]) {
  for (const seed of [1, 2]) {
    const r = simulateRun(track, skill, seed);
    console.log(
      `skill ${skill} seed ${seed}: ${r.time.toFixed(2)} s · start ${r.start.toFixed(2)} · splits ${r.splits.map((s) => s.toFixed(2)).join(' / ')} · top ${(r.top * 3.6).toFixed(1)} km/h · walls ${r.wallHits}`,
    );
  }
}
