import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { NATIONS } from '../data/nations';
import { getRace, startRace, type Standing } from '../race/race';
import { addRecord, bestFor } from '../storage';
import { drawFlag } from '../ui/flags';
import { addSky, drawMountains } from '../ui/scenery';
import { drawSkier } from '../ui/skier';
import { button, text } from '../ui/widgets';
import { formatGap, formatTime, ordinal } from '../util/format';

interface Confetti {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  color: number;
}

export class ResultsScene extends Phaser.Scene {
  private confetti: Confetti[] = [];
  private confettiGfx!: Phaser.GameObjects.Graphics;

  constructor() {
    super('Results');
  }

  create(): void {
    this.input.setDefaultCursor('default');
    this.cameras.main.fadeIn(400, 11, 37, 69);
    const race = getRace();
    const standings = race.finalStandings();
    const me = standings.find((s) => s.competitor.isPlayer)!;
    const playerName = race.player.name;
    const previousBest = bestFor(race.format.id, race.difficulty.id);
    const newBest = previousBest === null || me.time < previousBest.time;
    addRecord({
      date: new Date().toISOString(),
      name: playerName,
      format: race.format.id,
      difficulty: race.difficulty.id,
      rank: me.rank,
      field: standings.length,
      time: me.time,
      misses: [...race.player.misses],
      winner: standings[0].competitor.isPlayer ? playerName : standings[0].competitor.name,
      winnerNation: standings[0].competitor.nation,
      norwayBeaten: standings.every((s) => s.competitor.nation !== 'NOR' || s.rank > me.rank),
    });

    addSky(this);
    const bg = this.add.graphics();
    drawMountains(bg, 300, 470);
    bg.fillStyle(0xf4f8fc, 1).fillRect(0, 470, GAME_WIDTH, GAME_HEIGHT - 470);
    bg.fillStyle(0x0b2545, 0.92).fillRoundedRect(500, 24, 760, 672, 16);

    text(this, 40, 30, 'THE VERDICT IS IN', 18, '#0b2545');
    text(this, 40, 54, race.format.name, 34, '#0b2545');
    text(this, 40, 96, `${race.difficulty.name} · Women`, 18, '#24558c');

    this.drawPodium(standings, playerName);
    this.drawTable(standings, playerName);

    const leader = standings[0];
    const norwayAhead = standings.filter((s) => s.competitor.nation === 'NOR' && s.rank < me.rank).length;
    let verdict: string;
    if (me.rank === 1) verdict = `GOLD FOR SWEDEN!\n${playerName} beats Norway!`;
    else if (norwayAhead === 0) verdict = `${ordinal(me.rank)} place, ahead of\nevery Norwegian!`;
    else if (leader.competitor.nation === 'NOR')
      verdict = `Norway on top again.\n${leader.competitor.name} wins. Revenge next time!`;
    else verdict = `${leader.competitor.name} (${leader.competitor.nation}) wins.\nYou were ${ordinal(me.rank)}.`;
    text(this, 250, 470, verdict, 24, me.rank === 1 ? '#c99a00' : '#0b2545', { align: 'center' }).setOrigin(0.5, 0);

    const misses = race.totalShootingMisses(race.player);
    const shots = race.format.stages.length * 5;
    const pbLine = newBest
      ? previousBest === null
        ? 'First result recorded!'
        : `New personal best! (was ${formatTime(previousBest.time)})`
      : `Personal best ${formatTime(previousBest.time)}`;
    const shootingLine = shots ? ` · shooting ${shots - misses}/${shots}` : '';
    text(this, 250, 548, `${formatTime(me.time)}${shootingLine}\n${pbLine}`, 18, '#24558c', {
      align: 'center',
    }).setOrigin(0.5, 0);

    button(this, 92, 650, 150, 52, 'Race again', () => this.again(), { primary: true, size: 20 });
    button(this, 252, 650, 150, 52, 'Records', () => this.scene.start('Records'), { size: 19 });
    button(this, 412, 650, 150, 52, 'Main menu', () => this.scene.start('Menu'), { size: 19 });
    this.input.keyboard?.once('keydown-ENTER', () => this.again());

    this.confettiGfx = this.add.graphics().setDepth(10);
    this.confetti = [];
    if (me.rank <= 3) {
      sfx.fanfare();
      const colors = me.rank === 1 ? [0x006aa7, 0xfecc02, 0xffffff] : [0x006aa7, 0xfecc02, 0xcd7f32, 0xc0c0c0];
      for (let i = 0; i < 160; i++) {
        this.confetti.push({
          x: Math.random() * GAME_WIDTH,
          y: -Math.random() * GAME_HEIGHT,
          vx: (Math.random() - 0.5) * 60,
          vy: 80 + Math.random() * 120,
          rot: Math.random() * Math.PI,
          spin: (Math.random() - 0.5) * 8,
          color: colors[i % colors.length],
        });
      }
    }
  }

