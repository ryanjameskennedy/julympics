import Phaser from 'phaser';
import { isMuted, toggleMute, unlockAudio } from '../audio/sfx';
import { GAME_HEIGHT, GAME_WIDTH, GREETING, PLAYER_NAME, SUBTITLE } from '../config';
import { NATIONS } from '../data/nations';
import { DIFFICULTIES, FORMATS, startRace, type DifficultyId, type FormatId } from '../race/race';
import { bestRank, loadSettings, personalBest, saveSettings } from '../storage';
import { drawFlag } from '../ui/flags';
import { addSky, drawForest, drawMountains, Snowfall } from '../ui/scenery';
import { drawSkier } from '../ui/skier';
import { button, text, type Button } from '../ui/widgets';
import { formatTime, ordinal } from '../util/format';

export class MenuScene extends Phaser.Scene {
  private snow!: Snowfall;
  private snowGfx!: Phaser.GameObjects.Graphics;
  private format: FormatId = 'sprint';
  private difficulty: DifficultyId = 'training';
  private formatButtons: Partial<Record<FormatId, Button>> = {};
  private difficultyButtons: Partial<Record<DifficultyId, Button>> = {};
  private bestText!: Phaser.GameObjects.Text;
  private blurbText!: Phaser.GameObjects.Text;
  private help: Phaser.GameObjects.Container | null = null;
  private muteText!: Phaser.GameObjects.Text;
  private elapsed = 0;

  constructor() {
    super('Menu');
  }

  create(): void {
    const settings = loadSettings();
    this.format = settings.format;
    this.difficulty = settings.difficulty;
    this.input.setDefaultCursor('default');

    addSky(this);
    const bg = this.add.graphics();
    drawMountains(bg, 0, 470);
    drawForest(bg, 0, 520, 34, 60, 0x2f5d4a, 0.9);
    bg.fillStyle(0xf4f8fc, 1).fillRect(0, 560, GAME_WIDTH, GAME_HEIGHT - 560);
    bg.lineStyle(3, 0xc9d9ea, 1).lineBetween(0, 600, GAME_WIDTH, 600);

    const figures = this.add.graphics();
    drawSkier(figures, 150, 655, 0, 0, 'stand', NATIONS.SWE, 1.7);
    drawFlag(figures, 'SWE', 110, 480, 60, 38);
    figures.lineStyle(3, 0x5a5a5a).lineBetween(110, 480, 110, 560);
    text(this, 150, 680, PLAYER_NAME.toUpperCase(), 20, '#0b2545').setOrigin(0.5);
    [1060, 1130, 1200].forEach((x, i) => drawSkier(figures, x, 655 - i * 3, 0, 0, 'stand', NATIONS.NOR, 1.25 - i * 0.08));
    drawFlag(figures, 'NOR', 1170, 500, 54, 39);
    figures.lineStyle(3, 0x5a5a5a).lineBetween(1170, 500, 1170, 560);
    text(this, 1130, 680, 'THE TEAM TO BEAT', 16, '#9b1026').setOrigin(0.5);

    this.snowGfx = this.add.graphics();
    this.snow = new Snowfall(110);

    text(this, GAME_WIDTH / 2, 92, 'JULYMPICS', 104, '#ffffff', {
      stroke: '#0b2545',
      strokeThickness: 10,
      shadow: { offsetX: 0, offsetY: 6, color: '#0b2545', blur: 0, fill: true, stroke: true },
    }).setOrigin(0.5);
    text(this, GAME_WIDTH / 2, 170, SUBTITLE, 30, '#fecc02', { stroke: '#0b2545', strokeThickness: 6 }).setOrigin(0.5);
    text(this, GAME_WIDTH / 2, 640, GREETING, 28, '#0b2545').setOrigin(0.5);

    const panel = this.add.graphics();
    panel.fillStyle(0x0b2545, 0.86).fillRoundedRect(300, 215, 680, 340, 18);
    panel.lineStyle(2, 0xfecc02, 0.7).strokeRoundedRect(300, 215, 680, 340, 18);
    this.drawTargetIcon(panel, 352, 258);
    text(this, 382, 240, 'BIATHLON', 34, '#ffffff');
    text(this, 958, 250, 'Event 1', 16, '#9fb8d6').setOrigin(1, 0.5);

    text(this, 340, 300, 'Race', 18, '#9fb8d6');
    (Object.keys(FORMATS) as FormatId[]).forEach((id, i) => {
      this.formatButtons[id] = button(this, 560 + i * 250, 314, 236, 44, FORMATS[id].name, () => this.setFormat(id), { size: 19 });
    });

    text(this, 340, 360, 'Rivals', 18, '#9fb8d6');
    (Object.keys(DIFFICULTIES) as DifficultyId[]).forEach((id, i) => {
      this.difficultyButtons[id] = button(this, 518 + i * 166, 374, 154, 44, DIFFICULTIES[id].name, () => this.setDifficulty(id), {
        size: 19,
      });
    });
    this.blurbText = text(this, 684, 412, '', 16, '#c9d9ea').setOrigin(0.5);
    this.bestText = text(this, 640, 446, '', 17, '#fecc02').setOrigin(0.5);

    button(this, 560, 505, 300, 56, 'START RACE', () => this.start(), { size: 26, primary: true });
    button(this, 820, 505, 180, 56, 'How to play', () => this.toggleHelp(true), { size: 19 });

    this.muteText = text(this, GAME_WIDTH - 16, 16, '', 14, '#0b2545').setOrigin(1, 0);
    this.updateMuteText();

    this.refresh();

    this.input.keyboard?.on('keydown-ENTER', () => this.start());
    this.input.keyboard?.on('keydown-M', () => {
      toggleMute();
      this.updateMuteText();
    });
    this.input.keyboard?.on('keydown-ESC', () => this.toggleHelp(false));
    this.input.once('pointerdown', () => unlockAudio());
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    this.elapsed += dt;
    this.snowGfx.clear();
    this.snow.update(this.snowGfx, dt, 0, this.elapsed);
  }

