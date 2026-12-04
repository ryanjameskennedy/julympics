import type Phaser from 'phaser';
import type { NationCode } from '../data/nations';

type G = Phaser.GameObjects.Graphics;
type Pt = [number, number];

function trace(g: G, pts: Pt[]) {
  g.beginPath();
  pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
  g.closePath();
}

function fillPoly(g: G, pts: Pt[], color: number) {
  trace(g, pts);
  g.fillStyle(color, 1).fillPath();
}

function nordicCross(g: G, x: number, y: number, w: number, h: number, bg: number, cross: number, inner?: number) {
  g.fillStyle(bg, 1).fillRect(x, y, w, h);
  const cx = x + w * 0.36;
  const t = h * (inner ? 0.25 : 0.2);
  g.fillStyle(cross, 1).fillRect(cx - t / 2, y, t, h).fillRect(x, y + h / 2 - t / 2, w, t);
  if (inner) {
    const ti = t * 0.5;
    g.fillStyle(inner, 1).fillRect(cx - ti / 2, y, ti, h).fillRect(x, y + h / 2 - ti / 2, w, ti);
  }
}

function stripes(g: G, x: number, y: number, w: number, h: number, colors: number[], vertical: boolean) {
  colors.forEach((c, i) => {
    g.fillStyle(c, 1);
    if (vertical) g.fillRect(x + (w / colors.length) * i, y, w / colors.length + 0.5, h);
    else g.fillRect(x, y + (h / colors.length) * i, w, h / colors.length + 0.5);
  });
}

function star(g: G, cx: number, cy: number, r: number, color: number, points = 5) {
  const pts: Pt[] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const radius = i % 2 ? r * 0.45 : r;
    pts.push([cx + Math.cos(a) * radius, cy + Math.sin(a) * radius]);
  }
  fillPoly(g, pts, color);
}

function diagonals(g: G, x: number, y: number, w: number, h: number, t: number, color: number) {
  const d = (t * Math.hypot(w, h)) / (2 * h);
  const e = (d * h) / w;
  fillPoly(
    g,
    [
      [x, y],
      [x + d, y],
      [x + w, y + h - e],
      [x + w, y + h],
      [x + w - d, y + h],
      [x, y + e],
    ],
    color,
  );
  fillPoly(
    g,
    [
      [x + w - d, y],
      [x + w, y],
      [x + w, y + e],
      [x + d, y + h],
      [x, y + h],
      [x, y + h - e],
    ],
    color,
  );
}

function unionJack(g: G, x: number, y: number, w: number, h: number) {
  g.fillStyle(0x012169, 1).fillRect(x, y, w, h);
  diagonals(g, x, y, w, h, h * 0.2, 0xffffff);
  diagonals(g, x, y, w, h, h * 0.07, 0xc8102e);
  const wide = h * 0.33;
  const narrow = h * 0.2;
  g.fillStyle(0xffffff, 1)
    .fillRect(x + w / 2 - wide / 2, y, wide, h)
    .fillRect(x, y + h / 2 - wide / 2, w, wide);
  g.fillStyle(0xc8102e, 1)
    .fillRect(x + w / 2 - narrow / 2, y, narrow, h)
    .fillRect(x, y + h / 2 - narrow / 2, w, narrow);
}

const MAPLE_LEAF: Pt[] = [
  [0, -1],
  [0.18, -0.62],
  [0.38, -0.72],
  [0.3, -0.2],
  [0.72, -0.5],
  [0.62, -0.28],
  [0.95, -0.22],
  [0.75, 0.05],
  [0.85, 0.15],
  [0.35, 0.45],
  [0.4, 0.6],
  [0.06, 0.55],
  [0.06, 0.95],
  [-0.06, 0.95],
  [-0.06, 0.55],
  [-0.4, 0.6],
  [-0.35, 0.45],
  [-0.85, 0.15],
  [-0.75, 0.05],
  [-0.95, -0.22],
  [-0.62, -0.28],
  [-0.72, -0.5],
  [-0.3, -0.2],
  [-0.38, -0.72],
  [-0.18, -0.62],
];

