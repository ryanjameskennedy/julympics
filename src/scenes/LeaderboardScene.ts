import Phaser from 'phaser';
import { GAME_WIDTH } from '../config';
import { EVENTS, MENU_ORDER, type EventId } from '../events/events';
import { formatScore } from '../events/sheet';
import { fetchEventBoard, fetchJulympicsBoard, fetchLatest, isSharing, sendResults, startSharing, stopSharing } from '../online/leaderboard';
import type { ChampionshipRow, ResultRow } from '../online/rules';
import { BIATHLON_FORMATS, DIFFICULTIES, FORMATS, type DifficultyId, type FormatId } from '../race/race';
import { loadSettings } from '../storage';
import { addSky, drawMountains } from '../ui/scenery';
import { openSharePrompt, type SharePrompt } from '../ui/sharePrompt';
import { button, fitWidth, text, type Button } from '../ui/widgets';
import { ordinal, shortDate } from '../util/format';

const DIFFICULTY_IDS = Object.keys(DIFFICULTIES) as DifficultyId[];
const LEFT = 330;
const TOP = 150;
const ROW_H = 32;
const TABLE_WIDTH = 880;

interface Tab {
  label: string;
  title: string;
  board: 'latest' | 'julympics' | { event: EventId; variant: string };
}

const TABS: Tab[] = [
  { label: 'Latest results', title: 'Latest results', board: 'latest' },
  { label: '★ Julympics', title: 'Julympics', board: 'julympics' },
  ...MENU_ORDER.flatMap((event): Tab[] =>
    event === 'biathlon'
      ? BIATHLON_FORMATS.map((f) => ({ label: `Biathlon ${FORMATS[f].short}`, title: `Biathlon ${FORMATS[f].name}`, board: { event, variant: f } }))
      : [{ label: EVENTS[event].short, title: EVENTS[event].name, board: { event, variant: event } }],
  ),
];

interface Column<Row> {
  title: string;
  x: number;
  width: number;
  right?: boolean;
  value: (row: Row, index: number) => string;
}

function place(row: ResultRow): string {
  return `${ordinal(row.rank)} / ${row.field}`;
}

function rivals(row: { difficulty: DifficultyId; category: string }): string {
  return `${DIFFICULTIES[row.difficulty].name} · ${row.category === 'men' ? 'M' : 'W'}`;
}

function eventName(row: ResultRow): string {
  return row.event === 'biathlon' ? `Biathlon ${FORMATS[row.variant as FormatId].short}` : EVENTS[row.event].short;
}

const LATEST_COLUMNS: Column<ResultRow>[] = [
  { title: 'When', x: 0, width: 110, value: (r) => shortDate(r.playedAt) },
  { title: 'Athlete', x: 130, width: 220, value: (r) => r.name },
  { title: 'Event', x: 365, width: 160, value: eventName },
  { title: 'Rivals', x: 540, width: 130, value: rivals },
  { title: 'Place', x: 750, width: 70, right: true, value: place },
  { title: 'Result', x: 870, width: 110, right: true, value: (r) => formatScore(r.event, r.score) },
];

const EVENT_COLUMNS: Column<ResultRow>[] = [
  { title: 'Rk', x: 0, width: 40, value: (_, i) => String(i + 1) },
  { title: 'Athlete', x: 55, width: 270, value: (r) => r.name },
  { title: 'Rivals', x: 350, width: 150, value: rivals },
  { title: 'When', x: 520, width: 130, value: (r) => shortDate(r.playedAt) },
  { title: 'Place', x: 730, width: 70, right: true, value: place },
  { title: 'Result', x: 870, width: 120, right: true, value: (r) => formatScore(r.event, r.score) },
];

