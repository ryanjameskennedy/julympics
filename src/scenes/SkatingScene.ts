import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { NATIONS } from '../data/nations';
import { entrants, form, type Entrant } from '../events/field';
import { hundredthsGap, rankScored, type ResultSheet } from '../events/sheet';
import {
  LAP_SEGMENTS,
  RACE_LENGTH,
  applyStroke,
  cpuSkatingTime,
  curveAhead,
  lapPosition,
  leanState,
  newSkater,
  requiredLean,
  segmentAt,
  stepSkater,
  strokeCycle,
  type SkaterState,
} from '../events/skating';
import { RHYTHM_WINDOWS, judgePush, type PushRating, type Side } from '../race/physics';
import { DIFFICULTIES } from '../race/race';
import { drawSkater } from '../ui/athletes';
import { drawFlag } from '../ui/flags';
import { hash } from '../ui/scenery';
import { say, type Pad } from '../ui/touch';
import { text } from '../ui/widgets';
import { ordinal, shortName, shortTime } from '../util/format';
import { clamp } from '../util/random';
import { EventScene } from './EventScene';

type Phase = 'waiting' | 'ready' | 'racing' | 'done';

const PX = 15;
const PLAYER_X = 470;
const NEAR_Y = 560;
const FAR_Y = 478;
const BAR_X = GAME_WIDTH / 2;
const BAR_Y = 672;
const BAR_HALF = 200;

const RATING: Record<PushRating, [string, string]> = {
  perfect: ['PERFECT', '#7CFC9A'],
  good: ['GOOD', '#d8f5a2'],
  ok: ['OK', '#ffe066'],
  offbeat: ['OFF BEAT', '#ffa94d'],
  wrong: ['OUT OF RHYTHM', '#ff6b6b'],
  double: ['STUMBLE', '#ff6b6b'],
};

const PADS: Pad[] = [
  { key: 'KeyA', label: 'L', at: 'left' },
  { key: 'KeyD', label: 'R', at: 'right' },
  { key: 'Space', label: 'LEAN', at: 'upper-right', toggle: true },
];

export class SkatingScene extends EventScene {
  private phase: Phase = 'waiting';
  private skater: SkaterState = newSkater();
  private raceTime = 0;
  private gunAt = 0;
  private readyTimer = 0;
  private falseStarts = 0;
  private beatPhase = 0;
  private lastBeat = -99;
  private reaction: number | null = null;
  private split100: number | null = null;
  private field!: Entrant[];
  private cpuTimes = new Map<string, number>();
  private opponent!: Entrant;
  private pace: number[] = [];
  private finishTime = 0;
  private dsq = false;
  private flash: { side: Side; color: number; until: number } | null = null;
  private world!: Phaser.GameObjects.Graphics;
  private hud!: Phaser.GameObjects.Graphics;
  private clockText!: Phaser.GameObjects.Text;
  private infoText!: Phaser.GameObjects.Text;
  private speedText!: Phaser.GameObjects.Text;
  private ratingText!: Phaser.GameObjects.Text;
  private leanText!: Phaser.GameObjects.Text;
  private modeText!: Phaser.GameObjects.Text;
  private oppTag!: Phaser.GameObjects.Text;
  private boardTexts: Phaser.GameObjects.Text[] = [];
  private keyLabels: Phaser.GameObjects.Text[] = [];
  private space!: Phaser.Input.Keyboard.Key;

  constructor() {
    super('Skating');
  }

  init(): void {
    this.phase = 'waiting';
    this.skater = newSkater();
    this.raceTime = 0;
    this.falseStarts = 0;
    this.lastBeat = -99;
    this.reaction = null;
    this.split100 = null;
    this.dsq = false;
    this.flash = null;
    this.boardTexts = [];
    this.keyLabels = [];
    this.cpuTimes = new Map();
  }

