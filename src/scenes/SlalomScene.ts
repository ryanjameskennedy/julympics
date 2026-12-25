import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { NATIONS } from '../data/nations';
import { entrants, form, type Entrant } from '../events/field';
import { hundredthsGap, rankScored, type ResultSheet } from '../events/sheet';
import {
  MISSED_GATE_SECONDS,
  PISTE_HALF,
  buildCourse,
  cpuRunTime,
  gateCrossed,
  insideGate,
  newSlalomSkier,
  simulateRun,
  stepSlalom,
  type SlalomCourse,
  type SlalomSkier,
} from '../events/slalom';
import { DIFFICULTIES } from '../race/race';
import { drawSkierTop } from '../ui/athletes';
import { drawFlag } from '../ui/flags';
import { hash } from '../ui/scenery';
import { type Pad } from '../ui/touch';
import { text } from '../ui/widgets';
import { ordinal, shortTime } from '../util/format';
import { EventScene } from './EventScene';

type Phase = 'countdown' | 'racing' | 'finished';

interface SlalomState {
  seed: number;
  cpu: Record<string, (number | null)[]>;
  player: number[];
}

interface SlalomData {
  run?: number;
  state?: SlalomState;
}

const PX = 11;
const SKIER_SCREEN_Y = 230;

interface Spray {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

const PADS: Pad[] = [
  { key: 'KeyA', label: '←', at: 'left' },
  { key: 'KeyD', label: '→', at: 'right' },
  { key: 'ArrowDown', label: 'TUCK', at: 'upper-right' },
];

export class SlalomScene extends EventScene {
  private run = 1;
  private state!: SlalomState;
  private course!: SlalomCourse;
  private field!: Entrant[];
  private skier: SlalomSkier = newSlalomSkier();
  private phase: Phase = 'countdown';
  private countdown = 0;
  private raceTime = 0;
  private penalties = 0;
  private nextGate = 0;
  private missed = 0;
  private trail: { x: number; y: number }[] = [];
  private spray: Spray[] = [];
  private camX = 0;
  private reference = 0;
  private world!: Phaser.GameObjects.Graphics;
  private hud!: Phaser.GameObjects.Graphics;
  private clockText!: Phaser.GameObjects.Text;
  private infoText!: Phaser.GameObjects.Text;
  private speedText!: Phaser.GameObjects.Text;
  private finishLabel!: Phaser.GameObjects.Text;
  private keys!: Record<'left' | 'right' | 'a' | 'd' | 'down' | 's', Phaser.Input.Keyboard.Key>;

  constructor() {
    super('Slalom');
  }

  init(data: SlalomData): void {
    this.run = data?.run ?? 1;
    this.state = data?.state ?? { seed: Math.floor(Math.random() * 1e6), cpu: {}, player: [] };
    this.skier = newSlalomSkier();
    this.phase = 'countdown';
    this.countdown = 3.2;
    this.raceTime = 0;
    this.penalties = 0;
    this.nextGate = 0;
    this.missed = 0;
    this.trail = [];
    this.spray = [];
    this.camX = 0;
  }

  create(): void {
    this.setupEvent();
    this.field = entrants(this.session.name, this.session.category, 'slalom');
    this.course = buildCourse(this.state.seed + this.run * 7919);
    this.reference = simulateRun(this.course, 1).time;
    for (const e of this.field) {
      if (!e.profile) continue;
      const runs = (this.state.cpu[e.id] ??= []);
      const previous = runs[this.run - 2];
      runs[this.run - 1] = this.run > 1 && previous === null ? null : cpuRunTime(this.reference, form(e.profile, this.session.difficulty));
    }

    this.world = this.add.graphics();
    this.finishLabel = text(this, 0, 0, 'FINISH · JULYMPICS', 22, '#ffffff').setOrigin(0.5).setVisible(false);
    this.hud = this.add.graphics().setDepth(20);
    this.clockText = text(this, 36, 24, '', 40, '#ffffff').setDepth(21);
    this.infoText = text(this, 36, 74, '', 15, '#c9d9ea', { lineSpacing: 3 }).setDepth(21);
    this.speedText = text(this, GAME_WIDTH - 36, 30, '', 22, '#ffffff').setOrigin(1, 0).setDepth(21);
    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = {
      left: kb.addKey(K.LEFT),
      right: kb.addKey(K.RIGHT),
      a: kb.addKey(K.A),
      d: kb.addKey(K.D),
      down: kb.addKey(K.DOWN),
      s: kb.addKey(K.S),
    };

    const note = this.run === 1 ? 'Run 1 of 2 · watch the gates below you and turn early' : `Run 2 of 2 · new course · run 1: ${shortTime(this.state.player[0])}`;
    if (this.run === 1) this.showIntro('slalom', note, () => this.showBig('3'));
    else this.showBig('3');
    this.draw(0);
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    this.elapsed += dt;
    this.pads(this.phase === 'finished' ? [] : PADS);
    if (!this.busy) {
      if (this.phase === 'countdown') this.tickCountdown(dt);
      else if (this.phase === 'racing') this.tickRace(dt);
    }
    if (this.phase === 'finished') {
      this.skier.v = Math.max(0, this.skier.v - 14 * dt);
      this.skier.y += this.skier.v * dt;
    }
    this.draw(dt);
  }

