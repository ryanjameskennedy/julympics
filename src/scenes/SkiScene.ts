import Phaser from 'phaser';
import { sfx, toggleMute } from '../audio/sfx';
import { GAME_HEIGHT, GAME_WIDTH, SKI_TIME_SCALE } from '../config';
import { NATIONS } from '../data/nations';
import { PENALTY_COURSE, PENALTY_LOOP_LENGTH, type Course } from '../race/course';
import { lapDistanceAt } from '../race/pace';
import {
  PHYS,
  RHYTHM_WINDOWS,
  applyPush,
  cycleSeconds,
  judgePush,
  stepSkier,
  type PushRating,
  type Side,
} from '../race/physics';
import { PENALTY_SECONDS, getRace, type Competitor, type Leg, type Race } from '../race/race';
import { finishSkiRace, restartSkiEvent } from '../events/skiFlow';
import { openPause } from './PauseScene';
import { drawFlag } from '../ui/flags';
import { addSky, drawForest, drawMountains, drawTree, hash, Snowfall } from '../ui/scenery';
import { drawSkier, type SkierPose } from '../ui/skier';
import { say, touchPads, type Pad, type TouchPads } from '../ui/touch';
import { text } from '../ui/widgets';
import { formatGap, formatTime, ordinal, shortName } from '../util/format';

const PX_PER_M = 6;
const VEX = 2.6;
const SKIER_X = 420;
const SKIER_Y = 470;
const BAR_X = GAME_WIDTH / 2;
const BAR_Y = 668;
const BAR_HALF = 230;

const RATING_TEXT: Record<PushRating, [string, string]> = {
  perfect: ['PERFECT', '#7CFC9A'],
  good: ['GOOD', '#d8f5a2'],
  ok: ['OK', '#ffe066'],
  offbeat: ['OFF BEAT', '#ffa94d'],
  wrong: ['OUT OF RHYTHM', '#ff6b6b'],
  double: ['STUMBLE', '#ff6b6b'],
};

export interface SkiSceneData {
  toast?: string;
}

interface CpuTag {
  label: Phaser.GameObjects.Text;
}

const PADS: Pad[] = [
  { key: 'KeyA', label: 'L', at: 'left' },
  { key: 'KeyD', label: 'R', at: 'right' },
  { key: 'ArrowDown', label: 'TUCK', at: 'upper-left' },
  { key: 'ShiftLeft', label: 'SPRINT', at: 'upper-right', toggle: true },
];

export class SkiScene extends Phaser.Scene {
  private race!: Race;
  private leg!: Leg;
  private course!: Course;
  private lap!: Course;
  private legLength = 0;
  private legTime = 0;
  private phase = 0;
  private lastBeat = -99;
  private lastPushAt = -10;
  private elapsed = 0;
  private countdown = 0;
  private finishing = false;
  private sprinting = false;
  private tucking = false;
  private tiredWarned = false;
  private flash: { side: Side; color: number; until: number } | null = null;

  private bgGfx!: Phaser.GameObjects.Graphics;
  private trackGfx!: Phaser.GameObjects.Graphics;
  private skierGfx!: Phaser.GameObjects.Graphics;
  private frontGfx!: Phaser.GameObjects.Graphics;
  private snowGfx!: Phaser.GameObjects.Graphics;
  private hudGfx!: Phaser.GameObjects.Graphics;
  private snow!: Snowfall;

  private clockText!: Phaser.GameObjects.Text;
  private lapText!: Phaser.GameObjects.Text;
  private distText!: Phaser.GameObjects.Text;
  private speedText!: Phaser.GameObjects.Text;
  private hrText!: Phaser.GameObjects.Text;
  private energyText!: Phaser.GameObjects.Text;
  private ratingText!: Phaser.GameObjects.Text;
  private tipText!: Phaser.GameObjects.Text;
  private toastText!: Phaser.GameObjects.Text;
  private bigText!: Phaser.GameObjects.Text;
  private subText!: Phaser.GameObjects.Text;
  private modeText!: Phaser.GameObjects.Text;
  private signTexts: Phaser.GameObjects.Text[] = [];
  private gateText!: Phaser.GameObjects.Text;
  private bannerTexts: Phaser.GameObjects.Text[] = [];
  private cpuTags = new Map<string, CpuTag>();
  private profile: number[] = [];
  private keys!: {
    shift: Phaser.Input.Keyboard.Key;
    s: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
  };

  constructor() {
    super('Ski');
  }

  private touch!: TouchPads;
  private toastQueued?: string;
  private keyLabels?: Phaser.GameObjects.Text[];

  init(data: SkiSceneData): void {
    this.race = getRace();
    this.leg = this.race.currentLeg!;
    const penalty = this.leg.kind === 'penalty';
    this.lap = this.race.format.course;
    this.course = penalty ? PENALTY_COURSE : this.lap;
    this.legLength = penalty ? this.race.player.misses[this.leg.index] * PENALTY_LOOP_LENGTH : this.lap.length;
    this.legTime = 0;
    this.elapsed = 0;
    this.lastBeat = -99;
    this.lastPushAt = -10;
    this.finishing = false;
    this.tiredWarned = false;
    this.flash = null;
    this.cpuTags.clear();
    this.keyLabels = undefined;
    this.signTexts = [];
    this.bannerTexts = [];
    this.countdown = this.race.legIndex === 0 ? 3.2 : 0;

    const sk = this.race.skier;
    sk.s = 0;
    const previous = this.race.legs[this.race.legIndex - 1];
    if (!previous) sk.v = 0;
    else if (previous.kind === 'range') sk.v = Math.min(sk.v, 2.5);
    this.toastQueued = data?.toast;
  }

