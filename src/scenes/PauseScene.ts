import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { say } from '../ui/touch';
import { button, text } from '../ui/widgets';

export type Restart = (scenes: Phaser.Scenes.ScenePlugin) => void;

export interface PauseOptions {
  practice?: boolean;
  restart?: Restart;
}

interface PauseData extends PauseOptions {
  from: string;
}

export function openPause(scene: Phaser.Scene, options: PauseOptions = {}): void {
  if (scene.scene.isPaused() || scene.scene.isActive('Pause')) return;
  scene.scene.pause();
  scene.scene.launch('Pause', { from: scene.scene.key, ...options } satisfies PauseData);
}

export class PauseScene extends Phaser.Scene {
  private from = '';
  private restartFn?: Restart;

  constructor() {
    super('Pause');
  }

  create(data: PauseData): void {
    this.from = data.from;
    this.restartFn = data.restart;
    this.input.setDefaultCursor('default');
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x05101c, 0.6).setOrigin(0).setInteractive();
    const g = this.add.graphics();
    const canRestart = !!this.restartFn;
    const h = canRestart ? 370 : 300;
    const top = GAME_HEIGHT / 2 - h / 2;
    g.fillStyle(0x0b2545, 0.97).fillRoundedRect(GAME_WIDTH / 2 - 220, top, 440, h, 18);
    g.lineStyle(2, 0xfecc02, 0.8).strokeRoundedRect(GAME_WIDTH / 2 - 220, top, 440, h, 18);
    text(this, GAME_WIDTH / 2, top + 48, 'PAUSED', 40, '#ffffff').setOrigin(0.5);

    let y = top + 120;
    button(this, GAME_WIDTH / 2, y, 300, 52, say('Resume  (Esc)', 'Resume'), () => this.resumeGame(), { primary: true, size: 21 });
    if (canRestart) {
      y += 70;
      button(this, GAME_WIDTH / 2, y, 300, 52, say('Restart event  (R)', 'Restart event'), () => this.restart(), { size: 20 });
    }
    y += 70;
    button(this, GAME_WIDTH / 2, y, 300, 52, say('Quit to menu  (Q)', 'Quit to menu'), () => this.quit(), { size: 20 });
    text(this, GAME_WIDTH / 2, y + 56, say('M toggles sound', ''), 14, '#9fb8d6').setOrigin(0.5);

    const kb = this.input.keyboard!;
    kb.on('keydown-ESC', () => this.resumeGame());
    kb.on('keydown-P', () => this.resumeGame());
    kb.on('keydown-Q', () => this.quit());
    if (canRestart) kb.on('keydown-R', () => this.restart());
  }

  private resumeGame(): void {
    this.scene.resume(this.from);
    this.scene.stop();
  }

  private restart(): void {
    this.scene.stop(this.from);
    this.restartFn?.(this.scene);
  }

  private quit(): void {
    this.scene.stop(this.from);
    this.scene.start('Menu');
  }
}