  private drawTargetIcon(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    g.fillStyle(0xffffff, 1).fillCircle(x, y, 18);
    g.fillStyle(0x111111, 1).fillCircle(x, y, 13);
    g.fillStyle(0xffffff, 1).fillCircle(x, y, 5);
  }

  private updateMuteText(): void {
    this.muteText.setText(isMuted() ? 'Sound off (M)' : 'Sound on (M)');
  }

  private setFormat(id: FormatId): void {
    this.format = id;
    this.refresh();
  }

  private setDifficulty(id: DifficultyId): void {
    this.difficulty = id;
    this.refresh();
  }

  private refresh(): void {
    for (const [id, b] of Object.entries(this.formatButtons)) b.setSelected(id === this.format);
    for (const [id, b] of Object.entries(this.difficultyButtons)) b.setSelected(id === this.difficulty);
    const f = FORMATS[this.format];
    this.blurbText.setText(
      `${DIFFICULTIES[this.difficulty].blurb} · ${f.laps} laps · ${f.stages.length} shootings · ${
        f.startInterval ? 'interval start' : 'everyone starts together'
      }`,
    );
    const pb = personalBest(this.format, this.difficulty);
    const rank = bestRank(this.format, this.difficulty);
    this.bestText.setText(pb === null ? 'No result yet. Go get them!' : `Personal best ${formatTime(pb)} · best finish ${ordinal(rank ?? 0)}`);
    saveSettings({ format: this.format, difficulty: this.difficulty });
  }

  private buildHelp(): Phaser.GameObjects.Container {
    const c = this.add.container(0, 0).setDepth(10);
    const shade = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.55).setOrigin(0).setInteractive();
    const g = this.add.graphics();
    g.fillStyle(0x0b2545, 0.97).fillRoundedRect(140, 70, 1000, 580, 18);
    g.lineStyle(2, 0xfecc02, 0.8).strokeRoundedRect(140, 70, 1000, 580, 18);
    const title = text(this, 640, 110, 'How to race', 34, '#ffffff').setOrigin(0.5);
    const ski = text(
      this,
      190,
      160,
      [
        'SKIING',
        '',
        'A / ←  and  D / →   Push left, push right',
        '   Press each side as the marker hits it.',
        '   Perfect timing = more speed.',
        '   Mashing or same side twice = stumble.',
        '',
        'Hold SHIFT   Sprint: faster rhythm, more power,',
        '   but it burns energy fast.',
        '',
        'Hold S / ↓   Tuck on downhills: less drag,',
        '   and you recover energy.',
        '',
        'Low energy = weak pushes. Arrive at the',
        'range sprinting and your heart rate',
        'will make the rifle shake.',
      ].join('\n'),
      18,
      '#e6eef7',
      { lineSpacing: 6, fontStyle: 'normal' },
    );
    const shoot = text(
      this,
      660,
      160,
      [
        'SHOOTING',
        '',
        'Mouse   Aim. The sight moves with your',
        '   breathing, heartbeat and body sway.',
        '',
        'Hold SPACE or RIGHT MOUSE   Hold breath:',
        '   the sight settles after a moment.',
        '   Hold too long and you start to shake.',
        '',
        'Click   Fire. 5 shots, 5 targets.',
        '',
        'Prone: small hit zone (inner ring), steady.',
        'Standing: whole black disc, more sway.',
        'Watch the wind flag, it pushes your shots.',
        '',
        'Every miss = one 150 m penalty loop.',
      ].join('\n'),
      18,
      '#e6eef7',
      { lineSpacing: 6, fontStyle: 'normal' },
    );
    const close = button(this, 640, 610, 200, 46, 'Got it', () => this.toggleHelp(false), { primary: true });
    c.add([shade, g, title, ski, shoot, close.bg, close.label]);
    return c;
  }

  private toggleHelp(show: boolean): void {
    if (show && !this.help) this.help = this.buildHelp();
    if (!show && this.help) {
      this.help.destroy();
      this.help = null;
    }
  }

  private start(): void {
    if (this.help) return;
    unlockAudio();
    startRace(this.format, this.difficulty);
    this.scene.start('Ski');
  }
}
