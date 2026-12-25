import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { GAME_HEIGHT, GAME_WIDTH, PLAYER_NATION } from '../config';
import { CATEGORY_NAMES } from '../data/athletes';
import { NATIONS } from '../data/nations';
import { sendResults } from '../online/leaderboard';
import { DIFFICULTIES } from '../race/race';
import { EVENTS, JULYMPICS_ORDER } from '../events/events';
import { launchEvent } from '../events/launch';
import {
  clearChampionship,
  eventsDone,
  loadChampionship,
  medalTable,
  medalWords,
  nextEvent,
  playerMedals,
  setSession,
  type Championship,
  type NationStanding,
} from '../session';
import { addChampionship } from '../storage';
import { drawFlag } from '../ui/flags';
import { addSky, drawMountains } from '../ui/scenery';
import { button, text } from '../ui/widgets';
import { ordinal } from '../util/format';

const MEDAL_COLORS = [0xfecc02, 0xd5dbe3, 0xe0a96d];
const MEDAL_TEXT = ['#fecc02', '#d5dbe3', '#e0a96d'];

export class StandingsScene extends Phaser.Scene {
  private confetti: { x: number; y: number; vy: number; vx: number; color: number; rot: number }[] = [];
  private confettiGfx!: Phaser.GameObjects.Graphics;

  constructor() {
    super('Standings');
  }

  create(): void {
    this.input.setDefaultCursor('default');
    this.cameras.main.fadeIn(400, 11, 37, 69);
    this.confetti = [];
    const c = loadChampionship();
    this.confettiGfx = this.add.graphics().setDepth(10);
    if (!c) {
      this.scene.start('Menu');
      return;
    }
    addSky(this);
    const bg = this.add.graphics();
    drawMountains(bg, 900, 470);
    bg.fillStyle(0xf4f8fc, 1).fillRect(0, 470, GAME_WIDTH, GAME_HEIGHT - 470);
    bg.fillStyle(0x0b2545, 0.94).fillRoundedRect(40, 20, 1200, 680, 16);

    const done = eventsDone(c);
    const next = nextEvent(c);
    const table = medalTable(c);
    const sweden = table.find((s) => s.nation === PLAYER_NATION)!;
    const leader = NATIONS[table[0].nation].name;
    const mine = playerMedals(c);
    const finished = next === null;

    text(this, 70, 36, finished ? 'JULYMPICS · FINAL MEDAL TABLE' : 'JULYMPICS MEDAL TABLE', 28, '#ffffff');
    text(
      this,
      70,
      72,
      `${finished ? 'All seven events done' : `After ${done} of ${JULYMPICS_ORDER.length} events`} · ${CATEGORY_NAMES[c.category]} · ${DIFFICULTIES[c.difficulty].name} · every medal counts for its nation · ringed medals are yours`,
      16,
      '#9fb8d6',
    );

    this.drawTable(c, table);

    const top = sweden.rank === 1;
    let message: string;
    if (finished) message = top ? 'Julympics champions: Sweden!' : `Sweden ${ordinal(sweden.rank)}. Julympics champions: ${leader}.`;
    else message = top ? 'Top of the medal table: Sweden!' : `Sweden ${ordinal(sweden.rank)} in the medal table, behind ${leader}.`;
    text(this, 70, 636, message, 20, top ? '#fecc02' : '#ffffff').setOrigin(0, 0.5);
    const yours = mine.some((n) => n > 0) ? `Your medals: ${medalWords(mine)}` : `No medals for you ${finished ? 'this time' : 'yet'}`;
    text(this, 70, 666, yours, 16, '#9fb8d6', { fontStyle: 'normal' }).setOrigin(0, 0.5);

    if (finished) {
      addChampionship({
        date: new Date().toISOString(),
        name: c.name,
        difficulty: c.difficulty,
        category: c.category,
        rank: sweden.rank,
        medals: mine,
        winner: leader,
        winnerNation: table[0].nation,
      });
      clearChampionship();
      void sendResults().catch(() => undefined);
      button(this, 960, 650, 160, 50, 'Records', () => this.scene.start('Records'), { size: 19 });
      button(this, 1135, 650, 170, 50, 'Main menu', () => this.scene.start('Menu'), { primary: true, size: 19 });
      this.input.keyboard?.once('keydown-ENTER', () => this.scene.start('Menu'));
      if (sweden.rank <= 3 && sweden.medals.some((n) => n > 0)) this.celebrate(sweden.rank);
    } else {
      const go = () => {
        setSession({ name: c.name, difficulty: c.difficulty, category: c.category, championship: true });
        launchEvent(this.scene, next);
      };
      button(this, 900, 650, 280, 50, `Next: ${EVENTS[next].short}`, go, { primary: true, size: 20 });
      button(this, 1135, 650, 170, 50, 'Main menu', () => this.scene.start('Menu'), { size: 19 });
      this.input.keyboard?.once('keydown-ENTER', go);
    }
    this.children.bringToTop(this.confettiGfx);
  }

