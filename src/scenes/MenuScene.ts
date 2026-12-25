import Phaser from 'phaser';
import { isMuted, sfx, toggleMute, unlockAudio } from '../audio/sfx';
import { DEFAULT_PLAYER_NAME, GAME_HEIGHT, GAME_WIDTH, GREETING, PLAYER_NATION, SUBTITLE } from '../config';
import { CATEGORY_NAMES, type Category } from '../data/athletes';
import { NATIONS } from '../data/nations';
import { EVENTS, JULYMPICS_ORDER, MENU_ORDER } from '../events/events';
import { launchEvent } from '../events/launch';
import { formatScore } from '../events/sheet';
import { hasLeaderboard } from '../online/leaderboard';
import { NAME_LENGTH } from '../online/rules';
import { BIATHLON_FORMATS, DIFFICULTIES, FORMATS, type DifficultyId, type FormatId } from '../race/race';
import { eventsDone, loadChampionship, medalTable, newChampionship, nextEvent, setSession } from '../session';
import { bestFor, loadSettings, saveSettings, type MenuChoice } from '../storage';
import { drawFlag } from '../ui/flags';
import { addSky, drawForest, drawMountains, Snowfall } from '../ui/scenery';
import { drawSkier } from '../ui/skier';
import { controlsFor, say, TOUCH } from '../ui/touch';
import { button, nameField, text, type Button } from '../ui/widgets';
import { ordinal } from '../util/format';
import type { RangeSceneData } from './RangeScene';

const CHOICES: MenuChoice[] = ['julympics', ...MENU_ORDER];
const CATEGORIES: Category[] = ['women', 'men'];
const DIFFICULTY_IDS = Object.keys(DIFFICULTIES) as DifficultyId[];

const DESKTOP_LAYOUT = {
  title: { y: 70, size: 92 },
  subtitle: { x: 640, y: 136, size: 28 },
  panel: { x: 250, y: 166, w: 780, h: 456 },
  header: { x: 284, y: 202, size: 30, max: 380 },
  athlete: { labelX: 742, x: 880, w: 250, scale: 1 },
  choices: { y: 254, dx: 186, dy: 46, w: 176, h: 40, size: 17 },
  blurb: { y: 336, size: 15 },
  formats: { y: 374, dx: 182, w: 172, h: 36, size: 16 },
  detailWidth: 740,
  labels: { y: 402, size: 15, rivalsX: 284, fieldX: 806 },
  rivals: { x: 359, dx: 160, y: 438, w: 150, h: 40, size: 18 },
  field: { x: 856, dx: 104, w: 96 },
  best: { y: 476 },
  start: { x: 525, y: 528, w: 330, h: 54, size: 24 },
  extra: { x: 820, w: 230, size: 18 },
  links: { y: 588, dx: 175, w: 160, h: 40, size: 17 },
};

const PHONE_LAYOUT: typeof DESKTOP_LAYOUT = {
  title: { y: 42, size: 60 },
  subtitle: { x: 1080, y: 42, size: 26 },
  panel: { x: 40, y: 84, w: 1200, h: 626 },
  header: { x: 72, y: 124, size: 34, max: 520 },
  athlete: { labelX: 796, x: 1010, w: 270, scale: 1.45 },
  choices: { y: 196, dx: 288, dy: 76, w: 278, h: 68, size: 25 },
  blurb: { y: 332, size: 21 },
  formats: { y: 384, dx: 288, w: 278, h: 62, size: 23 },
  detailWidth: 1120,
  labels: { y: 426, size: 19, rivalsX: 75, fieldX: 784 },
  rivals: { x: 183, dx: 226, y: 486, w: 216, h: 64, size: 24 },
  field: { x: 886, dx: 214, w: 204 },
  best: { y: 538 },
  start: { x: 435, y: 594, w: 720, h: 72, size: 30 },
  extra: { x: 1010, w: 400, size: 23 },
  links: { y: 670, dx: 390, w: 378, h: 58, size: 23 },
};

const LAYOUT = TOUCH ? PHONE_LAYOUT : DESKTOP_LAYOUT;
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

interface NavItem {
  button: Button;
  group: string;
  selected?: () => boolean;
  choose?: () => void;
  press?: () => void;
}

