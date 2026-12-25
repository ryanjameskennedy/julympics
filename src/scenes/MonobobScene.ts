import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { NATIONS } from '../data/nations';
import { entrants, form, type Entrant } from '../events/field';
import {
  LOAD_LINE,
  START_MARK,
  buildTrack,
  cpuRunTime,
  cpuStartTime,
  curveAt,
  idealLine,
  newSled,
  pushStroke,
  sampleAt,
  simulateRun,
  stepSled,
  type RunResult,
  type Sled,
  type Track,
} from '../events/monobob';
import { hundredthsGap, rankScored, type ResultSheet } from '../events/sheet';
import { DIFFICULTIES } from '../race/race';
import { drawSledBack } from '../ui/athletes';
import { hash } from '../ui/scenery';
import { shade } from '../ui/skier';
import { say, TOUCH, type Pad } from '../ui/touch';
import { text } from '../ui/widgets';
import { ordinal, shortTime } from '../util/format';
import { clamp } from '../util/random';
import { EventScene } from './EventScene';

type Phase = 'ready' | 'push' | 'ride' | 'finished';

interface BobState {
  seed: number;
  cpu: Record<string, number[]>;
  player: number[];
  starts: number[];
  tops: number[];
}

interface BobData {
  run?: number;
  state?: BobState;
}

interface Camera {
  x: number;
  y: number;
  z: number;
  h: number;
  pitch: number;
  roll: number;
}

type Point = [number, number, number];

const F = 900;
const HORIZON = 250;
const CAM_BACK = 7;
const CAM_UP = 1.7;
const CS_R = 1.55;
const PHI_MAX = (85 * Math.PI) / 180;
const SLICES = 54;
const STRIPS = [-1.2, -1.07, -1, -0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8, 1, 1.07, 1.2];
const STEP = 1 / 120;

let cachedTrack: Track | null = null;
let cachedReference: RunResult | null = null;

function track(): Track {
  return (cachedTrack ??= buildTrack());
}

function reference(): RunResult {
  return (cachedReference ??= simulateRun(track(), 1));
}

function crossSection(u: number): [number, number] {
  const phi = Math.min(1, Math.abs(u)) * PHI_MAX;
  let x = CS_R * Math.sin(phi);
  let y = CS_R * (1 - Math.cos(phi));
  const lip = Math.abs(u) - 1;
  if (lip > 0) {
    x += lip * 0.6;
    y += lip * 3.2;
  }
  return [Math.sign(u) * x, y];
}

function centerAt(t: Track, s: number): { x: number; y: number; z: number; h: number } {
  if (s < 0) return { x: 0, y: -t.grade[0] * s, z: s, h: 0 };
  return { x: sampleAt(t.px, s), y: sampleAt(t.elevation, s), z: sampleAt(t.pz, s), h: sampleAt(t.heading, s) };
}

function mountain(a: number, layer: number): number {
  return layer === 0
    ? 70 + 34 * Math.sin(a * 3 + 1) + 22 * Math.sin(a * 7 + 2) + 10 * Math.sin(a * 13 + 0.5)
    : 30 + 14 * Math.sin(a * 5 + 3) + 9 * Math.sin(a * 11 + 1) + 5 * Math.sin(a * 23);
}

const PUSH_PADS: Pad[] = [
  { key: 'KeyA', label: 'L', at: 'left' },
  { key: 'KeyD', label: 'R', at: 'right' },
  { key: 'Space', label: 'JUMP IN', at: 'upper-right' },
];
const STEER_PADS: Pad[] = [
  { key: 'KeyA', label: '←', at: 'left' },
  { key: 'KeyD', label: '→', at: 'right' },
];

export class MonobobScene extends EventScene {
  private run = 1;
  private state!: BobState;
  private field!: Entrant[];
  private sled: Sled = newSled();
  private phase: Phase = 'ready';
  private raceTime = 0;
  private startTime: number | null = null;
  private lastPush = '';
  private pushPhase = 0;
  private splitIndex = 0;
  private offTimer = 0;
  private bestStart = 0;
  private bestRun = 0;
  private cam: Camera = { x: 0, y: 0, z: 0, h: 0, pitch: 0, roll: 0 };
  private world!: Phaser.GameObjects.Graphics;
  private hud!: Phaser.GameObjects.Graphics;
  private clockText!: Phaser.GameObjects.Text;
  private infoText!: Phaser.GameObjects.Text;
  private speedText!: Phaser.GameObjects.Text;
  private curveText!: Phaser.GameObjects.Text;
  private promptText!: Phaser.GameObjects.Text;
  private finishText!: Phaser.GameObjects.Text;
  private keys!: Record<'left' | 'right' | 'a' | 'd', Phaser.Input.Keyboard.Key>;

