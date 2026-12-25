import Phaser from 'phaser';
import { sfx, toggleMute } from '../audio/sfx';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { NATIONS } from '../data/nations';
import { newSkier, recoverAtRange, type SkierState } from '../race/physics';
import { PENALTY_SECONDS, getRace, type Leg, type Race, type Stance } from '../race/race';
import { recordPracticeBout } from '../storage';
import { drawFlag } from '../ui/flags';
import { drawForest, ensureGradient } from '../ui/scenery';
import { shade } from '../ui/skier';
import { say, TOUCH, touchPads, type Pad, type TouchPads } from '../ui/touch';
import { text } from '../ui/widgets';
import { formatGap, formatTime, ordinal, shortName } from '../util/format';
import { restartSkiEvent } from '../events/skiFlow';
import { openPause } from './PauseScene';

const TARGET_Y = 330;
const TARGET_SPACING = 175;
const DISC_R = 55;
const PRONE_R = 21.5;
const SIGHT_R = DISC_R * 1.3;
const VIGNETTE_R = 190;
const SHOTS = 5;
const SETUP_SECONDS = 3;
const ARRIVE_SECONDS = 1.4;
const READY_AFTER = 0.35;
const EXIT_SECONDS = 3;
const HOLD_SECONDS = 4.5;
const STRAIN_AFTER = 2.6;

interface StanceFeel {
  body: number;
  breath: number;
  heart: number;
  recoil: number;
  hitRadius: number;
}

const FEEL: Record<Stance, StanceFeel> = {
  prone: { body: 10, breath: 13, heart: 5, recoil: 28, hitRadius: PRONE_R },
  standing: { body: 32, breath: 20, heart: 9, recoil: 42, hitRadius: DISC_R },
};

type Phase = 'arrive' | 'aim' | 'done';

export interface PracticeSetup {
  stance: Stance;
  hr: number;
}

export interface RangeSceneData {
  toast?: string;
  practice?: PracticeSetup;
}

interface PracticeSession {
  shots: number;
  hits: number;
}

interface Vec {
  x: number;
  y: number;
}

function gauss(): number {
  const u = 1 - Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random());
}

const PADS: Pad[] = [
  { key: 'KeyF', label: 'FIRE', at: 'right' },
  { key: 'Space', label: 'BREATH', at: 'upper-right', toggle: true },
];

export class RangeScene extends Phaser.Scene {
  private touch!: TouchPads;
  private aimTarget: Vec = { x: 0, y: 0 };
  private finger: { id: number; x: number; y: number } | null = null;
  private race!: Race;
  private leg!: Leg;
  private stance: Stance = 'prone';
  private feel!: StanceFeel;
  private phase: Phase = 'arrive';
  private elapsed = 0;
  private legTime = 0;
  private practice?: PracticeSetup;
  private skier!: SkierState;
  private shots = 0;
  private misses = 0;
  private results: boolean[] = [];
  private hits: boolean[] = [];
  private cooldownUntil = 0;
  private pendingShot = false;
  private wind = { speed: 0, dir: 1 };

  private aimBase: Vec = { x: GAME_WIDTH / 2, y: TARGET_Y + 120 };
  private aim: Vec = { x: GAME_WIDTH / 2, y: TARGET_Y };
  private recoil = { y: 0, v: 0 };
  private heart = { x: 0, y: 0, vx: 0, vy: 0 };
  private nextBeatAt = 0;
  private beatPulse = 0;
  private breathPhase = 0;
  private holdBlend = 0;
  private holding = false;
  private holdTime = 0;
  private air = 1;
  private gaspUntil = 0;

  private impacts!: Phaser.GameObjects.Graphics;
  private flaps: Phaser.GameObjects.Arc[] = [];
  private dyn!: Phaser.GameObjects.Graphics;
  private vignette!: Phaser.GameObjects.Image;
  private sight!: Phaser.GameObjects.Graphics;
  private flags!: Phaser.GameObjects.Graphics;
  private hud!: Phaser.GameObjects.Graphics;
  private clockText!: Phaser.GameObjects.Text;
  private rangeText!: Phaser.GameObjects.Text;
  private hrText!: Phaser.GameObjects.Text;
  private breathText!: Phaser.GameObjects.Text;
  private windText!: Phaser.GameObjects.Text;
  private windInfo!: Phaser.GameObjects.Text;
  private bannerText!: Phaser.GameObjects.Text;
  private toastText!: Phaser.GameObjects.Text;
  private boardText!: Phaser.GameObjects.Text;
  private spaceKey!: Phaser.Input.Keyboard.Key;
  private toast?: string;
  private breathDisplay = 0;
  private athleteLabel?: Phaser.GameObjects.Text;

