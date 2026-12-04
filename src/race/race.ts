import { DEFAULT_PLAYER_NAME, PLAYER_NATION } from '../config';
import { athleteById, fieldFor, type Athlete, type Category, type Rifle } from '../data/athletes';
import type { NationCode } from '../data/nations';
import { gauss, shuffle } from '../util/random';
import { LAP_COURSE, PENALTY_LOOP_LENGTH, SPRINT_COURSE, type Course } from './course';
import { referenceLapSeconds } from './pace';
import { newSkier, type SkierState } from './physics';

export type Stance = 'prone' | 'standing';
export type FormatId = 'sprint' | 'individual' | 'mass' | 'timetrial' | 'xcqual' | 'xcfinal';
export type DifficultyId = 'training' | 'worldcup' | 'olympics';
export type LegKind = 'ski' | 'range' | 'penalty';

export interface FormatDef {
  id: FormatId;
  name: string;
  short: string;
  laps: number;
  stages: Stance[];
  startInterval: number;
  penalty: 'loop' | 'time';
  blurb: string;
  course: Course;
  rifle: boolean;
  xc: boolean;
}

export const PENALTY_SECONDS = 45;

export interface DifficultyDef {
  id: DifficultyId;
  name: string;
  blurb: string;
  lapFactor: number;
  accuracy: number;
}

export const FORMATS: Record<FormatId, FormatDef> = {
  sprint: {
    id: 'sprint',
    name: '7.5 km Sprint',
    short: 'Sprint',
    laps: 3,
    stages: ['prone', 'standing'],
    startInterval: 30,
    penalty: 'loop',
    blurb: '3 laps · prone + standing · interval start · 150 m loop per miss',
    course: LAP_COURSE,
    rifle: true,
    xc: false,
  },
  individual: {
    id: 'individual',
    name: '12.5 km Short Individual',
    short: 'Individual',
    laps: 5,
    stages: ['prone', 'standing', 'prone', 'standing'],
    startInterval: 30,
    penalty: 'time',
    blurb: `5 laps · 4 shootings · interval start · +${PENALTY_SECONDS} s per miss`,
    course: LAP_COURSE,
    rifle: true,
    xc: false,
  },
  mass: {
    id: 'mass',
    name: '12.5 km Mass Start',
    short: 'Mass Start',
    laps: 5,
    stages: ['prone', 'prone', 'standing', 'standing'],
    startInterval: 0,
    penalty: 'loop',
    blurb: '5 laps · 4 shootings · everyone starts together · 150 m loop per miss',
    course: LAP_COURSE,
    rifle: true,
    xc: false,
  },
  timetrial: {
    id: 'timetrial',
    name: '2.5 km Time Trial',
    short: 'Time Trial',
    laps: 1,
    stages: [],
    startInterval: 30,
    penalty: 'loop',
    blurb: '1 lap, no shooting · pure skiing against the clock',
    course: LAP_COURSE,
    rifle: true,
    xc: false,
  },
  xcqual: {
    id: 'xcqual',
    name: 'Sprint Qualification',
    short: 'Qualification',
    laps: 1,
    stages: [],
    startInterval: 15,
    penalty: 'loop',
    blurb: '1.4 km against the clock · top 6 reach the final',
    course: SPRINT_COURSE,
    rifle: false,
    xc: true,
  },
  xcfinal: {
    id: 'xcfinal',
    name: 'Sprint Final',
    short: 'Final',
    laps: 1,
    stages: [],
    startInterval: 0,
    penalty: 'loop',
    blurb: 'Six skiers, mass start, first to the line wins',
    course: SPRINT_COURSE,
    rifle: false,
    xc: true,
  },
};

export const BIATHLON_FORMATS: FormatId[] = ['sprint', 'individual', 'mass', 'timetrial'];

