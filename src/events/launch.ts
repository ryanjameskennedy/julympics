import type Phaser from 'phaser';
import { startRace, type FormatId } from '../race/race';
import { getSession } from '../session';
import { EVENTS, type EventId } from './events';
import { startXcSprint } from './skiFlow';

export function launchEvent(scenes: Phaser.Scenes.ScenePlugin, event: EventId, variant?: string): void {
  const s = getSession();
  if (event === 'biathlon') {
    startRace((variant as FormatId | undefined) ?? 'sprint', s.difficulty, s.name, { category: s.category });
    scenes.start('Ski', {});
  } else if (event === 'xc') {
    startXcSprint();
    scenes.start('Ski', {});
  } else {
    scenes.start(EVENTS[event].scene, {});
  }
}
