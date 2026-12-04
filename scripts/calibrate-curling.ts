import { SHEET, deliver, drawWeight, isMoving, setupStones, settle, stepStones, distanceToPin, drawPoints, takeoutPoints, weightToSpeed } from '../src/events/curling';

function throwStone(aim: number, w: number, spin: number, kind: 'draw' | 'guard' | 'takeout', sweep = 0) {
  const stones = setupStones(kind, () => 0.5);
  const startD = stones[0] ? distanceToPin(stones[0]) : 0;
  const s = deliver(aim, w, spin);
  stones.push(s);
  let t = 0;
  while (isMoving(stones) && t < 60) {
    stepStones(stones, sweep, 1 / 120);
    t += 1 / 120;
  }
  settle(stones);
  return { x: s.x, y: s.y, t, pts: kind === 'takeout' ? takeoutPoints(stones[0], s, startD) : drawPoints(s), out: s.out };
}

const w = drawWeight(SHEET.tee);
console.log('draw weight', w.toFixed(3), 'speed', weightToSpeed(w).toFixed(2));
const straight = throwStone(0, w, 0, 'draw');
console.log('no spin', straight);
const curled = throwStone(0, w, 1, 'draw');
console.log('in-turn curl at tee:', curled.y.toFixed(2), 'm, travel', curled.t.toFixed(1), 's');
console.log('swept full', throwStone(0, w, 1, 'draw', 1));
console.log('aim -1.2 in-turn', throwStone(-curled.y, w, 1, 'draw'));
console.log('guard aim', throwStone(-curled.y, w, 1, 'guard'));
console.log('takeout heavy straight', throwStone(-0.0, 0.95, 1, 'takeout'));
for (const ww of [0.3, 0.4, 0.45, 0.5, 0.55, 0.6, 0.8, 1]) console.log('weight', ww, '→ stops at x', throwStone(0, ww, 0, 'draw').x.toFixed(2));