  constructor() {
    super('Monobob');
  }

  init(data: BobData): void {
    this.run = data?.run ?? 1;
    this.state = data?.state ?? { seed: Math.floor(Math.random() * 1000), cpu: {}, player: [], starts: [], tops: [] };
    this.sled = newSled();
    this.phase = 'ready';
    this.raceTime = 0;
    this.startTime = null;
    this.lastPush = '';
    this.pushPhase = 0;
    this.splitIndex = 0;
    this.offTimer = 0;
  }

  create(): void {
    this.setupEvent();
    this.field = entrants(this.session.name, this.session.category, 'monobob');
    const ref = reference();
    const runTarget = ref.time + 0.5;
    const starts: number[] = [];
    for (const e of this.field) {
      if (!e.profile) continue;
      const perf = form(e.profile, this.session.difficulty);
      (this.state.cpu[e.id] ??= [])[this.run - 1] = cpuRunTime(runTarget, perf);
      starts.push(cpuStartTime(ref.start + 0.05, perf));
    }
    this.bestStart = Math.min(...starts);
    this.bestRun = Math.min(...Object.values(this.state.cpu).map((r) => r[this.run - 1]));

    this.world = this.add.graphics();
    this.finishText = text(this, 0, 0, 'FINISH', 30, '#ffffff').setOrigin(0.5).setVisible(false);
    this.hud = this.add.graphics().setDepth(20);
    this.clockText = text(this, 36, 24, '', 40, '#ffffff').setDepth(21);
    this.infoText = text(this, 36, 74, '', 15, '#c9d9ea', { lineSpacing: 3 }).setDepth(21);
    this.speedText = text(this, GAME_WIDTH - 36, 30, '', 22, '#ffffff').setOrigin(1, 0).setDepth(21);
    this.curveText = text(this, GAME_WIDTH / 2, 34, '', 22, '#ffffff', { backgroundColor: 'rgba(11,37,69,0.85)', padding: { x: 14, y: 6 } })
      .setOrigin(0.5, 0)
      .setDepth(21)
      .setVisible(false);
    this.promptText = text(this, GAME_WIDTH / 2, 600, '', 20, '#ffffff', { align: 'center', stroke: '#0b2545', strokeThickness: 5 })
      .setOrigin(0.5)
      .setDepth(21);

    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = { left: kb.addKey(K.LEFT), right: kb.addKey(K.RIGHT), a: kb.addKey(K.A), d: kb.addKey(K.D) };
    kb.on('keydown', (ev: KeyboardEvent) => this.onKey(ev));

    const note =
      this.run === 1
        ? 'Run 1 of 2 · push hard, jump in before the red line, then ride the glowing line'
        : `Run 2 of 2 · run 1: ${shortTime(this.state.player[0])}`;
    const pushTip = say('Alternate A and D to push off!', 'Alternate L and R to push off!');
    if (this.run === 1) this.showIntro('monobob', note, () => this.showTip(pushTip, 3, 640));
    else this.showTip(pushTip, 3, 640);
    this.draw();
  }

  private onKey(ev: KeyboardEvent): void {
    if (ev.repeat || this.busy) return;
    const side = ev.code === 'KeyA' ? 'A' : ev.code === 'KeyD' ? 'D' : '';
    if (side && (this.phase === 'ready' || this.phase === 'push')) {
      if (this.phase === 'ready') this.phase = 'push';
      if (side === this.lastPush) {
        this.sled.v *= 0.94;
        sfx.stumble();
        this.showTip(say('Stumble! Alternate A and D', 'Stumble! Alternate L and R'), 1, 640);
      } else {
        pushStroke(this.sled);
        sfx.push(0.6);
        this.pushPhase++;
      }
      this.lastPush = side;
    } else if (ev.code === 'Space' && this.phase === 'push') {
      this.jumpIn(false);
    }
  }