  constructor() {
    super('Range');
  }

  init(data: RangeSceneData): void {
    this.race = getRace();
    this.practice = data?.practice;
    if (this.practice) {
      this.leg = { kind: 'range', index: 0, stance: this.practice.stance };
      this.skier = newSkier(100, this.practice.hr);
      this.legTime = 0;
    } else {
      this.leg = this.race.currentLeg!;
      this.skier = this.race.skier;
      this.legTime = SETUP_SECONDS;
      this.race.advance(SETUP_SECONDS);
    }
    this.stance = this.leg.stance ?? 'prone';
    this.feel = FEEL[this.stance];
    this.phase = 'arrive';
    this.elapsed = 0;
    this.shots = 0;
    this.misses = 0;
    this.results = [];
    this.hits = [false, false, false, false, false];
    this.flaps = [];
    this.cooldownUntil = 0;
    this.pendingShot = false;
    this.wind = { speed: Math.round(Math.random() * 35) / 10, dir: Math.random() < 0.5 ? -1 : 1 };
    this.aimBase = { x: GAME_WIDTH / 2, y: TARGET_Y + 140 };
    this.aimTarget = { ...this.aimBase };
    this.finger = null;
    this.recoil = { y: 0, v: 0 };
    this.heart = { x: 0, y: 0, vx: 0, vy: 0 };
    this.nextBeatAt = 0.3;
    this.breathPhase = 0;
    this.holdBlend = 0;
    this.holding = false;
    this.holdTime = 0;
    this.air = 1;
    this.gaspUntil = 0;
    this.toast = data?.toast;
    this.breathDisplay = 0;
    this.athleteLabel = undefined;
  }

  create(): void {
    this.cameras.main.fadeIn(300, 11, 37, 69);
    this.input.setDefaultCursor('none');
    this.input.mouse?.disableContextMenu();
    this.buildBackdrop();

    this.impacts = this.add.graphics();
    for (let i = 0; i < SHOTS; i++) {
      this.flaps.push(this.add.circle(this.targetX(i), TARGET_Y, DISC_R + 1, 0xffffff).setScale(0));
    }
    this.dyn = this.add.graphics();
    this.ensureVignette();
    this.vignette = this.add.image(0, 0, 'vignette').setDisplaySize(GAME_WIDTH * 2, GAME_HEIGHT * 2);
    this.sight = this.add.graphics();
    this.flags = this.add.graphics().setDepth(4);

    this.hud = this.add.graphics().setDepth(5);
    const stageNo = this.leg.index + 1;
    const title = this.practice
      ? `${this.stance.toUpperCase()} · practice`
      : `${this.stance.toUpperCase()} · shooting ${stageNo} of ${this.race.format.stages.length}`;
    text(this, 36, 24, title, 22, '#fecc02').setDepth(6);
    this.clockText = text(this, 36, 54, '', 34, '#ffffff').setDepth(6);
    this.rangeText = text(this, 36, 96, '', 15, '#c9d9ea').setDepth(6);
    this.hrText = text(this, GAME_WIDTH - 230, 30, '', 22, '#ffffff').setDepth(6);
    this.breathText = text(this, GAME_WIDTH - 266, 66, 'BREATH', 12, '#c9d9ea').setDepth(6);
    this.windText = text(this, GAME_WIDTH - 266, 92, 'WIND', 12, '#c9d9ea').setDepth(6);
    this.windInfo = text(this, GAME_WIDTH - 200, 110, '', 12, '#ffffff', { fontStyle: 'normal' }).setDepth(6);
    this.bannerText = text(this, GAME_WIDTH / 2, 200, '', 40, '#ffffff', {
      backgroundColor: 'rgba(11,37,69,0.92)',
      padding: { x: 24, y: 12 },
      align: 'center',
    })
      .setOrigin(0.5)
      .setDepth(8);
    this.toastText = text(this, GAME_WIDTH / 2, 24, '', 17, '#ffffff', {
      backgroundColor: 'rgba(11,37,69,0.9)',
      padding: { x: 14, y: 8 },
    })
      .setOrigin(0.5, 0)
      .setDepth(7)
      .setAlpha(0);
    text(
      this,
      GAME_WIDTH / 2,
      GAME_HEIGHT - 26,
      say('Mouse to aim · hold SPACE or RIGHT MOUSE to hold your breath · CLICK to fire', 'Drag anywhere to aim · BREATH steadies the sight · FIRE to shoot'),
      15,
      '#c9d9ea',
    )
      .setOrigin(0.5)
      .setDepth(6);
    this.boardText = text(this, GAME_WIDTH - 236, 150, '', 14, '#ffffff', { lineSpacing: 6 }).setDepth(6);

    const hr = Math.round(this.skier.hr);
    this.bannerText.setText(`${this.stance === 'prone' ? 'PRONE' : 'STANDING'}\nHeart rate ${hr} bpm`);
    if (this.toast) {
      this.toastText.setText(this.toast).setAlpha(1);
      this.tweens.add({ targets: this.toastText, alpha: 0, delay: 4000, duration: 600 });
    }

    const kb = this.input.keyboard!;
    this.spaceKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    kb.on('keydown', this.onKey, this);
    this.input.on('pointerdown', this.onPointerDown, this);
    if (TOUCH) this.input.on('pointermove', this.onDrag, this);
    this.touch = touchPads(this);
    this.game.events.on('blur', this.onBlur, this);
    this.events.on('resume', this.onResume, this);
    this.events.once('shutdown', () => {
      kb.off('keydown', this.onKey, this);
      this.input.off('pointerdown', this.onPointerDown, this);
      this.input.off('pointermove', this.onDrag, this);
      this.game.events.off('blur', this.onBlur, this);
      this.events.off('resume', this.onResume, this);
      this.input.setDefaultCursor('default');
    });
  }

