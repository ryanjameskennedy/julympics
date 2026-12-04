import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { CATEGORY_NAMES } from '../data/athletes';
import { DIFFICULTIES } from '../race/race';
import { EVENTS, JULYMPICS_ORDER } from '../events/events';
import { launchEvent } from '../events/launch';
import {
  clearChampionship,
  eventsDone,
  loadChampionship,
  nextEvent,
  overallStandings,
  setSession,
  type Championship,
} from '../session';
import { addChampionship } from '../storage';
import { drawFlag } from '../ui/flags';
import { addSky, drawMountains } from '../ui/scenery';
import { button, text } from '../ui/widgets';
import { ordinal } from '../util/format';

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
    const standings = overallStandings(c);
    const me = standings.find((s) => s.entrant.isPlayer)!;
    const leader = standings[0];
    const finished = next === null;

    text(this, 70, 36, finished ? 'JULYMPICS · FINAL STANDINGS' : 'JULYMPICS STANDINGS', 28, '#ffffff');
    text(
      this,
      70,
      72,
      `${finished ? 'All seven events done' : `After ${done} of ${JULYMPICS_ORDER.length} events`} · ${CATEGORY_NAMES[c.category]} · ${DIFFICULTIES[c.difficulty].name} · points: 100, 80, 60, 50, 45, 40…`,
      16,
      '#9fb8d6',
    );

    this.drawTable(c, standings);

    const gap = leader.points - me.points;
    let message: string;
    if (finished) {
      message =
        me.rank === 1
          ? `${me.entrant.name} is the Julympics champion!`
          : `${ordinal(me.rank)} overall. ${leader.entrant.name} (${leader.entrant.nation}) takes the title.`;
    } else if (me.rank === 1) {
      const second = standings[1];
      message = `You lead the Julympics by ${me.points - second.points} points!`;
    } else {
      message = `${ordinal(me.rank)} overall, ${gap} points behind ${leader.entrant.name}.`;
    }
    text(this, 70, 650, message, 20, me.rank === 1 ? '#fecc02' : '#ffffff').setOrigin(0, 0.5);

    if (finished) {
      addChampionship({
        date: new Date().toISOString(),
        name: c.name,
        difficulty: c.difficulty,
        category: c.category,
        rank: me.rank,
        points: me.points,
        field: standings.length,
        winner: leader.entrant.name,
        winnerNation: leader.entrant.nation,
      });
      clearChampionship();
      button(this, 960, 650, 160, 50, 'Records', () => this.scene.start('Records'), { size: 19 });
      button(this, 1135, 650, 170, 50, 'Main menu', () => this.scene.start('Menu'), { primary: true, size: 19 });
      this.input.keyboard?.once('keydown-ENTER', () => this.scene.start('Menu'));
      if (me.rank <= 3) this.celebrate(me.rank);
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

  private drawTable(c: Championship, standings: ReturnType<typeof overallStandings>): void {
    const g = this.add.graphics();
    const x = 70;
    const top = 104;
    const rowH = Math.min(30, 500 / standings.length);
    const colX = (i: number) => x + 470 + i * 88;
    text(this, x + 6, top, 'Rk', 13, '#9fb8d6');
    text(this, x + 86, top, 'Athlete', 13, '#9fb8d6');
    JULYMPICS_ORDER.forEach((e, i) => {
      const done = !!c.ranks[e];
      text(this, colX(i), top, EVENTS[e].code, 13, done ? '#fecc02' : '#5d7a9c').setOrigin(0.5, 0);
    });
    text(this, x + 1120, top, 'Total', 13, '#9fb8d6').setOrigin(1, 0);
    standings.forEach((s, i) => {
      const y = top + 22 + i * rowH;
      const e = s.entrant;
      if (e.isPlayer) g.fillStyle(0xfecc02, 0.25).fillRoundedRect(x - 4, y - 3, 1136, rowH - 2, 6);
      else if (i % 2) g.fillStyle(0xffffff, 0.04).fillRect(x - 4, y - 3, 1136, rowH - 2);
      const color = e.isPlayer ? '#fecc02' : e.nation === 'NOR' ? '#ff9b9b' : '#ffffff';
      text(this, x + 6, y, String(s.rank), 16, color);
      drawFlag(g, e.nation, x + 44, y + 2, 26, 17);
      text(this, x + 86, y, e.name, 16, color);
      JULYMPICS_ORDER.forEach((ev, k) => {
        const result = s.perEvent[ev];
        if (!result) return;
        const label = String(result.points);
        const medal = result.rank === 1 ? '#fecc02' : result.rank === 2 ? '#d5dbe3' : result.rank === 3 ? '#e0a96d' : color;
        text(this, colX(k), y, label, 16, medal, { fontStyle: result.rank <= 3 ? 'bold' : 'normal' }).setOrigin(0.5, 0);
      });
      text(this, x + 1120, y, String(s.points), 17, color).setOrigin(1, 0);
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
