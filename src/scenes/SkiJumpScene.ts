import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { NATIONS } from '../data/nations';
import { entrants, form, type Entrant } from '../events/field';
import { pointsGap, rankScored, type ResultSheet } from '../events/sheet';
import {
  GATE_LENGTH,
  HILL_SIZE,
  K_POINT,
  cpuJump,
  distanceAt,
  distancePoints,
  groundAt,
  groundSlope,
  gustAt,
  heightAboveGround,
  inrunAt,
  judgeScores,
  posture,
  stepFlight,
  stepInrun,
  styleTotal,
  takeoff,
  xAtDistance,
  type Flight,
  type JumpResult,
  type Landing,
} from '../events/skijump';
import { DIFFICULTIES } from '../race/race';
import { drawJumper } from '../ui/athletes';
import { drawFlag } from '../ui/flags';
import { addSky, drawMountains, drawTree, hash } from '../ui/scenery';
import { say, TOUCH, type Pad } from '../ui/touch';
import { text } from '../ui/widgets';
import { ordinal } from '../util/format';
import { clamp } from '../util/random';
import { EventScene } from './EventScene';

type Phase = 'gate' | 'inrun' | 'flight' | 'outrun' | 'scored';

interface JumpState {
  cpu: Record<string, JumpResult[]>;
  player: JumpResult[];
}

interface SkiJumpData {
  round?: number;
  state?: JumpState;
}

const DEG = Math.PI / 180;
const SLOWMO_ZONE = 14;
const CAMERA_FOLLOW = 7.7;
const CAMERA_ZOOM = 3.1;
const POSE_TAU = 0.08;
const TIP_Y = 585;

const PADS: Partial<Record<string, Pad[]>> = {
  gate: [{ key: 'Space', label: 'PUSH OFF', at: 'right' }],
  inrun: [{ key: 'Space', label: 'JUMP', at: 'right' }],
  flight: [
    { key: 'ArrowUp', label: '↑', at: 'upper-left' },
    { key: 'ArrowDown', label: '↓', at: 'left' },
    { key: 'Space', label: 'LAND', at: 'right' },
  ],
};

export class SkiJumpScene extends EventScene {
  private round = 1;
  private state!: JumpState;
  private field!: Entrant[];
  private phase: Phase = 'gate';
  private inrun = { s: 0, v: 0 };
  private flight: Flight | null = null;
  private peakHeight = 0;
  private pressedAt: number | null = null;
  private quality = 0;
  private wind = 0;
  private gustSeed = 0;
  private landing: Landing = 'flat';
  private outrunV = 0;
  private outrunX = 0;
  private distance = 0;
  private timeScale = 1;
  private cam = { x: 0, y: 0, s: 9 };
  private shown = { angle: 0, rel: 0 };
  private toBeat = 0;
  private world!: Phaser.GameObjects.Graphics;
  private hud!: Phaser.GameObjects.Graphics;
  private labels: Phaser.GameObjects.Text[] = [];
  private infoText!: Phaser.GameObjects.Text;
  private windText!: Phaser.GameObjects.Text;
  private speedText!: Phaser.GameObjects.Text;
  private gaugeText!: Phaser.GameObjects.Text;
  private keys!: { up: Phaser.Input.Keyboard.Key; down: Phaser.Input.Keyboard.Key; w: Phaser.Input.Keyboard.Key; s: Phaser.Input.Keyboard.Key };

  constructor() {
    super('SkiJump');
  }

  init(data: SkiJumpData): void {
    this.round = data?.round ?? 1;
    this.phase = 'gate';
    this.inrun = { s: 0, v: 0 };
    this.flight = null;
    this.peakHeight = 0;
    this.pressedAt = null;
    this.quality = 0;
    this.timeScale = 1;
    this.landing = 'flat';
    this.shown = { angle: 0, rel: 0 };
    this.labels = [];
    this.wind = Math.round((Math.random() * 2.4 - 0.8) * 10) / 10;
    this.gustSeed = Math.random() * 100;
    this.state = data?.state ?? { cpu: {}, player: [] };
  }