  private targetX(i: number): number {
    return GAME_WIDTH / 2 + (i - 2) * TARGET_SPACING;
  }

  private buildBackdrop(): void {
    ensureGradient(this, 'range-sky', [
      [0, '#7aa6dc'],
      [0.4, '#cfe0f2'],
      [1, '#eef4fa'],
    ]);
    this.add.image(0, 0, 'range-sky').setOrigin(0).setDisplaySize(GAME_WIDTH, GAME_HEIGHT);
    const g = this.add.graphics();
    drawForest(g, 120, 200, 30, 110, 0x2c5a45, 1);
    drawForest(g, 40, 215, 24, 80, 0x1f4d3a, 1);
    g.fillStyle(0xe8eff7, 1).fillRect(0, 205, GAME_WIDTH, GAME_HEIGHT - 205);
    g.fillStyle(0xdbe5f0, 1).fillRect(0, 480, GAME_WIDTH, GAME_HEIGHT - 480);
    g.fillStyle(0x3b4a3f, 1).fillRoundedRect(GAME_WIDTH / 2 - 485, TARGET_Y - 128, 970, 256, 14);
    g.fillStyle(0xf7f7f2, 1).fillRoundedRect(GAME_WIDTH / 2 - 465, TARGET_Y - 108, 930, 216, 8);
    for (let i = 0; i < SHOTS; i++) {
      const x = this.targetX(i);
      g.fillStyle(0x111111, 1).fillCircle(x, TARGET_Y, DISC_R);
      if (this.stance === 'prone') g.lineStyle(1.5, 0x3a3a3a, 1).strokeCircle(x, TARGET_Y, PRONE_R);
      text(this, x, TARGET_Y + 84, String(i + 1), 18, '#3b4a3f').setOrigin(0.5);
    }
    g.fillStyle(0xfecc02, 1).fillRect(GAME_WIDTH / 2 - 485, TARGET_Y - 160, 90, 30);
    const lane = this.practice ? 'PRACTICE' : `LANE ${((this.race.player.bib - 1) % 30) + 1}`;
    text(this, GAME_WIDTH / 2 - 440, TARGET_Y - 145, lane, 15, '#0b2545').setOrigin(0.5);
  }

  private ensureVignette(): void {
    if (this.textures.exists('vignette')) return;
    const w = GAME_WIDTH;
    const h = GAME_HEIGHT;
    const tex = this.textures.createCanvas('vignette', w, h);
    if (!tex) return;
    const ctx = tex.getContext();
    ctx.fillStyle = 'rgba(4, 14, 26, 0.92)';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-out';
    const r = VIGNETTE_R / 2;
    const grad = ctx.createRadialGradient(w / 2, h / 2, r * 0.82, w / 2, h / 2, r);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
    ctx.fill();
    tex.refresh();
  }

  private onKey(ev: KeyboardEvent): void {
    if (ev.repeat) return;
    if (ev.code === 'Escape' || ev.code === 'KeyP') {
      openPause(this, this.practice ? { practice: true } : { restart: restartSkiEvent });
      return;
    }
    if (ev.code === 'KeyM') toggleMute();
    if (ev.code === 'KeyF') this.shoot();
    if (this.practice && this.phase === 'done') {
      if (ev.code === 'KeyT') this.nextPracticeRound(this.stance === 'prone' ? 'standing' : 'prone');
      if (ev.code === 'Enter') this.nextPracticeRound(this.stance);
    }
  }