  private jumpIn(late: boolean): void {
    this.sled.loaded = true;
    this.phase = 'ride';
    if (late) {
      this.sled.v *= 0.9;
      sfx.stumble();
      this.showToast('Late jump in! You lost speed at the line', 2.5);
    } else {
      this.sled.v *= 0.99;
      sfx.click();
      this.showTip(this.sled.s < LOAD_LINE - 15 ? 'In early: you gave away push speed' : 'In! Now steer with ← and →', 2, 640);
    }
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    this.elapsed += dt;
    this.pads(this.phase === 'finished' ? [] : this.phase === 'ride' ? STEER_PADS : PUSH_PADS);
    if (!this.busy || this.phase === 'finished') this.tick(dt);
    this.draw();
  }

  private tick(dt: number): void {
    const t = track();
    if (this.phase === 'ready') return;
    if (this.phase === 'finished') {
      for (let n = Math.round(dt / STEP); n > 0; n--) {
        stepSled(t, this.sled, 0, this.state.seed + this.run, STEP);
        this.sled.v = Math.max(0, this.sled.v - 7 * STEP);
      }
      return;
    }
    const steer = (this.keys.right.isDown || this.keys.d.isDown ? 1 : 0) - (this.keys.left.isDown || this.keys.a.isDown ? 1 : 0);
    let wall = 0;
    for (let n = Math.round(dt / STEP); n > 0; n--) {
      wall = Math.max(wall, stepSled(t, this.sled, this.phase === 'ride' ? steer : 0, this.state.seed + this.run, STEP));
      this.raceTime += STEP;
      if (this.startTime === null && this.sled.s >= START_MARK) this.onStartMark();
      if (this.sled.s >= t.length) {
        this.finishRun();
        return;
      }
    }
    if (this.phase === 'push' && this.sled.s >= LOAD_LINE) this.jumpIn(true);
    if (wall > 0) {
      sfx.stumble();
      this.cameras.main.shake(140, 0.004 + Math.min(0.008, wall * 0.003));
      this.showTip('Wall! Steer down off the wall earlier', 1.4, 640);
    }
    if (this.phase === 'ride') {
      const off = Math.abs(this.sled.u - idealLine(t, this.sled.s, this.sled.v));
      this.offTimer = off > 0.28 ? this.offTimer + dt : 0;
      if (this.offTimer > 0.6) this.showTip('Off the line: you are losing speed', 1.2, 640);
    }
    const splits = t.splits;
    while (this.splitIndex < splits.length && this.sled.s >= splits[this.splitIndex]) {
      if (this.splitIndex > 0) this.split(this.splitIndex);
      this.splitIndex++;
    }
  }

  private onStartMark(): void {
    this.startTime = this.raceTime;
    this.state.starts[this.run - 1] = this.raceTime;
    const diff = this.raceTime - this.bestStart;
    this.showToast(`Start ${shortTime(this.raceTime)} · ${diff <= 0 ? 'fastest start!' : `+${shortTime(diff)} on the best start`}`, 2.4);
  }

  private split(index: number): void {
    const ref = reference();
    const best = (this.bestRun * ref.splits[index]) / ref.time;
    const diff = this.raceTime - best;
    this.showToast(`Split ${index} ${shortTime(this.raceTime)} · ${diff <= 0 ? `${shortTime(-diff)} ahead of the best` : `+${shortTime(diff)} on the best`}`, 2.4);
  }

  private finishRun(): void {
    const t = track();
    this.phase = 'finished';
    const time = this.raceTime - (this.sled.s - t.length) / Math.max(1, this.sled.v);
    this.state.player[this.run - 1] = time;
    this.state.tops[this.run - 1] = this.sled.topSpeed;
    const rows = this.rows(this.run);
    const me = rows.find((r) => r.isPlayer)!;
    sfx.cheer();
    if (me.rank <= 3) sfx.fanfare();
    const mine = this.state.player.reduce((a, b) => a + b, 0);
    this.showBig(
      shortTime(time),
      `${this.run === 2 ? `Total ${shortTime(mine)} · ` : ''}${ordinal(me.rank)} place · top speed ${(this.sled.topSpeed * 3.6).toFixed(0)} km/h`,
      me.rank === 1 ? '#fecc02' : '#ffffff',
    );
    if (this.run === 1) {
      const state = this.state;
      this.toInterim(
        {
          title: 'Monobob · after run 1',
          subtitle: DIFFICULTIES[this.session.difficulty].name,
          mainLabel: 'Run 1',
          rows: rows.map((r) => ({ rank: r.rank, name: r.name, nation: r.nation, isPlayer: r.isPlayer, main: r.main, behind: r.behind })),
          message: me.rank === 1 ? 'Fastest after run 1!' : `${ordinal(me.rank)} after run 1, ${me.behind} behind`,
          button: 'Second run',
          next: (scenes) => scenes.start('Monobob', { run: 2, state } satisfies BobData),
        },
        3400,
      );
    } else this.finishEvent(this.sheet(), 3600);
  }