  create(): void {
    this.setupEvent();
    this.field = entrants(this.session.name, this.session.category, 'skating');
    for (const e of this.field) if (e.profile) this.cpuTimes.set(e.id, cpuSkatingTime(form(e.profile, this.session.difficulty)));
    const cpus = this.field.filter((e) => !e.isPlayer);
    this.opponent = cpus[Math.floor(Math.random() * cpus.length)];
    this.pace = this.buildPace();

    this.world = this.add.graphics();
    for (let i = 0; i < 6; i++) this.boardTexts.push(text(this, 0, 0, i % 2 ? 'GOD JUL' : 'JULYMPICS', 16, '#ffffff').setOrigin(0.5));
    this.oppTag = text(this, 0, 0, '', 13, '#0b2545', { backgroundColor: 'rgba(255,255,255,0.8)', padding: { x: 4, y: 1 } }).setOrigin(0.5, 1);
    this.hud = this.add.graphics().setDepth(20);
    this.clockText = text(this, 36, 24, '0.00', 40, '#ffffff').setDepth(21);
    this.infoText = text(this, 36, 74, '', 15, '#c9d9ea').setDepth(21);
    this.speedText = text(this, GAME_WIDTH - 36, 26, '', 24, '#ffffff').setOrigin(1, 0).setDepth(21);
    this.leanText = text(this, GAME_WIDTH - 160, 66, 'LEAN', 13, '#c9d9ea').setOrigin(0.5).setDepth(21);
    this.ratingText = text(this, BAR_X, BAR_Y - 42, '', 22, '#ffffff', { stroke: '#0b2545', strokeThickness: 5 }).setOrigin(0.5).setDepth(21);
    this.modeText = text(this, BAR_X, BAR_Y + 26, '', 14, '#ffffff').setOrigin(0.5).setDepth(21);
    this.keyLabels = [
      text(this, BAR_X - BAR_HALF - 38, BAR_Y, say('A ←', 'L'), 16, '#0b2545').setOrigin(0.5).setDepth(22),
      text(this, BAR_X + BAR_HALF + 38, BAR_Y, say('→ D', 'R'), 16, '#0b2545').setOrigin(0.5).setDepth(22),
    ];

    this.space = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.input.keyboard!.on('keydown', (ev: KeyboardEvent) => this.onKey(ev));
    this.showIntro('skating', `You skate in a pair with ${this.opponent.name} (${this.opponent.nation})`, () => this.toStart());
    this.draw(0);
  }

  private buildPace(): number[] {
    const st = newSkater();
    const dt = 1 / 120;
    let phase = -0.18 / strokeCycle(0);
    let t = 0;
    const out: number[] = [0];
    while (st.s < RACE_LENGTH + 30) {
      const before = phase;
      phase += dt / strokeCycle(st.v);
      if (phase >= 0 && Math.floor(before * 2) !== Math.floor(phase * 2)) applyStroke(st, 1);
      stepSkater(st, curveAhead(st.s) !== null, dt);
      t += dt;
      if (Math.floor(t / 0.05) >= out.length) out.push(st.s);
    }
    return out;
  }

  private paceAt(t: number, finish: number): number {
    const botFinish = this.pace.findIndex((s) => s >= RACE_LENGTH) * 0.05;
    const tt = (t * botFinish) / finish;
    const i = Math.min(this.pace.length - 2, Math.floor(tt / 0.05));
    const f = tt / 0.05 - i;
    return this.pace[i] + (this.pace[i + 1] - this.pace[i]) * f;
  }

  private toStart(): void {
    this.phase = 'ready';
    this.readyTimer = 0;
    this.gunAt = 2.4 + Math.random() * 0.9;
    this.showBig('', 'Go to the start…');
  }

  private onKey(ev: KeyboardEvent): void {
    if (ev.repeat || this.busy) return;
    const stroke = ev.code === 'KeyA' || ev.code === 'ArrowLeft' ? 'L' : ev.code === 'KeyD' || ev.code === 'ArrowRight' ? 'R' : null;
    const isSpace = ev.code === 'Space';
    if (this.phase === 'ready' && (stroke || isSpace)) {
      this.falseStart();
      return;
    }
    if (this.phase !== 'racing' || !stroke) return;
    if (this.reaction === null) {
      this.reaction = this.raceTime;
      this.beatPhase = stroke === 'L' ? 0 : 0.5;
      this.showTip(`Reaction ${this.reaction.toFixed(2)} s`, 1.6, 120);
    }
    const j = judgePush(this.beatPhase, stroke, this.lastBeat);
    this.lastBeat = j.beat;
    const [label, color] = RATING[j.rating];
    this.ratingText.setText(label).setColor(color).setAlpha(1).setScale(1.15);
    this.tweens.killTweensOf(this.ratingText);
    this.tweens.add({ targets: this.ratingText, scale: 1, alpha: 0, duration: 600 });
    this.flash = { side: stroke, color: Phaser.Display.Color.HexStringToColor(color).color, until: this.elapsed + 0.18 };
    if (j.rating === 'wrong' || j.rating === 'double') {
      this.skater.v *= 0.97;
      sfx.stumble();
      return;
    }
    applyStroke(this.skater, j.quality);
    sfx.push(j.quality);
  }