  create(): void {
    this.input.setDefaultCursor('default');
    addSky(this);
    this.bgGfx = this.add.graphics();
    this.trackGfx = this.add.graphics();
    this.skierGfx = this.add.graphics();
    this.frontGfx = this.add.graphics();
    this.snowGfx = this.add.graphics();
    this.snow = new Snowfall(90);

    this.course.signs.forEach(() => {
      this.signTexts.push(text(this, 0, 0, '', 13, '#0b2545').setOrigin(0.5).setVisible(false));
    });
    this.course.signs.forEach((sign, i) => this.signTexts[i].setText(sign.label));
    this.gateText = text(this, 0, 0, 'START · FINISH', 18, '#ffffff').setOrigin(0.5).setVisible(false);
    for (let i = 0; i < 4; i++) {
      this.bannerTexts.push(text(this, 0, 0, i % 2 ? 'GOD JUL' : 'JULYMPICS', 15, '#ffffff').setOrigin(0.5).setVisible(false));
    }

    for (const c of this.race.competitors) {
      if (c.isPlayer) continue;
      const label = text(this, 0, 0, shortName(c.name), 12, '#0b2545', {
        backgroundColor: 'rgba(255,255,255,0.75)',
        padding: { x: 4, y: 1 },
      })
        .setOrigin(0.5, 1)
        .setVisible(false);
      this.cpuTags.set(c.id, { label });
    }

    this.hudGfx = this.add.graphics().setDepth(5);
    this.clockText = text(this, 36, 26, '', 38, '#ffffff').setDepth(6);
    this.lapText = text(this, 36, 74, '', 17, '#fecc02').setDepth(6);
    this.distText = text(this, 36, 96, '', 15, '#c9d9ea').setDepth(6);
    this.speedText = text(this, GAME_WIDTH - 36, 26, '', 22, '#ffffff').setOrigin(1, 0).setDepth(6);
    this.hrText = text(this, GAME_WIDTH - 240, 64, '', 18, '#ffffff').setDepth(6);
    this.energyText = text(this, GAME_WIDTH - 240, 92, 'ENERGY', 12, '#c9d9ea').setDepth(6);
    this.ratingText = text(this, BAR_X, BAR_Y - 44, '', 22, '#ffffff', { stroke: '#0b2545', strokeThickness: 5 })
      .setOrigin(0.5)
      .setDepth(6);
    this.modeText = text(this, BAR_X, BAR_Y + 26, '', 14, '#0b2545').setOrigin(0.5).setDepth(6);
    this.tipText = text(this, BAR_X, BAR_Y - 80, '', 18, '#0b2545', {
      backgroundColor: 'rgba(255,255,255,0.8)',
      padding: { x: 10, y: 4 },
    })
      .setOrigin(0.5)
      .setDepth(6)
      .setAlpha(0);
    this.toastText = text(this, GAME_WIDTH / 2, 120, '', 18, '#ffffff', {
      backgroundColor: 'rgba(11,37,69,0.88)',
      padding: { x: 14, y: 8 },
      align: 'center',
    })
      .setOrigin(0.5, 0)
      .setDepth(7)
      .setAlpha(0);
    this.bigText = text(this, GAME_WIDTH / 2, 250, '', 96, '#ffffff', { stroke: '#0b2545', strokeThickness: 10 })
      .setOrigin(0.5)
      .setDepth(8)
      .setVisible(false);
    this.subText = text(this, GAME_WIDTH / 2, 330, '', 26, '#0b2545', {
      backgroundColor: 'rgba(255,255,255,0.85)',
      padding: { x: 14, y: 6 },
      align: 'center',
    })
      .setOrigin(0.5)
      .setDepth(8)
      .setVisible(false);
    this.profile = [];
    for (let s = 0; s <= this.lap.length; s += 25) this.profile.push(this.lap.heightAt(s));

    this.touch = touchPads(this);
    const kb = this.input.keyboard!;
    this.keys = {
      shift: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT),
      s: kb.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      down: kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
    };
    kb.addCapture([Phaser.Input.Keyboard.KeyCodes.LEFT, Phaser.Input.Keyboard.KeyCodes.RIGHT, Phaser.Input.Keyboard.KeyCodes.SPACE]);
    kb.on('keydown', this.onKey, this);
    this.game.events.on('blur', this.onBlur, this);
    this.events.once('shutdown', () => {
      kb.off('keydown', this.onKey, this);
      this.game.events.off('blur', this.onBlur, this);
    });