  private rows(run: number) {
    const mine = this.state.player.slice(0, run).reduce((a, b) => a + b, 0);
    return rankScored(
      this.field.map((e) => {
        const runs = e.isPlayer ? this.state.player : this.state.cpu[e.id];
        const used = runs.slice(0, run);
        return { entrant: e, score: e.isPlayer ? mine : used.reduce((a, b) => a + b, 0), extra: used.map((x) => shortTime(x)) };
      }),
      'monobob',
      shortTime,
      hundredthsGap,
    );
  }

  private sheet(): ResultSheet {
    const [a, b] = this.state.player;
    const bestStart = Math.min(...this.state.starts.filter((x) => x !== undefined));
    const top = Math.max(...this.state.tops);
    return {
      event: 'monobob',
      variant: 'monobob',
      difficulty: this.session.difficulty,
      title: 'Monobob',
      subtitle: `Two runs · ${DIFFICULTIES[this.session.difficulty].name}`,
      mainLabel: 'Total',
      extraLabels: ['Run 1', 'Run 2'],
      rows: this.rows(2),
      summary: `Runs of ${shortTime(a)} and ${shortTime(b)} · best start ${shortTime(bestStart)} · top speed ${(top * 3.6).toFixed(0)} km/h`,
    };
  }

  private updateCamera(): void {
    const t = track();
    const sc = this.sled.s - CAM_BACK;
    const c = centerAt(t, sc);
    const [ux, uy] = crossSection(this.sled.u);
    this.cam = {
      x: c.x + Math.cos(c.h) * ux * 0.45,
      z: c.z - Math.sin(c.h) * ux * 0.45,
      y: c.y + CAM_UP + uy * 0.6,
      h: c.h,
      pitch: sampleAt(t.grade, Math.max(0, sc)),
      roll: 0.3 * clamp(this.sled.u, -1, 1) * PHI_MAX,
    };
  }

  private screen(px: number, py: number): [number, number] {
    const cr = Math.cos(this.cam.roll);
    const sr = Math.sin(this.cam.roll);
    return [GAME_WIDTH / 2 + px * cr - py * sr, HORIZON + px * sr + py * cr];
  }

  private projectWorld(wx: number, wy: number, wz: number): Point | null {
    const cam = this.cam;
    const dx = wx - cam.x;
    const dz = wz - cam.z;
    const zc = dx * Math.sin(cam.h) + dz * Math.cos(cam.h);
    if (zc < 0.35) return null;
    const xc = dx * Math.cos(cam.h) - dz * Math.sin(cam.h);
    const [x, y] = this.screen((xc * F) / zc, -((wy - cam.y) / zc + cam.pitch) * F);
    return [x, y, zc];
  }

  private project(s: number, u: number, lift = 0, c = centerAt(track(), s)): Point | null {
    const [cx, cy] = crossSection(u);
    return this.projectWorld(c.x + Math.cos(c.h) * cx, c.y + cy + lift, c.z - Math.sin(c.h) * cx);
  }

