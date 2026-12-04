import type Phaser from 'phaser';
import { shade, type SkierLook } from './skier';

type G = Phaser.GameObjects.Graphics;
type P = [number, number];

const SKIN = 0xf1c7a5;
const DARK = 0x2a2f3a;

function transform(x: number, y: number, angle: number, scale: number): (p: P) => P {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return ([px, py]) => [x + (px * c - py * s) * scale, y + (px * s + py * c) * scale];
}

function limb(g: G, a: P, b: P, width: number, color: number, alpha = 1): void {
  g.lineStyle(width, color, alpha).lineBetween(a[0], a[1], b[0], b[1]);
  g.fillStyle(color, alpha).fillCircle(a[0], a[1], width / 2).fillCircle(b[0], b[1], width / 2);
}

function helmet(g: G, head: P, r: number, look: SkierLook, facing: number): void {
  g.fillStyle(SKIN, 1).fillCircle(head[0], head[1], r);
  g.fillStyle(look.accent, 1).slice(head[0], head[1], r * 1.08, Math.PI + facing, facing, false).fillPath();
  g.fillStyle(0x111111, 0.85).fillCircle(head[0] + Math.cos(facing) * r * 0.55, head[1] + Math.sin(facing) * r * 0.55 + r * 0.1, r * 0.22);
}

export type JumperPose = 'crouch' | 'flight' | 'telemark' | 'stand' | 'fallen';

export function drawJumper(g: G, x: number, y: number, skiAngle: number, bodyRel: number, pose: JumperPose, look: SkierLook, scale = 1): void {
  const t = transform(x, y, skiAngle, scale);
  const back = shade(look.suit, 0.72);
  const ski = (from: number, to: number, spread: number, color: number) => {
    const ts = transform(x, y, skiAngle + spread, scale);
    const a = ts([from, 0]);
    const b = ts([to, 0]);
    const tip = ts([to + 5, -3]);
    g.lineStyle(3 * scale, color, 1).lineBetween(a[0], a[1], b[0], b[1]).lineBetween(b[0], b[1], tip[0], tip[1]);
  };

  if (pose === 'flight') {
    ski(-16, 40, -0.13, shade(DARK, 0.8));
    ski(-16, 40, 0.07, DARK);
    const dir = (len: number, lift: number): P => [Math.cos(-bodyRel) * len + Math.sin(-bodyRel) * lift, Math.sin(-bodyRel) * len - Math.cos(-bodyRel) * lift];
    const hip = t(dir(15, 4));
    const knee = t(dir(7, 2));
    const shoulder = t(dir(31, 6));
    const head = t(dir(39, 7));
    const hand = t(dir(14, 1));
    limb(g, t([0, -1]), knee, 7 * scale, back);
    limb(g, knee, hip, 8 * scale, look.suit);
    limb(g, hip, shoulder, 11 * scale, look.suit);
    limb(g, shoulder, hand, 5 * scale, back);
    helmet(g, head, 7 * scale, look, skiAngle - bodyRel);
    return;
  }

  if (pose === 'fallen') {
    ski(-18, 30, 0.6, DARK);
    ski(-18, 30, -0.5, shade(DARK, 0.8));
    const hip = t([-10, -6]);
    const shoulder = t([-26, -7]);
    limb(g, t([2, -3]), hip, 8 * scale, look.suit);
    limb(g, hip, shoulder, 11 * scale, look.suit);
    limb(g, shoulder, t([-20, -16]), 5 * scale, back);
    helmet(g, t([-34, -8]), 7 * scale, look, skiAngle + Math.PI);
    return;
  }

  ski(-20, 36, 0, DARK);
  let hip: P;
  let shoulder: P;
  let head: P;
  let knees: [P, P];
  let feet: [P, P];
  let hands: [P, P];
  if (pose === 'crouch') {
    feet = [[0, 0], [2, 0]];
    knees = [[10, -10], [12, -9]];
    hip = [-3, -16];
    shoulder = [14, -22];
    head = [22, -23];
    hands = [[-6, -13], [-4, -12]];
  } else if (pose === 'telemark') {
    feet = [[9, 0], [-9, 0]];
    knees = [[13, -12], [-5, -7]];
    hip = [2, -22];
    shoulder = [5, -40];
    head = [7, -49];
    hands = [[24, -36], [-16, -38]];
  } else {
    feet = [[0, 0], [3, 0]];
    knees = [[1, -12], [4, -12]];
    hip = [0, -23];
    shoulder = [2, -41];
    head = [3, -50];
    hands = [[8, -26], [-4, -26]];
  }
  limb(g, t(hip), t(knees[1]), 7 * scale, back);
  limb(g, t(knees[1]), t(feet[1]), 6.5 * scale, back);
  limb(g, t(shoulder), t(hands[1]), 5 * scale, back);
  limb(g, t(hip), t(shoulder), 11 * scale, look.suit);
  limb(g, t(hip), t(knees[0]), 8 * scale, look.suit);
  limb(g, t(knees[0]), t(feet[0]), 7 * scale, look.suit);
  limb(g, t(shoulder), t(hands[0]), 5.5 * scale, look.suit);
  helmet(g, t(head), 7 * scale, look, skiAngle);
}