function options<T extends string>(group: string, ids: T[], buttons: Partial<Record<T, Button>>, current: () => T, choose: (id: T) => void): NavItem[] {
  return ids.map((id) => ({ button: buttons[id]!, group, selected: () => current() === id, choose: () => choose(id) }));
}

function choiceName(choice: MenuChoice): string {
  return choice === 'julympics' ? 'Julympics' : EVENTS[choice].name;
}

function choiceShort(choice: MenuChoice): string {
  return choice === 'julympics' ? '★ Julympics' : EVENTS[choice].short;
}

export class MenuScene extends Phaser.Scene {
  private snow!: Snowfall;
  private snowGfx!: Phaser.GameObjects.Graphics;
  private choice: MenuChoice = 'julympics';
  private format: FormatId = 'sprint';
  private difficulty: DifficultyId = 'training';
  private category: Category = 'women';
  private playerName = DEFAULT_PLAYER_NAME;
  private choiceButtons: Partial<Record<MenuChoice, Button>> = {};
  private formatButtons: Partial<Record<FormatId, Button>> = {};
  private difficultyButtons: Partial<Record<DifficultyId, Button>> = {};
  private categoryButtons: Partial<Record<Category, Button>> = {};
  private rivalLabel!: Phaser.GameObjects.Text;
  private titleText!: Phaser.GameObjects.Text;
  private blurbText!: Phaser.GameObjects.Text;
  private detailText!: Phaser.GameObjects.Text;
  private bestText!: Phaser.GameObjects.Text;
  private nameLabel!: Phaser.GameObjects.Text;
  private nameInput!: HTMLInputElement;
  private startButton!: Button;
  private extraButton!: Button;
  private confirmReset = false;
  private help: Phaser.GameObjects.Container | null = null;
  private muteText!: Phaser.GameObjects.Text;
  private navLines: NavItem[][] = [];
  private focused: NavItem | null = null;
  private showFocus = false;
  private focusRing!: Phaser.GameObjects.Graphics;
  private elapsed = 0;

  constructor() {
    super('Menu');
  }