export const DIFFICULTIES: Record<DifficultyId, DifficultyDef> = {
  training: { id: 'training', name: 'Training', blurb: 'Relaxed rivals', lapFactor: 1.06, accuracy: -0.05 },
  worldcup: { id: 'worldcup', name: 'World Cup', blurb: 'Norway at full strength', lapFactor: 1, accuracy: 0 },
  olympics: { id: 'olympics', name: 'Olympics', blurb: 'Everyone peaks today', lapFactor: 0.985, accuracy: 0.02 },
};

export interface Leg {
  kind: LegKind;
  index: number;
  stance?: Stance;
}

export interface Competitor {
  id: string;
  name: string;
  nation: NationCode;
  isPlayer: boolean;
  bib: number;
  startOffset: number;
  legTimes: number[];
  misses: number[];
}

export interface CompetitorPosition {
  started: boolean;
  finished: boolean;
  legIndex: number;
  legFraction: number;
}

export interface Standing {
  competitor: Competitor;
  time: number;
  gap: number;
  rank: number;
}

const BASE_LAP = 385;
const SHOTS_PER_STAGE = 5;

export function buildLegs(format: FormatDef): Leg[] {
  const legs: Leg[] = [];
  for (let lap = 0; lap < format.laps; lap++) {
    legs.push({ kind: 'ski', index: lap });
    if (lap < format.stages.length) {
      legs.push({ kind: 'range', index: lap, stance: format.stages[lap] });
      legs.push({ kind: 'penalty', index: lap });
    }
  }
  return legs;
}

export function penaltyLoopSeconds(lapSeconds: number, course: Course): number {
  return PENALTY_LOOP_LENGTH / (course.length / lapSeconds) + 1;
}

const NO_RIFLE: Rifle = { prone: 0.6, standing: 0.5, rangeTime: 40 };

function planCpu(
  profile: Athlete,
  format: FormatDef,
  legs: Leg[],
  difficulty: DifficultyDef,
): { legTimes: number[]; misses: number[] } {
  const courseScale = referenceLapSeconds(format.course) / referenceLapSeconds(LAP_COURSE);
  const baseLap = BASE_LAP * courseScale * (1 + (95 - profile.skill) * 0.006) * difficulty.lapFactor;
  const rifle = profile.rifle ?? NO_RIFLE;
  const spread = 0.012 * (1.6 - profile.consistency);
  const legTimes: number[] = [];
  const misses: number[] = [];
  let lastLap = baseLap;
  for (const leg of legs) {
    if (leg.kind === 'ski') {
      lastLap = baseLap * (1 + leg.index * 0.003) * (1 + gauss() * spread) + (leg.index === 0 ? 4 * courseScale : 0);
      legTimes.push(lastLap);
    } else if (leg.kind === 'range') {
      const standing = leg.stance === 'standing';
      const p = Math.min(0.99, Math.max(0.5, (standing ? rifle.standing : rifle.prone) + difficulty.accuracy));
      let m = 0;
      for (let shot = 0; shot < SHOTS_PER_STAGE; shot++) if (Math.random() > p) m++;
      misses.push(m);
      legTimes.push(rifle.rangeTime + Math.abs(gauss()) * 2 + (standing ? 2 : 0));
    } else if (format.penalty === 'time') {
      legTimes.push(misses[leg.index] * PENALTY_SECONDS);
    } else {
      legTimes.push(misses[leg.index] * penaltyLoopSeconds(lastLap, format.course));
    }
  }
  return { legTimes, misses };
}

export interface RaceOptions {
  category?: Category;
  entrants?: string[];
  playerSlot?: number;
}

export class Race {
  readonly format: FormatDef;
  readonly difficulty: DifficultyDef;
  readonly category: Category;
  readonly legs: Leg[];
  readonly competitors: Competitor[];
  readonly player: Competitor;
  readonly skier: SkierState;
  legIndex = 0;
  globalClock: number;