  private tickCountdown(dt: number): void {
    const before = Math.ceil(this.countdown - 0.2);
    this.countdown -= dt;
    const after = Math.ceil(this.countdown - 0.2);
    if (after !== before && after > 0) {
      sfx.beep();
      this.showBig(String(after));
    }
    if (this.countdown <= 0.2) {
      sfx.go();
      this.showBig('GO!', '', '#fecc02');
      this.hideBig(300);
      this.phase = 'racing';
    }
  }

  private tickRace(dt: number): void {
    const st = this.skier;
    const steer = (this.keys.left.isDown || this.keys.a.isDown ? -1 : 0) + (this.keys.right.isDown || this.keys.d.isDown ? 1 : 0);
    const tuck = this.keys.down.isDown || this.keys.s.isDown;
    const prevY = st.y;
    const sub = 4;
    let hitNet = false;
    for (let i = 0; i < sub; i++) hitNet = stepSlalom(st, this.course, steer, tuck, dt / sub) || hitNet;
    if (hitNet) {
      sfx.stumble();
      this.cameras.main.shake(200, 0.006);
      this.showTip('Into the safety net!', 1.4, 640);
    }
    this.raceTime += dt;
    const gate = this.course.gates[this.nextGate];
    if (gate && gateCrossed(prevY, st.y, gate)) {
      if (insideGate(st.x, gate)) {
        sfx.push(1);
      } else {
        this.missed++;
        this.penalties += MISSED_GATE_SECONDS;
        sfx.miss();
        this.showTip(`Missed gate ${this.nextGate + 1}: +${MISSED_GATE_SECONDS} s to climb back`, 1.8, 640);
      }
      this.nextGate++;
      if (this.nextGate === 9 || this.nextGate === 18) this.split();
    }
    if (this.trail.length === 0 || Math.hypot(st.x - this.trail[this.trail.length - 1].x, st.y - this.trail[this.trail.length - 1].y) > 0.6) {
      this.trail.push({ x: st.x, y: st.y });
      if (this.trail.length > 160) this.trail.shift();
    }
    if (st.skid > 0.05 || Math.abs(st.rate) > 0.9) {
      for (let i = 0; i < 2; i++) {
        const side = st.rate > 0 ? -1 : 1;
        this.spray.push({
          x: st.x,
          y: st.y,
          vx: Math.cos(st.heading) * side * (3 + Math.random() * 4),
          vy: st.v * 0.6 + Math.random() * 2,
          life: 0.5,
        });
      }
    }
    if (st.y >= this.course.length) this.finishRun();
  }

  private split(): void {
    const fraction = this.course.gates[this.nextGate - 1].y / this.course.length;
    const times = Object.values(this.state.cpu)
      .map((r) => r[this.run - 1])
      .filter((t): t is number => t !== null);
    const best = Math.min(...times) * fraction;
    const mine = this.raceTime + this.penalties;
    const diff = mine - best;
    this.showToast(`Split ${shortTime(mine)} · ${diff <= 0 ? `${shortTime(-diff)} ahead of the best` : `+${shortTime(diff)} on the best`}`, 2.2);
  }

  private finishRun(): void {
    this.phase = 'finished';
    const time = this.raceTime - (this.skier.y - this.course.length) / Math.max(1, this.skier.v) + this.penalties;
    this.state.player[this.run - 1] = time;
    const totals = this.totals(this.run);
    const mine = this.state.player.reduce((a, b) => a + b, 0);
    const rank = [...totals.values()].filter((t) => t !== null && t < mine).length + 1;
    sfx.cheer();
    if (rank <= 3) sfx.fanfare();
    this.showBig(
      shortTime(time),
      `${this.missed ? `${this.missed} missed gate${this.missed > 1 ? 's' : ''} · ` : 'Clean run · '}${this.run === 2 ? `total ${shortTime(mine)} · ` : ''}${ordinal(rank)} place`,
      rank === 1 ? '#fecc02' : '#ffffff',
    );
    if (this.run === 1) {
      const state = this.state;
      const rows = this.rows(1);
      const me = rows.find((r) => r.isPlayer)!;
      this.toInterim(
        {
          title: 'Giant Slalom · after run 1',
          subtitle: DIFFICULTIES[this.session.difficulty].name,
          mainLabel: 'Run 1',
          rows: rows.map((r) => ({ rank: r.rank, name: r.name, nation: r.nation, isPlayer: r.isPlayer, main: r.main, behind: r.behind })),
          message: me.rank === 1 ? 'Fastest after run 1!' : `${ordinal(me.rank)} after run 1, ${me.behind} behind`,
          button: 'Second run',
          next: (scenes) => scenes.start('Slalom', { run: 2, state } satisfies SlalomData),
        },
        3200,
      );
    } else {
      this.finishEvent(this.sheet(), 3400);
    }
  }