    if (this.countdown > 0) {
      this.bigText.setVisible(true);
      const f = this.race.format;
      const start = f.id === 'xcfinal'
        ? 'Sprint final: six skiers, mass start'
        : f.startInterval
          ? `Bib ${this.race.player.bib} · interval start`
          : 'Mass start: everyone goes together';
      this.subText.setText(`${start}\n${say('Alternate A and D', 'Tap L and R')} in time with the marker`).setVisible(true);
    }
    if (this.toastQueued) this.showToast(this.toastQueued);
    if (this.leg.kind === 'penalty') this.showTip(`Penalty loop: ${this.legLength / PENALTY_LOOP_LENGTH} × 150 m`, 3);
  }

  private onKey(ev: KeyboardEvent): void {
    if (ev.repeat) return;
    if (ev.code === 'Escape' || ev.code === 'KeyP') {
      if (!this.finishing) this.pause();
      return;
    }
    if (ev.code === 'KeyM') {
      toggleMute();
      return;
    }
    let side: Side | null = null;
    if (ev.code === 'KeyA' || ev.code === 'ArrowLeft') side = 'L';
    if (ev.code === 'KeyD' || ev.code === 'ArrowRight') side = 'R';
    if (!side || this.countdown > 0 || this.finishing) return;
    if (this.tucking) {
      this.showRating('TUCKED', '#c9d9ea');
      return;
    }
    const sk = this.race.skier;
    const judgement = judgePush(this.phase, side, this.lastBeat);
    this.lastBeat = judgement.beat;
    const [label, color] = RATING_TEXT[judgement.rating];
    this.showRating(label, color);
    this.flash = { side, color: Phaser.Display.Color.HexStringToColor(color).color, until: this.elapsed + 0.18 };
    if (judgement.rating === 'wrong' || judgement.rating === 'double') {
      sk.v *= 0.95;
      sk.energy = Math.max(0, sk.energy - 0.8);
      sfx.stumble();
      return;
    }
    applyPush(sk, judgement.quality, this.sprinting);
    this.lastPushAt = this.elapsed;
    sfx.push(judgement.quality);
  }

  private onBlur(): void {
    if (!this.finishing && this.scene.isActive()) this.pause();
  }

  private pause(): void {
    openPause(this, { restart: restartSkiEvent });
  }

  private showRating(label: string, color: string): void {
    this.ratingText.setText(label).setColor(color).setAlpha(1).setScale(1.15);
    this.tweens.killTweensOf(this.ratingText);
    this.tweens.add({ targets: this.ratingText, scale: 1, alpha: 0, duration: 650, ease: 'Quad.easeIn' });
  }

  private showTip(message: string, seconds = 2.5): void {
    if (this.tipText.text === message && this.tipText.alpha > 0.5) return;
    this.tipText.setText(message);
    this.tweens.killTweensOf(this.tipText);
    this.tipText.setAlpha(1);
    this.tweens.add({ targets: this.tipText, alpha: 0, delay: seconds * 1000, duration: 500 });
  }

  private showToast(message: string): void {
    this.toastText.setText(message);
    this.tweens.killTweensOf(this.toastText);
    this.toastText.setAlpha(1);
    this.tweens.add({ targets: this.toastText, alpha: 0, delay: 4200, duration: 600 });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    this.elapsed += dt;
    this.touch.show(this.finishing ? [] : PADS);
    const sk = this.race.skier;

    if (this.countdown > 0) {
      const before = Math.ceil(this.countdown - 0.2);
      this.countdown -= dt;
      const after = Math.ceil(this.countdown - 0.2);
      if (after !== before && after > 0) sfx.beep();
      if (this.countdown <= 0.2 && before > 0) {
        sfx.go();
        this.bigText.setText('GO!');
        this.tweens.add({ targets: [this.bigText, this.subText], alpha: 0, delay: 500, duration: 400 });
        this.countdown = 0;
      } else if (after > 0) {
        this.bigText.setText(String(after));
      }
      this.draw(dt);
      return;
    }

    if (!this.finishing) {
      const grade = this.course.gradeAt(sk.s);
      this.tucking = this.keys.s.isDown || this.keys.down.isDown;
      const wantsSprint = this.keys.shift.isDown && !this.tucking;
      this.sprinting = wantsSprint && sk.energy > PHYS.sprintMinEnergy;
      if (wantsSprint && !this.sprinting && !this.tiredWarned) {
        this.showTip('Too tired to sprint. Recover on the downhills!');
        this.tiredWarned = true;
      }
      if (sk.energy > 30) this.tiredWarned = false;

      this.phase += dt / cycleSeconds(grade, this.sprinting);
      stepSkier(sk, grade, this.tucking, this.sprinting, dt, SKI_TIME_SCALE);
      const raceDt = dt * SKI_TIME_SCALE;
      this.legTime += raceDt;
      this.race.advance(raceDt);

      if (sk.s >= this.legLength) {
        const overshoot = (sk.s - this.legLength) / Math.max(sk.v, 0.5);
        this.legTime -= overshoot;
        this.race.advance(-overshoot);
        sk.s = this.legLength;
        this.endLeg();
      } else {
        this.coach(grade);
      }
    }
    this.draw(dt);
  }

  private coach(grade: number): void {
    const sk = this.race.skier;
    const ahead = (d: number) => this.course.gradeAt(sk.s + d);
    const lastLap = this.leg.kind === 'ski' && this.leg.index === this.race.format.laps - 1;
    const rangeNext = this.race.legs[this.race.legIndex + 1]?.kind === 'range';
    if (this.race.legIndex === 0 && this.elapsed < 9) {
      this.showTip(say('Alternate A and D as the marker reaches each side', 'Tap L and R as the marker reaches each side'));
    } else if (sk.energy < 15) {
      this.showTip('Running on empty. Ease off and tuck on the downhills');
    } else if (this.tucking && grade > 0.01) {
      this.showTip('Uphill! Get out of the tuck and push');
    } else if (!this.tucking && grade < -0.04 && sk.v > 8) {
      this.showTip(say('Downhill: hold S / ↓ to tuck and recover energy', 'Downhill: hold TUCK to recover energy'));
    } else if (this.leg.kind === 'ski' && rangeNext && sk.s > this.lap.stadiumEntry - 150 && sk.hr > 160) {
      this.showTip('Range ahead. Ease off to bring your heart rate down');
    } else if (lastLap && sk.s > this.lap.length - Math.min(500, this.lap.length * 0.3)) {
      this.showTip(say('Final stretch: empty the tank! Hold SHIFT', 'Final stretch: empty the tank! Tap SPRINT'));
    } else if (ahead(70) > 0.06 && grade < 0.04 && sk.energy > 45) {
      this.showTip('Steep climb ahead: a good place to sprint');
    }
  }

  private endLeg(): void {
    this.finishing = true;
    const legIdx = this.race.legIndex;
    this.race.completeLeg(this.legTime);
    const standings = this.race.standingsAt(legIdx);
    const me = standings.find((s) => s.competitor.isPlayer)!;
    const leader = standings[0];
    const splitLine =
      me.rank === 1
        ? `${ordinal(1)} · ${this.race.player.name} leads!${standings[1] ? `  ${standings[1].competitor.name} ${formatGap(standings[1].gap)}` : ''}`
        : `${ordinal(me.rank)} ${formatGap(me.gap)} · Leader: ${leader.competitor.name} (${leader.competitor.nation})`;

    if (this.race.finished) {
      this.finishRace(me.rank, me.time);
      return;
    }
    const next = this.race.currentLeg!;
    const label = this.leg.kind === 'penalty' ? 'After penalty loop' : `Lap ${this.leg.index + 1}`;
    const toast = `${label}: ${splitLine}`;
    if (next.kind === 'range') {
      this.cameras.main.fadeOut(350, 11, 37, 69);
      this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Range', { toast }));
    } else {
      this.scene.restart({ toast });
    }
  }

  private finishRace(rank: number, time: number): void {
    const sk = this.race.skier;
    sk.power = 0;
    this.tweens.killTweensOf([this.bigText, this.subText]);
    this.bigText.setText('FINISH').setAlpha(1).setVisible(true).setColor(rank === 1 ? '#fecc02' : '#ffffff');
    const norwayAhead = this.race
      .finalStandings()
      .filter((s) => s.competitor.nation === 'NOR' && s.rank < rank).length;
    let verdict =
      rank === 1 ? 'You win! Sweden beats Norway!' : norwayAhead === 0 ? 'Ahead of every Norwegian!' : `${ordinal(rank)} place`;
    if (this.race.format.id === 'xcqual') verdict = rank <= 6 ? `${ordinal(rank)}: through to the final!` : `${ordinal(rank)}: not through this time`;
    this.subText.setText(`${formatTime(time)}\n${verdict}`).setAlpha(1).setVisible(true);
    if (rank <= 3) sfx.fanfare();
    sfx.cheer();
    this.time.delayedCall(3200, () => {
      this.cameras.main.fadeOut(500, 11, 37, 69);
      this.cameras.main.once('camerafadeoutcomplete', () => finishSkiRace(this.scene, this.race));
    });
  }

  private screenY(s: number, baseHeight: number): number {
    return SKIER_Y - (this.course.heightAt(s) - baseHeight) * PX_PER_M * VEX;
  }

  private slopeAngle(s: number): number {
    return Math.atan(-this.course.gradeAt(s) * VEX);
  }

  private draw(dt: number): void {
    const sk = this.race.skier;
    const sp = sk.s;
    const h0 = this.course.heightAt(sp);
    const scroll = sp * PX_PER_M;
    const lapPos = this.course !== PENALTY_COURSE;
    const lapLength = this.lap.length;

    const bg = this.bgGfx.clear();
    const horizon = 430 + h0 * PX_PER_M * VEX * 0.06;
    drawMountains(bg, scroll, horizon);
    bg.fillStyle(0xdce7f2, 1).fillRect(0, horizon + 45, GAME_WIDTH, GAME_HEIGHT);
    drawForest(bg, scroll * 0.3, horizon + 55, 26, 46, 0x3d6b5a, 0.85);

    const g = this.trackGfx.clear();
    const xToS = (x: number) => sp + (x - SKIER_X) / PX_PER_M;
    const sToX = (s: number) => SKIER_X + (s - sp) * PX_PER_M;

    g.fillStyle(0xe6eef7, 1);
    g.beginPath();
    g.moveTo(-10, GAME_HEIGHT);
    for (let x = -10; x <= GAME_WIDTH + 20; x += 16) g.lineTo(x, this.screenY(xToS(x), h0) - 46);
    g.lineTo(GAME_WIDTH + 20, GAME_HEIGHT);
    g.closePath();
    g.fillPath();

    if (lapPos) this.drawStadium(g, sp, h0, sToX);
    else this.drawPenaltyArea(g, sp, h0, sToX);

    const slot = 16;
    const first = Math.floor(xToS(-60) / slot);
    const last = Math.ceil(xToS(GAME_WIDTH + 60) / slot);
    for (let k = first; k <= last; k++) {
      const r = hash(k * 3.1 + (lapPos ? 0 : 99));
      const s = k * slot + r * 6;
      const sm = ((s % lapLength) + lapLength) % lapLength;
      if (lapPos && (sm > this.lap.stadiumEntry - 30 || sm < this.lap.stadiumExit + 20)) continue;
      if (r < 0.45) continue;
      const x = sToX(s);
      const y = this.screenY(s, h0) - 10 - r * 30;
      drawTree(g, x, y, 60 + r * 70, r > 0.8 ? 0x2c5a45 : 0x1f4d3a);
    }

    g.fillStyle(0xf8fbfe, 1);
    g.beginPath();
    g.moveTo(-10, GAME_HEIGHT);
    for (let x = -10; x <= GAME_WIDTH + 20; x += 12) g.lineTo(x, this.screenY(xToS(x), h0));
    g.lineTo(GAME_WIDTH + 20, GAME_HEIGHT);
    g.closePath();
    g.fillPath();
    g.lineStyle(2, 0xc3d4e6, 1);
    g.beginPath();
    for (let x = -10; x <= GAME_WIDTH + 20; x += 12) {
      const y = this.screenY(xToS(x), h0) + 3;
      if (x === -10) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.strokePath();
    g.lineStyle(1.5, 0xd6e2ef, 1);
    g.beginPath();
    for (let x = -10; x <= GAME_WIDTH + 20; x += 12) {
      const y = this.screenY(xToS(x), h0) + 9;
      if (x === -10) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.strokePath();

    this.course.signs.forEach((sign, i) => {
      const label = this.signTexts[i];
      let ds = sign.s - sp;
      if (this.course.loop) ds = ((ds % this.course.length) + this.course.length * 1.5) % this.course.length - this.course.length / 2;
      const x = SKIER_X + ds * PX_PER_M;
      if (x < -100 || x > GAME_WIDTH + 100) {
        label.setVisible(false);
        return;
      }
      const y = this.screenY(sp + ds, h0) - 14;
      g.lineStyle(3, 0x6b5a48, 1).lineBetween(x, y, x, y - 44);
      const w = Math.max(70, label.width + 14);
      g.fillStyle(0xfecc02, 1).fillRoundedRect(x - w / 2, y - 66, w, 24, 4);
      g.lineStyle(2, 0x0b2545, 1).strokeRoundedRect(x - w / 2, y - 66, w, 24, 4);
      label.setPosition(x, y - 54).setVisible(true);
    });

    this.drawSkiers(sp, h0, sToX);

    const f = this.frontGfx.clear();
    for (let k = Math.floor(xToS(-150) / 70); k <= Math.ceil(xToS(GAME_WIDTH + 150) / 70); k++) {
      const r = hash(k * 7.7 + 1.3);
      if (r < 0.72) continue;
      const s = k * 70 + r * 30;
      const sm = ((s % lapLength) + lapLength) % lapLength;
      if (lapPos && (sm > this.lap.stadiumEntry - 60 || sm < this.lap.stadiumExit + 40)) continue;
      if (!lapPos) continue;
      const x = SKIER_X + (s - sp) * PX_PER_M * 1.35;
      drawTree(f, x, this.screenY(s, h0) + 150 + r * 40, 190 + r * 80, 0x173f30, 0.95);
    }

    this.snowGfx.clear();
    this.snow.update(this.snowGfx, dt, (sk.v * SKI_TIME_SCALE * PX_PER_M * dt) / 6, this.elapsed);

    this.drawHud();
  }

  private drawStadium(g: Phaser.GameObjects.Graphics, sp: number, h0: number, sToX: (s: number) => number): void {
    const L = this.lap.length;
    const entry = this.lap.stadiumEntry;
    const near = (target: number) => {
      let d = target - sp;
      d = ((d % L) + L * 1.5) % L - L / 2;
      return sp + d;
    };
    const standStart = near(entry + 40);
    const standEnd = near(entry + 40) + (L - entry - 40) + this.lap.stadiumExit - 30;
    const x0 = sToX(standStart);
    const x1 = sToX(standEnd);
    if (x1 > -50 && x0 < GAME_WIDTH + 50) {
      for (let row = 0; row < 4; row++) {
        const top = (x: number) => this.screenY(sp + (x - SKIER_X) / PX_PER_M, h0) - 60 - row * 26;
        g.fillStyle(row % 2 ? 0x5a6f86 : 0x4b5f75, 1);
        g.beginPath();
        g.moveTo(Math.max(-20, x0), top(Math.max(-20, x0)) + 26);
        for (let x = Math.max(-20, x0); x <= Math.min(GAME_WIDTH + 20, x1); x += 20) g.lineTo(x, top(x));
        g.lineTo(Math.min(GAME_WIDTH + 20, x1), top(Math.min(GAME_WIDTH + 20, x1)) + 26);
        g.closePath();
        g.fillPath();
        for (let x = Math.max(-20, x0) + 6; x <= Math.min(GAME_WIDTH + 20, x1); x += 9) {
          const r = hash(Math.round(x + sp * PX_PER_M) * 0.37 + row * 11);
          const colors = [0x1d5fb4, 0xfecc02, 0xc8102e, 0xffffff, 0x00205b, 0xf1c7a5, 0x2b2b2b];
          const bob = Math.sin(this.elapsed * 6 + x * 0.3) * (r > 0.6 ? 2 : 0);
          g.fillStyle(colors[Math.floor(r * colors.length)], 1).fillCircle(x, top(x) + 8 + bob, 3.4);
        }
      }
      for (let i = 0; i < 6; i++) {
        const x = x0 + 80 + i * 190;
        if (x > x1 - 40) break;
        const y = this.screenY(sp + (x - SKIER_X) / PX_PER_M, h0) - 170;
        g.lineStyle(3, 0x666666, 1).lineBetween(x, y, x, y + 60);
        const wave = Math.sin(this.elapsed * 3 + i) * 2;
        drawFlag(g, i % 3 === 1 ? 'NOR' : 'SWE', x, y + wave, 42, 27);
      }
    }

    this.bannerTexts.forEach((label, i) => {
      const s = near(entry + 70 + i * 110);
      const x = sToX(s);
      if (x < -120 || x > GAME_WIDTH + 120) {
        label.setVisible(false);
        return;
      }
      const y = this.screenY(s, h0) - 30;
      g.fillStyle(i % 2 ? 0xc8102e : 0x1d5fb4, 1).fillRect(x - 60, y - 12, 120, 24);
      label.setPosition(x, y).setVisible(true);
    });

    const gate = near(0);
    const gx = sToX(gate);
    if (gx > -150 && gx < GAME_WIDTH + 150) {
      const gy = this.screenY(gate, h0);
      g.fillStyle(0x0b2545, 1).fillRect(gx - 64, gy - 150, 10, 150).fillRect(gx + 54, gy - 150, 10, 150);
      g.fillStyle(0xfecc02, 1).fillRect(gx - 74, gy - 176, 148, 32);
      g.fillStyle(0x0b2545, 1);
      for (let i = 0; i < 8; i++) g.fillRect(gx - 64 + i * 16, gy - 4 + (i % 2) * 2, 8, 3);
      this.gateText.setPosition(gx, gy - 160).setColor('#0b2545').setVisible(true);
    } else {
      this.gateText.setVisible(false);
    }
  }

  private drawPenaltyArea(g: Phaser.GameObjects.Graphics, sp: number, h0: number, sToX: (s: number) => number): void {
    this.gateText.setVisible(false);
    this.bannerTexts.forEach((b) => b.setVisible(false));
    const first = Math.floor((sp - 100) / 12);
    for (let k = first; k < first + 30; k++) {
      const s = k * 12;
      const x = sToX(s);
      const y = this.screenY(s, h0) - 30;
      g.fillStyle(k % 2 ? 0xc8102e : 0xffffff, 1).fillRect(x - 3, y - 26, 6, 26);
    }
  }

  private cpuDistance(c: Competitor): { d: number; lane: number } | null {
    const pos = this.race.positionOf(c);
    if (pos.finished) return null;
    const leg = this.race.legs[pos.legIndex];
    const lane = (c.bib % 3) * 7 + 3;
    if (!pos.started) {
      if (this.leg.kind === 'ski' && this.leg.index === 0 && this.race.format.startInterval === 0) return { d: 0, lane };
      return null;
    }
    if (this.course === this.lap && leg.kind === 'ski') {
      return { d: lapDistanceAt(this.lap, pos.legFraction), lane };
    }
    if (this.course === PENALTY_COURSE && leg.kind === 'penalty') {
      const loops = c.misses[leg.index];
      return { d: (pos.legFraction * loops * PENALTY_LOOP_LENGTH) % PENALTY_LOOP_LENGTH, lane };
    }
    return null;
  }

  private drawSkiers(sp: number, h0: number, sToX: (s: number) => number): void {
    const g = this.skierGfx.clear();
    const sk = this.race.skier;
    const L = this.course.length;
    const spMod = ((sp % L) + L) % L;

    const fanning = this.race.legIndex === 0 && this.race.format.startInterval === 0;
    const visible: { c: Competitor; x: number; y: number; s: number; lane: number }[] = [];
    for (const c of this.race.competitors) {
      if (c.isPlayer) continue;
      const where = this.cpuDistance(c);
      if (!where) continue;
      let ds = where.d - spMod;
      ds = ((ds % L) + L * 1.5) % L - L / 2;
      const fanX = fanning ? (((c.bib - 1) % 6) - 2.5) * 22 * Math.max(0, 1 - where.d / 40) : 0;
      const s = sp + ds;
      const x = sToX(s) + fanX;
      if (x < -80 || x > GAME_WIDTH + 80) continue;
      visible.push({ c, x, y: this.screenY(s, h0) - where.lane, s, lane: where.lane });
    }

    const shown = new Set<string>();
    const placed: { x: number; y: number }[] = [{ x: SKIER_X, y: SKIER_Y - 120 }];
    for (const v of [...visible].sort((a, b) => Math.abs(a.x - SKIER_X) - Math.abs(b.x - SKIER_X))) {
      const tagY = v.y - 120;
      if (placed.some((p) => Math.abs(p.x - v.x) < 78 && Math.abs(p.y - tagY) < 24)) continue;
      placed.push({ x: v.x, y: tagY });
      shown.add(v.c.id);
    }

    for (const [id, tag] of this.cpuTags) if (!shown.has(id)) tag.label.setVisible(false);
    for (const v of visible.sort((a, b) => b.lane - a.lane)) {
      const grade = this.course.gradeAt(v.s);
      const pose: SkierPose = this.countdown > 0 ? 'stand' : grade < -0.035 ? 'tuck' : 'skate';
      const phase = (this.race.globalClock / SKI_TIME_SCALE / 1.05 + v.c.bib * 0.37) % 1;
      drawSkier(g, v.x, v.y, this.slopeAngle(v.s), phase, pose, NATIONS[v.c.nation], 0.92, 0.95, this.race.format.rifle);
      if (!shown.has(v.c.id)) continue;
      const headY = v.y - (pose === 'tuck' ? 52 : 86);
      drawFlag(g, v.c.nation, v.x - 9, headY - 32, 18, 12);
      this.cpuTags.get(v.c.id)!.label.setPosition(v.x, headY - 34).setVisible(true);
    }

    const recentlyPushed = this.elapsed - this.lastPushAt < cycleSeconds(this.course.gradeAt(sp), this.sprinting) * 0.9;
    const pose: SkierPose = this.countdown > 0 ? 'stand' : this.tucking ? 'tuck' : 'skate';
    const phase = recentlyPushed ? this.phase : 0.25;
    drawSkier(g, SKIER_X, SKIER_Y, this.slopeAngle(sp), phase, pose, NATIONS.SWE, 1.08, 1, this.race.format.rifle);
    const headY = SKIER_Y - (pose === 'tuck' ? 56 : 92);
    g.fillStyle(0xfecc02, 1).fillTriangle(SKIER_X - 8, headY - 22, SKIER_X + 8, headY - 22, SKIER_X, headY - 12);
    if (sk.energy < 15 && Math.sin(this.elapsed * 8) > 0) {
      g.fillStyle(0xffffff, 0.8).fillCircle(SKIER_X + 24, headY + 6, 5).fillCircle(SKIER_X + 32, headY, 3.5);
    }
  }

  private drawHud(): void {
    const g = this.hudGfx.clear();
    const sk = this.race.skier;
    const race = this.race;

    g.fillStyle(0x0b2545, 0.85).fillRoundedRect(20, 18, 270, 104, 12);
    this.clockText.setText(formatTime(race.playerElapsed));
    if (this.leg.kind === 'penalty') {
      const loops = this.legLength / PENALTY_LOOP_LENGTH;
      const current = Math.min(loops, Math.floor(sk.s / PENALTY_LOOP_LENGTH) + 1);
      this.lapText.setText(`PENALTY LOOP ${current} / ${loops}`).setColor('#ff8787');
      this.distText.setText(`${Math.round(Math.min(sk.s, this.legLength) % PENALTY_LOOP_LENGTH)} / 150 m`);
    } else {
      this.lapText.setText(`LAP ${this.leg.index + 1} / ${race.format.laps} · ${race.format.name}`).setColor('#fecc02');
      const L = this.lap.length;
      const km = (this.leg.index * L + Math.min(sk.s, L)) / 1000;
      const penalty = race.timePenalty ? race.totalShootingMisses(race.player) * PENALTY_SECONDS : 0;
      this.distText.setText(
        `${km.toFixed(2)} / ${((race.format.laps * L) / 1000).toFixed(1)} km${penalty ? `  ·  penalty +${formatTime(penalty, false)}` : ''}`,
      );
    }

    const mx = 440;
    const my = 20;
    const mw = 400;
    const mh = 64;
    g.fillStyle(0x0b2545, 0.75).fillRoundedRect(mx - 10, my - 4, mw + 20, mh + 16, 10);
    const minH = Math.min(...this.profile);
    const maxH = Math.max(...this.profile);
    const py = (h: number) => my + mh - 6 - ((h - minH) / (maxH - minH)) * (mh - 22);
    g.fillStyle(0x9fb8d6, 0.55);
    g.beginPath();
    g.moveTo(mx, my + mh);
    this.profile.forEach((h, i) => g.lineTo(mx + (i / (this.profile.length - 1)) * mw, py(h)));
    g.lineTo(mx + mw, my + mh);
    g.closePath();
    g.fillPath();
    const fx = (s: number) => mx + (s / this.lap.length) * mw;
    for (const c of race.competitors) {
      if (c.isPlayer) continue;
      const pos = race.positionOf(c);
      if (!pos.started || pos.finished) continue;
      const leg = race.legs[pos.legIndex];
      if (leg.kind !== 'ski') continue;
      const d = lapDistanceAt(this.lap, pos.legFraction);
      g.fillStyle(NATIONS[c.nation].suit, 1).fillCircle(fx(d), py(this.lap.heightAt(d)), 3.5);
      g.lineStyle(1, 0xffffff, 0.8).strokeCircle(fx(d), py(this.lap.heightAt(d)), 3.5);
    }
    g.fillStyle(0xd8e3f0, 1).fillRect(fx(this.lap.length) - 3, my + 4, 3, mh - 6);
    if (this.leg.kind === 'ski') {
      const px = fx(Math.min(sk.s, this.lap.length));
      const pyy = py(this.lap.heightAt(sk.s));
      g.fillStyle(0xfecc02, 1).fillCircle(px, pyy, 6);
      g.lineStyle(2, 0x0b2545, 1).strokeCircle(px, pyy, 6);
    }

    const rx = GAME_WIDTH - 290;
    g.fillStyle(0x0b2545, 0.85).fillRoundedRect(rx, 18, 270, 104, 12);
    const grade = this.course.gradeAt(sk.s);
    this.speedText.setText(`${(sk.v * 3.6).toFixed(0)} km/h  ${grade >= 0 ? '↗' : '↘'} ${Math.abs(grade * 100).toFixed(0)}%`);
    const beat = (this.elapsed * sk.hr) / 60;
    const pulse = 1 + Math.max(0, Math.cos(beat * Math.PI * 2)) * 0.25;
    this.drawHeart(g, rx + 30, 76, 9 * pulse, sk.hr > 180 ? 0xff4d4d : 0xff8787);
    this.hrText.setText(`${Math.round(sk.hr)} bpm`);
    this.hrText.setPosition(rx + 50, 64);
    this.energyText.setPosition(rx + 160, 66);
    const ew = 100;
    const ex = rx + 160;
    const ey = 84;
    g.fillStyle(0x23466e, 1).fillRoundedRect(ex, ey, ew, 14, 5);
    const ec = sk.energy > 50 ? 0x51cf66 : sk.energy > 25 ? 0xfcc419 : 0xff6b6b;
    g.fillStyle(ec, 1).fillRoundedRect(ex, ey, Math.max(4, (ew * sk.energy) / 100), 14, 5);
    g.fillStyle(0xffffff, 0.5).fillRect(ex + ew * (PHYS.sprintMinEnergy / 100), ey, 1.5, 14);

    this.drawRhythmBar(g);
  }

  private drawHeart(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, color: number): void {
    g.fillStyle(color, 1);
    g.fillCircle(x - r * 0.5, y - r * 0.2, r * 0.6);
    g.fillCircle(x + r * 0.5, y - r * 0.2, r * 0.6);
    g.fillTriangle(x - r * 1.08, y, x + r * 1.08, y, x, y + r * 1.1);
  }

  private drawRhythmBar(g: Phaser.GameObjects.Graphics): void {
    const active = this.countdown <= 0 && !this.tucking;
    const alpha = active ? 1 : 0.35;
    g.fillStyle(0x0b2545, 0.85 * alpha).fillRoundedRect(BAR_X - BAR_HALF - 70, BAR_Y - 22, BAR_HALF * 2 + 140, 44, 14);
    g.fillStyle(0x23466e, alpha).fillRoundedRect(BAR_X - BAR_HALF, BAR_Y - 7, BAR_HALF * 2, 14, 7);
    const zone = (frac: number) => (1 - Math.cos(Math.PI * 2 * frac)) * BAR_HALF;
    const windows: [number, number][] = [
      [RHYTHM_WINDOWS.ok, 0x8a6d1a],
      [RHYTHM_WINDOWS.good, 0x6bab3a],
      [RHYTHM_WINDOWS.perfect, 0x7cfc9a],
    ];
    for (const [w, color] of windows) {
      const width = zone(w / 2);
      g.fillStyle(color, alpha).fillRoundedRect(BAR_X - BAR_HALF, BAR_Y - 7, width, 14, 6);
      g.fillStyle(color, alpha).fillRoundedRect(BAR_X + BAR_HALF - width, BAR_Y - 7, width, 14, 6);
    }
    const upcomingNext: Side = Math.ceil(this.phase * 2) % 2 === 0 ? 'L' : 'R';
    const sideHighlight = (side: Side, x: number) => {
      const flashing = this.flash && this.flash.side === side && this.elapsed < this.flash.until;
      const color = flashing ? this.flash!.color : side === upcomingNext ? 0xfecc02 : 0x9fb8d6;
      g.fillStyle(color, alpha).fillRoundedRect(x - 26, BAR_Y - 16, 52, 32, 8);
    };
    sideHighlight('L', BAR_X - BAR_HALF - 38);
    sideHighlight('R', BAR_X + BAR_HALF + 38);
    if (!this.keyLabels) {
      this.keyLabels = [
        text(this, BAR_X - BAR_HALF - 38, BAR_Y, say('A ←', 'L'), 16, '#0b2545').setOrigin(0.5).setDepth(6),
        text(this, BAR_X + BAR_HALF + 38, BAR_Y, say('→ D', 'R'), 16, '#0b2545').setOrigin(0.5).setDepth(6),
      ];
    }
    this.keyLabels.forEach((t) => t.setAlpha(alpha));

    const mx = BAR_X - Math.cos(Math.PI * 2 * this.phase) * BAR_HALF;
    g.fillStyle(0xffffff, alpha).fillCircle(mx, BAR_Y, 11);
    g.lineStyle(3, this.sprinting ? 0xff6b6b : 0x0b2545, alpha).strokeCircle(mx, BAR_Y, 11);

    const mode =
      this.countdown > 0 ? '' : this.tucking ? 'TUCK' : this.sprinting ? 'SPRINT' : say('Hold SHIFT to sprint · S / ↓ to tuck · Esc to pause', '');
    this.modeText.setText(mode).setColor(this.sprinting ? '#c92a2a' : '#0b2545');
  }
}
