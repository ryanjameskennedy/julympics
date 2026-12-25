import type Phaser from 'phaser';
import { DEFAULT_PLAYER_NAME, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { cleanName, NAME_LENGTH } from '../online/rules';
import { say } from './touch';
import { button, nameField, text } from './widgets';

export interface SharePrompt {
  close(): void;
}

export function openSharePrompt(scene: Phaser.Scene, name: string, answer: (name: string | null) => void): SharePrompt {
  const top = 170;
  const shade = scene.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x05101c, 0.65).setOrigin(0).setInteractive();
  const g = scene.add.graphics();
  g.fillStyle(0x0b2545, 0.98).fillRoundedRect(320, top, 640, 380, 18);
  g.lineStyle(2, 0xfecc02, 0.8).strokeRoundedRect(320, top, 640, 380, 18);
  const title = text(scene, 640, top + 46, 'Join the shared leaderboard?', 30, '#ffffff').setOrigin(0.5);
  const body = text(
    scene,
    640,
    top + 84,
    'Everyone who opens the game can see your name, results and medals,\nincluding earlier ones saved here under this name.\nA nickname is fine. You can remove them again on the Leaderboard page.',
    16,
    '#e6eef7',
    { align: 'center', fontStyle: 'normal', lineSpacing: 6 },
  ).setOrigin(0.5, 0);
  const label = text(scene, 470, top + 208, 'Show me as', 18, '#9fb8d6').setOrigin(1, 0.5);
  const field = nameField(scene, 640, top + 208, 310, name, NAME_LENGTH, 'Name on the leaderboard');

  const typing = () => document.activeElement === field.input;
  const accept = () => finish(cleanName(field.input.value) || DEFAULT_PLAYER_NAME);
  const refuse = () => finish(null);
  const yes = button(scene, 500, top + 300, 280, 60, say('Yes, share  (Y)', 'Yes, share'), accept, { primary: true, size: 21 });
  const no = button(scene, 800, top + 300, 240, 60, say('No thanks  (N)', 'No thanks'), refuse, { size: 19 });
  const container = scene.add.container(0, 0, [shade, g, title, body, label, yes.bg, yes.label, no.bg, no.label]).setDepth(30);

  const onKey = (ev: KeyboardEvent) => {
    if (ev.repeat || typing()) return;
    if (ev.code === 'KeyY') accept();
    else if (ev.code === 'KeyN' || ev.code === 'Escape') refuse();
  };
  shade.on('pointerdown', () => field.input.blur());
  scene.input.keyboard?.on('keydown', onKey);

  function close(): void {
    scene.input.keyboard?.off('keydown', onKey);
    container.destroy();
    field.dom.destroy();
  }
  function finish(value: string | null): void {
    close();
    answer(value);
  }
  return { close };
}