  private totals(run: number): Map<string, number | null> {
    const out = new Map<string, number | null>();
    for (const [id, runs] of Object.entries(this.state.cpu)) {
      const slice = runs.slice(0, run);
      out.set(id, slice.some((t) => t === null) ? null : (slice as number[]).reduce((a, b) => a + b, 0));
    }
    return out;
  }

  private rows(run: number) {
    const totals = this.totals(run);
    const mine = this.state.player.slice(0, run).reduce((a, b) => a + b, 0);
    return rankScored(
      this.field.map((e) => {
        if (e.isPlayer) return { entrant: e, score: mine, extra: this.state.player.map((t) => shortTime(t)) };
        const total = totals.get(e.id);
        const runs = this.state.cpu[e.id].slice(0, run).map((t) => (t === null ? 'DNF' : shortTime(t)));
        return total === null || total === undefined ? { entrant: e, score: 0, dnf: true, extra: runs } : { entrant: e, score: total, extra: runs };
      }),
      'slalom',
      shortTime,
      hundredthsGap,
    );
  }

  private sheet(): ResultSheet {
    const [a, b] = this.state.player;
    return {
      event: 'slalom',
      variant: 'slalom',
      difficulty: this.session.difficulty,
      title: 'Giant Slalom',
      subtitle: `Two runs · ${DIFFICULTIES[this.session.difficulty].name}`,
      mainLabel: 'Total',
      extraLabels: ['Run 1', 'Run 2'],
      rows: this.rows(2),
      summary: `Runs of ${shortTime(a)} and ${shortTime(b)} · total ${shortTime(a + b)}`,
    };
  }