  create(): void {
    const settings = loadSettings();
    this.choice = CHOICES.includes(settings.choice) ? settings.choice : 'julympics';
    this.format = BIATHLON_FORMATS.includes(settings.format) ? settings.format : 'sprint';
    this.difficulty = DIFFICULTIES[settings.difficulty] ? settings.difficulty : 'training';
    this.category = CATEGORIES.includes(settings.category) ? settings.category : 'women';
    this.playerName = settings.name;
    this.choiceButtons = {};
    this.formatButtons = {};
    this.difficultyButtons = {};
    this.categoryButtons = {};
    this.confirmReset = false;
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
    this.rivalLabel = text(this, 1145, 682, '', 16, '#9b1026').setOrigin(0.5);
    text(this, GAME_WIDTH / 2, 662, GREETING, 28, '#0b2545').setOrigin(0.5);

    this.snowGfx = this.add.graphics();
    this.snow = new Snowfall(110);

    const L = LAYOUT;
    text(this, GAME_WIDTH / 2, L.title.y, 'JULYMPICS', L.title.size, '#ffffff', {
      stroke: '#0b2545',
      strokeThickness: 10,
      shadow: { offsetX: 0, offsetY: 6, color: '#0b2545', blur: 0, fill: true, stroke: true },
    }).setOrigin(0.5);
    text(this, L.subtitle.x, L.subtitle.y, TOUCH ? GREETING : SUBTITLE, L.subtitle.size, '#fecc02', { stroke: '#0b2545', strokeThickness: 6 }).setOrigin(0.5);

    const panel = this.add.graphics();
    panel.fillStyle(0x0b2545, 0.9).fillRoundedRect(L.panel.x, L.panel.y, L.panel.w, L.panel.h, 18);
    panel.lineStyle(2, 0xfecc02, 0.7).strokeRoundedRect(L.panel.x, L.panel.y, L.panel.w, L.panel.h, 18);
    this.titleText = text(this, L.header.x, L.header.y, '', L.header.size, '#ffffff').setOrigin(0, 0.5);
    text(this, L.athlete.labelX, L.header.y, 'Athlete', L.labels.size + 1, '#9fb8d6').setOrigin(1, 0.5);
    this.buildNameInput(L.athlete.x, L.header.y);

    CHOICES.forEach((id, i) => {
      const col = i % 4;
      const row = Math.floor(i / 4);
      this.choiceButtons[id] = button(
        this,
        640 + (col - 1.5) * L.choices.dx,
        L.choices.y + row * L.choices.dy,
        L.choices.w,
        L.choices.h,
        choiceShort(id),
        () => this.setChoice(id),
        { size: L.choices.size },
      );
    });
    this.blurbText = text(this, 640, L.blurb.y, '', L.blurb.size, '#c9d9ea', { align: 'center' }).setOrigin(0.5);

    BIATHLON_FORMATS.forEach((id, i) => {
      this.formatButtons[id] = button(this, 640 + (i - 1.5) * L.formats.dx, L.formats.y, L.formats.w, L.formats.h, FORMATS[id].short, () => this.setFormat(id), {
        size: L.formats.size,
      });
    });
    this.detailText = text(this, 640, L.formats.y, '', L.blurb.size, '#e6eef7', {
      align: 'center',
      fontStyle: 'normal',
      lineSpacing: 2,
      wordWrap: { width: L.detailWidth },
    }).setOrigin(0.5);

    text(this, L.labels.rivalsX, L.labels.y, 'Rivals', L.labels.size, '#9fb8d6');
    DIFFICULTY_IDS.forEach((id, j) => {
      this.difficultyButtons[id] = button(this, L.rivals.x + j * L.rivals.dx, L.rivals.y, L.rivals.w, L.rivals.h, DIFFICULTIES[id].name, () => this.setDifficulty(id), {
        size: L.rivals.size,
      });
    });
    text(this, L.labels.fieldX, L.labels.y, 'Field', L.labels.size, '#9fb8d6');
    CATEGORIES.forEach((id, j) => {
      this.categoryButtons[id] = button(this, L.field.x + j * L.field.dx, L.rivals.y, L.field.w, L.rivals.h, CATEGORY_NAMES[id], () => this.setCategory(id), {
        size: L.rivals.size,
      });
    });
    this.bestText = text(this, 640, L.best.y, '', L.blurb.size, '#fecc02', { align: 'center' }).setOrigin(0.5);

    this.startButton = button(this, L.start.x, L.start.y, L.start.w, L.start.h, '', () => this.start(), { size: L.start.size, primary: true });
    this.extraButton = button(this, L.extra.x, L.start.y, L.extra.w, L.start.h, '', () => this.extra(), { size: L.extra.size });
    const links: [string, () => void][] = [
      ['Records', () => this.goTo('Records')],
      ...(hasLeaderboard() ? [['Leaderboard', () => this.goTo('Leaderboard')] satisfies [string, () => void]] : []),
      ['How to play', () => this.toggleHelp(true)],
    ];
    this.buildNavigation(
      links.map(([label, press], i) => ({
        button: button(this, 640 + (i - (links.length - 1) / 2) * L.links.dx, L.links.y, L.links.w, L.links.h, label, press, { size: L.links.size }),
        group: label,
        press,
      })),
    );

    this.muteText = TOUCH ? text(this, 40, 42, '', 24, '#0b2545').setOrigin(0, 0.5) : text(this, GAME_WIDTH - 16, 16, '', 14, '#0b2545').setOrigin(1, 0);
    this.muteText.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.switchSound());
    this.updateMuteText();
    this.refresh();