  private drawTable(c: Championship, table: NationStanding[]): void {
    const g = this.add.graphics();
    const x = 70;
    const top = 108;
    const rowH = Math.min(34, 480 / table.length);
    const colX = (i: number) => x + 380 + i * 82;
    const countX = [x + 960, x + 1015, x + 1070];
    text(this, x + 6, top, 'Rk', 13, '#9fb8d6');
    text(this, x + 86, top, 'Nation', 13, '#9fb8d6');
    JULYMPICS_ORDER.forEach((e, i) => {
      text(this, colX(i), top, EVENTS[e].code, 13, c.results[e] ? '#fecc02' : '#5d7a9c').setOrigin(0.5, 0);
    });
    ['G', 'S', 'B'].forEach((label, i) => text(this, countX[i], top, label, 13, MEDAL_TEXT[i]).setOrigin(0.5, 0));
    text(this, x + 1120, top, 'Total', 13, '#9fb8d6').setOrigin(1, 0);
    table.forEach((s, i) => {
      const y = top + 24 + i * rowH;
      const mid = y + 9;
      const home = s.nation === PLAYER_NATION;
      if (home) g.fillStyle(0xfecc02, 0.25).fillRoundedRect(x - 4, y - 4, 1136, rowH - 2, 6);
      else if (i % 2) g.fillStyle(0xffffff, 0.04).fillRect(x - 4, y - 4, 1136, rowH - 2);
      const color = home ? '#fecc02' : s.nation === 'NOR' ? '#ff9b9b' : '#ffffff';
      text(this, x + 6, y, String(s.rank), 16, color);
      drawFlag(g, s.nation, x + 44, y + 1, 26, 17);
      text(this, x + 86, y, NATIONS[s.nation].name, 16, color);
      JULYMPICS_ORDER.forEach((event, k) => {
        const medals = [...(s.perEvent[event] ?? [])].sort((a, b) => a.rank - b.rank);
        medals.forEach((m, j) => {
          const mx = colX(k) + (j - (medals.length - 1) / 2) * 18;
          g.fillStyle(MEDAL_COLORS[m.rank - 1], 1).fillCircle(mx, mid, 7);
          if (m.isPlayer) g.lineStyle(2, 0xffffff, 1).strokeCircle(mx, mid, 9);
        });
      });
      s.medals.forEach((n, k) => text(this, countX[k], y, String(n), 16, n ? MEDAL_TEXT[k] : '#5d7a9c').setOrigin(0.5, 0));
      text(this, x + 1120, y, String(s.medals[0] + s.medals[1] + s.medals[2]), 17, color).setOrigin(1, 0);
    });
  }

  private celebrate(rank: number): void {
    sfx.fanfare();
    const colors = rank === 1 ? [0x006aa7, 0xfecc02, 0xffffff] : [0x006aa7, 0xfecc02, 0xcd7f32, 0xc0c0c0];
    for (let i = 0; i < 180; i++) {
      this.confetti.push({
        x: Math.random() * GAME_WIDTH,
        y: -Math.random() * GAME_HEIGHT,
        vx: (Math.random() - 0.5) * 60,
        vy: 80 + Math.random() * 120,
        rot: Math.random() * Math.PI,
        color: colors[i % colors.length],
      });
    }
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    const g = this.confettiGfx.clear();
    for (const p of this.confetti) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += 4 * dt;
      if (p.y > GAME_HEIGHT + 10) {
        p.y = -10;
        p.x = Math.random() * GAME_WIDTH;
      }
      const w = 9 * Math.abs(Math.cos(p.rot));
      g.fillStyle(p.color, 1).fillRect(p.x - w / 2, p.y - 3, Math.max(1, w), 6);
    }
  }
}