const JULYMPICS_COLUMNS: Column<ChampionshipRow>[] = [
  { title: 'Rk', x: 0, width: 40, value: (_, i) => String(i + 1) },
  { title: 'Athlete', x: 55, width: 270, value: (r) => r.name },
  { title: 'When', x: 350, width: 130, value: (r) => shortDate(r.playedAt) },
  { title: 'Gold', x: 560, width: 50, right: true, value: (r) => String(r.gold) },
  { title: 'Silver', x: 640, width: 50, right: true, value: (r) => String(r.silver) },
  { title: 'Bronze', x: 725, width: 50, right: true, value: (r) => String(r.bronze) },
  { title: 'Sweden', x: 870, width: 90, right: true, value: (r) => ordinal(r.swedenRank) },
];

export class LeaderboardScene extends Phaser.Scene {
  private tab = 0;
  private difficulty: DifficultyId = 'training';
  private request = 0;
  private confirmStop = false;
  private prompt: SharePrompt | null = null;
  private tabButtons: Button[] = [];
  private difficultyButtons: Button[] = [];
  private table!: Phaser.GameObjects.Container;
  private title!: Phaser.GameObjects.Text;
  private count!: Phaser.GameObjects.Text;
  private message!: Phaser.GameObjects.Text;
  private shareText!: Phaser.GameObjects.Text;
  private shareButton!: Button;

  constructor() {
    super('Leaderboard');
  }

  create(): void {
    this.tab = 0;
    this.difficulty = loadSettings().difficulty;
    this.confirmStop = false;
    this.prompt = null;
    this.input.setDefaultCursor('default');
    addSky(this);
    const bg = this.add.graphics();
    drawMountains(bg, 800, 470);
    bg.fillStyle(0x0b2545, 0.94).fillRoundedRect(40, 24, 1200, 672, 18);
    bg.lineStyle(1, 0xffffff, 0.15).lineBetween(304, 44, 304, 676);

    this.tabButtons = TABS.map((tab, i) => button(this, 172, 66 + i * 52, 236, 44, tab.label, () => this.select(i), { size: 17 }));
    this.title = text(this, LEFT, 44, '', 30, '#ffffff');
    this.count = text(this, LEFT, 86, '', 16, '#9fb8d6');
    this.difficultyButtons = DIFFICULTY_IDS.map((id, i) =>
      button(this, 860 + i * 135, 78, 126, 44, DIFFICULTIES[id].name, () => this.setDifficulty(id), { size: 16 }),
    );
    this.message = text(this, LEFT + TABLE_WIDTH / 2, 360, '', 20, '#e6eef7', { align: 'center', lineSpacing: 8 }).setOrigin(0.5);
    this.table = this.add.container(LEFT, TOP - 26);

    this.shareText = text(this, LEFT, 656, '', 15, '#9fb8d6', { fontStyle: 'normal' }).setOrigin(0, 0.5);
    this.shareButton = button(this, 940, 656, 220, 48, '', () => this.toggleSharing(), { size: 17 });
    button(this, GAME_WIDTH - 140, 656, 150, 48, 'Back', () => this.scene.start('Menu'), { primary: true, size: 20 });

    this.input.keyboard?.on('keydown', (ev: KeyboardEvent) => this.onKey(ev));
    this.events.once('shutdown', () => this.request++);
    this.refreshSharing();
    this.select(0);
    if (isSharing()) void sendResults().then(() => this.scene.isActive() && this.show(), () => undefined);
  }

  private onKey(ev: KeyboardEvent): void {
    if (this.prompt) return;
    if (ev.code === 'Escape' || ev.code === 'Enter') {
      if (!ev.repeat) this.scene.start('Menu');
      return;
    }
    const down = ev.code === 'ArrowDown' ? 1 : ev.code === 'ArrowUp' ? -1 : 0;
    const across = ev.code === 'ArrowRight' ? 1 : ev.code === 'ArrowLeft' ? -1 : 0;
    if (down) this.select(Phaser.Math.Clamp(this.tab + down, 0, TABS.length - 1));
    else if (across && TABS[this.tab].board === 'julympics') {
      this.setDifficulty(DIFFICULTY_IDS[Phaser.Math.Clamp(DIFFICULTY_IDS.indexOf(this.difficulty) + across, 0, DIFFICULTY_IDS.length - 1)]);
    }
  }

  private select(index: number): void {
    this.tab = index;
    this.show();
  }

