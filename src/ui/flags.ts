import type Phaser from 'phaser';
import type { NationCode } from '../data/nations';

type G = Phaser.GameObjects.Graphics;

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

export function drawFlag(g: G, code: NationCode, x: number, y: number, w: number, h: number): void {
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
  }
  g.lineStyle(1, 0x000000, 0.25).strokeRect(x, y, w, h);
}
