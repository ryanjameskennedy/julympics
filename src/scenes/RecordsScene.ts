import Phaser from 'phaser';
import { EVENTS, MENU_ORDER, type EventId } from '../events/events';
import { formatScore } from '../events/sheet';
import { BIATHLON_FORMATS, DIFFICULTIES, FORMATS, type DifficultyId, type FormatId } from '../race/race';
import { bestFor, loadChampionships, loadHistory, loadPractice, type ResultRecord } from '../storage';
import { drawFlag } from '../ui/flags';
import { addSky, drawMountains } from '../ui/scenery';
import { button, text } from '../ui/widgets';
import { ordinal } from '../util/format';

const DIFFICULTY_IDS = Object.keys(DIFFICULTIES) as DifficultyId[];

interface BestRow {
  label: string;
  event: EventId;
  variant: string;
}

const BEST_ROWS: BestRow[] = [
  ...BIATHLON_FORMATS.map((f) => ({ label: `Biathlon ${FORMATS[f].short}`, event: 'biathlon' as const, variant: f })),
  ...MENU_ORDER.filter((e) => e !== 'biathlon').map((e) => ({ label: EVENTS[e].short, event: e, variant: e })),
];

function when(iso: string): string {
  const d = new Date(iso);
  const day = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return `${day} ${time}`;
}

function pct(hits: number, shots: number): string {
  return shots ? `${Math.round((hits / shots) * 100)}%` : '–';
}

