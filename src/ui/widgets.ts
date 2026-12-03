import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { FONT } from '../config';

export function text(
  scene: Phaser.Scene,
  x: number,
  y: number,
  value: string,
  size: number,
  color = '#ffffff',
  style: Phaser.Types.GameObjects.Text.TextStyle = {},
): Phaser.GameObjects.Text {
  return scene.add.text(x, y, value, {
    fontFamily: FONT,
    fontSize: `${size}px`,
    color,
    fontStyle: 'bold',
    resolution: 2,
    ...style,
  });
}

export interface Button {
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  setSelected(selected: boolean): void;
  setVisible(visible: boolean): void;
}

export function button(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  value: string,
  onClick: () => void,
  opts: { size?: number; primary?: boolean } = {},
): Button {
  const base = opts.primary ? 0xfecc02 : 0x173a63;
  const hover = opts.primary ? 0xffe066 : 0x24558c;
  const selectedColor = 0x1d5fb4;
  const textColor = opts.primary ? '#0b2545' : '#ffffff';
  let selected = false;
  const bg = scene.add.rectangle(x, y, width, height, base, 1).setStrokeStyle(2, 0xffffff, 0.35);
  const label = text(scene, x, y, value, opts.size ?? 20, textColor).setOrigin(0.5);
  bg.setInteractive({ useHandCursor: true });
  const paint = (over: boolean) => {
    const fill = selected ? selectedColor : over ? hover : base;
    bg.setFillStyle(fill, 1);
    bg.setStrokeStyle(selected ? 3 : 2, selected ? 0xfecc02 : 0xffffff, selected ? 1 : 0.35);
  };
  bg.on('pointerover', () => paint(true));
  bg.on('pointerout', () => paint(false));
  bg.on('pointerdown', () => {
    sfx.click();
    onClick();
  });
  return {
    bg,
    label,
    setSelected(value: boolean) {
      selected = value;
      paint(false);
    },
    setVisible(visible: boolean) {
      bg.setVisible(visible);
      label.setVisible(visible);
    },
  };
}
