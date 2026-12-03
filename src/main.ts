import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from './config';
import { MenuScene } from './scenes/MenuScene';
import { PauseScene } from './scenes/PauseScene';
import { RangeScene } from './scenes/RangeScene';
import { RecordsScene } from './scenes/RecordsScene';
import { ResultsScene } from './scenes/ResultsScene';
import { SkiScene } from './scenes/SkiScene';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: '#0b2545',
  antialias: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  dom: {
    createContainer: true,
  },
  scene: [MenuScene, SkiScene, RangeScene, ResultsScene, RecordsScene, PauseScene],
});

if (import.meta.env.DEV) (window as unknown as { game: Phaser.Game }).game = game;