  private onBlur(): void {
    if (this.scene.isActive()) openPause(this, this.practice ? { practice: true } : { restart: restartSkiEvent });
  }

  private onResume(): void {
    this.input.setDefaultCursor('none');
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (pointer.button !== 0) return;
    if (this.practice && this.phase === 'done') {
      this.nextPracticeRound(this.stance);
      return;
    }
    if (TOUCH) this.finger = { id: pointer.id, x: pointer.x, y: pointer.y };
    else this.shoot();
  }

  private onDrag(pointer: Phaser.Input.Pointer): void {
    if (!pointer.isDown || pointer.id !== this.finger?.id) return;
    this.aimTarget.x = Phaser.Math.Clamp(this.aimTarget.x + pointer.x - this.finger.x, 0, GAME_WIDTH);
    this.aimTarget.y = Phaser.Math.Clamp(this.aimTarget.y + pointer.y - this.finger.y, 0, GAME_HEIGHT);
    this.finger.x = pointer.x;
    this.finger.y = pointer.y;
  }

  private shoot(): void {
    if (this.phase === 'arrive') this.pendingShot = true;
    else this.fire();
  }

  private nextPracticeRound(stance: Stance): void {
    if (!this.practice) return;
    this.scene.restart({ practice: { ...this.practice, stance } } satisfies RangeSceneData);
  }

  private practiceSession(): PracticeSession {
    return (this.registry.get('practiceSession') as PracticeSession | undefined) ?? { shots: 0, hits: 0 };
  }