    this.input.keyboard?.on('keydown', (ev: KeyboardEvent) => this.onKey(ev));
    this.input.keyboard?.on('keydown-M', () => {
      if (!this.typing()) this.switchSound();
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
    this.drawFocus();
  }

  private buildNavigation(links: NavItem[]): void {
    this.navLines = [
      options('choice', CHOICES, this.choiceButtons, () => this.choice, (id) => this.setChoice(id)),
      options('format', BIATHLON_FORMATS, this.formatButtons, () => this.format, (id) => this.setFormat(id)),
      [
        ...options('difficulty', DIFFICULTY_IDS, this.difficultyButtons, () => this.difficulty, (id) => this.setDifficulty(id)),
        ...options('category', CATEGORIES, this.categoryButtons, () => this.category, (id) => this.setCategory(id)),
      ],
      [
        { button: this.startButton, group: 'start', press: () => this.start() },
        { button: this.extraButton, group: 'extra', press: () => this.extra() },
      ],
      links,
    ];
    for (const item of this.navLines.flat()) {
      item.button.bg.on('pointerdown', () => {
        this.focused = item;
        this.showFocus = false;
      });
    }
    this.focused = this.navLines[0].find((item) => item.selected!()) ?? null;
    this.showFocus = false;
    this.focusRing = this.add.graphics().setDepth(5);
  }

  private onKey(ev: KeyboardEvent): void {
    if (this.typing()) return;
    if (ev.code === 'Enter' || ev.code === 'NumpadEnter' || ev.code === 'Space') {
      if (ev.repeat) return;
      if (this.help) this.toggleHelp(false);
      else this.activate();
      return;
    }
    const arrow = ARROWS[ev.code];
    if (!arrow || this.help) return;
    ev.preventDefault();
    this.navigate(...arrow);
  }

  private activate(): void {
    const item = this.focused;
    if (item?.press && item.button.bg.visible) {
      sfx.click();
      item.press();
    } else {
      this.start();
    }
  }

  private landOn(item: NavItem, line: NavItem[]): NavItem {
    if (!item.selected) return item;
    return line.find((other) => other.group === item.group && other.selected!()) ?? item;
  }

  private navigate(dx: number, dy: number): void {
    const lines = this.navLines.map((line) => line.filter((item) => item.button.bg.visible)).filter((line) => line.length);
    const current = this.focused;
    const row = lines.findIndex((line) => current !== null && line.includes(current));
    if (!current || row < 0) {
      this.focusOn(this.landOn(lines[0][0], lines[0]));
      return;
    }
    const line = lines[row];
    let target: NavItem | undefined;
    if (dx) {
      const next = line[line.indexOf(current) + dx];
      if (next) target = next.group === current.group ? next : this.landOn(next, line);
    } else if (lines[row + dy]) {
      const below = lines[row + dy];
      const x = current.button.bg.x;
      const nearest = below.reduce((a, b) => (Math.abs(b.button.bg.x - x) < Math.abs(a.button.bg.x - x) ? b : a));
      target = this.landOn(nearest, below);
    }
    if (target) this.focusOn(target);
    else this.showFocus = true;
  }

  private focusOn(item: NavItem): void {
    if (item !== this.focused) sfx.click();
    this.focused = item;
    this.showFocus = true;
    if (item.selected && !item.selected()) item.choose!();
  }

  private drawFocus(): void {
    const g = this.focusRing.clear();
    const item = this.focused;
    if (!this.showFocus || this.help || !item || !item.button.bg.visible) return;
    const { x, y, width, height } = item.button.bg;
    g.lineStyle(3, 0xffffff, 0.55 + 0.45 * Math.abs(Math.sin(this.elapsed * 3)));
    g.strokeRoundedRect(x - width / 2 - 6, y - height / 2 - 6, width + 12, height + 12, 8);
  }

  private buildNameInput(x: number, y: number): void {
    const { dom, input } = nameField(this, x, y, LAYOUT.athlete.w, this.playerName, NAME_LENGTH, 'Athlete name');
    dom.setScale(LAYOUT.athlete.scale);
    input.placeholder = DEFAULT_PLAYER_NAME;
    input.addEventListener('input', () => {
      this.playerName = input.value.trim() || DEFAULT_PLAYER_NAME;
      this.refresh();
    });
    input.addEventListener('blur', () => {
      if (!input.value.trim()) input.value = DEFAULT_PLAYER_NAME;
    });
    this.nameInput = input;
  }

  private typing(): boolean {
    return document.activeElement === this.nameInput;
  }

  private updateMuteText(): void {
    this.muteText.setText(`Sound ${isMuted() ? 'off' : 'on'}${say(' (M)', '')}`);
  }

  private switchSound(): void {
    toggleMute();
    this.updateMuteText();
  }

  private setChoice(id: MenuChoice): void {
    this.choice = id;
    this.confirmReset = false;
    this.refresh();
  }

  private setFormat(id: FormatId): void {
    this.format = id;
    this.refresh();
  }

  private setDifficulty(id: DifficultyId): void {
    this.difficulty = id;
    this.refresh();
  }

  private setCategory(id: Category): void {
    this.category = id;
    this.refresh();
  }

  private savedChampionship() {
    const c = loadChampionship();
    return c && nextEvent(c) ? c : null;
  }

  private refresh(): void {
    for (const [id, b] of Object.entries(this.choiceButtons)) b.setSelected(id === this.choice);
    for (const [id, b] of Object.entries(this.formatButtons)) {
      b.setSelected(id === this.format);
      b.setVisible(this.choice === 'biathlon');
    }
    for (const [id, b] of Object.entries(this.difficultyButtons)) b.setSelected(id === this.difficulty);
    for (const [id, b] of Object.entries(this.categoryButtons)) b.setSelected(id === this.category);
    this.rivalLabel.setText(this.category === 'men' ? 'MR NORWAY AWAITS' : 'THE TEAM TO BEAT');
    this.titleText.setText(choiceName(this.choice).toUpperCase());
    this.titleText.setScale(Math.min(1, LAYOUT.header.max / this.titleText.width));
    const rivals = DIFFICULTIES[this.difficulty].blurb;

    if (this.choice === 'julympics') {
      const saved = this.savedChampionship();
      this.blurbText.setText('Seven events, one medal table: every medal counts for its nation · help Sweden finish on top');
      if (saved) {
        const sweden = medalTable(saved).find((s) => s.nation === PLAYER_NATION)!;
        const done = eventsDone(saved);
        this.detailText.setText(
          done
            ? `Saved: ${saved.name}, ${CATEGORY_NAMES[saved.category]}, ${DIFFICULTIES[saved.difficulty].name} · Sweden ${ordinal(sweden.rank)} after ${done} of ${JULYMPICS_ORDER.length} · next up: ${EVENTS[nextEvent(saved)!].short}`
            : `Saved: ${saved.name}, ${CATEGORY_NAMES[saved.category]}, ${DIFFICULTIES[saved.difficulty].name} · first up: ${EVENTS[nextEvent(saved)!].short}`,
        );
      } else {
        this.detailText.setText(JULYMPICS_ORDER.map((e) => EVENTS[e].short).join('  ›  '));
      }
      this.startButton.label.setText(saved ? 'CONTINUE' : 'START JULYMPICS');
      this.extraButton.label.setText(this.confirmReset ? say('Sure? Click again', 'Sure? Tap again') : 'Start over');
      this.extraButton.setVisible(!!saved);
      this.bestText.setText(saved ? 'Start over to change the athlete, the rivals or the field' : rivals);
    } else {
      const def = EVENTS[this.choice];
      this.blurbText.setText(def.blurb);
      if (this.choice === 'biathlon') {
        this.detailText.setText('');
        this.blurbText.setText(`${FORMATS[this.format].name}: ${FORMATS[this.format].blurb}`);
      } else {
        this.detailText.setText(controlsFor(this.choice)[0]);
      }
      this.startButton.label.setText('START EVENT');
      this.extraButton.label.setText('Shooting practice');
      this.extraButton.setVisible(this.choice === 'biathlon');
      const variant = this.choice === 'biathlon' ? this.format : this.choice;
      const best = bestFor(this.choice, variant, this.difficulty);
      this.bestText.setText(
        best === null
          ? `${rivals}. No result yet. Go get them!`
          : `${rivals} · personal best ${formatScore(this.choice, best.score)} · best finish ${ordinal(best.rank)}`,
      );
    }
    this.nameLabel.setText(this.playerName.split(' ')[0].toUpperCase());
    saveSettings({ choice: this.choice, format: this.format, difficulty: this.difficulty, category: this.category, name: this.playerName });
  }

  private buildHelp(): Phaser.GameObjects.Container {
    this.nameInput.style.visibility = 'hidden';
    const c = this.add.container(0, 0).setDepth(10);
    const shade = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.55).setOrigin(0).setInteractive();
    const g = this.add.graphics();
    g.fillStyle(0x0b2545, 0.97).fillRoundedRect(140, 50, 1000, 620, 18);
    g.lineStyle(2, 0xfecc02, 0.8).strokeRoundedRect(140, 50, 1000, 620, 18);
    const title = text(this, 640, 90, `How to play: ${choiceName(this.choice)}`, 32, '#ffffff').setOrigin(0.5);
    const style = { lineSpacing: 6, fontStyle: 'normal', wordWrap: { width: 900 } };
    const [left, right] = this.helpText();
    const body = right
      ? [text(this, 190, 135, left, 18, '#e6eef7', { ...style, wordWrap: { width: 440 } }), text(this, 660, 135, right, 18, '#e6eef7', { ...style, wordWrap: { width: 440 } })]
      : [text(this, 190, 135, left, 18, '#e6eef7', style)];
    const footer = text(this, 640, 572, say('Arrow keys and Enter work in the menu · Esc or P pauses an event · M toggles sound', 'The II button pauses an event · Turning the phone upright pauses too'), 16, '#9fb8d6').setOrigin(0.5);
    const close = button(this, 640, 622, 200, 46, 'Got it', () => this.toggleHelp(false), { primary: true });
    c.add([shade, g, title, ...body, footer, close.bg, close.label]);
    return c;
  }

