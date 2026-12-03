import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';

type G = Phaser.GameObjects.Graphics;

export function ensureGradient(scene: Phaser.Scene, key: string, stops: [number, string][], height = GAME_HEIGHT): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, 4, height);
  if (!tex) return;
  const ctx = tex.getContext();
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  for (const [at, color] of stops) grad.addColorStop(at, color);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, height);
  tex.refresh();
}

export function addSky(scene: Phaser.Scene): Phaser.GameObjects.Image {
  ensureGradient(scene, 'sky', [
    [0, '#5b8fd1'],
    [0.55, '#bcd6f0'],
    [1, '#eef5fb'],
  ]);
  return scene.add.image(0, 0, 'sky').setOrigin(0).setDisplaySize(GAME_WIDTH, GAME_HEIGHT);
}

export function ridge(x: number, seed: number): number {
  return (
    Math.sin(x * 0.0023 + seed) * 0.5 +
    Math.sin(x * 0.0061 + seed * 2.3) * 0.28 +
    Math.sin(x * 0.0143 + seed * 0.7) * 0.14 +
    Math.abs(Math.sin(x * 0.0031 + seed * 1.7)) * 0.4
  );
}

export function drawRidge(
  g: G,
  offset: number,
  baseY: number,
  amplitude: number,
  seed: number,
  color: number,
  alpha = 1,
): void {
  g.fillStyle(color, alpha);
  g.beginPath();
  g.moveTo(0, GAME_HEIGHT);
  for (let x = 0; x <= GAME_WIDTH + 20; x += 20) g.lineTo(x, baseY - ridge(x + offset, seed) * amplitude);
  g.lineTo(GAME_WIDTH, GAME_HEIGHT);
  g.closePath();
  g.fillPath();
}

export function drawMountains(g: G, offset: number, baseY: number): void {
  drawRidge(g, offset * 0.05, baseY - 40, 130, 1.3, 0xaabfd8);
  drawRidge(g, offset * 0.12, baseY + 10, 70, 4.1, 0x8aa3bf);
}

export function drawTree(g: G, x: number, baseY: number, height: number, color = 0x1f4d3a, alpha = 1): void {
  const w = height * 0.42;
  g.fillStyle(0x4a3424, alpha).fillRect(x - height * 0.03, baseY - height * 0.12, height * 0.06, height * 0.12);
  for (let i = 0; i < 3; i++) {
    const top = baseY - height + i * height * 0.24;
    const bottom = baseY - height * 0.1 - (2 - i) * height * 0.2;
    const half = w * (0.55 + i * 0.22);
    g.fillStyle(color, alpha).fillTriangle(x, top, x - half, bottom, x + half, bottom);
    g.fillStyle(0xffffff, alpha * 0.9).fillTriangle(x, top, x - half * 0.45, top + (bottom - top) * 0.4, x + half * 0.45, top + (bottom - top) * 0.4);
  }
}

export function drawForest(g: G, offset: number, baseY: number, spacing: number, height: number, color: number, alpha: number): void {
  const start = Math.floor(offset / spacing) - 1;
  for (let i = start; i < start + GAME_WIDTH / spacing + 3; i++) {
    const r = hash(i);
    const x = i * spacing - offset + (r - 0.5) * spacing * 0.6;
    drawTree(g, x, baseY + r * 10, height * (0.7 + r * 0.5), color, alpha);
  }
}

export function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export class Snowfall {
  private flakes: { x: number; y: number; r: number; speed: number; drift: number }[] = [];

  constructor(count: number) {
    for (let i = 0; i < count; i++) {
      this.flakes.push({
        x: Math.random() * GAME_WIDTH,
        y: Math.random() * GAME_HEIGHT,
        r: 1 + Math.random() * 2.4,
        speed: 25 + Math.random() * 45,
        drift: Math.random() * Math.PI * 2,
      });
    }
  }

  update(g: G, dt: number, scrollX = 0, t = 0): void {
    g.fillStyle(0xffffff, 0.85);
    for (const f of this.flakes) {
      f.y += f.speed * dt * (f.r / 2);
      f.x += Math.sin(t * 0.8 + f.drift) * 12 * dt - scrollX * (f.r / 3.4);
      if (f.y > GAME_HEIGHT + 5) {
        f.y = -5;
        f.x = Math.random() * GAME_WIDTH;
      }
      if (f.x < -10) f.x += GAME_WIDTH + 20;
      if (f.x > GAME_WIDTH + 10) f.x -= GAME_WIDTH + 20;
      g.fillCircle(f.x, f.y, f.r);
    }
  }
}