  private fire(): void {
    if (this.phase !== 'aim' || this.elapsed < this.cooldownUntil || this.shots >= SHOTS) return;
    this.shots++;
    this.cooldownUntil = this.elapsed + 0.55;
    const drift = this.windDrift();
    const impact = { x: this.aim.x + drift + gauss() * 1.8, y: this.aim.y + gauss() * 1.8 };
    sfx.shot();
    this.recoil.v -= this.feel.recoil * 7;
    this.cameras.main.shake(90, 0.003);

    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < SHOTS; i++) {
      const d = Math.hypot(impact.x - this.targetX(i), impact.y - TARGET_Y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    const hit = bestD <= this.feel.hitRadius && !this.hits[best];
    this.results.push(hit);
    if (hit) {
      this.hits[best] = true;
      this.tweens.add({ targets: this.flaps[best], scale: 1, duration: 120, delay: 70, ease: 'Back.easeOut' });
      sfx.hit();
    } else {
      this.misses++;
      const onDisc = bestD <= DISC_R && !this.hits[best];
      this.impacts.fillStyle(onDisc ? 0x8a8a8a : 0x555555, 1).fillCircle(impact.x, impact.y, 3.2);
      sfx.miss();
    }
    if (this.shots === SHOTS) this.time.delayedCall(450, () => this.finishStage());
  }

  private windDrift(): number {
    return this.wind.speed * this.wind.dir * 6 * (1 + 0.3 * Math.sin(this.elapsed * 0.7));
  }

  private finishStage(): void {
    this.phase = 'done';
    const hitsCount = SHOTS - this.misses;
    const plural = this.misses > 1 ? 's' : '';
    let detail: string;
    if (this.practice) {
      const session = this.practiceSession();
      session.shots += SHOTS;
      session.hits += hitsCount;
      this.registry.set('practiceSession', session);
      recordPracticeBout(this.stance, hitsCount, SHOTS);
      const other = this.stance === 'prone' ? 'standing' : 'prone';
      detail = `${this.legTime.toFixed(1)} s · session ${session.hits}/${session.shots}\n${say(`Click or Enter: again · T: ${other} · Esc: menu`, 'Tap for another round')}`;
    } else if (this.race.timePenalty) {
      detail = `+${this.misses * PENALTY_SECONDS} s penalty`;
    } else {
      detail = `${this.misses} penalty loop${plural}`;
    }
    const headline = this.misses === 0 ? 'CLEAN!  5 / 5' : `${hitsCount} / 5`;
    this.bannerText
      .setText(this.misses === 0 && !this.practice ? headline : `${headline}\n${detail}`)
      .setFontSize(this.practice ? 30 : 40)
      .setColor(this.misses === 0 ? '#7CFC9A' : '#ffffff')
      .setAlpha(1)
      .setVisible(true);
    if (this.misses === 0) sfx.fanfare();
    if (this.practice) this.input.setDefaultCursor('default');
    else this.time.delayedCall(1700, () => this.leave());
  }

  private leave(): void {
    this.legTime += EXIT_SECONDS;
    this.race.advance(EXIT_SECONDS);
    this.race.completeLeg(this.legTime, this.misses);
    const standings = this.race.standingsAt(this.race.legIndex - 1);
    const me = standings.find((s) => s.competitor.isPlayer)!;
    const leader = standings[0];
    const penalty = this.race.timePenalty && this.misses ? ` (+${this.misses * PENALTY_SECONDS} s)` : '';
    const shooting = `Shooting ${this.leg.index + 1}: ${SHOTS - this.misses}/5${penalty}`;
    const toast =
      me.rank === 1
        ? `${shooting} · ${this.race.player.name} leads the race!`
        : `${shooting} · ${ordinal(me.rank)} ${formatGap(me.gap)} · Leader: ${leader.competitor.name} (${leader.competitor.nation})`;
    this.cameras.main.fadeOut(300, 11, 37, 69);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Ski', { toast }));
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    this.elapsed += dt;
    const sk = this.skier;
    if (this.phase !== 'done') this.touch.show(PADS);
    else if (!this.practice) this.touch.show([]);
    else this.touch.show([{ key: 'KeyT', label: this.stance === 'prone' ? 'STAND' : 'PRONE', at: 'right' }]);

    if (this.phase !== 'done') {
      this.legTime += dt;
      if (!this.practice) this.race.advance(dt);
    }
    recoverAtRange(sk, dt);

    if (this.phase === 'arrive' && (this.elapsed > ARRIVE_SECONDS || (this.pendingShot && this.elapsed >= READY_AFTER))) {
      this.phase = 'aim';
      this.tweens.add({ targets: this.bannerText, alpha: 0, duration: 250, onComplete: () => this.bannerText.setVisible(false) });
    }

    this.updateSway(dt);
    if (this.pendingShot && this.phase === 'aim') {
      this.pendingShot = false;
      this.fire();
    }
    this.draw();
  }

  private updateSway(dt: number): void {
    const sk = this.skier;
    const feel = this.feel;
    const t = this.elapsed;
    const hrF = Phaser.Math.Clamp((sk.hr - 60) / 110, 0.15, 1.3);

    const pointer = this.input.activePointer;
    const k = 1 - Math.exp(-dt / 0.1);
    const target = TOUCH ? this.aimTarget : { x: pointer.worldX, y: pointer.worldY };
    this.aimBase.x += (target.x - this.aimBase.x) * k;
    this.aimBase.y += (target.y - this.aimBase.y) * k;

    const wantsHold = this.spaceKey.isDown || pointer.rightButtonDown();
    const gasping = t < this.gaspUntil;
    if (wantsHold && !this.holding && this.air > 0.2 && !gasping) {
      this.holding = true;
      this.holdTime = 0;
    }
    if (!wantsHold && this.holding) this.holding = false;
    if (this.holding) {
      this.holdTime += dt;
      this.air -= dt / HOLD_SECONDS;
      if (this.air <= 0) {
        this.air = 0;
        this.holding = false;
        this.gaspUntil = t + 1.3;
      }
    } else {
      this.holdTime = 0;
      this.air = Math.min(1, this.air + dt * 0.3);
    }
    this.holdBlend += ((this.holding ? 1 : 0) - this.holdBlend) * (1 - Math.exp(-dt / 0.5));

    const breathPeriod = (4.4 - 1.8 * hrF) * (gasping ? 0.5 : 1);
    if (!this.holding) this.breathPhase += (dt * Math.PI * 2) / breathPeriod;
    const breathAmp = feel.breath * (gasping ? 2 : 1) * (1 - this.holdBlend);
    const breathY = breathAmp * Math.sin(this.breathPhase);
    const breathX = breathAmp * 0.25 * Math.sin(this.breathPhase + 0.8);

    const bodyAmp = feel.body * (0.55 + 0.6 * hrF) * (1 - 0.45 * this.holdBlend);
    const bx = bodyAmp * (0.6 * Math.sin(1.7 * t + 0.4) + 0.4 * Math.sin(0.73 * t + 2.1) + 0.25 * Math.sin(3.1 * t));
    const by = bodyAmp * 0.75 * (0.55 * Math.sin(1.31 * t + 1.2) + 0.45 * Math.sin(0.57 * t) + 0.2 * Math.sin(2.7 * t + 0.5));

    const strain = Math.max(0, this.holdTime - STRAIN_AFTER);
    const fatigue = this.skier.energy < 30 ? (30 - this.skier.energy) / 30 : 0;
    const tremor = feel.body * (strain * 0.9 + fatigue * 0.25);
    const tx = tremor * (0.6 * Math.sin(23 * t) + 0.4 * Math.sin(31 * t + 1));
    const ty = tremor * (0.6 * Math.sin(19 * t + 2) + 0.4 * Math.sin(29 * t));

    if (t >= this.nextBeatAt) {
      this.nextBeatAt = t + 60 / sk.hr;
      this.heart.vy += feel.heart * hrF * 14;
      this.heart.vx += (Math.random() - 0.5) * feel.heart * hrF * 8;
      this.beatPulse = 1;
      if (this.phase !== 'done') sfx.heartbeat(Phaser.Math.Clamp((sk.hr - 90) / 300, 0.03, 0.3));
    }
    this.beatPulse = Math.max(0, this.beatPulse - dt * 5);
    this.heart.vx += (-180 * this.heart.x - 14 * this.heart.vx) * dt;
    this.heart.vy += (-180 * this.heart.y - 14 * this.heart.vy) * dt;
    this.heart.x += this.heart.vx * dt;
    this.heart.y += this.heart.vy * dt;
    this.recoil.v += (-90 * this.recoil.y - 11 * this.recoil.v) * dt;
    this.recoil.y += this.recoil.v * dt;

    this.aim.x = this.aimBase.x + bx + breathX + tx + this.heart.x;
    this.aim.y = this.aimBase.y + by + breathY + ty + this.heart.y + this.recoil.y;
    this.breathDisplay = breathAmp > 0 ? breathY / feel.breath : 0;
  }

  private draw(): void {
    this.dyn.clear();
    const f = this.flags.clear();
    [-260, 0, 260].forEach((dx, i) => this.drawWindFlag(f, GAME_WIDTH / 2 + dx, 132, i));

    this.vignette.setPosition(this.aim.x, this.aim.y);
    const s = this.sight.clear();
    const ringColor = this.phase === 'aim' ? 0x0b0b0b : 0x666666;
    s.lineStyle(3, ringColor, 0.95).strokeCircle(this.aim.x, this.aim.y, SIGHT_R);
    s.lineStyle(1.5, 0xfecc02, 0.8).strokeCircle(this.aim.x, this.aim.y, SIGHT_R + 3);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      s.lineStyle(2, 0xfecc02, 0.9).lineBetween(
        this.aim.x + dx * (SIGHT_R + 8),
        this.aim.y + dy * (SIGHT_R + 8),
        this.aim.x + dx * (SIGHT_R + 22),
        this.aim.y + dy * (SIGHT_R + 22),
      );
    }
    s.fillStyle(0xff3b3b, 0.55).fillCircle(this.aim.x, this.aim.y, 1.6);

    this.drawHud();
  }