function eventLabel(r: ResultRecord): string {
  return r.event === 'biathlon' ? `Biathlon ${FORMATS[r.variant as FormatId]?.short ?? ''}`.trim() : EVENTS[r.event].short;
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

    const title = text(this, 70, 40, 'RECORDS', 34, '#ffffff');
    text(this, title.x + title.width + 18, 56, 'Saved in this browser', 15, '#9fb8d6');

    const history = loadHistory();
    this.drawBests(history);
    this.drawCabinet(history);
    this.drawJulympics();
    this.drawRecent(history);

    button(this, 1130, 650, 170, 48, 'Back', () => this.scene.start('Menu'), { primary: true, size: 20 });
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start('Menu'));
  }

  private drawBests(history: ResultRecord[]): void {
    const x = 70;
    const y = 96;
    const names = new Set(history.map((r) => r.name));
    text(this, x, y, 'PERSONAL BESTS', 16, '#fecc02');
    DIFFICULTY_IDS.forEach((d, j) => text(this, x + 220 + j * 160, y + 26, DIFFICULTIES[d].name, 14, '#9fb8d6'));
    BEST_ROWS.forEach((row, i) => {
      const rowY = y + 50 + i * 30;
      text(this, x, rowY, row.label, 16, '#ffffff');
      DIFFICULTY_IDS.forEach((d, j) => {
        const best = bestFor(row.event, row.variant, d, history);
        const cell = best ? `${formatScore(row.event, best.score)}  ${ordinal(best.rank)}` : '–';
        const cellText = text(this, x + 220 + j * 160, rowY, cell, 16, best?.rank === 1 ? '#fecc02' : '#e6eef7');
        if (best && names.size > 1) cellText.setText(`${cell}  ${best.holder.split(' ')[0]}`).setFontSize(13);
      });
    });
  }

  private drawCabinet(history: ResultRecord[]): void {
    const x = 790;
    const y = 96;
    const g = this.add.graphics();
    text(this, x, y, 'MEDAL CABINET', 16, '#fecc02');
    const medals: [number, number, string][] = [
      [1, 0xfecc02, 'Gold'],
      [2, 0xc0c7d0, 'Silver'],
      [3, 0xd09a5c, 'Bronze'],
    ];
    medals.forEach(([rank, color, label], i) => {
      const mx = x + 40 + i * 130;
      const count = history.filter((r) => r.rank === rank && !r.dnf).length;
      g.fillStyle(0x1d5fb4, 1).fillTriangle(mx - 12, y + 32, mx + 12, y + 32, mx, y + 52);
      g.fillStyle(color, 1).fillCircle(mx, y + 68, 22);
      g.lineStyle(2, 0x0b2545, 0.4).strokeCircle(mx, y + 68, 16);
      text(this, mx, y + 68, String(count), 20, '#0b2545').setOrigin(0.5);
      text(this, mx, y + 102, label, 14, '#9fb8d6').setOrigin(0.5);
    });

    const biathlon = history.filter((r) => r.event === 'biathlon');
    const stages = biathlon.reduce((a, r) => a + r.misses.length, 0);
    const misses = biathlon.reduce((a, r) => a + r.misses.reduce((m, n) => m + n, 0), 0);
    const clean = biathlon.reduce((a, r) => a + r.misses.filter((m) => m === 0).length, 0);
    const events = new Set(history.map((r) => r.event)).size;
    const p = loadPractice();
    const lines = [
      `Results: ${history.length} across ${events} event${events === 1 ? '' : 's'}`,
      `Ahead of every Norwegian: ${history.filter((r) => r.norwayBeaten).length}`,
      `Biathlon shooting: ${pct(stages * 5 - misses, stages * 5)} · ${clean}/${stages} clean`,
      `Practice: prone ${pct(p.prone.hits, p.prone.shots)} · standing ${pct(p.standing.hits, p.standing.shots)}`,
    ];
    text(this, x, y + 124, lines.join('\n'), 15, '#e6eef7', { lineSpacing: 7, fontStyle: 'normal' });
  }

  private drawJulympics(): void {
    const x = 790;
    const y = 330;
    const list = loadChampionships();
    text(this, x, y, 'JULYMPICS', 16, '#fecc02');
    if (list.length === 0) {
      text(this, x, y + 28, 'No championship finished yet.\nAll seven events, one title.', 15, '#e6eef7', { fontStyle: 'normal', lineSpacing: 6 });
      return;
    }
    const titles = list.filter((c) => c.rank === 1);
    const best = list.reduce((a, b) => (b.rank < a.rank ? b : a));
    const last = list[list.length - 1];
    const medals = list.reduce((a, c) => a + (c.medals ?? [0, 0, 0]).reduce((m, n) => m + n, 0), 0);
    const lines = [
      `Titles for Sweden: ${titles.length} of ${list.length}${titles.length ? ` · last ${when(titles[titles.length - 1].date).split(' ').slice(0, 2).join(' ')}` : ''}`,
      `Best finish: Sweden ${ordinal(best.rank)} (${DIFFICULTIES[best.difficulty].name})`,
      `Latest: Sweden ${ordinal(last.rank)} · champions ${last.winner}`,
      `Your Julympics medals: ${medals}`,
    ];
    text(this, x, y + 28, lines.join('\n'), 15, '#e6eef7', { lineSpacing: 7, fontStyle: 'normal' });
  }

  private drawRecent(history: ResultRecord[]): void {
    const x = 70;
    const y = 450;
    const g = this.add.graphics();
    text(this, x, y, 'RECENT RESULTS', 16, '#fecc02');
    const cols = [0, 130, 290, 470, 590, 680, 830];
    ['When', 'Athlete', 'Event', 'Rivals', 'Place', 'Result', 'Winner'].forEach((h, i) => text(this, x + cols[i], y + 26, h, 14, '#9fb8d6'));
    const recent = history.slice(-5).reverse();
    if (recent.length === 0) {
      text(this, x, y + 58, 'No results yet. They will appear here.', 17, '#e6eef7', { fontStyle: 'normal' });
      return;
    }
    recent.forEach((r, i) => {
      const rowY = y + 50 + i * 26;
      const color = r.rank === 1 && !r.dnf ? '#fecc02' : '#ffffff';
      const cells = [
        when(r.date),
        r.name,
        eventLabel(r),
        `${DIFFICULTIES[r.difficulty].name} · ${r.category === 'men' ? 'M' : 'W'}`,
        r.dnf ? 'DNF' : `${ordinal(r.rank)} / ${r.field}`,
        r.dnf ? '–' : formatScore(r.event, r.score),
      ];
      cells.forEach((c, k) => text(this, x + cols[k], rowY, c, 15, color, { fontStyle: k === 4 ? 'bold' : 'normal' }));
      drawFlag(g, r.winnerNation, x + cols[6], rowY + 2, 22, 14);
      text(this, x + cols[6] + 30, rowY, r.winner, 15, color, { fontStyle: 'normal' });
    });
  }
}