  private falseStart(): void {
    this.falseStarts++;
    sfx.stumble();
    if (this.falseStarts >= 2) {
      this.dsq = true;
      this.phase = 'done';
      this.showBig('DISQUALIFIED', 'Second false start');
      this.finishEvent(this.sheet(), 3200);
      return;
    }
    this.showBig('FALSE START', 'A warning. One more and you are out!');
    this.phase = 'waiting';
    this.time.delayedCall(2200, () => this.toStart());
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    this.elapsed += dt;
    const leaning = this.space.isDown;
    const shouldLean = curveAhead(this.skater.s) !== null;
    this.pads(this.phase === 'done' ? [] : PADS, this.phase === 'racing' && leaning !== shouldLean ? 'Space' : null);
    if (!this.busy) {
      if (this.phase === 'ready') {
        this.readyTimer += dt;
        if (this.readyTimer > 1.2 && this.readyTimer - dt <= 1.2) this.showBig('', 'Ready…');
        if (this.readyTimer >= this.gunAt) this.gun();
      } else if (this.phase === 'racing') {
        this.race(dt);
      }
    }
    this.draw(dt);
  }

  private gun(): void {
    this.phase = 'racing';
    this.raceTime = 0;
    this.beatPhase = 0;
    sfx.shot();
    this.showBig('GO!', '', '#fecc02');
    this.hideBig(350);
  }

  private race(dt: number): void {
    const st = this.skater;
    this.raceTime += dt;
    if (this.reaction !== null) this.beatPhase += dt / strokeCycle(st.v);
    stepSkater(st, this.space.isDown, dt);
    if (this.split100 === null && st.s >= 100) {
      this.split100 = this.raceTime;
      const ref = this.cpuTimes.get(this.opponent.id)!;
      this.showToast(`100 m: ${this.split100.toFixed(2)} · ${shortName(this.opponent.name)} ${(10 + (ref - 37) * 0.27).toFixed(2)}`, 2.5);
    }
    const lean = leanState(st);
    if (lean === 'wide') this.showTip(say('Drifting wide: hold SPACE through the curve', 'Drifting wide: tap LEAN'), 1.2);
    else if (lean === 'upright') this.showTip(say('Straight: let go of SPACE', 'Straight: tap LEAN to stand up'), 1.2);
    else if (segmentAt(st.s + 22).radius && !segmentAt(st.s).radius) this.showTip(say('Curve ahead: hold SPACE through it', 'Curve ahead: tap LEAN'), 1.2);
    if (st.s >= RACE_LENGTH) {
      const over = (st.s - RACE_LENGTH) / Math.max(1, st.v);
      this.finishTime = this.raceTime - over;
      this.phase = 'done';
      this.finished();
    }
  }

  private finished(): void {
    const times = [...this.cpuTimes.values()];
    const rank = times.filter((t) => t < this.finishTime).length + 1;
    const opp = this.cpuTimes.get(this.opponent.id)!;
    const beatPair = this.finishTime < opp;
    sfx.cheer();
    if (rank <= 3) sfx.fanfare();
    this.showBig(
      shortTime(this.finishTime),
      `${ordinal(rank)} place · ${beatPair ? 'you won your pair!' : `${shortName(this.opponent.name)} won the pair in ${shortTime(opp)}`}`,
      rank === 1 ? '#fecc02' : '#ffffff',
    );
    this.finishEvent(this.sheet(), 3400);
  }

  private sheet(): ResultSheet {
    const split = (t: number) => (10 + (t - 37) * 0.27).toFixed(2);
    const rows = rankScored(
      this.field.map((e) => {
        if (e.isPlayer) {
          return this.dsq
            ? { entrant: e, score: 0, dnf: true, dnfLabel: 'DSQ', extra: ['–'] }
            : { entrant: e, score: this.finishTime, extra: [this.split100 ? this.split100.toFixed(2) : '–'] };
        }
        const t = this.cpuTimes.get(e.id)!;
        return { entrant: e, score: t, extra: [split(t)] };
      }),
      'skating',
      shortTime,
      hundredthsGap,
    );
    return {
      event: 'skating',
      variant: 'skating',
      difficulty: this.session.difficulty,
      title: 'Speed Skating 500 m',
      subtitle: `Women · ${DIFFICULTIES[this.session.difficulty].name}`,
      mainLabel: 'Time',
      extraLabels: ['100 m'],
      rows,
      summary: this.dsq
        ? 'Disqualified for two false starts'
        : `${shortTime(this.finishTime)} · opening 100 m ${this.split100?.toFixed(2) ?? '–'} · reaction ${this.reaction?.toFixed(2) ?? '–'} s`,
    };
  }

