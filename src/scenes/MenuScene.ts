import Phaser from 'phaser';
import { isMuted, sfx, toggleMute, unlockAudio } from '../audio/sfx';
import { DEFAULT_PLAYER_NAME, FONT, GAME_HEIGHT, GAME_WIDTH, GREETING, PLAYER_NATION, SUBTITLE } from '../config';
import { CATEGORY_NAMES, type Category } from '../data/athletes';
import { NATIONS } from '../data/nations';
import { EVENTS, JULYMPICS_ORDER, MENU_ORDER } from '../events/events';
import { launchEvent } from '../events/launch';
import { formatScore } from '../events/sheet';
import { BIATHLON_FORMATS, DIFFICULTIES, FORMATS, type DifficultyId, type FormatId } from '../race/race';
import { eventsDone, loadChampionship, medalTable, newChampionship, nextEvent, setSession } from '../session';
import { bestFor, loadSettings, saveSettings, type MenuChoice } from '../storage';
import { drawFlag } from '../ui/flags';
import { addSky, drawForest, drawMountains, Snowfall } from '../ui/scenery';
import { drawSkier } from '../ui/skier';
import { button, text, type Button } from '../ui/widgets';
import { ordinal } from '../util/format';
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

const CHOICES: MenuChoice[] = ['julympics', ...MENU_ORDER];
const CATEGORIES: Category[] = ['women', 'men'];
const DIFFICULTY_IDS = Object.keys(DIFFICULTIES) as DifficultyId[];
const TITLE_MAX_WIDTH = 380;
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

    text(this, GAME_WIDTH / 2, 70, 'JULYMPICS', 92, '#ffffff', {
      stroke: '#0b2545',
      strokeThickness: 10,
      shadow: { offsetX: 0, offsetY: 6, color: '#0b2545', blur: 0, fill: true, stroke: true },
    }).setOrigin(0.5);
    text(this, GAME_WIDTH / 2, 136, SUBTITLE, 28, '#fecc02', { stroke: '#0b2545', strokeThickness: 6 }).setOrigin(0.5);

    const panel = this.add.graphics();
    panel.fillStyle(0x0b2545, 0.9).fillRoundedRect(250, 166, 780, 456, 18);
    panel.lineStyle(2, 0xfecc02, 0.7).strokeRoundedRect(250, 166, 780, 456, 18);
    this.titleText = text(this, 284, 202, '', 30, '#ffffff').setOrigin(0, 0.5);
    text(this, 742, 202, 'Athlete', 16, '#9fb8d6').setOrigin(1, 0.5);
    this.buildNameInput(880, 202);

    CHOICES.forEach((id, i) => {
      const col = i % 4;
      const row = Math.floor(i / 4);
      this.choiceButtons[id] = button(this, 640 + (col - 1.5) * 186, 254 + row * 46, 176, 40, choiceShort(id), () => this.setChoice(id), {
        size: 17,
      });
    });
    this.blurbText = text(this, 640, 336, '', 15, '#c9d9ea', { align: 'center' }).setOrigin(0.5);

    BIATHLON_FORMATS.forEach((id, i) => {
      this.formatButtons[id] = button(this, 640 + (i - 1.5) * 182, 374, 172, 36, FORMATS[id].short, () => this.setFormat(id), { size: 16 });
    });
    this.detailText = text(this, 640, 374, '', 15, '#e6eef7', { align: 'center', fontStyle: 'normal', lineSpacing: 2, wordWrap: { width: 740 } }).setOrigin(0.5);

    text(this, 284, 402, 'Rivals', 15, '#9fb8d6');
    DIFFICULTY_IDS.forEach((id, j) => {
      this.difficultyButtons[id] = button(this, 359 + j * 160, 438, 150, 40, DIFFICULTIES[id].name, () => this.setDifficulty(id), {
        size: 18,
      });
    });
    text(this, 806, 402, 'Field', 15, '#9fb8d6');
    CATEGORIES.forEach((id, j) => {
      this.categoryButtons[id] = button(this, 856 + j * 104, 438, 96, 40, CATEGORY_NAMES[id], () => this.setCategory(id), { size: 18 });
    });
    this.bestText = text(this, 640, 476, '', 15, '#fecc02', { align: 'center' }).setOrigin(0.5);

    this.startButton = button(this, 525, 528, 330, 54, '', () => this.start(), { size: 24, primary: true });
    this.extraButton = button(this, 820, 528, 230, 54, '', () => this.extra(), { size: 18 });
    const records = button(this, 525, 588, 160, 40, 'Records', () => this.goTo('Records'), { size: 17 });
    const howTo = button(this, 700, 588, 160, 40, 'How to play', () => this.toggleHelp(true), { size: 17 });
    this.buildNavigation(records, howTo);

    this.muteText = text(this, GAME_WIDTH - 16, 16, '', 14, '#0b2545').setOrigin(1, 0);
    this.updateMuteText();
    this.refresh();

    this.input.keyboard?.on('keydown', (ev: KeyboardEvent) => this.onKey(ev));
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
    this.drawFocus();
  }

  private buildNavigation(records: Button, howTo: Button): void {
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
      [
        { button: records, group: 'records', press: () => this.goTo('Records') },
        { button: howTo, group: 'help', press: () => this.toggleHelp(true) },
      ],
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
    this.titleText.setScale(Math.min(1, TITLE_MAX_WIDTH / this.titleText.width));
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
      this.extraButton.label.setText(this.confirmReset ? 'Sure? Click again' : 'Start over');
      this.extraButton.setVisible(!!saved);
      this.bestText.setText(saved ? 'Start over to change the athlete, the rivals or the field' : rivals);
    } else {
      const def = EVENTS[this.choice];
      this.blurbText.setText(def.blurb);
      if (this.choice === 'biathlon') {
        this.detailText.setText('');
        this.blurbText.setText(`${FORMATS[this.format].name}: ${FORMATS[this.format].blurb}`);
      } else {
        this.detailText.setText(def.controls[0]);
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
    const footer = text(this, 640, 572, 'Arrow keys and Enter work in the menu · Esc or P pauses an event · M toggles sound', 16, '#9fb8d6').setOrigin(0.5);
    const close = button(this, 640, 622, 200, 46, 'Got it', () => this.toggleHelp(false), { primary: true });
    c.add([shade, g, title, ...body, footer, close.bg, close.label]);
    return c;
  }

  private helpText(): [string, string?] {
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
          ...JULYMPICS_ORDER.map((e, i) => `${i + 1}.  ${EVENTS[e].name}: ${EVENTS[e].controls[0]}`),
          '',
          'Progress is saved after every event, so you can stop and continue later.',
        ].join('\n'),
      ];
    }
    const def = EVENTS[this.choice];
    return [[def.blurb, '', ...def.controls.map((l) => `•  ${l}`)].join('\n')];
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