  private draw(): void {
    const t = track();
    this.updateCamera();
    const g = this.world.clear();
    g.fillGradientStyle(0x5d97d1, 0x5d97d1, 0xd6e6f4, 0xd6e6f4, 1).fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    this.drawBackdrop(g);

    const base = this.sled.s - CAM_BACK + 1;
    const slices: { s: number; c: ReturnType<typeof centerAt>; pts: (Point | null)[] }[] = [];
    for (let i = 0; i <= SLICES; i++) {
      const s = base + 0.8 * i + 0.03 * i * i;
      if (s > t.total) break;
      const c = centerAt(t, s);
      slices.push({ s, c, pts: STRIPS.map((u) => this.project(s, u, 0, c)) });
    }
    this.drawTrees(g, base, slices.length ? slices[slices.length - 1].s : base);

    for (let i = slices.length - 2; i >= 0; i--) {
      const near = slices[i];
      const far = slices[i + 1];
      const band = Math.floor(near.s / 4) % 2 === 0 ? 1 : 0.965;
      for (let j = 0; j < STRIPS.length - 1; j++) {
        const a = near.pts[j];
        const b = near.pts[j + 1];
        const c = far.pts[j + 1];
        const d = far.pts[j];
        if (!a || !b || !c || !d) continue;
        const mid = Math.abs((STRIPS[j] + STRIPS[j + 1]) / 2);
        const side = (STRIPS[j] + STRIPS[j + 1]) / 2 > 0 ? 0.97 : 1;
        const color =
          mid > 1.07 ? 0x7f95ad : mid > 1 ? 0xf7fbff : shade(mid < 0.5 ? 0xeaf3fb : mid < 0.75 ? 0xd9e9f6 : 0xc6dcef, band * side);
        g.fillStyle(color, 1).beginPath().moveTo(a[0], a[1]).lineTo(b[0], b[1]).lineTo(c[0], c[1]).lineTo(d[0], d[1]).closePath().fillPath();
      }
    }

    this.drawMarks(g, t, slices.map((x) => x.s));
    if (this.phase === 'ride' || this.phase === 'push' || this.phase === 'ready') this.drawLine(g, t, slices);
    this.drawSled(g);
    this.drawHud();
  }

  private drawBackdrop(g: Phaser.GameObjects.Graphics): void {
    const horizon = -this.cam.pitch * F;
    const layers: [number, number, number][] = [
      [0, 0xb9cce0, 0.9],
      [1, 0x5f7f6a, 1],
    ];
    for (const [layer, color, alpha] of layers) {
      g.fillStyle(color, alpha).beginPath();
      const first = this.screen(-900, horizon + 40);
      g.moveTo(first[0], first[1]);
      for (let px = -900; px <= 900; px += 24) {
        const a = this.cam.h + px / F;
        const [x, y] = this.screen(px, horizon - mountain(a, layer));
        g.lineTo(x, y);
      }
      const last = this.screen(900, horizon + 40);
      g.lineTo(last[0], last[1]).closePath().fillPath();
    }
    const corners = [this.screen(-1200, horizon), this.screen(1200, horizon), this.screen(1200, horizon + 1400), this.screen(-1200, horizon + 1400)];
    g.fillStyle(0xf1f5f9, 1).beginPath().moveTo(corners[0][0], corners[0][1]);
    for (const [x, y] of corners.slice(1)) g.lineTo(x, y);
    g.closePath().fillPath();
  }

  private drawTrees(g: Phaser.GameObjects.Graphics, from: number, to: number): void {
    const t = track();
    const spacing = 7;
    for (let k = Math.floor(to / spacing); k >= Math.ceil(from / spacing); k--) {
      const s = k * spacing;
      for (const side of [-1, 1]) {
        const r = hash(k * 2 + (side > 0 ? 1 : 0));
        if (r < 0.25) continue;
        const c = centerAt(t, s);
        const lateral = side * (CS_R + 3 + r * 7);
        const height = 5 + r * 5;
        const baseY = c.y + 1.2;
        const bx = c.x + Math.cos(c.h) * lateral;
        const bz = c.z - Math.sin(c.h) * lateral;
        const foot = this.projectWorld(bx, baseY, bz);
        const top = this.projectWorld(bx, baseY + height, bz);
        if (!foot || !top) continue;
        const w = (height * 0.36 * F) / foot[2];
        g.fillStyle(0x1f4d3a, 1).fillTriangle(top[0], top[1], foot[0] - w, foot[1], foot[0] + w, foot[1]);
        const mx = (top[0] + foot[0]) / 2;
        const my = (top[1] + foot[1]) / 2;
        g.fillStyle(0xffffff, 0.85).fillTriangle(top[0], top[1], mx - w * 0.35, my - (my - top[1]) * 0.45, mx + w * 0.35, my - (my - top[1]) * 0.45);
      }
    }
  }

