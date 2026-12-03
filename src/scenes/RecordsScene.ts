import Phaser from 'phaser';
import { DIFFICULTIES, FORMATS, type DifficultyId, type FormatId } from '../race/race';
import { bestFor, loadHistory, loadPractice, type RaceRecord } from '../storage';
import { drawFlag } from '../ui/flags';
import { addSky, drawMountains } from '../ui/scenery';
import { button, text } from '../ui/widgets';
import { formatTime, ordinal } from '../util/format';

const FORMAT_IDS = Object.keys(FORMATS) as FormatId[];
const DIFFICULTY_IDS = Object.keys(DIFFICULTIES) as DifficultyId[];

function when(iso: string): string {
  const d = new Date(iso);
  const day = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return `${day} ${time}`;
}

function pct(hits: number, shots: number): string {
  return shots ? `${Math.round((hits / shots) * 100)}%` : '–';
}

export class RecordsScene extends Phaser.Scene {
  constructor() {
    super('Records');
  }

  create(): void {
    this.input.setDefaultCursor('default');
    addSky(this);
    const bg = this.add.graphics();
    drawMountains(bg, 800, 470);
    bg.fillStyle(0x0b2545, 0.94).fillRoundedRect(40, 24, 1200, 672, 18);

    const title = text(this, 70, 44, 'RECORDS', 34, '#ffffff');
    text(this, title.x + title.width + 18, 60, 'Saved in this browser', 15, '#9fb8d6');

    const history = loadHistory();
    this.drawBests(history);
    this.drawCabinet(history);
    this.drawRecent(history);
    this.drawPractice();

    button(this, 1130, 650, 170, 48, 'Back', () => this.scene.start('Menu'), { primary: true, size: 20 });
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start('Menu'));
  }

  private drawBests(history: RaceRecord[]): void {
    const x = 70;
    const y = 104;
    const names = new Set(history.map((r) => r.name));
    text(this, x, y, 'PERSONAL BESTS', 16, '#fecc02');
    DIFFICULTY_IDS.forEach((d, j) => text(this, x + 250 + j * 140, y + 30, DIFFICULTIES[d].name, 15, '#9fb8d6'));
    FORMAT_IDS.forEach((f, i) => {
      const rowY = y + 60 + i * 44;
      text(this, x, rowY, FORMATS[f].name, 17, '#ffffff');
      DIFFICULTY_IDS.forEach((d, j) => {
        const best = bestFor(f, d, history);
        const cell = best ? `${formatTime(best.time)}  ${ordinal(best.rank)}` : '–';
        text(this, x + 250 + j * 140, rowY, cell, 17, best?.rank === 1 ? '#fecc02' : '#e6eef7');
        if (best && names.size > 1) text(this, x + 250 + j * 140, rowY + 20, best.timeHolder, 11, '#9fb8d6');
      });
    });
  }

  private drawCabinet(history: RaceRecord[]): void {
    const x = 760;
    const y = 104;
    const g = this.add.graphics();
    text(this, x, y, 'MEDAL CABINET', 16, '#fecc02');
    const medals: [number, number, string][] = [
      [1, 0xfecc02, 'Gold'],
      [2, 0xc0c7d0, 'Silver'],
      [3, 0xd09a5c, 'Bronze'],
    ];
    medals.forEach(([rank, color, label], i) => {
      const mx = x + 40 + i * 140;
      const count = history.filter((r) => r.rank === rank).length;
      g.fillStyle(0x1d5fb4, 1).fillTriangle(mx - 12, y + 36, mx + 12, y + 36, mx, y + 58);
      g.fillStyle(color, 1).fillCircle(mx, y + 74, 22);
      g.lineStyle(2, 0x0b2545, 0.4).strokeCircle(mx, y + 74, 16);
      text(this, mx, y + 74, String(count), 20, '#0b2545').setOrigin(0.5);
      text(this, mx, y + 108, label, 14, '#9fb8d6').setOrigin(0.5);
    });

    let shots = 0;
    let misses = 0;
    let stages = 0;
    let clean = 0;
    for (const r of history) {
      shots += FORMATS[r.format].stages.length * 5;
      misses += r.misses.reduce((a, b) => a + b, 0);
      stages += r.misses.length;
      clean += r.misses.filter((m) => m === 0).length;
    }
    const norway = history.filter((r) => r.norwayBeaten).length;
    const lines = [
      `Races finished: ${history.length}`,
      `Finished ahead of every Norwegian: ${norway}`,
      `Shooting: ${pct(shots - misses, shots)} hits · ${clean}/${stages} clean stages`,
    ];
    text(this, x, y + 136, lines.join('\n'), 16, '#e6eef7', { lineSpacing: 8, fontStyle: 'normal' });
  }

  private drawRecent(history: RaceRecord[]): void {
    const x = 70;
    const y = 352;
    const g = this.add.graphics();
    text(this, x, y, 'RECENT RACES', 16, '#fecc02');
    const cols = [0, 140, 300, 520, 650, 740, 860, 990];
    ['When', 'Athlete', 'Competition', 'Rivals', 'Place', 'Time', 'Shooting', 'Winner'].forEach((h, i) =>
      text(this, x + cols[i], y + 28, h, 14, '#9fb8d6'),
    );
    const recent = history.slice(-8).reverse();
    if (recent.length === 0) {
      text(this, x, y + 62, 'No races yet. Your results will appear here.', 17, '#e6eef7', { fontStyle: 'normal' });
      return;
    }
    recent.forEach((r, i) => {
      const rowY = y + 54 + i * 28;
      const color = r.rank === 1 ? '#fecc02' : '#ffffff';
      const cells = [
        when(r.date),
        r.name,
        FORMATS[r.format].short,
        DIFFICULTIES[r.difficulty].name,
        `${ordinal(r.rank)} / ${r.field}`,
        formatTime(r.time),
        r.misses.length ? r.misses.join('+') : '–',
      ];
      cells.forEach((c, k) => text(this, x + cols[k], rowY, c, 15, color, { fontStyle: k === 4 ? 'bold' : 'normal' }));
      drawFlag(g, r.winnerNation, x + cols[7], rowY + 2, 22, 14);
      text(this, x + cols[7] + 30, rowY, r.winner, 15, color, { fontStyle: 'normal' });
    });
  }

  private drawPractice(): void {
    const p = loadPractice();
    const line = (label: string, s: { shots: number; hits: number; cleanBouts: number; bouts: number }) =>
      s.bouts ? `${label} ${pct(s.hits, s.shots)} (${s.cleanBouts}/${s.bouts} clean)` : `${label} –`;
    text(this, 70, 640, 'SHOOTING PRACTICE', 14, '#fecc02');
    text(this, 70, 662, `${line('Prone', p.prone)}   ·   ${line('Standing', p.standing)}`, 15, '#e6eef7', {
      fontStyle: 'normal',
    });
  }
}