  private again(): void {
    const race = getRace();
    startRace(race.format.id, race.difficulty.id, race.player.name);
    this.scene.start('Ski');
  }

  private drawPodium(standings: Standing[], playerName: string): void {
    const g = this.add.graphics();
    const base = 420;
    const blocks: [number, number, number, string][] = [
      [0, 250, 120, '1'],
      [1, 120, 85, '2'],
      [2, 380, 60, '3'],
    ];
    for (const [idx, x, h, label] of blocks) {
      const s = standings[idx];
      if (!s) continue;
      const c = s.competitor;
      g.fillStyle(idx === 0 ? 0xfecc02 : idx === 1 ? 0xc0c7d0 : 0xd09a5c, 1).fillRect(x - 58, base - h, 116, h);
      g.lineStyle(2, 0x0b2545, 0.4).strokeRect(x - 58, base - h, 116, h);
      text(this, x, base - h / 2, label, 40, '#0b2545').setOrigin(0.5);
      drawSkier(g, x, base - h, 0, 0, 'stand', NATIONS[c.nation], 1.1);
      drawFlag(g, c.nation, x - 18, base - h - 132, 36, 24);
      const who = c.isPlayer ? playerName.split(' ')[0] : c.name.split(' ').slice(-1)[0];
      text(this, x, base - h - 150, who, 17, c.isPlayer ? '#c99a00' : '#0b2545').setOrigin(0.5);
    }
  }

  private drawTable(standings: Standing[], playerName: string): void {
    const g = this.add.graphics();
    const x = 520;
    const top = 44;
    const rowH = Math.min(36, (GAME_HEIGHT - 100) / standings.length);
    text(this, x + 8, top, 'Rk', 14, '#9fb8d6');
    text(this, x + 90, top, 'Athlete', 14, '#9fb8d6');
    text(this, x + 440, top, 'Shooting', 14, '#9fb8d6');
    text(this, x + 600, top, 'Time', 14, '#9fb8d6').setOrigin(1, 0);
    text(this, x + 720, top, 'Behind', 14, '#9fb8d6').setOrigin(1, 0);
    standings.forEach((s, i) => {
      const y = top + 26 + i * rowH;
      const c = s.competitor;
      if (c.isPlayer) g.fillStyle(0xfecc02, 0.25).fillRoundedRect(x - 4, y - 3, 736, rowH - 2, 6);
      else if (i % 2) g.fillStyle(0xffffff, 0.04).fillRect(x - 4, y - 3, 736, rowH - 2);
      const color = c.isPlayer ? '#fecc02' : c.nation === 'NOR' ? '#ff9b9b' : '#ffffff';
      text(this, x + 8, y, String(s.rank), 17, color);
      drawFlag(g, c.nation, x + 48, y + 2, 28, 18);
      text(this, x + 90, y, c.isPlayer ? playerName : c.name, 17, color);
      text(this, x + 330, y + 2, c.nation, 14, '#9fb8d6');
      text(this, x + 440, y, c.misses.length ? c.misses.join(' + ') : '–', 17, color);
      text(this, x + 600, y, formatTime(s.time), 17, color).setOrigin(1, 0);
      text(this, x + 720, y, formatGap(s.gap), 17, color).setOrigin(1, 0);
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    const g = this.confettiGfx.clear();
    for (const p of this.confetti) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      if (p.y > GAME_HEIGHT + 10) {
        p.y = -10;
        p.x = Math.random() * GAME_WIDTH;
      }
      const w = 9 * Math.abs(Math.cos(p.rot));
      g.fillStyle(p.color, 1).fillRect(p.x - w / 2, p.y - 3, Math.max(1, w), 6);
    }
  }
}
