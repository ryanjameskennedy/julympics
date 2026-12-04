import type { SkillEvent } from '../data/athletes';

export type EventId = 'biathlon' | SkillEvent;

export interface EventDef {
  id: EventId;
  name: string;
  short: string;
  code: string;
  scene: string;
  unit: 'time' | 'points';
  blurb: string;
  controls: string[];
}

export const EVENTS: Record<EventId, EventDef> = {
  biathlon: {
    id: 'biathlon',
    name: 'Biathlon',
    short: 'Biathlon',
    code: 'BIA',
    scene: 'Ski',
    unit: 'time',
    blurb: 'Ski, shoot, repeat. Four competitions plus shooting practice',
    controls: [
      'A and D (or ← and →) in time with the marker to push, SHIFT to sprint, S / ↓ to tuck',
      'At the range: aim with the mouse, hold SPACE or right mouse to hold your breath, click to fire',
      'Each miss costs a 150 m penalty loop (45 s in the Individual)',
    ],
  },
  skijump: {
    id: 'skijump',
    name: 'Ski Jumping · Normal Hill',
    short: 'Ski Jumping',
    code: 'JUMP',
    scene: 'SkiJump',
    unit: 'points',
    blurb: 'K-point 98 m, two jumps · points for distance plus five style judges',
    controls: [
      'SPACE at the edge of the table to take off. Time slows down so you can hit it',
      '↑ / ↓ (or W / S) in the air to keep your body angle in the green zone',
      'SPACE again when the landing gauge turns green for a telemark landing',
      'Distance points (60 at the K-point, 2 per metre) plus style from five judges',
    ],
  },
  skating: {
    id: 'skating',
    name: 'Speed Skating 500 m',
    short: 'Speed Skating',
    code: 'SKATE',
    scene: 'Skating',
    unit: 'time',
    blurb: '500 m in pairs, one race flat out · beware the false start',
    controls: [
      'Wait for the gun, then alternate A and D (or ← and →) in time with the marker',
      'In the curves hold SPACE to lean in and keep the needle in the green zone',
      'Too little lean and you drift wide; too much and you slip',
      'One false start is a warning, a second one disqualifies you',
    ],
  },
  slalom: {
    id: 'slalom',
    name: 'Giant Slalom',
    short: 'Giant Slalom',
    code: 'GS',
    scene: 'Slalom',
    unit: 'time',
    blurb: 'Two runs on different courses · the times are added together',
    controls: [
      '← / → (or A / D) to steer. Pass between the two poles of every gate',
      'Turn early and smoothly to keep your speed; sharp late turns skid and brake',
      'Hold ↓ / S to tuck when running straight',
      'A missed gate costs 3 s while you climb back',
    ],
  },
  curling: {
    id: 'curling',
    name: 'Curling Skills Challenge',
    short: 'Curling',
    code: 'CURL',
    scene: 'Curling',
    unit: 'points',
    blurb: 'Six stones: two draws, two around a guard, two takeouts · up to 60 points',
    controls: [
      'Move the mouse (or ← / →) to place the skip’s broom: that is where you aim',
      'Right-click, Q or E to switch the turn: the stone curls that way',
      'Hold SPACE or the left mouse button to build the weight, release to throw',
      'Alternate A and D to sweep: the stone travels further and curls less',
    ],
  },
  monobob: {
    id: 'monobob',
    name: 'Monobob',
    short: 'Monobob',
    code: 'BOB',
    scene: 'Monobob',
    unit: 'time',
    blurb: '1.3 km of ice, two runs · push hard, then find the fast line',
    controls: [
      'Alternate A and D to push the sled, then SPACE to jump in before the line',
      '← / → to steer. Stay on the glowing line: it climbs the wall in the curves',
      'Skidding off the line and hitting the walls costs speed',
    ],
  },
  xc: {
    id: 'xc',
    name: 'Cross-Country Sprint',
    short: 'XC Sprint',
    code: 'XC',
    scene: 'Ski',
    unit: 'time',
    blurb: '1.4 km freestyle · qualify in the top six, then race the final',
    controls: [
      'Same skiing as biathlon, on a short course and without the rifle',
      'A and D in time with the marker, SHIFT to sprint, S / ↓ to tuck',
      'Qualification against the clock, then a six-skier final head to head',
    ],
  },
};

export const MENU_ORDER: EventId[] = ['biathlon', 'skijump', 'slalom', 'skating', 'curling', 'monobob', 'xc'];

export const JULYMPICS_ORDER: EventId[] = ['skijump', 'skating', 'slalom', 'curling', 'monobob', 'xc', 'biathlon'];

const CHAMPIONSHIP_POINTS = [100, 80, 60, 50, 45, 40, 36, 32, 29, 26, 24, 22, 20, 18, 16, 15, 14];

export function championshipPoints(rank: number): number {
  return CHAMPIONSHIP_POINTS[rank - 1] ?? 12;
}