  private drawMarks(g: Phaser.GameObjects.Graphics, t: Track, visible: number[]): void {
    const lo = visible[0];
    const hi = visible[visible.length - 1];
    const across = (s: number, color: number, width: number) => {
      const pts = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((u) => this.project(s, u, 0.01));
      if (pts.some((p) => !p)) return;
      const z = pts[4]![2];
      g.lineStyle(Math.max(1.5, (width * F) / z), color, 1).beginPath().moveTo(pts[0]![0], pts[0]![1]);
      for (const p of pts.slice(1)) g.lineTo(p![0], p![1]);
      g.strokePath();
    };
    if (LOAD_LINE > lo && LOAD_LINE < hi) across(LOAD_LINE, 0xd9342b, 0.12);
    if (START_MARK > lo && START_MARK < hi) across(START_MARK, 0x1d5fb4, 0.08);
    for (const mark of t.splits.slice(1)) if (mark > lo && mark < hi) across(mark, 0x1d5fb4, 0.06);

    this.finishText.setVisible(false);
    if (t.length > lo && t.length < hi) {
      across(t.length, 0x111111, 0.25);
      const left = this.project(t.length, -1.2, 0);
      const right = this.project(t.length, 1.2, 0);
      const leftTop = this.project(t.length, -1.2, 2.6);
      const rightTop = this.project(t.length, 1.2, 2.6);
      if (left && right && leftTop && rightTop) {
        const w = Math.max(2, (0.12 * F) / left[2]);
        g.lineStyle(w, 0xd9342b, 1).lineBetween(left[0], left[1], leftTop[0], leftTop[1]).lineBetween(right[0], right[1], rightTop[0], rightTop[1]);
        const barH = (0.6 * F) / left[2];
        g.fillStyle(0xd9342b, 1)
          .beginPath()
          .moveTo(leftTop[0], leftTop[1])
          .lineTo(rightTop[0], rightTop[1])
          .lineTo(rightTop[0], rightTop[1] + barH)
          .lineTo(leftTop[0], leftTop[1] + barH)
          .closePath()
          .fillPath();
        this.finishText
          .setVisible(true)
          .setPosition((leftTop[0] + rightTop[0]) / 2, (leftTop[1] + rightTop[1]) / 2 + barH / 2)
          .setScale(clamp(barH / 40, 0.1, 2))
          .setRotation(this.cam.roll);
      }
    }
  }

  private drawLine(g: Phaser.GameObjects.Graphics, t: Track, slices: { s: number; c: ReturnType<typeof centerAt> }[]): void {
    const v = Math.max(this.sled.v, 20);
    let started = false;
    g.lineStyle(5, 0xfecc02, 0.75).beginPath();
    for (const sl of slices) {
      if (sl.s < this.sled.s + 1) continue;
      const p = this.project(sl.s, idealLine(t, sl.s, v), 0.02, sl.c);
      if (!p) continue;
      if (!started) g.moveTo(p[0], p[1]);
      else g.lineTo(p[0], p[1]);
      started = true;
    }
    if (started) g.strokePath();
  }

  private drawSled(g: Phaser.GameObjects.Graphics): void {
    const p = this.project(this.sled.s, this.sled.u, 0);
    if (!p) return;
    const phi = clamp(this.sled.u, -1, 1) * PHI_MAX;
    const scale = (0.85 * F) / p[2] / 92;
    const tilt = this.cam.roll - phi;
    const look = NATIONS.SWE;
    const pushing = !this.sled.loaded;
    drawSledBack(g, p[0], p[1], tilt, look, scale, !pushing);
    if (pushing) {
      const q = this.project(this.sled.s - 0.9, this.sled.u, 0);
      if (!q) return;
      const k = (F / q[2]) * 0.01;
      const stride = this.phase === 'push' ? Math.sin(this.pushPhase * Math.PI * 0.5 + this.elapsed * 6) : 0;
      const hipY = q[1] - 80 * k;
      for (const side of [-1, 1]) {
        const lift = side * stride * 14 * k;
        g.lineStyle(13 * k, shade(look.suit, 0.8), 1).lineBetween(q[0] + side * 10 * k, hipY, q[0] + side * 12 * k, q[1] - Math.max(0, lift));
        g.fillStyle(0x222222, 1).fillEllipse(q[0] + side * 12 * k, q[1] - Math.max(0, lift), 14 * k, 8 * k);
      }
      g.fillStyle(look.suit, 1).fillRoundedRect(q[0] - 22 * k, hipY - 48 * k, 44 * k, 52 * k, 10 * k);
      g.fillStyle(look.accent, 1).fillRect(q[0] - 22 * k, hipY - 30 * k, 44 * k, 7 * k);
      g.lineStyle(9 * k, look.suit, 1)
        .lineBetween(q[0] - 18 * k, hipY - 42 * k, p[0] - 30 * scale, p[1] - 34 * scale)
        .lineBetween(q[0] + 18 * k, hipY - 42 * k, p[0] + 30 * scale, p[1] - 34 * scale);
      g.fillStyle(look.accent, 1).fillCircle(q[0], hipY - 58 * k, 13 * k);
      g.fillStyle(look.suit, 1).fillCircle(q[0], hipY - 60 * k, 9 * k);
    }
  }

