import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import type { NationCode } from '../data/nations';
import { drawFlag } from '../ui/flags';
import { addSky, drawMountains } from '../ui/scenery';
import { button, text } from '../ui/widgets';

export interface InterimRow {
  rank: number;
  name: string;
  nation: NationCode;
  isPlayer: boolean;
  main: string;
  behind: string;
  extra?: string;
}

export interface InterimData {
  title: string;
  subtitle: string;
  mainLabel: string;
  extraLabel?: string;
  rows: InterimRow[];
  cutoff?: number;
  message: string;
  button: string;
  next: (scenes: Phaser.Scenes.ScenePlugin) => void;
}

export class InterimScene extends Phaser.Scene {
  constructor() {
    super('Interim');
  }

  create(data: InterimData): void {
    this.input.setDefaultCursor('default');
    this.cameras.main.fadeIn(300, 11, 37, 69);
    addSky(this);
    const bg = this.add.graphics();
    drawMountains(bg, 600, 470);
    bg.fillStyle(0xf4f8fc, 1).fillRect(0, 470, GAME_WIDTH, GAME_HEIGHT - 470);
    bg.fillStyle(0x0b2545, 0.94).fillRoundedRect(200, 20, 880, 680, 16);

    text(this, 230, 36, data.title.toUpperCase(), 28, '#ffffff');
    text(this, 230, 72, data.subtitle, 16, '#9fb8d6');

    const g = this.add.graphics();
    const x = 230;
    const top = 110;
    const rowH = Math.min(28, 470 / Math.max(1, data.rows.length));
    text(this, x + 6, top, 'Rk', 13, '#9fb8d6');
    text(this, x + 86, top, 'Athlete', 13, '#9fb8d6');
    if (data.extraLabel) text(this, x + 560, top, data.extraLabel, 13, '#9fb8d6').setOrigin(1, 0);
    text(this, x + 690, top, data.mainLabel, 13, '#9fb8d6').setOrigin(1, 0);
    text(this, x + 810, top, 'Behind', 13, '#9fb8d6').setOrigin(1, 0);
    data.rows.forEach((r, i) => {
      const y = top + 22 + i * rowH;
      if (r.isPlayer) g.fillStyle(0xfecc02, 0.25).fillRoundedRect(x - 4, y - 3, 826, rowH - 2, 6);
      else if (i % 2) g.fillStyle(0xffffff, 0.04).fillRect(x - 4, y - 3, 826, rowH - 2);
      if (data.cutoff && i === data.cutoff) g.lineStyle(2, 0xfecc02, 0.9).lineBetween(x - 4, y - 4, x + 822, y - 4);
      const color = r.isPlayer ? '#fecc02' : r.nation === 'NOR' ? '#ff9b9b' : '#ffffff';
      text(this, x + 6, y, String(r.rank), 16, color);
      drawFlag(g, r.nation, x + 44, y + 2, 26, 17);
      text(this, x + 86, y, r.name, 16, color);
      if (r.extra) text(this, x + 560, y, r.extra, 16, color).setOrigin(1, 0);
      text(this, x + 690, y, r.main, 16, color).setOrigin(1, 0);
      text(this, x + 810, y, r.behind, 16, color).setOrigin(1, 0);
    });

    text(this, 230, 646, data.message, 19, '#fecc02').setOrigin(0, 0.5);
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      this.cameras.main.fadeOut(300, 11, 37, 69);
      this.cameras.main.once('camerafadeoutcomplete', () => data.next(this.scene));
    };
    button(this, 950, 646, 220, 52, data.button, go, { primary: true, size: 20 });
    const key = (ev: KeyboardEvent) => !ev.repeat && go();
    this.input.keyboard?.on('keydown-ENTER', key);
    this.input.keyboard?.on('keydown-SPACE', key);
  }
}