  create(): void {
    this.setupEvent();
    this.field = entrants(this.session.name, this.session.category, 'skijump');
    if (this.round === 1) {
      for (const e of this.field) {
        if (!e.profile) continue;
        this.state.cpu[e.id] = [0, 1].map(() => cpuJump(form(e.profile!, this.session.difficulty)));
      }
    }
    this.toBeat = this.distanceToLead();

    addSky(this);
    this.world = this.add.graphics();
    for (let d = 60; d <= 110; d += 10) this.labels.push(text(this, 0, 0, String(d), 13, '#0b2545').setOrigin(0.5).setVisible(false));
    this.labels.push(text(this, 0, 0, 'K', 15, '#c92a2a').setOrigin(0.5).setVisible(false));
    this.labels.push(text(this, 0, 0, 'HS', 15, '#c92a2a').setOrigin(0.5).setVisible(false));
    this.labels.push(text(this, 0, 0, '', 14, '#ffffff', { backgroundColor: 'rgba(43,138,62,0.9)', padding: { x: 5, y: 2 } }).setOrigin(0.5).setVisible(false));

    this.hud = this.add.graphics().setDepth(20);
    this.infoText = text(this, 36, 28, '', 17, '#ffffff', { lineSpacing: 4 }).setDepth(21);
    this.windText = text(this, GAME_WIDTH - 36, 28, '', 17, '#ffffff').setOrigin(1, 0).setDepth(21);
    this.speedText = text(this, GAME_WIDTH - 36, 54, '', 17, '#c9d9ea').setOrigin(1, 0).setDepth(21);
    this.gaugeText = text(this, GAME_WIDTH / 2, 0, '', 15, '#0b2545').setOrigin(0.5).setDepth(21).setVisible(false);

    const kb = this.input.keyboard!;
    this.keys = {
      up: kb.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
      down: kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
      w: kb.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      s: kb.addKey(Phaser.Input.Keyboard.KeyCodes.S),
    };
    kb.on('keydown-SPACE', (ev: KeyboardEvent) => !ev.repeat && this.onSpace());
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => p.leftButtonDown() && (!TOUCH || this.phase === 'scored') && this.onSpace());

