import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { NATIONS } from '../data/nations';
import {
  HOUSE_R,
  RINGS,
  SHEET,
  STONE_R,
  TASKS,
  cpuStoneScore,
  deliver,
  distanceToPin,
  drawPoints,
  isMoving,
  settle,
  setupStones,
  stepStones,
  takeoutPoints,
  type Stone,
} from '../events/curling';
import { entrants, form, type Entrant } from '../events/field';
import { pointsGap, rankScored, type ResultSheet } from '../events/sheet';
import { DIFFICULTIES } from '../race/race';
import { drawStone } from '../ui/athletes';
import { say, TOUCH, type Pad } from '../ui/touch';
import { text } from '../ui/widgets';
import { ordinal, shortName } from '../util/format';
import { clamp } from '../util/random';
import { EventScene } from './EventScene';

type Phase = 'aim' | 'charge' | 'slide' | 'travel' | 'scored';

const SHEET_SCALE = 29;
const SHEET_X = 18;
const SHEET_CY = 214;
const HOUSE_SCALE = 82;
const HOUSE_CX = 330;
const HOUSE_CY = 505;
const TIME_SCALE = 2.2;
const ME_COLOR = 0xfecc02;
const THEM_COLOR = 0xc8102e;

const AIM_PADS: Pad[] = [
  { key: 'Space', label: 'THROW', at: 'right' },
  { key: 'KeyQ', label: 'TURN', at: 'upper-right' },
];
const SWEEP_PADS: Pad[] = [
  { key: 'KeyA', label: 'SWEEP', at: 'left' },
  { key: 'KeyD', label: 'SWEEP', at: 'right' },
];

export class CurlingScene extends EventScene {
  private field!: Entrant[];
  private cpuScores = new Map<string, number[]>();
  private scores: number[] = [];
  private stoneIndex = 0;
  private stones: Stone[] = [];
  private shooter: Stone | null = null;
  private phase: Phase = 'aim';
  private aimY = 0;
  private spin = 1;
  private weight = 0;
  private chargeTime = 0;
  private slideT = 0;
  private sweep = 0;
  private sweepHits: number[] = [];
  private lastSweepKey = '';
  private targetStart = 0;
  private sheetGfx!: Phaser.GameObjects.Graphics;
  private houseGfx!: Phaser.GameObjects.Graphics;
  private hud!: Phaser.GameObjects.Graphics;
  private taskText!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private boardText!: Phaser.GameObjects.Text;
  private controlText!: Phaser.GameObjects.Text;
  private turnText!: Phaser.GameObjects.Text;
  private meterLabels: Phaser.GameObjects.Text[] = [];
  private keys!: Record<'up' | 'down' | 'space', Phaser.Input.Keyboard.Key>;

  constructor() {
    super('Curling');
  }

  init(): void {
    this.cpuScores = new Map();
    this.scores = [];
    this.stoneIndex = 0;
    this.meterLabels = [];
  }