export type SkaterPose = 'ready' | 'skate' | 'curve' | 'upright';

export function drawSkater(g: G, x: number, y: number, phase: number, pose: SkaterPose, look: SkierLook, scale = 1, alpha = 1): void {
  const t = transform(x, y, 0, scale);
  const back = shade(look.suit, 0.72);
  const blade = (foot: P) => {
    const a = t([foot[0] - 15, foot[1] + 3]);
    const b = t([foot[0] + 16, foot[1] + 3]);
    g.lineStyle(2 * scale, 0x9aa3ad, alpha).lineBetween(a[0], a[1], b[0], b[1]);
    const c = t([foot[0] - 2, foot[1] + 3]);
    g.lineStyle(3 * scale, DARK, alpha).lineBetween(t(foot)[0], t(foot)[1], c[0], c[1]);
  };
  if (pose === 'upright') {
    const feet: [P, P] = [[-3, 0], [5, 0]];
    blade(feet[1]);
    blade(feet[0]);
    limb(g, t([0, -38]), t(feet[1]), 7 * scale, back, alpha);
    limb(g, t([0, -38]), t(feet[0]), 7.5 * scale, look.suit, alpha);
    limb(g, t([0, -38]), t([2, -62]), 11 * scale, look.suit, alpha);
    limb(g, t([2, -60]), t([-6, -36]), 5 * scale, look.suit, alpha);
    helmet(g, t([4, -72]), 7.5 * scale, { suit: look.suit, accent: look.suit }, 0);
    return;
  }
  const phi = phase * Math.PI * 2;
  const pushA = Math.max(0, Math.sin(phi));
  const pushB = Math.max(0, -Math.sin(phi));
  const hip: P = [-6, -32];
  const shoulder: P = [17, -40];
  const head: P = [27, -41];
  const foot = (push: number): P => [-2 - push * 26, -push * 3];
  const knee = (f: P): P => [(hip[0] + f[0]) / 2 + 9, (hip[1] + f[1]) / 2 + 2];
  const fa = foot(pushA);
  const fb = foot(pushB);
  blade(fb);
  limb(g, t(hip), t(knee(fb)), 7.5 * scale, back, alpha);
  limb(g, t(knee(fb)), t(fb), 7 * scale, back, alpha);
  if (pose === 'curve' || pose === 'ready') {
    const swing = Math.cos(phi);
    limb(g, t(shoulder), t([shoulder[0] + 14 * swing, shoulder[1] + 16 + 4 * Math.abs(swing)]), 5 * scale, back, alpha);
  }
  limb(g, t(hip), t(shoulder), 12 * scale, look.suit, alpha);
  blade(fa);
  limb(g, t(hip), t(knee(fa)), 8 * scale, look.suit, alpha);
  limb(g, t(knee(fa)), t(fa), 7.5 * scale, look.suit, alpha);
  if (pose === 'curve' || pose === 'ready') {
    const swing = -Math.cos(phi);
    limb(g, t(shoulder), t([shoulder[0] + 14 * swing, shoulder[1] + 16 + 4 * Math.abs(swing)]), 5.5 * scale, look.suit, alpha);
  } else {
    limb(g, t(shoulder), t([-2, -38]), 5.5 * scale, look.suit, alpha);
  }
  helmet(g, t(head), 7 * scale, { suit: look.suit, accent: look.suit }, 0);
  const stripe = t([4, -37]);
  g.fillStyle(look.accent, alpha).fillCircle(stripe[0], stripe[1], 3 * scale);
}

