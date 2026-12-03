import Phaser from 'phaser';
import { isMuted, toggleMute, unlockAudio } from '../audio/sfx';
import { DEFAULT_PLAYER_NAME, FONT, GAME_HEIGHT, GAME_WIDTH, GREETING, SUBTITLE } from '../config';
import { NATIONS } from '../data/nations';
import { DIFFICULTIES, FORMATS, startRace, type DifficultyId, type FormatId } from '../race/race';
import { bestFor, loadSettings, saveSettings } from '../storage';
import { drawFlag } from '../ui/flags';
import { addSky, drawForest, drawMountains, Snowfall } from '../ui/scenery';
import { drawSkier } from '../ui/skier';
import { button, text, type Button } from '../ui/widgets';
import { formatTime, ordinal } from '../util/format';
import type { RangeSceneData } from './RangeScene';

const INPUT_STYLE = [
  'width: 250px',
  'height: 36px',
  'box-sizing: border-box',
  'padding: 0 12px',
  `font: bold 18px ${FONT}`,
  'color: #ffffff',
  'background: #173a63',
  'border: 2px solid rgba(254, 204, 2, 0.8)',
  'border-radius: 8px',
  'outline: none',
].join(';');

export class MenuScene extends Phaser.Scene {
  private snow!: Snowfall;
  private snowGfx!: Phaser.GameObjects.Graphics;
  private format: FormatId = 'sprint';
  private difficulty: DifficultyId = 'training';
  private playerName = DEFAULT_PLAYER_NAME;
  private formatButtons: Partial<Record<FormatId, Button>> = {};
  private difficultyButtons: Partial<Record<DifficultyId, Button>> = {};
  private bestText!: Phaser.GameObjects.Text;
  private blurbText!: Phaser.GameObjects.Text;
  private nameLabel!: Phaser.GameObjects.Text;
  private nameInput!: HTMLInputElement;
  private help: Phaser.GameObjects.Container | null = null;
  private muteText!: Phaser.GameObjects.Text;
  private elapsed = 0;

  constructor() {
    super('Menu');
  }

  create(): void {
    const settings = loadSettings();
    this.format = FORMATS[settings.format] ? settings.format : 'sprint';
    this.difficulty = DIFFICULTIES[settings.difficulty] ? settings.difficulty : 'training';
    this.playerName = settings.name;
    this.formatButtons = {};
    this.difficultyButtons = {};
    this.help = null;
    this.input.setDefaultCursor('default');
    this.input.keyboard?.clearCaptures();

    addSky(this);
    const bg = this.add.graphics();
    drawMountains(bg, 0, 470);
    drawForest(bg, 0, 520, 34, 60, 0x2f5d4a, 0.9);
    bg.fillStyle(0xf4f8fc, 1).fillRect(0, 560, GAME_WIDTH, GAME_HEIGHT - 560);
    bg.lineStyle(3, 0xc9d9ea, 1).lineBetween(0, 600, GAME_WIDTH, 600);

    const figures = this.add.graphics();
    drawSkier(figures, 130, 655, 0, 0, 'stand', NATIONS.SWE, 1.7);
    drawFlag(figures, 'SWE', 90, 480, 60, 38);
    figures.lineStyle(3, 0x5a5a5a).lineBetween(90, 480, 90, 560);
    this.nameLabel = text(this, 130, 682, '', 20, '#0b2545').setOrigin(0.5);
    [1080, 1145, 1210].forEach((x, i) => drawSkier(figures, x, 655 - i * 3, 0, 0, 'stand', NATIONS.NOR, 1.25 - i * 0.08));
    drawFlag(figures, 'NOR', 1185, 500, 54, 39);
    figures.lineStyle(3, 0x5a5a5a).lineBetween(1185, 500, 1185, 560);
    text(this, 1145, 682, 'THE TEAM TO BEAT', 16, '#9b1026').setOrigin(0.5);
    text(this, GAME_WIDTH / 2, 652, GREETING, 28, '#0b2545').setOrigin(0.5);

    this.snowGfx = this.add.graphics();
    this.snow = new Snowfall(110);

    text(this, GAME_WIDTH / 2, 76, 'JULYMPICS', 96, '#ffffff', {
      stroke: '#0b2545',
      strokeThickness: 10,
      shadow: { offsetX: 0, offsetY: 6, color: '#0b2545', blur: 0, fill: true, stroke: true },
    }).setOrigin(0.5);
    text(this, GAME_WIDTH / 2, 146, SUBTITLE, 30, '#fecc02', { stroke: '#0b2545', strokeThickness: 6 }).setOrigin(0.5);

    const panel = this.add.graphics();
    panel.fillStyle(0x0b2545, 0.88).fillRoundedRect(250, 180, 780, 420, 18);
    panel.lineStyle(2, 0xfecc02, 0.7).strokeRoundedRect(250, 180, 780, 420, 18);
    panel.fillStyle(0xffffff, 1).fillCircle(300, 216, 17);
    panel.fillStyle(0x111111, 1).fillCircle(300, 216, 12);
    panel.fillStyle(0xffffff, 1).fillCircle(300, 216, 4.5);
    text(this, 328, 197, 'BIATHLON', 32, '#ffffff');

    text(this, 742, 216, 'Athlete', 16, '#9fb8d6').setOrigin(1, 0.5);
    this.buildNameInput(880, 216);

    text(this, 284, 254, 'Competition', 16, '#9fb8d6');
    (Object.keys(FORMATS) as FormatId[]).forEach((id, i) => {
      this.formatButtons[id] = button(this, 640 + (i - 1.5) * 182, 296, 172, 44, FORMATS[id].short, () => this.setFormat(id), {
        size: 18,
      });
    });
    this.blurbText = text(this, 640, 334, '', 15, '#c9d9ea').setOrigin(0.5);

    text(this, 284, 360, 'Rivals', 16, '#9fb8d6');
    (Object.keys(DIFFICULTIES) as DifficultyId[]).forEach((id, j) => {
      this.difficultyButtons[id] = button(this, 640 + (j - 1) * 182, 400, 172, 44, DIFFICULTIES[id].name, () => this.setDifficulty(id), {
        size: 18,
      });
    });
    this.bestText = text(this, 640, 440, '', 16, '#fecc02').setOrigin(0.5);

    button(this, 525, 496, 330, 56, 'START RACE', () => this.start(), { size: 26, primary: true });
    button(this, 820, 496, 230, 56, 'Shooting practice', () => this.practice(), { size: 19 });
    button(this, 525, 562, 160, 42, 'Records', () => this.goTo('Records'), { size: 17 });
    button(this, 700, 562, 160, 42, 'How to play', () => this.toggleHelp(true), { size: 17 });

    this.muteText = text(this, GAME_WIDTH - 16, 16, '', 14, '#0b2545').setOrigin(1, 0);
    this.updateMuteText();
    this.refresh();

    this.input.keyboard?.on('keydown-ENTER', () => !this.typing() && this.start());
    this.input.keyboard?.on('keydown-M', () => {
      if (this.typing()) return;
      toggleMute();
      this.updateMuteText();
    });
    this.input.keyboard?.on('keydown-ESC', () => this.toggleHelp(false));
    this.input.on('pointerdown', () => {
      unlockAudio();
      this.nameInput.blur();
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    this.elapsed += dt;
    this.snowGfx.clear();
    this.snow.update(this.snowGfx, dt, 0, this.elapsed);
  }

  private buildNameInput(x: number, y: number): void {
    const dom = this.add.dom(x, y, 'input', INPUT_STYLE);
    const el = dom.node as HTMLInputElement;
    el.type = 'text';
    el.maxLength = 24;
    el.spellcheck = false;
    el.placeholder = DEFAULT_PLAYER_NAME;
    el.value = this.playerName;
    el.setAttribute('aria-label', 'Athlete name');
    el.addEventListener('input', () => {
      this.playerName = el.value.trim() || DEFAULT_PLAYER_NAME;
      this.refresh();
    });
    el.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Enter' || ev.key === 'Escape') el.blur();
    });
    el.addEventListener('blur', () => {
      if (!el.value.trim()) el.value = DEFAULT_PLAYER_NAME;
    });
    this.nameInput = el;
  }