  private helpText(): [string, string?] {
    if (this.choice === 'biathlon' && TOUCH) {
      return [
        [
          'SKIING',
          '',
          'L and R   Push left, push right',
          '   Tap each side as the marker reaches it.',
          '   Green zones = perfect timing = more speed.',
          '   Mashing or pushing twice = stumble.',
          '',
          'SPRINT   Tap on, tap off: faster rhythm, more',
          '   power, but it burns energy fast.',
          '',
          'TUCK   Hold on downhills: less drag,',
          '   and you recover energy.',
          '',
          'Low energy = weak pushes. Arrive at the range',
          'sprinting and your heart rate will make the',
          'rifle shake.',
        ].join('\n'),
        [
          'SHOOTING',
          '',
          'Drag   Aim, anywhere on the screen. The sight',
          '   moves with your breathing and heartbeat.',
          '',
          'BREATH   Tap to hold your breath: the sight',
          '   settles. Tap again to breathe. Hold too',
          '   long and you start to shake.',
          '',
          'FIRE   5 shots, 5 targets.',
          'Prone: small hit zone (inner ring), steady.',
          'Standing: whole black disc, more sway.',
          'Watch the wind: it pushes your shots.',
          '',
          'Each miss costs a 150 m penalty loop',
          '(or 45 s in the Individual).',
        ].join('\n'),
      ];
    }
    if (this.choice === 'biathlon') {
      return [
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
          'Low energy = weak pushes. Arrive at the range',
          'sprinting and your heart rate will make the',
          'rifle shake.',
        ].join('\n'),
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
          'Prone: small hit zone (inner ring), steady.',
          'Standing: whole black disc, more sway.',
          'Watch the wind: it pushes your shots.',
          '',
          'Each miss costs a 150 m penalty loop',
          '(or 45 s in the Individual).',
        ].join('\n'),
      ];
    }
    if (this.choice === 'julympics') {
      return [
        [
          'Seven events back to back, each against the best in that sport. Every medal counts for its nation,',
          'yours included for Sweden. The nation on top of the medal table after the Biathlon Sprint wins the Julympics.',
          '',
          ...JULYMPICS_ORDER.map((e, i) => `${i + 1}.  ${EVENTS[e].name}: ${controlsFor(e)[0]}`),
          '',
          'Progress is saved after every event, so you can stop and continue later.',
        ].join('\n'),
      ];
    }
    const def = EVENTS[this.choice];
    return [[def.blurb, '', ...controlsFor(this.choice).map((l) => `•  ${l}`)].join('\n')];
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

  private extra(): void {
    if (this.help) return;
    if (this.choice === 'biathlon') {
      unlockAudio();
      this.registry.set('practiceSession', { shots: 0, hits: 0 });
      this.scene.start('Range', { practice: { stance: 'prone', hr: 150 } } satisfies RangeSceneData);
    } else if (this.choice === 'julympics') {
      if (!this.confirmReset) {
        this.confirmReset = true;
        this.refresh();
        return;
      }
      this.startChampionship();
    }
  }

  private startChampionship(): void {
    const c = newChampionship(this.playerName, this.difficulty, this.category);
    setSession({ name: c.name, difficulty: c.difficulty, category: c.category, championship: true });
    launchEvent(this.scene, JULYMPICS_ORDER[0]);
  }

  private start(): void {
    if (this.help) return;
    unlockAudio();
    if (this.choice === 'julympics') {
      const saved = this.savedChampionship();
      if (!saved) this.startChampionship();
      else if (eventsDone(saved) > 0) this.scene.start('Standings');
      else {
        setSession({ name: saved.name, difficulty: saved.difficulty, category: saved.category, championship: true });
        launchEvent(this.scene, nextEvent(saved)!);
      }
      return;
    }
    setSession({ name: this.playerName, difficulty: this.difficulty, category: this.category, championship: false });
    launchEvent(this.scene, this.choice, this.choice === 'biathlon' ? this.format : undefined);
  }
}