  private liveWind(): number {
    return this.windDrift() / 6;
  }

  private drawWindFlag(g: Phaser.GameObjects.Graphics, x: number, y: number, index: number): void {
    const t = this.elapsed + index * 0.37;
    const live = this.liveWind();
    const strength = Math.min(1, Math.abs(live) / 3.5);
    const dir = live < 0 ? -1 : 1;
    const len = 44 + strength * 76;
    const height = 26;
    const droop = (1 - strength) * 34;
    const flutter = (f: number) => Math.sin(t * (5 + strength * 6) - f * 5) * (2 + strength * 5) * f;
    const top = (f: number): [number, number] => [x + dir * len * f, y + droop * f + flutter(f)];
    const bottom = (f: number): [number, number] => [x + dir * len * f * 0.96, y + height * (1 - 0.35 * f) + droop * f * 1.15 + flutter(f)];

    g.fillStyle(0x0b2545, 0.35).fillRect(x - 3, y - 4, 6, 76);
    g.lineStyle(4, 0xe8edf2, 1).lineBetween(x, y - 4, x, y + 70);
    g.fillStyle(0xfecc02, 1).fillCircle(x, y - 6, 4);
    const stripes = 4;
    const steps = 3;
    for (let k = 0; k < stripes; k++) {
      g.fillStyle(k % 2 === 0 ? 0xff5a00 : 0xffffff, 1).beginPath();
      const pts: [number, number][] = [];
      for (let j = 0; j <= steps; j++) pts.push(top((k + j / steps) / stripes));
      for (let j = steps; j >= 0; j--) pts.push(bottom((k + j / steps) / stripes));
      g.moveTo(pts[0][0], pts[0][1]);
      for (const [px, py] of pts.slice(1)) g.lineTo(px, py);
      g.closePath().fillPath();
    }
    g.lineStyle(1.5, 0x0b2545, 0.5).strokePoints([...Array.from({ length: 9 }, (_, j) => top(j / 8)), ...Array.from({ length: 9 }, (_, j) => bottom((8 - j) / 8))].map(([px, py]) => new Phaser.Math.Vector2(px, py)), true);
  }