export function drawSkierTop(g: G, x: number, y: number, heading: number, look: SkierLook, scale = 1, tuck = false): void {
  const d: P = [Math.sin(heading), Math.cos(heading)];
  const p: P = [Math.cos(heading), -Math.sin(heading)];
  const at = (along: number, side: number): P => [x + (d[0] * along + p[0] * side) * scale, y + (d[1] * along + p[1] * side) * scale];
  for (const side of [-4, 4]) {
    const a = at(-17, side);
    const b = at(20, side);
    g.lineStyle(3 * scale, DARK, 1).lineBetween(a[0], a[1], b[0], b[1]);
  }
  for (const side of [-1, 1]) {
    const hand = at(tuck ? 6 : 3, side * 10);
    const tip = at(tuck ? -18 : -12, side * (tuck ? 12 : 15));
    g.lineStyle(1.6 * scale, 0x50555f, 1).lineBetween(hand[0], hand[1], tip[0], tip[1]);
  }
  const l = at(0, -9);
  const r = at(0, 9);
  g.lineStyle(9 * scale, look.suit, 1).lineBetween(l[0], l[1], r[0], r[1]);
  g.fillStyle(look.suit, 1).fillCircle(l[0], l[1], 4.5 * scale).fillCircle(r[0], r[1], 4.5 * scale);
  const hc = at(tuck ? 7 : 3, 0);
  g.fillStyle(look.accent, 1).fillCircle(hc[0], hc[1], 5.5 * scale);
  const visor = at(tuck ? 10 : 6.5, 0);
  g.fillStyle(0x222222, 0.8).fillCircle(visor[0], visor[1], 2.4 * scale);
}

export function drawStone(g: G, x: number, y: number, r: number, color: number, spin = 0, alpha = 1): void {
  g.fillStyle(0x000000, 0.18 * alpha).fillCircle(x + r * 0.12, y + r * 0.16, r);
  g.fillStyle(0x8c929c, alpha).fillCircle(x, y, r);
  g.fillStyle(0x6d737d, alpha).fillCircle(x, y, r * 0.86);
  g.fillStyle(color, alpha).fillCircle(x, y, r * 0.62);
  const hx = Math.cos(spin) * r * 0.5;
  const hy = Math.sin(spin) * r * 0.5;
  g.lineStyle(Math.max(1.5, r * 0.26), shade(color, 0.6), alpha).lineBetween(x - hx * 0.2, y - hy * 0.2, x + hx, y + hy);
}

export function drawSledBack(g: G, x: number, y: number, tilt: number, look: SkierLook, scale = 1, rider = true): void {
  const t = transform(x, y, tilt, scale);
  const poly = (pts: P[], color: number, alpha = 1) => {
    g.fillStyle(color, alpha).beginPath();
    pts.forEach((p, i) => {
      const [px, py] = t(p);
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    });
    g.closePath().fillPath();
  };
  poly([[-46, 0], [46, 0], [40, -12], [-40, -12]], 0x111418);
  for (const side of [-1, 1]) {
    const a = t([side * 34, 2]);
    const b = t([side * 34, 8]);
    g.lineStyle(4 * scale, 0xb8c2cc, 1).lineBetween(a[0], a[1], b[0], b[1]);
  }
  poly([[-44, -8], [44, -8], [36, -40], [-36, -40]], look.suit);
  poly([[-44, -16], [44, -16], [42, -24], [-42, -24]], look.accent);
  poly([[-30, -40], [30, -40], [22, -50], [-22, -50]], shade(look.suit, 0.75));
  if (!rider) return;
  const head = t([0, -58]);
  g.fillStyle(look.accent, 1).fillCircle(head[0], head[1], 13 * scale);
  g.fillStyle(look.suit, 1).fillCircle(head[0], head[1] - 2 * scale, 9 * scale);
  g.fillStyle(0xffffff, 0.35).fillCircle(head[0] - 4 * scale, head[1] - 6 * scale, 3 * scale);
}