  private setDifficulty(id: DifficultyId): void {
    this.difficulty = id;
    this.show();
  }

  private show(): void {
    const { title, board } = TABS[this.tab];
    const request = ++this.request;
    this.tabButtons.forEach((b, i) => b.setSelected(i === this.tab));
    this.difficultyButtons.forEach((b, i) => {
      b.setVisible(board === 'julympics');
      b.setSelected(DIFFICULTY_IDS[i] === this.difficulty);
    });
    this.title.setText(title);
    this.count.setText('');
    this.table.removeAll(true);
    this.message.setText('Loading…');
    this.fetchBoard(board).then(
      (draw) => request === this.request && draw(),
      () => request === this.request && this.message.setText('The leaderboard can’t be reached right now.\nYour own results are safe on the Records page.'),
    );
  }

  private async fetchBoard(board: Tab['board']): Promise<() => void> {
    if (board === 'latest') {
      const { rows, total, players } = await fetchLatest();
      return () => this.draw(rows, LATEST_COLUMNS, `${total} result${total === 1 ? '' : 's'} from ${players} player${players === 1 ? '' : 's'}`);
    }
    if (board === 'julympics') {
      const { rows, total } = await fetchJulympicsBoard(this.difficulty);
      return () => this.draw(rows, JULYMPICS_COLUMNS, `${total} finished · most medals first`);
    }
    const { rows, total } = await fetchEventBoard(board.event, board.variant);
    return () => this.draw(rows, EVENT_COLUMNS, `${total} player${total === 1 ? '' : 's'} · best result each`);
  }

  private draw<Row extends { mine: boolean }>(rows: Row[], columns: Column<Row>[], count: string): void {
    this.count.setText(rows.length ? count : '');
    this.message.setText(rows.length ? '' : 'Nobody here yet. Be the first!');
    if (!rows.length) return;
    const g = this.add.graphics();
    this.table.add(g);
    const cell = (value: string, column: Column<Row>, y: number, size: number, color: string) => {
      const label = text(this, column.x, y, value, size, color).setOrigin(column.right ? 1 : 0, 0.5);
      this.table.add(fitWidth(label, column.width));
    };
    columns.forEach((c) => cell(c.title, c, 6, 14, '#9fb8d6'));
    rows.forEach((row, i) => {
      const y = 36 + i * ROW_H;
      if (row.mine) g.fillStyle(0xfecc02, 0.22).fillRoundedRect(-10, y - ROW_H / 2 + 1, TABLE_WIDTH + 10, ROW_H - 2, 6);
      else if (i % 2) g.fillStyle(0xffffff, 0.04).fillRect(-10, y - ROW_H / 2 + 1, TABLE_WIDTH + 10, ROW_H - 2);
      columns.forEach((c) => cell(c.value(row, i), c, y, 17, row.mine ? '#fecc02' : '#ffffff'));
    });
  }

  private refreshSharing(note = ''): void {
    const on = isSharing();
    this.shareButton.label.setText(on ? (this.confirmStop ? 'Sure? Press again' : 'Remove my results') : 'Share my results');
    this.shareText.setText(note || (on ? 'Your new results are added automatically.' : 'Your results stay in this browser only.'));
  }

  private toggleSharing(): void {
    if (this.prompt) return;
    if (!isSharing()) {
      this.prompt = openSharePrompt(this, loadSettings().name, (name) => {
        this.prompt = null;
        if (name) this.finishSharing(startSharing(name, null));
      });
      return;
    }
    if (!this.confirmStop) {
      this.confirmStop = true;
      this.refreshSharing('This removes them for everyone and stops sharing.');
      return;
    }
    this.confirmStop = false;
    this.finishSharing(stopSharing());
  }

  private finishSharing(work: Promise<void>): void {
    this.refreshSharing('One moment…');
    work.then(
      () => '',
      () => 'The leaderboard can’t be reached. Try again later.',
    ).then((note) => {
      if (!this.scene.isActive()) return;
      this.refreshSharing(note);
      this.show();
    });
  }
}
