export const PHYS = {
  mass: 60,
  g: 9.81,
  mu: 0.042,
  dragUpright: 0.0048,
  dragTuck: 0.0021,
  minSpeed: 0.8,
  powerTau: 0.35,
  pushImpulse: 497,
  sprintPower: 1.15,
  sprintCadence: 0.85,
  sprintDrain: 2.6,
  sprintMinEnergy: 10,
  refPower: 270,
  drain: 0.55,
  effortTau: 1.2,
  regen: 2.2,
  tuckRegen: 1.2,
  restPower: 120,
  maxHr: 198,
  restHr: 62,
};

export interface SkierState {
  s: number;
  v: number;
  power: number;
  effort: number;
  energy: number;
  hr: number;
}

export function newSkier(energy = 100, hr = 95): SkierState {
  return { s: 0, v: 0, power: 0, effort: 0, energy, hr };
}

export function cycleSeconds(grade: number, sprint: boolean): number {
  const base = Math.min(1.56, Math.max(1, 1.27 - grade * 4.6));
  return sprint ? base * PHYS.sprintCadence : base;
}

export function fatigueFactor(energy: number): number {
  if (energy >= 40) return 1;
  if (energy >= 15) return 0.75 + 0.25 * ((energy - 15) / 25);
  return 0.5 + 0.25 * (Math.max(0, energy) / 15);
}

export type PushRating = 'perfect' | 'good' | 'ok' | 'offbeat' | 'wrong' | 'double';

export interface PushJudgement {
  rating: PushRating;
  quality: number;
  beat: number;
}

export type Side = 'L' | 'R';

export const RHYTHM_WINDOWS = { perfect: 0.2, good: 0.32, ok: 0.46, offbeat: 0.75 };

export function judgePush(totalPhase: number, side: Side, lastBeat: number): PushJudgement {
  const half = totalPhase * 2;
  const parity = side === 'L' ? 0 : 1;
  const beat = Math.round((half - parity) / 2) * 2 + parity;
  const off = Math.abs(half - beat);
  if (beat <= lastBeat) return { rating: 'double', quality: 0, beat: lastBeat };
  if (off > RHYTHM_WINDOWS.offbeat) return { rating: 'wrong', quality: 0, beat: lastBeat };
  if (off <= RHYTHM_WINDOWS.perfect) return { rating: 'perfect', quality: 1, beat };
  if (off <= RHYTHM_WINDOWS.good) return { rating: 'good', quality: 0.92, beat };
  if (off <= RHYTHM_WINDOWS.ok) return { rating: 'ok', quality: 0.78, beat };
  return { rating: 'offbeat', quality: 0.5, beat };
}

export function applyPush(st: SkierState, quality: number, sprint: boolean): void {
  st.power += PHYS.pushImpulse * quality * fatigueFactor(st.energy) * (sprint ? PHYS.sprintPower : 1);
  st.energy = Math.max(0, st.energy - (1 - quality) * 0.6);
}

export function stepSkier(
  st: SkierState,
  grade: number,
  tuck: boolean,
  sprint: boolean,
  dtReal: number,
  timeScale: number,
): void {
  st.power *= Math.exp(-dtReal / PHYS.powerTau);

  const steps = Math.max(1, Math.ceil((dtReal * timeScale) / 0.05));
  const h = (dtReal * timeScale) / steps;
  const drag = tuck ? PHYS.dragTuck : PHYS.dragUpright;
  for (let i = 0; i < steps; i++) {
    const a =
      st.power / (PHYS.mass * Math.max(st.v, 2)) - PHYS.g * grade - PHYS.mu * PHYS.g - drag * st.v * st.v;
    st.v = Math.max(PHYS.minSpeed, st.v + a * h);
    st.s += st.v * h;
  }

  st.effort += (st.power - st.effort) * (1 - Math.exp(-dtReal / PHYS.effortTau));
  if (st.effort > PHYS.restPower) {
    st.energy -= PHYS.drain * Math.pow(st.effort / PHYS.refPower, 3) * dtReal;
  } else {
    st.energy += (PHYS.regen * (1 - st.effort / PHYS.restPower) + (tuck ? PHYS.tuckRegen : 0)) * dtReal;
  }
  if (sprint) st.energy -= PHYS.sprintDrain * dtReal;
  st.energy = Math.min(100, Math.max(0, st.energy));

  const target = Math.min(
    PHYS.maxHr,
    92 + st.effort * 0.21 + (st.energy < 25 ? (25 - st.energy) * 0.6 : 0),
  );
  const tau = target > st.hr ? 3.5 : 7;
  st.hr += (target - st.hr) * (1 - Math.exp(-dtReal / tau));
}

export function recoverAtRange(st: SkierState, dtReal: number): void {
  st.hr += (105 - st.hr) * (1 - Math.exp(-dtReal / 14));
  st.energy = Math.min(100, st.energy + 3 * dtReal);
  st.power = 0;
  st.effort = 0;
}