  private typing(): boolean {
    return document.activeElement === this.nameInput;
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
    this.blurbText.setText(`${f.name}: ${f.blurb}`);
    const best = bestFor(this.format, this.difficulty);
    this.bestText.setText(
      best === null
        ? `${DIFFICULTIES[this.difficulty].blurb}. No result yet. Go get them!`
        : `${DIFFICULTIES[this.difficulty].blurb} · personal best ${formatTime(best.time)} · best finish ${ordinal(best.rank)}`,
    );
    this.nameLabel.setText(this.playerName.split(' ')[0].toUpperCase());
    saveSettings({ format: this.format, difficulty: this.difficulty, name: this.playerName });
  }

  private buildHelp(): Phaser.GameObjects.Container {
    this.nameInput.style.visibility = 'hidden';
    const c = this.add.container(0, 0).setDepth(10);
    const shade = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.55).setOrigin(0).setInteractive();
    const g = this.add.graphics();
    g.fillStyle(0x0b2545, 0.97).fillRoundedRect(140, 50, 1000, 620, 18);
    g.lineStyle(2, 0xfecc02, 0.8).strokeRoundedRect(140, 50, 1000, 620, 18);
    const title = text(this, 640, 90, 'How to race', 34, '#ffffff').setOrigin(0.5);
    const style = { lineSpacing: 6, fontStyle: 'normal' };
    const ski = text(
      this,
      190,
      135,
      [
        'SKIING',
        '',
        'A / ←  and  D / →   Push left, push right',
        '   Press each side as the marker reaches it.',
        '   Green zones = perfect timing = more speed.',
        '   Mashing or pushing twice = stumble.',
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
      style,
    );
    const shoot = text(
      this,
      660,
      135,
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
        'Watch the wind flag: it pushes your shots.',
        '',
        'Each miss costs a 150 m penalty loop',
        '(or 45 s in the Individual).',
      ].join('\n'),
      18,
      '#e6eef7',
      style,
    );
    const footer = text(this, 640, 572, 'Esc or P pauses a race (resume, restart or quit) · M toggles sound', 16, '#9fb8d6').setOrigin(0.5);
    const close = button(this, 640, 622, 200, 46, 'Got it', () => this.toggleHelp(false), { primary: true });
    c.add([shade, g, title, ski, shoot, footer, close.bg, close.label]);
    return c;
  }

  private toggleHelp(show: boolean): void {
    if (show && !this.help) this.help = this.buildHelp();
    if (!show && this.help) {
      this.help.destroy();
      this.help = null;
      this.nameInput.style.visibility = 'visible';
    }
  }

  private goTo(key: string): void {
    if (this.help) return;
    this.scene.start(key);
  }

  private practice(): void {
    if (this.help) return;
    unlockAudio();
    this.registry.set('practiceSession', { shots: 0, hits: 0 });
    this.scene.start('Range', { practice: { stance: 'prone', hr: 150 } } satisfies RangeSceneData);
  }

  private start(): void {
    if (this.help) return;
    unlockAudio();
    startRace(this.format, this.difficulty, this.playerName);
    this.scene.start('Ski');
  }
}