  private draw(dt: number): void {
    const st = this.skater;
    const scroll = st.s * PX;
    const sToX = (s: number) => PLAYER_X + (s - st.s) * PX;
    const g = this.world.clear();
    g.fillStyle(0x1b2a44, 1).fillRect(0, 0, GAME_WIDTH, 300);
    for (let i = 0; i < 9; i++) {
      const x = ((i * 170 - scroll * 0.15) % (GAME_WIDTH + 170) + GAME_WIDTH + 170) % (GAME_WIDTH + 170) - 85;
      g.fillStyle(0xfff6d5, 0.9).fillRect(x - 40, 22, 80, 8);
      g.fillStyle(0xfff6d5, 0.08).fillTriangle(x - 40, 30, x + 40, 30, x, 260);
    }
    for (let row = 0; row < 6; row++) {
      const y = 120 + row * 34;
      g.fillStyle(row % 2 ? 0x2c3e5c : 0x34496b, 1).fillRect(0, y, GAME_WIDTH, 34);
      const offset = scroll * (0.25 + row * 0.04);
      const colors = [0x1d5fb4, 0xfecc02, 0xc8102e, 0xffffff, 0xf1c7a5, 0xff8c00, 0x2b2b2b];
      for (let k = Math.floor(offset / 11) - 1; k < Math.floor(offset / 11) + GAME_WIDTH / 11 + 2; k++) {
        const r = hash(k * 1.31 + row * 17);
        const x = k * 11 - offset;
        const cheer = this.phase === 'racing' && r > 0.6 ? Math.sin(this.elapsed * 9 + k) * 2.5 : 0;
        g.fillStyle(colors[Math.floor(r * colors.length)], 1).fillCircle(x, y + 16 + cheer, 4);
      }
    }
    for (let i = 0; i < 5; i++) {
      const x = ((i * 300 - scroll * 0.3 + 150) % 1500 + 1500) % 1500 - 100;
      drawFlag(g, i % 2 ? 'NOR' : 'SWE', x, 92, 46, 29);
    }
    g.fillStyle(0x0b2545, 1).fillRect(0, 324, GAME_WIDTH, 58);
    this.boardTexts.forEach((t, i) => {
      const x = (((i * 260 - scroll * 0.9) % 1560) + 1560) % 1560 - 130;
      g.fillStyle(i % 2 ? 0xc8102e : 0x1d5fb4, 1).fillRect(x - 110, 330, 220, 46);
      t.setPosition(x, 353);
    });
    g.fillStyle(0xe3eef8, 1).fillRect(0, 382, GAME_WIDTH, GAME_HEIGHT - 382);
    g.fillStyle(0xd3e3f2, 1).fillRect(0, 382, GAME_WIDTH, 40);
    g.lineStyle(2, 0xc92a2a, 0.7).lineBetween(0, 432, GAME_WIDTH, 432);
    g.lineStyle(2, 0x9fb8d6, 0.8).lineBetween(0, 512, GAME_WIDTH, 512);
    g.lineStyle(2, 0xc92a2a, 0.7).lineBetween(0, 600, GAME_WIDTH, 600);
    for (let k = Math.floor((st.s - 40) / 5); k < Math.floor((st.s + 70) / 5); k++) {
      const s = k * 5;
      const x = sToX(s);
      const curve = segmentAt(Math.max(0, s)).radius > 0;
      g.fillStyle(curve ? 0x1d5fb4 : 0xc92a2a, 1).fillRect(x - 3, 506, 6, 12);
      if (k % 2 === 0) g.fillStyle(0xffffff, 0.35).fillRect(x - 12 + hash(k) * 30, 440 + hash(k * 2) * 140, 18, 2);
    }
    for (const line of [0, 100, 200, 300, 400, RACE_LENGTH]) {
      const x = sToX(line);
      if (x < -40 || x > GAME_WIDTH + 40) continue;
      const finish = line === RACE_LENGTH;
      g.lineStyle(finish ? 6 : 3, finish ? 0xc92a2a : 0x5d7a9c, 1).lineBetween(x - 20, 432, x + 20, 600);
    }

    const opp = this.cpuTimes.get(this.opponent.id)!;
    const oppS = this.phase === 'racing' || this.phase === 'done' ? Math.min(RACE_LENGTH + 25, this.paceAt(this.raceTime, opp)) : 0;
    const ox = sToX(oppS);
    const racing = this.phase === 'racing' || this.phase === 'done';
    const oppPhase = (this.raceTime / 1.15 + 0.3) % 1;
    if (ox > -60 && ox < GAME_WIDTH + 60) {
      drawSkater(g, ox, FAR_Y, oppPhase, racing ? (segmentAt(oppS).radius ? 'curve' : 'skate') : 'ready', NATIONS[this.opponent.nation], 0.85, 0.95);
      this.oppTag.setText(shortName(this.opponent.name)).setPosition(ox + 18, FAR_Y - 46).setVisible(true);
    } else this.oppTag.setVisible(false);
    const myPhase = this.beatPhase;
    const pose = this.phase === 'done' && st.v < 4 ? 'upright' : racing && this.reaction !== null ? (segmentAt(st.s).radius ? 'curve' : 'skate') : 'ready';
    drawSkater(g, PLAYER_X, NEAR_Y, myPhase, pose, NATIONS.SWE, 1.05);
    g.fillStyle(0xfecc02, 1).fillTriangle(PLAYER_X + 16, NEAR_Y - 70, PLAYER_X + 32, NEAR_Y - 70, PLAYER_X + 24, NEAR_Y - 60);
    if (this.phase === 'done') st.v = Math.max(0, st.v - 6 * dt);

    this.drawHud(oppS);
  }

