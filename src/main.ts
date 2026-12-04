import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from './config';
import { CurlingScene } from './scenes/CurlingScene';
import { InterimScene } from './scenes/InterimScene';
import { MenuScene } from './scenes/MenuScene';
import { MonobobScene } from './scenes/MonobobScene';
import { PauseScene } from './scenes/PauseScene';
import { RangeScene } from './scenes/RangeScene';
import { RecordsScene } from './scenes/RecordsScene';
import { ResultsScene } from './scenes/ResultsScene';
import { SkatingScene } from './scenes/SkatingScene';
import { SkiJumpScene } from './scenes/SkiJumpScene';
import { SkiScene } from './scenes/SkiScene';
import { SlalomScene } from './scenes/SlalomScene';
import { StandingsScene } from './scenes/StandingsScene';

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
  scene: [
    MenuScene,
    SkiScene,
    RangeScene,
    SkiJumpScene,
    SkatingScene,
    SlalomScene,
    CurlingScene,
    MonobobScene,
    InterimScene,
    ResultsScene,
    StandingsScene,
    RecordsScene,
    PauseScene,
  ],
});

if (import.meta.env.DEV) (window as unknown as { game: Phaser.Game }).game = game;