  private drawHud(): void {
    const t = track();
    const g = this.hud.clear();
    const sled = this.sled;
    this.panel(g, 20, 16, 300, 104);
    const shown = this.phase === 'finished' ? this.state.player[this.run - 1] : this.raceTime;
    this.clockText.setText(shortTime(shown ?? 0));
    const start = this.startTime === null ? '' : ` · start ${shortTime(this.startTime)}`;
    this.infoText.setText(`RUN ${this.run} / 2${start}${this.run === 2 ? `\nrun 1 ${shortTime(this.state.player[0])}` : ''}`);
    this.panel(g, GAME_WIDTH - 230, 16, 210, 56);
    this.speedText.setText(`${(sled.v * 3.6).toFixed(0)} km/h`);

    const progress = clamp(sled.s / t.length, 0, 1);
    g.fillStyle(0x0b2545, 0.75).fillRoundedRect(GAME_WIDTH - 46, 100, 22, 420, 8);
    g.fillStyle(0x9fb8d6, 1).fillRoundedRect(GAME_WIDTH - 41, 105, 12, 410 * progress, 5);
    for (const c of t.curves) {
      const y0 = 105 + (410 * c.start) / t.length;
      const y1 = 105 + (410 * c.end) / t.length;
      g.fillStyle(c.dir > 0 ? 0xfecc02 : 0xffa94d, 0.9).fillRect(GAME_WIDTH - 52, y0, 4, y1 - y0);
    }

    const curve = this.phase === 'ride' ? curveAt(t, sled.s + 25) : null;
    this.curveText.setVisible(!!curve);
    if (curve) this.curveText.setText(`${curve.dir > 0 ? '↱' : '↰'}  ${curve.name}`);

    if (this.phase === 'ready' || this.phase === 'push') {
      const toLine = LOAD_LINE - sled.s;
      const [left, right] = TOUCH ? ['L', 'R'] : ['A', 'D'];
      const next = this.lastPush === 'A' ? right : this.lastPush === 'D' ? left : `${left} / ${right}`;
      const jump = say('SPACE to jump in', 'JUMP IN');
      const urgent = this.phase === 'push' && toLine < 12;
      this.promptText
        .setText(urgent ? `${jump}!  ${toLine.toFixed(0)} m` : `PUSH  ${next}   ·   ${jump} before the red line: ${toLine.toFixed(0)} m`)
        .setColor(urgent ? '#fecc02' : '#ffffff')
        .setVisible(true);
      this.panel(g, GAME_WIDTH / 2 - 160, 640, 320, 40);
      g.fillStyle(0x23466e, 1).fillRoundedRect(GAME_WIDTH / 2 - 146, 652, 292, 16, 6);
      g.fillStyle(0x7cfc9a, 1).fillRoundedRect(GAME_WIDTH / 2 - 146, 652, Math.max(6, 292 * Math.min(1, sled.v / 11.5)), 16, 6);
    } else {
      this.promptText.setVisible(false);
      if (this.phase === 'ride') this.drawLineGauge(g, t);
    }
  }

  private drawLineGauge(g: Phaser.GameObjects.Graphics, t: Track): void {
    const cx = GAME_WIDTH / 2;
    const cy = 628;
    const k = 52;
    this.panel(g, cx - 120, cy - 20, 240, 104);
    g.lineStyle(4, 0xc6dcef, 1).beginPath();
    for (let u = -1.1; u <= 1.1001; u += 0.1) {
      const [x, y] = crossSection(u);
      const px = cx + x * k;
      const py = cy + 74 - y * k * 0.55;
      if (u === -1.1) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.strokePath();
    const dot = (u: number, color: number, r: number) => {
      const [x, y] = crossSection(clamp(u, -1, 1));
      g.fillStyle(color, 1).fillCircle(cx + x * k, cy + 74 - y * k * 0.55, r);
    };
    dot(idealLine(t, this.sled.s + this.sled.v * 0.3, this.sled.v), 0xfecc02, 8);
    dot(this.sled.u, 0x1d5fb4, 6);
  }
}
