import type Phaser from 'phaser';

type G = Phaser.GameObjects.Graphics;
type P = [number, number];

export type SkierPose = 'skate' | 'tuck' | 'stand';

export interface SkierLook {
  suit: number;
  accent: number;
}

export function shade(color: number, factor: number): number {
  const r = Math.min(255, Math.round(((color >> 16) & 0xff) * factor));
  const g = Math.min(255, Math.round(((color >> 8) & 0xff) * factor));
  const b = Math.min(255, Math.round((color & 0xff) * factor));
  return (r << 16) | (g << 8) | b;
}

const SKIN = 0xf1c7a5;
const SKI = 0x2a2f3a;
const POLE = 0x50555f;
const RIFLE = 0x4a2e1c;

interface Frame {
  hip: P;
  shoulder: P;
  head: P;
  feet: [P, P];
  knees: [P, P];
  hands: [P, P];
  poleTips: [P, P];
}

function skateFrame(phase: number): Frame {
  const phi = phase * Math.PI * 2;
  const psi = phi * 2;
  const hip: P = [-2, -40];
  const shoulder: P = [10, -64];
  const head: P = [16, -74];
  const fa: P = [-3 - 13 * Math.cos(phi), -Math.max(0, -Math.cos(phi)) * 5];
  const fb: P = [-3 + 13 * Math.cos(phi), -Math.max(0, Math.cos(phi)) * 5];
  const knee = (f: P): P => [(hip[0] + f[0]) / 2 + 8, (hip[1] + f[1]) / 2];
  const hand: P = [shoulder[0] + 6 + 12 * Math.cos(psi), shoulder[1] + 20 - 6 * Math.cos(psi)];
  const tip: P = [hand[0] - 22 - 12 * (1 - Math.cos(psi)), 0];
  return {
    hip,
    shoulder,
    head,
    feet: [fa, fb],
    knees: [knee(fa), knee(fb)],
    hands: [hand, [hand[0] - 3, hand[1] + 2]],
    poleTips: [tip, [tip[0] - 3, 0]],
  };
}

function tuckFrame(): Frame {
  return {
    hip: [-6, -26],
    shoulder: [12, -36],
    head: [20, -43],
    feet: [
      [-2, 0],
      [3, 0],
    ],
    knees: [
      [9, -15],
      [12, -14],
    ],
    hands: [
      [18, -30],
      [16, -29],
    ],
    poleTips: [
      [-34, -24],
      [-36, -22],
    ],
  };
}

function standFrame(): Frame {
  return {
    hip: [0, -42],
    shoulder: [3, -66],
    head: [5, -77],
    feet: [
      [-4, 0],
      [5, 0],
    ],
    knees: [
      [0, -21],
      [5, -21],
    ],
    hands: [
      [12, -44],
      [-6, -44],
    ],
    poleTips: [
      [16, 0],
      [-10, 0],
    ],
  };
}

export function drawSkier(
  g: G,
  x: number,
  y: number,
  slopeAngle: number,
  phase: number,
  pose: SkierPose,
  look: SkierLook,
  scale = 1,
  alpha = 1,
  rifle = true,
): void {
  const f = pose === 'skate' ? skateFrame(phase) : pose === 'tuck' ? tuckFrame() : standFrame();
  const bodyAngle = slopeAngle * 0.55;
  const cb = Math.cos(bodyAngle);
  const sb = Math.sin(bodyAngle);
  const cs = Math.cos(slopeAngle);
  const ss = Math.sin(slopeAngle);
  const tb = ([px, py]: P): P => [x + (px * cb - py * sb) * scale, y + (px * sb + py * cb) * scale];
  const tf = ([px, py]: P): P => [x + (px * cs - py * ss) * scale, y + (px * ss + py * cs) * scale];

  const line = (a: P, b: P, width: number, color: number) => {
    g.lineStyle(width * scale, color, alpha);
    g.lineBetween(a[0], a[1], b[0], b[1]);
    g.fillStyle(color, alpha);
    g.fillCircle(a[0], a[1], (width * scale) / 2);
    g.fillCircle(b[0], b[1], (width * scale) / 2);
  };

  const backSuit = shade(look.suit, 0.72);
  const ski = (foot: P, color: number) => {
    const base = tf([foot[0], 0]);
    const lift = foot[1] * scale;
    const a = tf([foot[0] - 26, 0]);
    const b = tf([foot[0] + 24, 0]);
    const tip = tf([foot[0] + 29, -3]);
    g.lineStyle(3 * scale, color, alpha);
    g.lineBetween(a[0], a[1] + lift, b[0], b[1] + lift);
    g.lineBetween(b[0], b[1] + lift, tip[0], tip[1] + lift);
    return [base[0], base[1] + lift] as P;
  };

  const hip = tb(f.hip);
  const shoulder = tb(f.shoulder);
  const head = tb(f.head);

  line(tb(f.hands[1]), tb(f.poleTips[1]), 2, POLE);
  const backFoot = ski(f.feet[1], shade(SKI, 0.8));
  line(hip, tb(f.knees[1]), 8, backSuit);
  line(tb(f.knees[1]), backFoot, 7, backSuit);
  line(shoulder, tb(f.hands[1]), 5.5, backSuit);

  if (rifle) {
    const rifleTop = tb([f.shoulder[0] - 13, f.shoulder[1] - 6]);
    const rifleBottom = tb([f.hip[0] - 9, f.hip[1] + 2]);
    line(rifleTop, rifleBottom, 4, RIFLE);
  }

  line(hip, shoulder, 12, look.suit);
  const bibA = tb([f.hip[0] * 0.4 + f.shoulder[0] * 0.6, f.hip[1] * 0.4 + f.shoulder[1] * 0.6]);
  g.fillStyle(0xffffff, alpha * 0.9).fillCircle(bibA[0], bibA[1], 3.2 * scale);

  const frontFoot = ski(f.feet[0], SKI);
  line(hip, tb(f.knees[0]), 8.5, look.suit);
  line(tb(f.knees[0]), frontFoot, 7.5, look.suit);

  g.fillStyle(SKIN, alpha).fillCircle(head[0], head[1], 7.5 * scale);
  g.fillStyle(look.accent, alpha);
  g.slice(head[0], head[1], 8 * scale, Math.PI + bodyAngle, bodyAngle, false).fillPath();
  const bobble = tb([f.head[0] - 6, f.head[1] - 8]);
  g.fillStyle(look.suit, alpha).fillCircle(bobble[0], bobble[1], 2.6 * scale);
  const eye = tb([f.head[0] + 4, f.head[1] - 1]);
  g.fillStyle(0x1b1b1b, alpha).fillCircle(eye[0], eye[1], 1.3 * scale);

  const hand = tb(f.hands[0]);
  line(shoulder, hand, 6, look.suit);
  g.fillStyle(0x222222, alpha).fillCircle(hand[0], hand[1], 3 * scale);
  line(hand, tb(f.poleTips[0]), 2.2, POLE);
}