export function drawFlag(g: G, code: NationCode, x: number, y: number, w: number, h: number): void {
  const cx = x + w / 2;
  const cy = y + h / 2;
  switch (code) {
    case 'SWE':
      nordicCross(g, x, y, w, h, 0x006aa7, 0xfecc02);
      break;
    case 'NOR':
      nordicCross(g, x, y, w, h, 0xba0c2f, 0xffffff, 0x00205b);
      break;
    case 'FIN':
      nordicCross(g, x, y, w, h, 0xffffff, 0x002f6c);
      break;
    case 'GER':
      stripes(g, x, y, w, h, [0x000000, 0xdd0000, 0xffce00], false);
      break;
    case 'AUT':
      stripes(g, x, y, w, h, [0xed2939, 0xffffff, 0xed2939], false);
      break;
    case 'FRA':
      stripes(g, x, y, w, h, [0x0055a4, 0xffffff, 0xef4135], true);
      break;
    case 'ITA':
      stripes(g, x, y, w, h, [0x009246, 0xffffff, 0xce2b37], true);
      break;
    case 'SUI': {
      g.fillStyle(0xd52b1e, 1).fillRect(x, y, w, h);
      const arm = h * 0.6;
      const t = h * 0.19;
      g.fillStyle(0xffffff, 1)
        .fillRect(x + w / 2 - t / 2, y + h / 2 - arm / 2, t, arm)
        .fillRect(x + w / 2 - arm / 2, y + h / 2 - t / 2, arm, t);
      break;
    }
    case 'USA': {
      const n = 13;
      for (let i = 0; i < n; i++) g.fillStyle(i % 2 ? 0xffffff : 0xb31942, 1).fillRect(x, y + (h / n) * i, w, h / n + 0.5);
      const cw = w * 0.42;
      const ch = (h / n) * 7;
      g.fillStyle(0x0a3161, 1).fillRect(x, y, cw, ch);
      g.fillStyle(0xffffff, 1);
      for (let r = 0; r < 4; r++)
        for (let c = 0; c < 5; c++) g.fillCircle(x + cw * ((c + 0.6) / 5.2), y + ch * ((r + 0.6) / 4.2), Math.max(0.5, h * 0.025));
      break;
    }
    case 'CZE':
      stripes(g, x, y, w, h, [0xffffff, 0xd7141a], false);
      g.fillStyle(0x11457e, 1).fillTriangle(x, y, x + w / 2, y + h / 2, x, y + h);
      break;
    case 'SLO': {
      stripes(g, x, y, w, h, [0xffffff, 0x005da4, 0xed1c24], false);
      const sx = x + w * 0.28;
      const sy = y + h * 0.18;
      const sw = h * 0.3;
      const sh = h * 0.38;
      const shield: Pt[] = [
        [sx - sw / 2, sy],
        [sx + sw / 2, sy],
        [sx + sw / 2, sy + sh * 0.6],
        [sx, sy + sh],
        [sx - sw / 2, sy + sh * 0.6],
      ];
      fillPoly(g, shield, 0x005da4);
      trace(g, shield);
      g.lineStyle(Math.max(0.6, h * 0.03), 0xed1c24, 1).strokePath();
      g.fillStyle(0xffffff, 1).fillTriangle(sx - sw * 0.32, sy + sh * 0.62, sx, sy + sh * 0.22, sx + sw * 0.32, sy + sh * 0.62);
      break;
    }
    case 'JPN':
      g.fillStyle(0xffffff, 1).fillRect(x, y, w, h);
      g.fillStyle(0xbc002d, 1).fillCircle(cx, cy, h * 0.3);
      break;
    case 'POL':
      stripes(g, x, y, w, h, [0xffffff, 0xdc143c], false);
      break;
    case 'CAN': {
      g.fillStyle(0xffffff, 1).fillRect(x, y, w, h);
      g.fillStyle(0xd80621, 1)
        .fillRect(x, y, w / 4, h)
        .fillRect(x + (w * 3) / 4, y, w / 4, h);
      const s = h * 0.36;
      fillPoly(
        g,
        MAPLE_LEAF.map(([px, py]) => [cx + px * s, cy + py * s]),
        0xd80621,
      );
      break;
    }
    case 'NED':
      stripes(g, x, y, w, h, [0xae1c28, 0xffffff, 0x21468b], false);
      break;
    case 'KOR': {
      g.fillStyle(0xffffff, 1).fillRect(x, y, w, h);
      const r = h * 0.25;
      g.fillStyle(0xcd2e3a, 1).fillCircle(cx, cy, r);
      fillPoly(
        g,
        Array.from({ length: 17 }, (_, i): Pt => {
          const a = (i / 16) * Math.PI;
          return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
        }),
        0x0047a0,
      );
      g.fillStyle(0xcd2e3a, 1).fillCircle(cx - r / 2, cy, r / 2);
      g.fillStyle(0x0047a0, 1).fillCircle(cx + r / 2, cy, r / 2);
      const diag = Math.hypot(w, h);
      g.lineStyle(Math.max(0.8, h * 0.04), 0x000000, 1);
      for (const [dx, dy] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        const ux = (dx * w) / diag;
        const uy = (dy * h) / diag;
        for (const k of [-1, 0, 1]) {
          const bx = cx + ux * (h * 0.62 + k * h * 0.06);
          const by = cy + uy * (h * 0.62 + k * h * 0.06);
          g.lineBetween(bx + uy * h * 0.09, by - ux * h * 0.09, bx - uy * h * 0.09, by + ux * h * 0.09);
        }
      }
      break;
    }
    case 'GBR':
      unionJack(g, x, y, w, h);
      break;
    case 'BRA': {
      g.fillStyle(0x009c3b, 1).fillRect(x, y, w, h);
      fillPoly(
        g,
        [
          [x + w * 0.08, cy],
          [cx, y + h * 0.1],
          [x + w * 0.92, cy],
          [cx, y + h * 0.9],
        ],
        0xffdf00,
      );
      g.fillStyle(0x002776, 1).fillCircle(cx, cy, h * 0.24);
      g.lineStyle(Math.max(0.8, h * 0.05), 0xffffff, 1).lineBetween(cx - h * 0.22, cy - h * 0.04, cx + h * 0.22, cy + h * 0.06);
      break;
    }
    case 'NZL':
      g.fillStyle(0x012169, 1).fillRect(x, y, w, h);
      unionJack(g, x, y, w / 2, h / 2);
      for (const [sx, sy, r] of [
        [0.75, 0.2, 0.085],
        [0.65, 0.47, 0.075],
        [0.84, 0.42, 0.075],
        [0.75, 0.8, 0.09],
      ]) {
        star(g, x + w * sx, y + h * sy, h * r, 0xffffff);
        star(g, x + w * sx, y + h * sy, h * r * 0.7, 0xcc142b);
      }
      break;
    case 'AUS':
      g.fillStyle(0x012169, 1).fillRect(x, y, w, h);
      unionJack(g, x, y, w / 2, h / 2);
      star(g, x + w * 0.25, y + h * 0.75, h * 0.15, 0xffffff, 7);
      for (const [sx, sy, r] of [
        [0.75, 0.83, 0.075],
        [0.63, 0.45, 0.07],
        [0.75, 0.17, 0.07],
        [0.86, 0.38, 0.07],
        [0.8, 0.56, 0.04],
      ])
        star(g, x + w * sx, y + h * sy, h * r, 0xffffff, sx === 0.8 ? 5 : 7);
      break;
  }
  g.lineStyle(1, 0x000000, 0.25).strokeRect(x, y, w, h);
}
