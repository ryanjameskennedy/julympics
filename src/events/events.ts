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
  touch: string[];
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
    touch: [
      'L and R in time with the marker to push. Tap SPRINT to go harder, tap again to ease off',
      'Hold TUCK on the downhills to rest',
      'At the range: drag anywhere to aim, tap BREATH to hold your breath, then FIRE',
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
    touch: [
      'PUSH OFF, then JUMP at the edge of the table. Time slows down so you can hit it',
      '↑ and ↓ in the air to keep your body angle in the green zone',
      'LAND when the landing gauge turns green for a telemark landing',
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
      'Hold SPACE through each curve to lean in, and let go on the straights',
      'Lean in late and you drift wide; leaning on a straight slows you down',
      'One false start is a warning, a second one disqualifies you',
    ],
    touch: [
      'Wait for the gun, then alternate L and R in time with the marker',
      'Tap LEAN going into each curve and tap it again coming out',
      'Lean in late and you drift wide; leaning on a straight slows you down',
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
    touch: [
      'Hold ← or → to steer. Pass between the two poles of every gate',
      'Turn early and smoothly to keep your speed; sharp late turns skid and brake',
      'Hold TUCK when running straight',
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
    touch: [
      'Drag on the house to place the skip’s broom: that is where you aim',
      'Tap TURN to switch the turn: the stone curls that way',
      'Hold THROW to build the weight, let go to throw',
      'Alternate the two SWEEP buttons: the stone travels further and curls less',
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
    touch: [
      'Alternate L and R to push the sled, then JUMP IN before the line',
      'Hold ← or → to steer. Stay on the glowing line: it climbs the wall in the curves',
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
    touch: [
      'Same skiing as biathlon, on a short course and without the rifle',
      'L and R in time with the marker, tap SPRINT to go harder, hold TUCK downhill',
      'Qualification against the clock, then a six-skier final head to head',
    ],
  },
};

export const MENU_ORDER: EventId[] = ['biathlon', 'skijump', 'slalom', 'skating', 'curling', 'monobob', 'xc'];

export const JULYMPICS_ORDER: EventId[] = ['skijump', 'skating', 'slalom', 'curling', 'monobob', 'xc', 'biathlon'];