  constructor(formatId: FormatId, difficultyId: DifficultyId, playerName: string, opts: RaceOptions = {}) {
    this.format = FORMATS[formatId];
    this.difficulty = DIFFICULTIES[difficultyId];
    this.category = opts.category ?? 'women';
    this.legs = buildLegs(this.format);
    this.skier = newSkier();

    const pool = opts.entrants ? opts.entrants.map(athleteById) : fieldFor(this.category, this.format.xc ? 'xc' : 'biathlon');
    const cpus: Competitor[] = pool.map((profile) => ({
      id: profile.id,
      name: profile.name,
      nation: profile.nation,
      isPlayer: false,
      bib: 0,
      startOffset: 0,
      ...planCpu(profile, this.format, this.legs, this.difficulty),
    }));
    this.player = {
      id: 'player',
      name: playerName,
      nation: PLAYER_NATION,
      isPlayer: true,
      bib: 0,
      startOffset: 0,
      legTimes: [],
      misses: [],
    };

    const order = opts.entrants ? cpus : shuffle(cpus);
    order.splice(Math.min(opts.playerSlot ?? 7, order.length), 0, this.player);
    order.forEach((c, i) => {
      c.bib = i + 1;
      c.startOffset = i * this.format.startInterval;
    });
    this.competitors = order;
    this.globalClock = this.player.startOffset;
  }

  get currentLeg(): Leg | undefined {
    return this.legs[this.legIndex];
  }

  get playerElapsed(): number {
    return this.globalClock - this.player.startOffset;
  }

  get finished(): boolean {
    return this.legIndex >= this.legs.length;
  }

  advance(raceSeconds: number): void {
    this.globalClock += raceSeconds;
  }

  completeLeg(duration: number, misses?: number): void {
    this.player.legTimes.push(duration);
    if (misses !== undefined) this.player.misses.push(misses);
    this.legIndex++;
    while (this.currentLeg?.kind === 'penalty' && (this.timePenalty || this.player.misses[this.currentLeg.index] === 0)) {
      this.player.legTimes.push(this.timePenalty ? this.player.misses[this.currentLeg.index] * PENALTY_SECONDS : 0);
      this.legIndex++;
    }
  }

  get timePenalty(): boolean {
    return this.format.penalty === 'time';
  }

  cumulative(c: Competitor, legIdx: number): number {
    let t = 0;
    for (let i = 0; i <= legIdx; i++) t += c.legTimes[i] ?? 0;
    return t;
  }

  standingsAt(legIdx: number): Standing[] {
    const entries = this.competitors
      .filter((c) => c.legTimes.length > legIdx)
      .map((c) => ({ competitor: c, time: this.cumulative(c, legIdx) }))
      .sort((a, b) => a.time - b.time);
    const best = entries[0]?.time ?? 0;
    return entries.map((e, i) => ({ ...e, gap: e.time - best, rank: i + 1 }));
  }

  finalStandings(): Standing[] {
    return this.standingsAt(this.legs.length - 1);
  }

  positionOf(c: Competitor): CompetitorPosition {
    const elapsed = this.globalClock - c.startOffset;
    if (elapsed < 0) return { started: false, finished: false, legIndex: 0, legFraction: 0 };
    let t = 0;
    for (let i = 0; i < c.legTimes.length; i++) {
      if (this.timePenalty && this.legs[i].kind === 'penalty') continue;
      const d = c.legTimes[i];
      if (elapsed < t + d) return { started: true, finished: false, legIndex: i, legFraction: (elapsed - t) / d };
      t += d;
    }
    return { started: true, finished: true, legIndex: this.legs.length, legFraction: 0 };
  }

  totalShootingMisses(c: Competitor): number {
    return c.misses.reduce((a, b) => a + b, 0);
  }
}

let current: Race | null = null;

export function startRace(formatId: FormatId, difficultyId: DifficultyId, playerName: string, opts: RaceOptions = {}): Race {
  current = new Race(formatId, difficultyId, playerName, opts);
  return current;
}

export function getRace(): Race {
  if (!current) current = new Race('sprint', 'worldcup', DEFAULT_PLAYER_NAME);
  return current;
}