  private draw(dt: number): void {
    const st = this.skier;
    this.camX += (st.x * 0.35 - this.camX) * Math.min(1, dt * 3 || 1);
    const sx = (x: number) => GAME_WIDTH / 2 + (x - this.camX) * PX;
    const sy = (y: number) => SKIER_SCREEN_Y + (y - st.y) * PX;
    const yTop = st.y - SKIER_SCREEN_Y / PX - 4;
    const yBottom = st.y + (GAME_HEIGHT - SKIER_SCREEN_Y) / PX + 4;
    const g = this.world.clear();
    g.fillStyle(0xf4f8fc, 1).fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    for (let k = Math.floor(yTop / 3); k < yBottom / 3; k++) {
      for (let j = 0; j < 6; j++) {
        const r = hash(k * 13.7 + j * 3.1);
        g.fillStyle(0xdde8f3, 0.9).fillCircle(sx((r - 0.5) * 60), sy(k * 3 + hash(k + j) * 3), 1.5 + r * 2);
      }
    }
    for (const side of [-1, 1]) {
      const edge = sx(side * PISTE_HALF);
      g.fillStyle(0xe3ecf5, 1).fillRect(side < 0 ? 0 : edge, 0, side < 0 ? edge : GAME_WIDTH - edge, GAME_HEIGHT);
      g.lineStyle(3, 0xff6b1a, 0.85).lineBetween(edge, 0, edge, GAME_HEIGHT);
      for (let k = Math.floor(yTop / 6); k < yBottom / 6; k++) {
        g.fillStyle(0x7a5a3a, 1).fillCircle(edge, sy(k * 6), 2.5);
        const r = hash(k * 5.1 + side * 3);
        if (r > 0.45) {
          const tx = sx(side * (PISTE_HALF + 4 + r * 12));
          const ty = sy(k * 6 + r * 3);
          const size = (1.6 + r * 1.4) * PX;
          g.fillStyle(0x1f4d3a, 1).fillCircle(tx, ty, size);
          g.fillStyle(0x2f6b50, 1).fillCircle(tx - size * 0.2, ty - size * 0.2, size * 0.6);
          g.fillStyle(0xffffff, 0.75).fillCircle(tx - size * 0.3, ty - size * 0.35, size * 0.22);
        }
      }
    }

    g.lineStyle(3, 0xb9cde2, 0.9);
    for (let i = 1; i < this.trail.length; i++) {
      const a = this.trail[i - 1];
      const b = this.trail[i];
      g.lineBetween(sx(a.x - 0.35), sy(a.y), sx(b.x - 0.35), sy(b.y));
      g.lineBetween(sx(a.x + 0.35), sy(a.y), sx(b.x + 0.35), sy(b.y));
    }

    this.course.gates.forEach((gate, i) => {
      if (gate.y < yTop - 3 || gate.y > yBottom + 3) return;
      const color = i % 2 ? 0x1d5fb4 : 0xd9342b;
      const y = sy(gate.y);
      const passed = i < this.nextGate;
      g.lineStyle(1, color, passed ? 0.15 : 0.35).lineBetween(sx(gate.x - gate.half), y, sx(gate.x + gate.half), y);
      for (const end of [-1, 1]) {
        const px = sx(gate.x + end * gate.half);
        const outer = sx(gate.x + end * (gate.half + 0.9));
        g.fillStyle(color, passed ? 0.5 : 1).fillRect(Math.min(px, outer), y - 4, Math.abs(outer - px), 8);
        g.fillStyle(0x333333, 1).fillCircle(px, y, 3).fillCircle(outer, y, 3);
      }
      if (i === this.nextGate && this.phase === 'racing') {
        g.lineStyle(2, 0xfecc02, 0.8).strokeCircle(sx(gate.x), y, gate.half * PX + 10);
      }
    });

    const fy = sy(this.course.length);
    if (fy > -60 && fy < GAME_HEIGHT + 60) {
      g.fillStyle(0xd9342b, 1).fillRect(sx(-PISTE_HALF), fy - 3, PISTE_HALF * 2 * PX, 6);
      g.fillStyle(0x0b2545, 1).fillRect(sx(-10), fy - 26, 20 * PX, 30);
      this.finishLabel.setPosition(sx(0), fy - 11).setVisible(true);
      const colors = [0x1d5fb4, 0xfecc02, 0xc8102e, 0xffffff, 0x00205b];
      for (let i = 0; i < 90; i++) {
        const r = hash(i * 2.3);
        const side = i % 2 ? 1 : -1;
        const bob = Math.sin(this.elapsed * 8 + i) * 2;
        g.fillStyle(colors[Math.floor(r * colors.length)], 1).fillCircle(sx(side * (PISTE_HALF + 2 + r * 8)), fy + 14 + (i % 9) * 9 + bob, 4);
      }
      drawFlag(g, 'SWE', sx(-PISTE_HALF - 9), fy - 40, 44, 28);
      drawFlag(g, 'NOR', sx(PISTE_HALF + 2), fy - 40, 44, 28);
    } else this.finishLabel.setVisible(false);
    if (st.y < 20) {
      g.fillStyle(0x0b2545, 1).fillRect(sx(-3), sy(-6), 6 * PX, 3 * PX);
    }

    for (const p of this.spray) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life > 0) g.fillStyle(0xffffff, Math.min(1, p.life * 2)).fillCircle(sx(p.x), sy(p.y), 2 + (0.5 - p.life) * 6);
    }
    this.spray = this.spray.filter((p) => p.life > 0);
    const tuck = this.keys.down.isDown || this.keys.s.isDown;
    drawSkierTop(g, sx(st.x), sy(st.y), st.heading, NATIONS.SWE, 1.05, tuck && this.phase === 'racing');

    this.drawHud();
  }

  private drawHud(): void {
    const g = this.hud.clear();
    const st = this.skier;
    this.panel(g, 20, 16, 290, 104);
    const shown = this.phase === 'finished' ? this.state.player[this.run - 1] : this.raceTime + this.penalties;
    this.clockText.setText(shortTime(shown ?? 0));
    this.infoText.setText(
      `RUN ${this.run} / 2 · gate ${Math.min(this.nextGate + 1, this.course.gates.length)} / ${this.course.gates.length}` +
        `\n${this.missed ? `${this.missed} missed (+${this.penalties} s)` : 'No missed gates'}${this.run === 2 ? ` · run 1 ${shortTime(this.state.player[0])}` : ''}`,
    );
    this.panel(g, GAME_WIDTH - 230, 16, 210, 56);
    this.speedText.setText(`${(st.v * 3.6).toFixed(0)} km/h`);
    const progress = Math.min(1, st.y / this.course.length);
    g.fillStyle(0x0b2545, 0.75).fillRoundedRect(GAME_WIDTH - 46, 100, 22, 420, 8);
    g.fillStyle(0x9fb8d6, 1).fillRoundedRect(GAME_WIDTH - 41, 105, 12, 410 * progress, 5);
    if (this.phase === 'racing' && st.skid > 0.25) this.showTip('Skidding! Turn earlier and smoother', 1, 640);
  }
}