  private drawWindGauge(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    const width = 150;
    const mid = x + width / 2;
    const live = this.liveWind();
    const fill = (Math.min(1, Math.abs(live) / 4.5) * width) / 2;
    const color = this.wind.speed < 1.2 ? 0x7cfc9a : this.wind.speed < 2.4 ? 0xffd43b : 0xff922b;
    g.fillStyle(0x23466e, 1).fillRoundedRect(x, y, width, 14, 5);
    if (fill > 1) {
      const end = mid + Math.sign(live) * fill;
      g.fillStyle(color, 1).fillRect(Math.min(mid, end), y + 2, Math.abs(end - mid), 10);
      g.fillTriangle(end, y - 2, end, y + 16, end + Math.sign(live) * 9, y + 7);
    }
    g.fillStyle(0xffffff, 0.8).fillRect(mid - 1, y - 3, 2, 20);
    const side = this.wind.dir > 0 ? 'right →' : '← left';
    this.windInfo
      .setText(this.wind.speed < 0.3 ? 'calm' : `${this.wind.speed.toFixed(1)} m/s · pushes shots ${side}`)
      .setColor(this.wind.speed < 1.2 ? '#c9d9ea' : this.wind.speed < 2.4 ? '#ffe066' : '#ffb26b')
      .setPosition(x, y + 18);
  }

  private drawHud(): void {
    const g = this.hud.clear();
    const sk = this.skier;

    g.fillStyle(0x0b2545, 0.9).fillRoundedRect(20, 16, 330, 106, 12);
    if (this.practice) {
      const session = this.practiceSession();
      this.clockText.setText(`${this.legTime.toFixed(1)} s`);
      this.rangeText.setText(session.shots ? `Session ${session.hits}/${session.shots} hits` : 'Practice round');
    } else {
      this.clockText.setText(formatTime(this.race.playerElapsed));
      this.rangeText.setText(`Range time ${this.legTime.toFixed(1)} s`);
    }

    const rx = GAME_WIDTH - 290;
    g.fillStyle(0x0b2545, 0.9).fillRoundedRect(rx, 16, 270, 112, 12);
    const r = 10 * (1 + this.beatPulse * 0.3);
    g.fillStyle(sk.hr > 160 ? 0xff4d4d : 0xff8787, 1);
    g.fillCircle(rx + 34 - r * 0.5, 42 - r * 0.2, r * 0.6);
    g.fillCircle(rx + 34 + r * 0.5, 42 - r * 0.2, r * 0.6);
    g.fillTriangle(rx + 34 - r * 1.08, 42, rx + 34 + r * 1.08, 42, rx + 34, 42 + r * 1.1);
    this.hrText.setText(`${Math.round(sk.hr)} bpm`).setPosition(rx + 56, 28);

    this.breathText.setPosition(rx + 24, 66);
    const bx = rx + 90;
    g.fillStyle(0x23466e, 1).fillRoundedRect(bx, 66, 150, 14, 5);
    const airColor = this.elapsed < this.gaspUntil ? 0xff6b6b : this.holding ? (this.holdTime > STRAIN_AFTER ? 0xff922b : 0x74c0fc) : 0xa5d8ff;
    g.fillStyle(airColor, 1).fillRoundedRect(bx, 66, Math.max(3, 150 * this.air), 14, 5);
    g.fillStyle(0xffffff, 0.6).fillRect(bx + 150 * 0.2, 66, 1.5, 14);
    this.windText.setPosition(rx + 24, 92);
    this.drawWindGauge(g, bx, 92);

    const cx = GAME_WIDTH / 2 - 100;
    const cy = GAME_HEIGHT - 72;
    g.fillStyle(0x0b2545, 0.9).fillRoundedRect(cx - 20, cy - 26, 240, 52, 12);
    for (let i = 0; i < SHOTS; i++) {
      const x = cx + i * 44;
      if (i < this.shots) {
        g.fillStyle(this.results[i] ? 0x51cf66 : 0xff6b6b, 1).fillCircle(x + 9, cy, 10);
      } else {
        g.fillStyle(0xd4a52c, 1).fillRoundedRect(x + 2, cy - 14, 14, 28, { tl: 7, tr: 7, bl: 2, br: 2 });
        g.fillStyle(0x8a6a1a, 1).fillRect(x + 2, cy + 8, 14, 6);
      }
    }

    this.drawAthlete(g, 20, GAME_HEIGHT - 190);
    if (!this.practice) this.updateBoard(g);
  }