  private drawHud(oppS: number): void {
    const g = this.hud.clear();
    const st = this.skater;
    this.panel(g, 20, 16, 250, 86);
    this.clockText.setText(this.phase === 'done' && !this.dsq ? shortTime(this.finishTime) : shortTime(this.raceTime));
    const gap = this.phase === 'racing' ? st.s - oppS : 0;
    this.infoText.setText(
      `${Math.min(RACE_LENGTH, Math.round(st.s))} / 500 m${this.split100 ? ` · 100 m ${this.split100.toFixed(2)}` : ''}${gap ? `\n${gap >= 0 ? 'ahead' : 'behind'} by ${Math.abs(gap).toFixed(1)} m` : ''}`,
    );

    const mx = 470;
    const my = 22;
    const mw = 340;
    const mh = 80;
    this.panel(g, mx - 12, my - 6, mw + 24, mh + 12, 0.75);
    const r = 34;
    const cx = mx + mw / 2;
    const cy = my + mh / 2;
    const half = mw / 2 - 4 - r;
    const bend = (right: boolean) => {
      g.beginPath();
      if (right) g.arc(cx + half, cy, r, -Math.PI / 2, Math.PI / 2);
      else g.arc(cx - half, cy, r, Math.PI / 2, Math.PI * 1.5);
      g.strokePath();
    };
    g.lineStyle(10, 0x9fb8d6, 0.6);
    g.lineBetween(cx - half, cy - r, cx + half, cy - r).lineBetween(cx - half, cy + r, cx + half, cy + r);
    bend(true);
    bend(false);
    const curve = curveAhead(st.s);
    if (curve && this.phase === 'racing') {
      g.lineStyle(10, 0xfecc02, 0.85);
      bend(curve === LAP_SEGMENTS[0]);
    }
    const mapPoint = (s: number): [number, number] => {
      const { index, fraction: f } = lapPosition(s);
      if (index === 0) return [cx + half + r * Math.cos(Math.PI / 2 - f * Math.PI), cy + r * Math.sin(Math.PI / 2 - f * Math.PI)];
      if (index === 1) return [cx + half - f * 2 * half, cy - r];
      if (index === 2) return [cx - half + r * Math.cos(-Math.PI / 2 - f * Math.PI), cy + r * Math.sin(-Math.PI / 2 - f * Math.PI)];
      return [cx - half + f * 2 * half, cy + r];
    };
    const [px, py] = mapPoint(st.s);
    const [ox, oy] = mapPoint(oppS);
    g.fillStyle(NATIONS[this.opponent.nation].suit, 1).fillCircle(ox, oy, 6);
    g.lineStyle(1.5, 0xffffff, 1).strokeCircle(ox, oy, 6);
    g.fillStyle(0xfecc02, 1).fillCircle(px, py, 7);
    g.lineStyle(2, 0x0b2545, 1).strokeCircle(px, py, 7);

    this.panel(g, GAME_WIDTH - 300, 16, 280, 120);
    this.speedText.setText(`${(st.v * 3.6).toFixed(1)} km/h`);
    const seg = segmentAt(st.s);
    const need = requiredLean(st.v, seg.radius);
    const lx = GAME_WIDTH - 280;
    const lw = 240;
    const ly = 92;
    const px2 = (deg: number) => lx + (clamp(deg, 0, 60) / 60) * lw;
    g.fillStyle(0x23466e, 1).fillRoundedRect(lx, ly, lw, 16, 6);
    if (seg.radius) {
      g.fillStyle(0x8a6d1a, 1).fillRect(px2(need - 14), ly, px2(need - 8) - px2(need - 14), 16);
      g.fillStyle(0x2b8a3e, 1).fillRect(px2(need - 8), ly, px2(need + 12) - px2(need - 8), 16);
    } else {
      g.fillStyle(0x2b8a3e, 1).fillRect(px2(0), ly, px2(10) - px2(0), 16);
    }
    g.fillStyle(0xffffff, 1).fillRect(px2(st.lean) - 2, ly - 5, 5, 26);
    this.leanText
      .setText(seg.radius ? say('CURVE · hold SPACE', 'CURVE · LEAN on') : curveAhead(st.s) ? say('CURVE AHEAD · hold SPACE', 'CURVE AHEAD · LEAN on') : say('STRAIGHT · let go of SPACE', 'STRAIGHT · LEAN off'))
      .setPosition(lx + lw / 2, ly - 14)
      .setColor(curveAhead(st.s) ? '#fecc02' : '#c9d9ea');

    const active = this.phase === 'racing';
    const alpha = active ? 1 : 0.4;
    g.fillStyle(0x0b2545, 0.85 * alpha).fillRoundedRect(BAR_X - BAR_HALF - 70, BAR_Y - 22, BAR_HALF * 2 + 140, 44, 14);
    g.fillStyle(0x23466e, alpha).fillRoundedRect(BAR_X - BAR_HALF, BAR_Y - 7, BAR_HALF * 2, 14, 7);
    const zone = (frac: number) => (1 - Math.cos(Math.PI * 2 * frac)) * BAR_HALF;
    for (const [w, color] of [
      [RHYTHM_WINDOWS.ok, 0x8a6d1a],
      [RHYTHM_WINDOWS.good, 0x6bab3a],
      [RHYTHM_WINDOWS.perfect, 0x7cfc9a],
    ] as [number, number][]) {
      const width = zone(w / 2);
      g.fillStyle(color, alpha).fillRoundedRect(BAR_X - BAR_HALF, BAR_Y - 7, width, 14, 6);
      g.fillStyle(color, alpha).fillRoundedRect(BAR_X + BAR_HALF - width, BAR_Y - 7, width, 14, 6);
    }
    const next: Side = Math.ceil(this.beatPhase * 2) % 2 === 0 ? 'L' : 'R';
    for (const [side, x] of [['L', BAR_X - BAR_HALF - 38], ['R', BAR_X + BAR_HALF + 38]] as [Side, number][]) {
      const flashing = this.flash && this.flash.side === side && this.elapsed < this.flash.until;
      g.fillStyle(flashing ? this.flash!.color : side === next ? 0xfecc02 : 0x9fb8d6, alpha).fillRoundedRect(x - 26, BAR_Y - 16, 52, 32, 8);
    }
    this.keyLabels.forEach((t) => t.setAlpha(alpha));
    const markerX = BAR_X - Math.cos(Math.PI * 2 * this.beatPhase) * BAR_HALF;
    g.fillStyle(0xffffff, alpha).fillCircle(markerX, BAR_Y, 11);
    g.lineStyle(3, 0x0b2545, alpha).strokeCircle(markerX, BAR_Y, 11);
    this.modeText.setText(this.phase === 'ready' ? 'Wait for the gun… do not move!' : say('A / D in rhythm · SPACE to lean in the curves · Esc to pause', ''));
  }
}
