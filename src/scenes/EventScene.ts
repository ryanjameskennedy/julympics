import Phaser from 'phaser';
import { toggleMute, unlockAudio } from '../audio/sfx';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { CATEGORY_NAMES } from '../data/athletes';
import { EVENTS, JULYMPICS_ORDER, type EventId } from '../events/events';
import type { ResultSheet } from '../events/sheet';
import { eventsDone, getSession, loadChampionship, type Session } from '../session';
import { button, text } from '../ui/widgets';
import type { InterimData } from './InterimScene';
import { openPause } from './PauseScene';

export abstract class EventScene extends Phaser.Scene {
  protected session!: Session;
  protected elapsed = 0;
  protected intro = false;
  protected ended = false;
  private bigText!: Phaser.GameObjects.Text;
  private subText!: Phaser.GameObjects.Text;
  private toastText!: Phaser.GameObjects.Text;
  private tipText!: Phaser.GameObjects.Text;

  protected setupEvent(): void {
    this.session = getSession();
    this.elapsed = 0;
    this.intro = false;
    this.ended = false;
    this.input.setDefaultCursor('default');
    this.input.keyboard?.clearCaptures();
    this.input.keyboard?.addCapture('SPACE,UP,DOWN,LEFT,RIGHT');

    this.bigText = text(this, GAME_WIDTH / 2, 250, '', 88, '#ffffff', { stroke: '#0b2545', strokeThickness: 10 })
      .setOrigin(0.5)
      .setDepth(40)
      .setVisible(false);
    this.subText = text(this, GAME_WIDTH / 2, 336, '', 24, '#0b2545', {
      backgroundColor: 'rgba(255,255,255,0.88)',
      padding: { x: 14, y: 6 },
      align: 'center',
    })
      .setOrigin(0.5, 0)
      .setDepth(40)
      .setVisible(false);
    this.toastText = text(this, GAME_WIDTH / 2, 130, '', 18, '#ffffff', {
      backgroundColor: 'rgba(11,37,69,0.9)',
      padding: { x: 14, y: 8 },
      align: 'center',
    })
      .setOrigin(0.5, 0)
      .setDepth(41)
      .setAlpha(0);
    this.tipText = text(this, GAME_WIDTH / 2, 600, '', 18, '#0b2545', {
      backgroundColor: 'rgba(255,255,255,0.86)',
      padding: { x: 10, y: 4 },
    })
      .setOrigin(0.5)
      .setDepth(41)
      .setAlpha(0);

    const kb = this.input.keyboard!;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.repeat) return;
      if (ev.code === 'Escape' || ev.code === 'KeyP') this.requestPause();
      else if (ev.code === 'KeyM') toggleMute();
    };
    const onBlur = () => {
      if (this.scene.isActive()) this.requestPause();
    };
    kb.on('keydown', onKey);
    this.game.events.on('blur', onBlur);
    this.events.once('shutdown', () => {
      kb.off('keydown', onKey);
      this.game.events.off('blur', onBlur);
    });
  }

  protected requestPause(): void {
    if (this.ended) return;
    const key = this.scene.key;
    openPause(this, { restart: (scenes) => scenes.start(key, {}) });
  }

  protected get busy(): boolean {
    return this.intro || this.ended || this.scene.isPaused();
  }

  protected showIntro(event: EventId, note: string, onStart: () => void): void {
    this.intro = true;
    const def = EVENTS[event];
    const c = this.add.container(0, 0).setDepth(60);
    const shade = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x05101c, 0.5).setOrigin(0).setInteractive();
    const g = this.add.graphics();
    g.fillStyle(0x0b2545, 0.97).fillRoundedRect(240, 110, 800, 470, 18);
    g.lineStyle(2, 0xfecc02, 0.8).strokeRoundedRect(240, 110, 800, 470, 18);
    const championship = this.session.championship ? loadChampionship() : null;
    const category = CATEGORY_NAMES[this.session.category].toUpperCase();
    const header = championship
      ? `JULYMPICS · ${category} · EVENT ${eventsDone(championship) + 1} OF ${JULYMPICS_ORDER.length}`
      : `SINGLE EVENT · ${category}`;
    const top = text(this, 640, 146, header, 15, '#9fb8d6').setOrigin(0.5);
    const title = text(this, 640, 184, def.name, 38, '#ffffff').setOrigin(0.5);
    const blurb = text(this, 640, 228, def.blurb, 17, '#fecc02').setOrigin(0.5);
    const lines = text(this, 290, 268, def.controls.map((l) => `•  ${l}`).join('\n'), 18, '#e6eef7', {
      fontStyle: 'normal',
      lineSpacing: 10,
      wordWrap: { width: 700 },
    });
    const noteText = text(this, 640, 478, note, 16, '#9fb8d6', { align: 'center' }).setOrigin(0.5);
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      unlockAudio();
      c.destroy();
      this.input.keyboard?.off('keydown-SPACE', start);
      this.input.keyboard?.off('keydown-ENTER', start);
      this.time.delayedCall(80, () => {
        this.intro = false;
        onStart();
      });
    };
    const go = button(this, 640, 530, 260, 52, 'Start  (Space)', start, { primary: true, size: 21 });
    c.add([shade, g, top, title, blurb, lines, noteText, go.bg, go.label]);
    this.input.keyboard?.on('keydown-SPACE', start);
    this.input.keyboard?.on('keydown-ENTER', start);
  }

  protected showBig(main: string, sub = '', color = '#ffffff'): void {
    this.tweens.killTweensOf([this.bigText, this.subText]);
    this.bigText.setText(main).setColor(color).setAlpha(1).setVisible(main !== '');
    this.subText.setText(sub).setAlpha(1).setVisible(sub !== '');
  }

  protected hideBig(delay = 400): void {
    this.tweens.add({ targets: [this.bigText, this.subText], alpha: 0, delay, duration: 400 });
  }

  protected showToast(message: string, seconds = 4): void {
    this.toastText.setText(message);
    this.tweens.killTweensOf(this.toastText);
    this.toastText.setAlpha(1);
    this.tweens.add({ targets: this.toastText, alpha: 0, delay: seconds * 1000, duration: 500 });
  }

  protected showTip(message: string, seconds = 2.5, y = 600): void {
    if (this.tipText.text === message && this.tipText.alpha > 0.5) return;
    this.tipText.setText(message).setY(y);
    this.tweens.killTweensOf(this.tipText);
    this.tipText.setAlpha(1);
    this.tweens.add({ targets: this.tipText, alpha: 0, delay: seconds * 1000, duration: 400 });
  }

  protected panel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, alpha = 0.85): void {
    g.fillStyle(0x0b2545, alpha).fillRoundedRect(x, y, w, h, 12);
  }

  protected finishEvent(sheet: ResultSheet, delay = 2600): void {
    this.ended = true;
    this.time.delayedCall(delay, () => {
      this.cameras.main.fadeOut(500, 11, 37, 69);
      this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Results', { sheet }));
    });
  }

  protected toInterim(data: InterimData, delay = 2200): void {
    this.ended = true;
    this.time.delayedCall(delay, () => {
      this.cameras.main.fadeOut(400, 11, 37, 69);
      this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Interim', data));
    });
  }
}