  private drawAthlete(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    g.fillStyle(0x0b2545, 0.9).fillRoundedRect(x, y, 250, 170, 12);
    const look = NATIONS.SWE;
    const b = this.breathDisplay;
    const swayY = (this.aim.y - this.aimBase.y) * 0.06;
    const limb = (x1: number, y1: number, x2: number, y2: number, w: number, c: number) => {
      g.lineStyle(w, c, 1).lineBetween(x1, y1, x2, y2);
      g.fillStyle(c, 1).fillCircle(x1, y1, w / 2).fillCircle(x2, y2, w / 2);
    };
    if (this.stance === 'prone') {
      g.fillStyle(0x2f6f4f, 1).fillRect(x + 14, y + 118, 222, 10);
      limb(x + 30, y + 112, x + 100, y + 110, 9, 0x174a8b);
      limb(x + 100, y + 110, x + 150, y + 102 - b * 2, 13, look.suit);
      g.fillStyle(look.suit, 1).fillEllipse(x + 128, y + 104 - b * 2, 46, 16 + b * 5);
      g.fillStyle(0xf1c7a5, 1).fillCircle(x + 166, y + 92 - b * 2, 8);
      g.fillStyle(look.accent, 1).slice(x + 166, y + 92 - b * 2, 8.5, Math.PI, 0, false).fillPath();
      limb(x + 150, y + 102, x + 160, y + 116, 6, look.suit);
      limb(x + 128, y + 92 - b * 1.5 + swayY, x + 232, y + 88 + swayY, 5, 0x4a2e1c);
    } else {
      limb(x + 110, y + 152, x + 112, y + 104, 9, 0x174a8b);
      limb(x + 130, y + 152, x + 118, y + 104, 9, shade(0x174a8b, 0.75));
      limb(x + 114, y + 104, x + 118, y + 64 - b * 2, 14, look.suit);
      g.fillStyle(look.suit, 1).fillEllipse(x + 117, y + 80 - b * 2, 22 + b * 4, 34);
      g.fillStyle(0xf1c7a5, 1).fillCircle(x + 124, y + 50 - b * 2, 9);
      g.fillStyle(look.accent, 1).slice(x + 124, y + 50 - b * 2, 9.5, Math.PI, 0, false).fillPath();
      limb(x + 104, y + 68 - b * 1.5 + swayY, x + 222, y + 64 + swayY, 5, 0x4a2e1c);
      limb(x + 116, y + 68 - b * 2, x + 136, y + 76, 6, look.suit);
      limb(x + 136, y + 76, x + 140, y + 66 + swayY, 6, look.suit);
    }
    const state =
      this.elapsed < this.gaspUntil
        ? 'Gasping for air!'
        : this.holding
          ? this.holdTime > STRAIN_AFTER
            ? 'Shaking! Breathe!'
            : 'Holding breath'
          : 'Breathing';
    this.athleteLabel ??= text(this, x + 125, y + 18, '', 14, '#fecc02').setOrigin(0.5).setDepth(6);
    this.athleteLabel.setText(state);
  }

  private updateBoard(g: Phaser.GameObjects.Graphics): void {
    const rangeLeg = this.race.legIndex;
    const done = this.race.competitors
      .filter((c) => !c.isPlayer)
      .map((c) => ({ c, pos: this.race.positionOf(c) }))
      .filter(({ pos }) => pos.legIndex > rangeLeg)
      .map(({ c }) => ({ c, at: c.startOffset + this.race.cumulative(c, rangeLeg) }))
      .sort((a, b) => b.at - a.at)
      .slice(0, 6);
    const x = GAME_WIDTH - 250;
    const y = 146;
    if (done.length === 0) {
      this.boardText.setText('');
      return;
    }
    g.fillStyle(0x0b2545, 0.85).fillRoundedRect(x - 10, y - 8, 240, 30 + done.length * 22, 10);
    const lines = [`SHOOTING ${this.leg.index + 1}: LATEST`];
    done.forEach(({ c }, i) => {
      const m = c.misses[this.leg.index];
      lines.push(`      ${shortName(c.name).padEnd(11)} ${'●'.repeat(5 - m)}${'○'.repeat(m)}`);
      drawFlag(g, c.nation, x, y + 24 + i * 22, 22, 14);
    });
    this.boardText.setText(lines.join('\n')).setPosition(x, y);
  }
}