    const start = inrunAt(0);
    this.cam = { x: start.x + 14, y: start.y - 6, s: 9 };
    const note =
      this.round === 1
        ? `Round 1 of 2 · wind ${this.windLabel()} · you jump last`
        : `Final round · wind ${this.windLabel()} · ${this.state.player[0].distance.toFixed(1)} m in round 1`;
    if (this.round === 1) this.showIntro('skijump', note, () => this.readyAtGate());
    else this.readyAtGate();
    this.draw(0);
  }

  private windLabel(): string {
    if (Math.abs(this.wind) < 0.05) return 'calm';
    return this.wind > 0 ? `${this.wind.toFixed(1)} m/s headwind` : `${(-this.wind).toFixed(1)} m/s tailwind`;
  }

  private readyAtGate(): void {
    this.showBig('', `Round ${this.round} · ${this.toBeat > 0 ? `${this.toBeat.toFixed(1)} m to take the lead` : 'Set the mark!'}\n${say('Press SPACE to push off the bar', 'PUSH OFF when you are ready')}`);
  }

  private roundTotals(round: number): Map<string, number> {
    const totals = new Map<string, number>();
    for (const e of this.field) {
      if (e.isPlayer) continue;
      totals.set(e.id, this.state.cpu[e.id].slice(0, round).reduce((a, j) => a + j.points, 0));
    }
    return totals;
  }

  private distanceToLead(): number {
    const totals = this.roundTotals(this.round);
    const leader = Math.max(...totals.values());
    const mine = this.state.player.reduce((a, j) => a + j.points, 0);
    const needed = leader - mine - 54;
    return Math.max(70, Math.ceil((K_POINT + (needed - 60) / 2) * 2) / 2);
  }

  private onSpace(): void {
    if (this.busy) return;
    if (this.phase === 'gate') {
      this.phase = 'inrun';
      this.hideBig(0);
      sfx.go();
    } else if (this.phase === 'inrun' && this.pressedAt === null) {
      const toEdge = GATE_LENGTH - this.inrun.s;
      if (toEdge > SLOWMO_ZONE) return;
      this.pressedAt = toEdge;
      const err = Math.abs(toEdge - 0.6);
      this.quality = clamp(1 - Math.max(0, err - 0.6) / 4.5, 0.08, 1);
      const label = this.quality > 0.92 ? 'PERFECT TAKE-OFF' : this.quality > 0.75 ? 'GOOD TAKE-OFF' : toEdge > 0.6 ? 'TOO EARLY' : 'LATE';
      this.showTip(label, 1.6, TIP_Y);
    } else if (this.phase === 'flight' && this.flight && !this.flight.landingReady && this.landingArmed()) {
      this.flight.landingReady = true;
      this.landing = heightAboveGround(this.flight) <= 2.6 ? 'telemark' : 'early';
      if (this.landing === 'early') this.showTip('Too early: you lost your lift', 1.6, TIP_Y);
    } else if (this.phase === 'scored') {
      this.continueOn();
    }
  }

  update(_time: number, delta: number): void {
    const real = Math.min(0.05, delta / 1000);
    this.elapsed += real;
    this.pads(PADS[this.phase] ?? []);
    if (!this.busy || this.phase === 'scored') this.step(real);
    this.draw(real);
  }

  private step(real: number): void {
    if (this.phase === 'inrun') {
      const toEdge = GATE_LENGTH - this.inrun.s;
      const target = toEdge < SLOWMO_ZONE ? 0.32 : 1;
      this.timeScale += (target - this.timeScale) * Math.min(1, real * 10);
      const dt = real * this.timeScale;
      const sub = Math.ceil(dt / 0.004);
      for (let i = 0; i < sub; i++) stepInrun(this.inrun, dt / sub);
      if (this.inrun.s >= GATE_LENGTH) this.takeOff();
    } else if (this.phase === 'flight' && this.flight) {
      this.timeScale += (0.8 - this.timeScale) * Math.min(1, real * 4);
      const dt = real * this.timeScale;
      const control = (this.keys.up.isDown || this.keys.w.isDown ? -1 : 0) + (this.keys.down.isDown || this.keys.s.isDown ? 1 : 0);
      const sub = Math.ceil(dt / 0.004);
      for (let i = 0; i < sub && this.phase === 'flight'; i++) {
        stepFlight(this.flight, control, this.wind, gustAt(this.flight.t, this.gustSeed), dt / sub);
        this.peakHeight = Math.max(this.peakHeight, heightAboveGround(this.flight));
        if (heightAboveGround(this.flight) <= 0) this.touchDown();
      }
    } else if (this.phase === 'outrun') {
      const dt = real * 0.9;
      const slope = groundSlope(this.outrunX);
      this.outrunV = Math.max(0, this.outrunV + (9.81 * Math.sin(slope) - 0.06 * 9.81 - (this.outrunX > 140 ? 2.2 : 0)) * dt);
      this.outrunX += this.outrunV * Math.cos(slope) * dt;
      if (this.outrunV <= 0.5 || this.outrunX > 215) this.score();
    }
  }

  private landingArmed(): boolean {
    return !!this.flight && this.peakHeight - heightAboveGround(this.flight) > 0.5;
  }

  private takeOff(): void {
    if (this.pressedAt === null) {
      this.quality = 0.12;
      this.showTip('LATE: you rolled off the table', 1.6, TIP_Y);
    }
    this.flight = takeoff(this.inrun.v, this.quality);
    this.phase = 'flight';
    sfx.push(1);
  }

  private touchDown(): void {
    const f = this.flight!;
    this.distance = Math.floor(distanceAt(f.x) * 2) / 2;
    const fell = Math.abs(f.theta) > 30 || (this.distance > HILL_SIZE + 4 && this.landing !== 'telemark') || this.distance > HILL_SIZE + 9;
    if (fell) this.landing = 'fall';
    else if (!f.landingReady) this.landing = 'flat';
    this.phase = 'outrun';
    this.outrunX = f.x;
    this.outrunV = Math.hypot(f.vx, f.vy) * 0.8;
    this.timeScale = 1;
    if (fell) {
      sfx.stumble();
      this.cameras.main.shake(300, 0.01);
    } else {
      sfx.cheer();
    }
    this.showBig(`${this.distance.toFixed(1)} m`, '', this.distance >= this.toBeat ? '#fecc02' : '#ffffff');
  }

  private score(): void {
    if (this.phase === 'scored') return;
    this.phase = 'scored';
    const f = this.flight!;
    const judges = judgeScores(this.quality, f.thetaSum / Math.max(0.5, f.t), this.landing);
    const points = distancePoints(this.distance) + styleTotal(judges);
    this.state.player.push({ distance: this.distance, judges, landing: this.landing, points });
    const totals = this.roundTotals(this.round);
    const mine = this.state.player.reduce((a, j) => a + j.points, 0);
    const rank = [...totals.values()].filter((t) => t > mine).length + 1;
    const landingText = { telemark: 'Telemark landing', early: 'Early landing', flat: 'No telemark', fall: 'Fall' }[this.landing];
    this.showBig(
      `${this.distance.toFixed(1)} m`,
      `${landingText} · judges ${judges.map((j) => j.toFixed(1)).join('  ')}\n` +
        `${points.toFixed(1)} points${this.round === 2 ? ` · total ${mine.toFixed(1)}` : ''} · ${ordinal(rank)} place\n${say('SPACE to continue', 'Tap to continue')}`,
      rank === 1 ? '#fecc02' : '#ffffff',
    );
    if (rank === 1) sfx.fanfare();
  }

  private continueOn(): void {
    if (this.ended) return;
    if (this.round === 1) {
      const totals = this.roundTotals(1);
      totals.set('player', this.state.player[0].points);
      const rows = rankScored(
        this.field.map((e) => ({ entrant: e, score: totals.get(e.id)!, extra: [`${(e.isPlayer ? this.state.player[0] : this.state.cpu[e.id][0]).distance.toFixed(1)} m`] })),
        'skijump',
        (v) => v.toFixed(1),
        pointsGap(1),
      );
      const me = rows.find((r) => r.isPlayer)!;
      const state = this.state;
      this.toInterim(
        {
          title: 'Ski Jumping · after round 1',
          subtitle: `Normal hill · ${DIFFICULTIES[this.session.difficulty].name}`,
          mainLabel: 'Points',
          extraLabel: 'Distance',
          rows: rows.map((r) => ({ ...r, extra: r.extra[0] })),
          message: me.rank === 1 ? 'You lead after the first round!' : `${ordinal(me.rank)} after round 1, ${(rows[0].score - me.score).toFixed(1)} points behind`,
          button: 'Final round',
          next: (scenes) => scenes.start('SkiJump', { round: 2, state } satisfies SkiJumpData),
        },
        200,
      );
      return;
    }
    this.finishEvent(this.sheet(), 200);
  }

  private sheet(): ResultSheet {
    const jumps = (e: Entrant) => (e.isPlayer ? this.state.player : this.state.cpu[e.id]);
    const rows = rankScored(
      this.field.map((e) => ({
        entrant: e,
        score: jumps(e).reduce((a, j) => a + j.points, 0),
        extra: jumps(e).map((j) => `${j.distance.toFixed(1)}${j.landing === 'fall' ? '*' : ''}`),
      })),
      'skijump',
      (v) => v.toFixed(1),
      pointsGap(1),
    );
    const [a, b] = this.state.player;
    return {
      event: 'skijump',
      variant: 'skijump',
      difficulty: this.session.difficulty,
      title: 'Ski Jumping · Normal Hill',
      subtitle: `K-point 98 m · ${DIFFICULTIES[this.session.difficulty].name}`,
      mainLabel: 'Points',
      extraLabels: ['R1 (m)', 'R2 (m)'],
      rows,
      summary: `${a.distance.toFixed(1)} m and ${b.distance.toFixed(1)} m · ${(a.points + b.points).toFixed(1)} points`,
    };
  }

  private jumperPose(): { x: number; y: number; angle: number; rel: number; pose: 'crouch' | 'flight' | 'telemark' | 'stand' | 'fallen' } {
    if (this.phase === 'gate' || this.phase === 'inrun') {
      const p = inrunAt(this.inrun.s);
      const standing = this.pressedAt !== null && GATE_LENGTH - this.inrun.s < 2;
      return { x: p.x, y: p.y, angle: p.angle, rel: 0, pose: standing ? 'stand' : 'crouch' };
    }
    if (this.phase === 'flight' && this.flight) {
      const f = this.flight;
      const path = Math.atan2(-f.vy, f.vx);
      const prep = f.landingReady ? 0.35 : 0;
      return { x: f.x, y: f.y, angle: path - 0.22 + prep * 0.5, rel: 0.2 + f.theta * DEG + prep, pose: 'flight' };
    }
    const x = this.outrunX;
    const settled = this.phase === 'scored' || this.outrunV < 8;
    const pose = this.landing === 'fall' ? 'fallen' : this.landing === 'telemark' && !settled ? 'telemark' : 'stand';
    return { x, y: groundAt(x), angle: groundSlope(x), rel: 0, pose };
  }

  private smoothPose(dt: number): ReturnType<SkiJumpScene['jumperPose']> {
    const jp = this.jumperPose();
    const k = this.phase === 'gate' ? 1 : 1 - Math.exp(-dt / POSE_TAU);
    this.shown.angle += (jp.angle - this.shown.angle) * k;
    this.shown.rel += (jp.rel - this.shown.rel) * k;
    return { ...jp, angle: this.shown.angle, rel: this.shown.rel };
  }

  private draw(dt: number): void {
    const jp = this.smoothPose(dt);
    const lead = this.phase === 'flight' && this.flight ? this.flight.vx * 0.5 : this.phase === 'inrun' ? 6 : 0;
    const targetS = this.phase === 'flight' ? 7 : this.phase === 'gate' ? 9 : 8;
    const k = this.phase === 'gate' ? 1 : 1 - Math.exp(-dt * CAMERA_FOLLOW);
    this.cam.x += (jp.x + lead - this.cam.x) * k;
    this.cam.y += (jp.y - 4 - this.cam.y) * k;
    this.cam.s += (targetS - this.cam.s) * (1 - Math.exp(-dt * CAMERA_ZOOM));
    const S = this.cam.s;
    const sx = (x: number) => GAME_WIDTH / 2 + (x - this.cam.x) * S;
    const sy = (y: number) => 380 - (y - this.cam.y) * S;
    const wx = (px: number) => this.cam.x + (px - GAME_WIDTH / 2) / S;

    const g = this.world.clear();
    drawMountains(g, this.cam.x * 12, 420 + this.cam.y * 1.2);
    g.fillStyle(0xdce7f2, 1).fillRect(0, 470 + this.cam.y * 1.5, GAME_WIDTH, GAME_HEIGHT);

    const behind = (x: number) => (x < 0 ? -3 - x * 0.45 : groundAt(x));
    g.fillStyle(0xe9f0f7, 1).beginPath().moveTo(-10, GAME_HEIGHT + 10);
    for (let px = -10; px <= GAME_WIDTH + 20; px += 10) g.lineTo(px, sy(behind(wx(px)) - 1.5));
    g.lineTo(GAME_WIDTH + 20, GAME_HEIGHT + 10).closePath().fillPath();
    for (let i = Math.floor(wx(-80) / 9); i <= Math.ceil(wx(GAME_WIDTH + 80) / 9); i++) {
      const r = hash(i * 1.7);
      if (r < 0.35) continue;
      const x = i * 9 + r * 4;
      drawTree(g, sx(x), sy(behind(x) - 1.5), (5 + r * 5) * S, 0x2c5a45, 0.9);
    }
    g.fillStyle(0xf8fbfe, 1).beginPath().moveTo(-10, GAME_HEIGHT + 10);
    for (let px = -10; px <= GAME_WIDTH + 20; px += 8) g.lineTo(px, sy(behind(wx(px))));
    g.lineTo(GAME_WIDTH + 20, GAME_HEIGHT + 10).closePath().fillPath();

    for (let s = 0; s <= GATE_LENGTH; s += 8) {
      const p = inrunAt(s);
      g.lineStyle(Math.max(1, 0.4 * S), 0x6b7785, 1).lineBetween(sx(p.x), sy(p.y - 0.8), sx(p.x), sy(behind(p.x)));
    }
    g.lineStyle(Math.max(3, 1.4 * S), 0x7b8794, 1).beginPath();
    for (let s = 0; s <= GATE_LENGTH; s += 2) {
      const p = inrunAt(s);
      if (s === 0) g.moveTo(sx(p.x), sy(p.y - 0.7));
      else g.lineTo(sx(p.x), sy(p.y - 0.7));
    }
    g.strokePath();
    g.lineStyle(Math.max(2, 0.6 * S), 0xffffff, 1).beginPath();
    for (let s = 0; s <= GATE_LENGTH; s += 2) {
      const p = inrunAt(s);
      if (s === 0) g.moveTo(sx(p.x), sy(p.y));
      else g.lineTo(sx(p.x), sy(p.y));
    }
    g.strokePath();
    const gate = inrunAt(0);
    g.fillStyle(0x0b2545, 1).fillRect(sx(gate.x) - 3 * S, sy(gate.y + 5), 4 * S, 4 * S);
    drawFlag(g, 'SWE', sx(gate.x) - 2.4 * S, sy(gate.y + 8.5), 2.4 * S, 1.5 * S);
    g.lineStyle(2, 0x444444, 1).lineBetween(sx(gate.x) - 2.4 * S, sy(gate.y + 8.5), sx(gate.x) - 2.4 * S, sy(gate.y + 5));

    const mark = (d: number, color: number, width: number) => {
      const x = xAtDistance(d);
      const a = groundSlope(x);
      const y = groundAt(x);
      const nx = Math.sin(a) * 1.8;
      const ny = Math.cos(a) * 1.8;
      g.lineStyle(width, color, 1).lineBetween(sx(x - nx), sy(y - ny), sx(x + nx), sy(y + ny));
      return { x: sx(x + nx * 1.6), y: sy(y + ny * 1.6) };
    };
    let li = 0;
    for (let d = 60; d <= 110; d += 10) {
      const at = mark(d, 0x5d7a9c, 2);
      this.labels[li++].setPosition(at.x, at.y - 8).setVisible(true);
    }
    const kAt = mark(K_POINT, 0xc92a2a, 4);
    this.labels[li++].setPosition(kAt.x, kAt.y - 22).setVisible(true);
    const hsAt = mark(HILL_SIZE, 0xc92a2a, 4);
    this.labels[li++].setPosition(hsAt.x, hsAt.y - 22).setVisible(true);
    const beat = this.toBeat;
    const showBeat = beat > 0 && beat < 125;
    if (showBeat) {
      const at = mark(beat, 0x2b8a3e, 4);
      this.labels[li].setText(`${beat.toFixed(1)} m to lead`).setPosition(at.x + 30, at.y + 14).setVisible(this.phase !== 'scored');
    } else this.labels[li].setVisible(false);

    const crowdStart = 140;
    for (let i = 0; i < 70; i++) {
      const x = crowdStart + i * 1.1;
      const r = hash(i * 3.3);
      const colors = [0x1d5fb4, 0xfecc02, 0xc8102e, 0xffffff, 0x00205b, 0x2b2b2b];
      const bob = Math.sin(this.elapsed * 7 + i) * (this.phase === 'outrun' ? 0.25 : 0.05);
      g.fillStyle(colors[Math.floor(r * colors.length)], 1).fillCircle(sx(x), sy(groundAt(x) + 2.4 + (i % 3) * 0.8 + bob), 0.45 * S);
    }
    for (let i = 0; i < 4; i++) drawFlag(g, i % 2 ? 'NOR' : 'SWE', sx(crowdStart + 8 + i * 18), sy(groundAt(crowdStart) + 7), 2.2 * S, 1.4 * S);

    drawJumper(g, sx(jp.x), sy(jp.y), jp.angle, jp.rel, jp.pose, NATIONS.SWE, S / 11);
    this.drawHud();
  }

  private drawHud(): void {
    const g = this.hud.clear();
    this.panel(g, 20, 18, 300, 74);
    const previous = this.state.player[0];
    this.infoText.setText(
      `${this.round === 1 ? 'ROUND 1 / 2' : 'FINAL ROUND'} · K 98 · HS 109\n${previous && this.round === 2 ? `Round 1: ${previous.distance.toFixed(1)} m, ${previous.points.toFixed(1)} pts` : this.session.name}`,
    );
    this.panel(g, GAME_WIDTH - 300, 18, 280, 66);
    this.windText.setText(`Wind ${this.windLabel()}`).setColor(this.wind >= 0 ? '#8ce99a' : '#ffa8a8');
    const v = this.phase === 'flight' && this.flight ? Math.hypot(this.flight.vx, this.flight.vy) : this.phase === 'outrun' ? this.outrunV : this.inrun.v;
    this.speedText.setText(`${(v * 3.6).toFixed(1)} km/h`);
    const arrowX = GAME_WIDTH - 268;
    const dir = this.wind >= 0 ? -1 : 1;
    g.lineStyle(3, this.wind >= 0 ? 0x8ce99a : 0xffa8a8, 1).lineBetween(arrowX - 14, 64, arrowX + 14, 64);
    g.fillStyle(this.wind >= 0 ? 0x8ce99a : 0xffa8a8, 1).fillTriangle(arrowX + dir * 18, 64, arrowX + dir * 8, 58, arrowX + dir * 8, 70);

    this.gaugeText.setVisible(false);
    const barX = GAME_WIDTH / 2 - 220;
    const barW = 440;
    if (this.phase === 'inrun' && GATE_LENGTH - this.inrun.s < SLOWMO_ZONE + 4) {
      const toEdge = Math.max(0, GATE_LENGTH - this.inrun.s);
      const y = 660;
      this.panel(g, barX - 20, y - 34, barW + 40, 62);
      g.fillStyle(0x23466e, 1).fillRoundedRect(barX, y, barW, 14, 7);
      const px = (d: number) => barX + barW * (1 - d / SLOWMO_ZONE);
      g.fillStyle(0x8a6d1a, 1).fillRect(px(3.0), y, px(0) - px(3.0), 14);
      g.fillStyle(0x7cfc9a, 1).fillRect(px(1.2), y, px(0) - px(1.2), 14);
      g.fillStyle(0xffffff, 1).fillCircle(px(Math.min(SLOWMO_ZONE, toEdge)), y + 7, 10);
      g.lineStyle(3, 0x0b2545, 1).strokeCircle(px(Math.min(SLOWMO_ZONE, toEdge)), y + 7, 10);
      this.gaugeText.setText(say('TAKE-OFF: press SPACE in the green, at the edge', 'TAKE-OFF: JUMP in the green, at the edge')).setPosition(GAME_WIDTH / 2, y - 18).setColor('#ffffff').setVisible(true);
    }
    if (this.phase === 'flight' && this.flight) {
      const f = this.flight;
      const gx = GAME_WIDTH - 70;
      const top = 150;
      const h = 300;
      this.panel(g, gx - 34, top - 40, 68, h + 80);
      const py = (th: number) => top + h / 2 + (clamp(th, -40, 40) / 40) * (h / 2);
      g.fillStyle(0x8a3a3a, 1).fillRect(gx - 10, top, 20, h);
      g.fillStyle(0x8a6d1a, 1).fillRect(gx - 10, py(-18), 20, py(18) - py(-18));
      g.fillStyle(0x2b8a3e, 1).fillRect(gx - 10, py(-8), 20, py(8) - py(-8));
      g.fillStyle(0xffffff, 1).fillTriangle(gx - 22, py(f.theta) - 8, gx - 22, py(f.theta) + 8, gx - 10, py(f.theta));
      g.fillStyle(0xffffff, 1).fillTriangle(gx + 22, py(f.theta) - 8, gx + 22, py(f.theta) + 8, gx + 10, py(f.theta));
      const p = posture(f.theta);
      g.fillStyle(p > 0.9 ? 0x7cfc9a : p > 0.6 ? 0xffe066 : 0xff6b6b, 1).fillCircle(gx, top - 20, 8);
      const hag = heightAboveGround(f);
      if (hag < 9 && !f.landingReady && this.landingArmed()) {
        const y = 660;
        this.panel(g, barX - 20, y - 34, barW + 40, 62);
        g.fillStyle(0x23466e, 1).fillRoundedRect(barX, y, barW, 14, 7);
        const px = (hh: number) => barX + barW * (1 - clamp(hh, 0, 9) / 9);
        g.fillStyle(0x7cfc9a, 1).fillRect(px(2.6), y, px(0.2) - px(2.6), 14);
        g.fillStyle(0xffffff, 1).fillCircle(px(hag), y + 7, 10);
        g.lineStyle(3, 0x0b2545, 1).strokeCircle(px(hag), y + 7, 10);
        this.gaugeText.setText(say('LANDING: press SPACE in the green for a telemark', 'LANDING: LAND in the green for a telemark')).setPosition(GAME_WIDTH / 2, y - 18).setColor('#ffffff').setVisible(true);
      } else if (!f.landingReady) {
        this.gaugeText.setText('↑ / ↓ keep the body angle in the green').setPosition(GAME_WIDTH / 2, 670).setColor('#0b2545').setVisible(true);
      }
    }
  }
}