  create(): void {
    this.setupEvent();
    this.field = entrants(this.session.name, this.session.category, 'curling');
    for (const e of this.field) {
      if (!e.profile) continue;
      const perf = form(e.profile, this.session.difficulty);
      this.cpuScores.set(e.id, TASKS.map(() => cpuStoneScore(perf)));
    }

    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x16243a).setOrigin(0);
    this.sheetGfx = this.add.graphics();
    this.houseGfx = this.add.graphics();
    this.hud = this.add.graphics().setDepth(20);
    this.taskText = text(this, 36, 22, '', 24, '#ffffff').setDepth(21);
    this.hintText = text(this, 36, 56, '', 16, '#c9d9ea', { fontStyle: 'normal' }).setDepth(21);
    this.scoreText = text(this, GAME_WIDTH - 36, 22, '', 22, '#fecc02').setOrigin(1, 0).setDepth(21);
    this.boardText = text(this, GAME_WIDTH - 36, 56, '', 15, '#c9d9ea').setOrigin(1, 0).setDepth(21);
    this.controlText = text(this, 700, 330, '', 16, '#e6eef7', { fontStyle: 'normal', lineSpacing: 8 }).setDepth(21);
    this.turnText = text(this, 1060, 540, '', 17, '#ffffff', { align: 'center' }).setOrigin(0.5).setDepth(21);
    for (const label of ['TAKEOUT', 'HOUSE', 'GUARD']) this.meterLabels.push(text(this, 0, 0, label, 13, '#0b2545').setOrigin(0, 0.5).setDepth(21));

    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = { up: kb.addKey(K.UP), down: kb.addKey(K.DOWN), space: kb.addKey(K.SPACE) };
    kb.on('keydown', (ev: KeyboardEvent) => this.onKey(ev));
    kb.on('keyup-SPACE', () => this.release());
    this.input.mouse?.disableContextMenu();
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.phase === 'aim' && !this.busy && p.x < 644 && p.y > (TOUCH ? 250 : 318)) this.aimY = clamp((p.y - HOUSE_CY) / HOUSE_SCALE, -2.1, 2.1);
    });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.busy) return;
      if (p.rightButtonDown()) this.toggleSpin();
      else if (this.phase === 'aim' && !TOUCH) this.startCharge();
      else if (this.phase === 'scored') this.nextStone();
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (!TOUCH && !p.rightButtonReleased()) this.release();
    });

    this.setupStone();
    this.showIntro('curling', 'Six stones, scored out of 10 each. Rivals throw the same six', () => this.showTip(TASKS[0].hint, 4, 120));
    this.draw();
  }

  private setupStone(): void {
    const task = TASKS[this.stoneIndex];
    this.stones = setupStones(task.kind);
    this.targetStart = this.stones[0] ? distanceToPin(this.stones[0]) : 0;
    this.shooter = null;
    this.phase = 'aim';
    this.weight = 0;
    this.sweep = 0;
    this.sweepHits = [];
    this.aimY = this.spin > 0 ? -1.2 : 1.2;
    if (task.kind === 'takeout') this.aimY = this.stones[0].y - this.spin * 0.25;
  }

  private onKey(ev: KeyboardEvent): void {
    if (ev.repeat || this.busy) return;
    if (ev.code === 'KeyQ' || ev.code === 'KeyE') this.toggleSpin();
    else if (ev.code === 'Space') {
      if (this.phase === 'aim') this.startCharge();
      else if (this.phase === 'scored') this.nextStone();
    } else if ((ev.code === 'KeyA' || ev.code === 'KeyD' || ev.code === 'ArrowLeft' || ev.code === 'ArrowRight') && this.phase === 'travel') {
      const side = ev.code === 'KeyA' || ev.code === 'ArrowLeft' ? 'L' : 'R';
      if (side !== this.lastSweepKey) {
        this.sweepHits.push(this.elapsed);
        this.lastSweepKey = side;
        sfx.push(0.3);
      }
    } else if (ev.code === 'Enter' && this.phase === 'scored') this.nextStone();
  }

  private toggleSpin(): void {
    if (this.phase !== 'aim') return;
    this.spin = -this.spin;
    sfx.click();
  }

  private startCharge(): void {
    this.phase = 'charge';
    this.chargeTime = 0;
  }

  private release(): void {
    if (this.phase !== 'charge' || this.busy) return;
    this.phase = 'slide';
    this.slideT = 0;
  }

  update(_time: number, delta: number): void {
    const real = Math.min(0.05, delta / 1000);
    this.elapsed += real;
    this.pads(this.phase === 'aim' || this.phase === 'charge' ? AIM_PADS : this.phase === 'slide' || this.phase === 'travel' ? SWEEP_PADS : []);
    if (!this.busy) {
      if (this.phase === 'aim') {
        const move = (this.keys.down.isDown ? 1 : 0) - (this.keys.up.isDown ? 1 : 0);
        this.aimY = clamp(this.aimY + move * real * 1.4, -2.1, 2.1);
      } else if (this.phase === 'charge') {
        this.chargeTime += real;
        const cycle = (this.chargeTime / 2.4) % 2;
        this.weight = cycle <= 1 ? cycle : 2 - cycle;
      } else if (this.phase === 'slide') {
        this.slideT += real;
        if (this.slideT >= 1.1) {
          this.shooter = deliver(this.aimY, this.weight, this.spin);
          this.stones.push(this.shooter);
          this.phase = 'travel';
          sfx.push(0.6);
        }
      } else if (this.phase === 'travel') {
        this.sweepHits = this.sweepHits.filter((t) => this.elapsed - t < 0.5);
        const target = Math.min(1, this.sweepHits.length / 3.5);
        this.sweep += (target - this.sweep) * Math.min(1, real * 8);
        const dt = real * TIME_SCALE;
        const sub = 6;
        for (let i = 0; i < sub; i++) {
          const hits = stepStones(this.stones, this.sweep, dt / sub);
          if (hits.length) sfx.hit();
        }
        if (!isMoving(this.stones)) this.scoreStone();
      }
    }
    this.draw();
  }

  private scoreStone(): void {
    settle(this.stones);
    const task = TASKS[this.stoneIndex];
    const shooter = this.shooter!;
    const points = task.kind === 'takeout' ? takeoutPoints(this.stones[0], shooter, this.targetStart) : drawPoints(shooter);
    this.scores.push(points);
    this.phase = 'scored';
    const reason =
      task.kind === 'takeout'
        ? points >= 6
          ? points > 6
            ? 'Hit and stay!'
            : 'Takeout! Your stone rolled out'
          : points > 0
            ? 'Moved it, but it is still in the house'
            : 'Missed it'
        : shooter.out
          ? shooter.x + STONE_R < SHEET.hogFar
            ? 'Hogged: it did not reach the far hog line'
            : 'Through the house and out'
          : points === 10
            ? 'On the button!'
            : points
              ? `${(distanceToPin(shooter) * 100).toFixed(0)} cm from the centre`
              : 'Outside the house';
    if (points >= 8) sfx.fanfare();
    else if (points === 0) sfx.miss();
    this.showBig(`${points}`, `${reason}\n${say('SPACE or click', 'Tap')} ${this.stoneIndex < TASKS.length - 1 ? 'for the next stone' : 'to finish'}`, points >= 8 ? '#fecc02' : '#ffffff');
  }

  private nextStone(): void {
    if (this.ended) return;
    this.hideBig(0);
    this.stoneIndex++;
    if (this.stoneIndex >= TASKS.length) {
      this.finishEvent(this.sheet(), 300);
      return;
    }
    this.setupStone();
    this.showTip(TASKS[this.stoneIndex].hint, 4, 120);
  }

  private sheet(): ResultSheet {
    const split = (s: number[]) => [String(s.slice(0, 4).reduce((a, b) => a + b, 0)), String(s.slice(4).reduce((a, b) => a + b, 0))];
    const rows = rankScored(
      this.field.map((e) => {
        const s = e.isPlayer ? this.scores : this.cpuScores.get(e.id)!;
        return { entrant: e, score: s.reduce((a, b) => a + b, 0), extra: split(s) };
      }),
      'curling',
      (v) => String(v),
      pointsGap(0),
    );
    const total = this.scores.reduce((a, b) => a + b, 0);
    return {
      event: 'curling',
      variant: 'curling',
      difficulty: this.session.difficulty,
      title: 'Curling Skills Challenge',
      subtitle: `Six stones · ${DIFFICULTIES[this.session.difficulty].name}`,
      mainLabel: 'Points',
      extraLabels: ['Draws', 'Hits'],
      rows,
      summary: `${total} of 60 points · stones ${this.scores.join(', ')}`,
    };
  }

  private curlers(): string {
    return this.field
      .filter((e) => e.profile)
      .sort((a, b) => b.profile!.skill - a.profile!.skill)
      .slice(0, 2)
      .map((e) => shortName(e.name))
      .join(' and ');
  }

  private drawRings(g: Phaser.GameObjects.Graphics, cx: number, cy: number, scale: number): void {
    const colors = [0x1d5fb4, 0xffffff, 0xd9342b, 0xffffff];
    RINGS.forEach((r, i) => g.fillStyle(colors[i], 1).fillCircle(cx, cy, r * scale));
  }

  private draw(): void {
    const g = this.sheetGfx.clear();
    const sx = (x: number) => SHEET_X + x * SHEET_SCALE;
    const sy = (y: number) => SHEET_CY + y * SHEET_SCALE;
    const halfW = (SHEET.width / 2) * SHEET_SCALE;
    g.fillStyle(0x0b2545, 1).fillRoundedRect(SHEET_X - 10, SHEET_CY - halfW - 10, SHEET.end * SHEET_SCALE + 20, halfW * 2 + 20, 8);
    g.fillStyle(0xeef5fb, 1).fillRect(SHEET_X, SHEET_CY - halfW, SHEET.end * SHEET_SCALE, halfW * 2);
    this.drawRings(g, sx(SHEET.tee), sy(0), SHEET_SCALE);
    this.drawRings(g, sx(3.66), sy(0), SHEET_SCALE);
    g.lineStyle(1, 0x5d7a9c, 0.6).lineBetween(sx(0), sy(0), sx(SHEET.end), sy(0));
    g.lineStyle(1, 0x5d7a9c, 0.8).lineBetween(sx(SHEET.tee), sy(-SHEET.width / 2), sx(SHEET.tee), sy(SHEET.width / 2));
    g.lineStyle(1, 0x5d7a9c, 0.8).lineBetween(sx(SHEET.back), sy(-SHEET.width / 2), sx(SHEET.back), sy(SHEET.width / 2));
    g.lineStyle(3, 0xd9342b, 0.9).lineBetween(sx(SHEET.hogNear), sy(-SHEET.width / 2), sx(SHEET.hogNear), sy(SHEET.width / 2));
    g.lineStyle(3, 0xd9342b, 0.9).lineBetween(sx(SHEET.hogFar), sy(-SHEET.width / 2), sx(SHEET.hogFar), sy(SHEET.width / 2));
    g.fillStyle(0x222222, 1).fillRect(sx(0.2), sy(-0.12), 8, 8);

    if (this.phase === 'aim' || this.phase === 'charge') {
      g.lineStyle(1.5, 0xfecc02, 0.7).lineBetween(sx(SHEET.release), sy(0), sx(SHEET.tee), sy(this.aimY));
    }
    const sliding = this.phase === 'slide' || this.phase === 'charge';
    const slideX = this.phase === 'slide' ? 0.6 + (SHEET.release - 0.6) * Math.min(1, this.slideT / 1.1) : 0.6;
    if (sliding || this.phase === 'aim') {
      drawStone(g, sx(slideX + 0.3), sy(0), STONE_R * SHEET_SCALE * 1.4, ME_COLOR);
      g.fillStyle(NATIONS.SWE.suit, 1).fillCircle(sx(slideX - 0.4), sy(0), 7);
      g.fillStyle(NATIONS.SWE.accent, 1).fillCircle(sx(slideX - 0.3), sy(0), 4);
    }
    for (const s of this.stones) {
      if (s.out) continue;
      drawStone(g, sx(s.x), sy(s.y), STONE_R * SHEET_SCALE * 1.4, s.team === 'me' ? ME_COLOR : THEM_COLOR, s.angle);
    }
    if (this.phase === 'travel' && this.shooter && !this.shooter.out) {
      const s = this.shooter;
      for (const side of [-1, 1]) {
        const bx = sx(s.x + 0.9);
        const by = sy(s.y + side * 0.55);
        g.fillStyle(NATIONS.SWE.suit, 1).fillCircle(sx(s.x + 0.5), by + side * 6, 6);
        const wiggle = this.sweep > 0.1 ? Math.sin(this.elapsed * 30 + side) * 6 : 0;
        g.lineStyle(3, 0x333333, 1).lineBetween(sx(s.x + 0.5), by + side * 6, bx + wiggle, sy(s.y + side * 0.15));
      }
    }

    const h = this.houseGfx.clear();
    const hx = (x: number) => HOUSE_CX + (x - SHEET.tee) * HOUSE_SCALE;
    const hy = (y: number) => HOUSE_CY + y * HOUSE_SCALE;
    h.fillStyle(0x0b2545, 1).fillRoundedRect(18, 318, 626, 384, 14);
    h.fillStyle(0xeef5fb, 1).fillRect(28, hy(-SHEET.width / 2), 606, SHEET.width * HOUSE_SCALE);
    this.drawRings(h, HOUSE_CX, HOUSE_CY, HOUSE_SCALE);
    h.lineStyle(2, 0x5d7a9c, 0.7).lineBetween(28, HOUSE_CY, 634, HOUSE_CY);
    h.lineStyle(2, 0x5d7a9c, 0.9).lineBetween(hx(SHEET.tee), hy(-SHEET.width / 2), hx(SHEET.tee), hy(SHEET.width / 2));
    h.lineStyle(2, 0x5d7a9c, 0.9).lineBetween(hx(SHEET.back), hy(-SHEET.width / 2), hx(SHEET.back), hy(SHEET.width / 2));
    for (const s of this.stones) {
      if (s.out || s.x < SHEET.tee - 3.9) continue;
      drawStone(h, hx(s.x), hy(s.y), STONE_R * HOUSE_SCALE, s.team === 'me' ? ME_COLOR : THEM_COLOR, s.angle);
    }
    if (this.phase === 'aim' || this.phase === 'charge') {
      const by = hy(this.aimY);
      const bx = hx(SHEET.tee);
      h.fillStyle(0x222222, 1).fillRoundedRect(bx - 18, by - 7, 36, 14, 5);
      h.lineStyle(4, 0x8b5a2b, 1).lineBetween(bx, by, bx + 60, by - 40);
      const curlDir = this.spin;
      h.lineStyle(2, 0xfecc02, 0.9);
      h.beginPath();
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        const x = bx - 260 + t * 250;
        const y = by + curlDir * Math.pow(t, 2.2) * 0.9 * HOUSE_SCALE * 0.6;
        if (i === 0) h.moveTo(x, y);
        else h.lineTo(x, y);
      }
      h.strokePath();
    }
    if (this.shooter && this.phase === 'scored' && inHouseVisible(this.shooter)) {
      h.lineStyle(2, 0x0b2545, 0.8).lineBetween(HOUSE_CX, HOUSE_CY, hx(this.shooter.x), hy(this.shooter.y));
    }
    this.drawHud();
  }

  private drawHud(): void {
    const g = this.hud.clear();
    const task = TASKS[Math.min(this.stoneIndex, TASKS.length - 1)];
    this.panel(g, 20, 14, 640, 74);
    this.taskText.setText(`Stone ${Math.min(this.stoneIndex + 1, 6)} / 6 · ${task.label}`);
    this.hintText.setText(task.hint);
    this.panel(g, GAME_WIDTH - 420, 14, 400, 74);
    const total = this.scores.reduce((a, b) => a + b, 0);
    this.scoreText.setText(`${total} pts${this.scores.length ? `  (${this.scores.join(' · ')})` : ''}`);
    const n = this.scores.length;
    if (n > 0) {
      const leaders = [...this.cpuScores.entries()]
        .map(([id, s]) => ({ id, total: s.slice(0, n).reduce((a, b) => a + b, 0) }))
        .sort((a, b) => b.total - a.total);
      const leader = this.field.find((e) => e.id === leaders[0].id)!;
      const rank = leaders.filter((l) => l.total > total).length + 1;
      this.boardText.setText(`After ${n}: ${ordinal(rank)} · best ${shortName(leader.name)} ${leaders[0].total}`);
    } else this.boardText.setText(`Curlers to watch: ${this.curlers()}`);

    this.panel(g, 660, 318, 602, 384, 0.95);
    const meterX = TOUCH ? 1080 : 1196;
    const top = 340;
    const h = 330;
    const wy = (w: number) => top + h - w * h;
    g.fillStyle(0x23466e, 1).fillRect(meterX, top, 34, h);
    g.fillStyle(0x6bab3a, 0.9).fillRect(meterX, wy(0.55), 34, wy(0.39) - wy(0.55));
    g.fillStyle(0x8a6d1a, 0.9).fillRect(meterX, wy(0.36), 34, wy(0.2) - wy(0.36));
    g.fillStyle(0xb0413e, 0.9).fillRect(meterX, wy(1), 34, wy(0.75) - wy(1));
    g.fillStyle(0xffffff, 1).fillRect(meterX - 6, wy(this.weight) - 2, 46, 5);
    this.meterLabels[0].setPosition(meterX - 74, wy(0.88)).setColor('#ffb4b4');
    this.meterLabels[1].setPosition(meterX - 60, wy(0.47)).setColor('#b2f2bb');
    this.meterLabels[2].setPosition(meterX - 62, wy(0.28)).setColor('#ffe8a3');

    const cx = TOUCH ? 900 : 1060;
    const cy = TOUCH ? 500 : 470;
    g.fillStyle(0x23466e, 1).fillCircle(cx, cy, 44);
    drawStone(g, cx, cy, 30, ME_COLOR, this.elapsed * this.spin * 1.5);
    g.lineStyle(3, 0xfecc02, 1).beginPath();
    g.arc(cx, cy, 40, this.spin > 0 ? -2.4 : -0.7, this.spin > 0 ? -0.7 : -2.4, this.spin < 0);
    g.strokePath();
    this.turnText.setText(this.spin > 0 ? '↻ clockwise\ncurls down' : '↺ anti-clockwise\ncurls up').setPosition(cx, cy + 74);

    const sweepY = 650;
    g.fillStyle(0x23466e, 1).fillRoundedRect(700, sweepY, 300, 16, 6);
    g.fillStyle(0x7cfc9a, 1).fillRoundedRect(700, sweepY, Math.max(4, 300 * this.sweep), 16, 6);
    const lines =
      this.phase === 'aim'
        ? TOUCH
          ? ['AIM', 'Drag on the house to move the broom', 'TURN: change the turn', 'Hold THROW, let go to throw']
          : ['AIM', 'Mouse or ↑ / ↓ moves the broom', 'Right-click, Q or E: change the turn', 'Hold SPACE or the mouse button to throw']
        : this.phase === 'charge'
          ? ['WEIGHT', 'Release when the marker', 'is where you want it', '']
          : this.phase === 'travel' || this.phase === 'slide'
            ? ['SWEEP!', say('Alternate A and D (or ← →)', 'Alternate the two SWEEP buttons'), 'Sweeping: further and straighter', '']
            : ['', '', '', ''];
    this.controlText.setText([...lines, '', '', '', 'Sweep'].join('\n'));
  }
}

function inHouseVisible(s: Stone): boolean {
  return !s.out && distanceToPin(s) <= HOUSE_R;
}
