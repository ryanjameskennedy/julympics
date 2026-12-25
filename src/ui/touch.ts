import type Phaser from 'phaser';
import { unlockAudio } from '../audio/sfx';
import { EVENTS, type EventId } from '../events/events';

export const TOUCH = window.matchMedia('(pointer: coarse)').matches;

export function say(withKeys: string, withTouch: string): string {
  return TOUCH ? withTouch : withKeys;
}

export function controlsFor(event: EventId): string[] {
  return TOUCH ? EVENTS[event].touch : EVENTS[event].controls;
}

const KEYS = {
  KeyA: ['a', 65],
  KeyD: ['d', 68],
  KeyF: ['f', 70],
  KeyQ: ['q', 81],
  KeyT: ['t', 84],
  Space: [' ', 32],
  Enter: ['Enter', 13],
  Escape: ['Escape', 27],
  ShiftLeft: ['Shift', 16],
  ArrowUp: ['ArrowUp', 38],
  ArrowDown: ['ArrowDown', 40],
} as const;

export type PadKey = keyof typeof KEYS;

export interface Pad {
  key: PadKey;
  label: string;
  at: 'left' | 'right' | 'upper-left' | 'upper-right' | 'pause';
  toggle?: boolean;
}

export interface TouchPads {
  show(pads: Pad[]): void;
  suggest(key: PadKey | null): void;
}

interface LivePad {
  element: HTMLElement;
  release(): void;
}

const PAUSE_PAD: Pad = { key: 'Escape', label: 'II', at: 'pause' };

function sendKey(type: 'keydown' | 'keyup', code: PadKey): void {
  const [key, keyCode] = KEYS[code];
  const event = new KeyboardEvent(type, { code, key, bubbles: true, cancelable: true });
  Object.defineProperty(event, 'keyCode', { value: keyCode });
  window.dispatchEvent(event);
}

function buildPad({ key, label, at, toggle }: Pad, layer: HTMLElement): LivePad {
  const element = document.createElement('div');
  element.className = `pad ${at}${label.length === 1 ? ' big' : ''}`;
  element.textContent = label;
  element.dataset.key = key;
  element.setAttribute('role', 'button');
  element.setAttribute('aria-label', label === 'II' ? 'Pause' : label);
  let finger: number | null = null;
  let down = false;
  const set = (next: boolean) => {
    if (next === down) return;
    down = next;
    element.classList.toggle('on', down);
    sendKey(down ? 'keydown' : 'keyup', key);
  };
  element.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    if (finger !== null) return;
    finger = ev.pointerId;
    set(toggle ? !down : true);
  });
  const lift = (ev: PointerEvent) => {
    if (ev.pointerId !== finger) return;
    finger = null;
    if (!toggle) set(false);
  };
  element.addEventListener('pointerup', lift);
  element.addEventListener('pointercancel', lift);
  layer.append(element);
  return { element, release: () => set(false) };
}

export function touchPads(scene: Phaser.Scene): TouchPads {
  if (!TOUCH) return { show: () => undefined, suggest: () => undefined };
  const layer = document.createElement('div');
  layer.className = 'pads';
  document.body.append(layer);
  const live = new Map<string, LivePad>();
  let paused = false;

  const show = (pads: Pad[]) => {
    const wanted = new Map((paused || !pads.length ? [] : [...pads, PAUSE_PAD]).map((pad) => [`${pad.key} ${pad.at} ${pad.label}`, pad]));
    for (const [id, pad] of live) {
      if (wanted.has(id)) continue;
      live.delete(id);
      pad.release();
      pad.element.remove();
    }
    for (const [id, pad] of wanted) if (!live.has(id)) live.set(id, buildPad(pad, layer));
  };
  const suggest = (key: PadKey | null) => {
    for (const { element } of live.values()) element.classList.toggle('now', element.dataset.key === key);
  };
  const pause = () => {
    show([]);
    paused = true;
    scene.input.keyboard?.resetKeys();
  };
  const resume = () => {
    paused = false;
  };
  const portrait = window.matchMedia('(orientation: portrait)');
  const turned = () => {
    if (portrait.matches && live.size) sendKey('keydown', 'Escape');
  };
  scene.events.on('pause', pause);
  scene.events.on('resume', resume);
  portrait.addEventListener('change', turned);
  scene.events.once('shutdown', () => {
    scene.events.off('pause', pause);
    scene.events.off('resume', resume);
    portrait.removeEventListener('change', turned);
    layer.remove();
  });
  return { show, suggest };
}

export function setupTouch(): void {
  if (!TOUCH) return;
  document.addEventListener('touchend', () => unlockAudio());
  document.addEventListener('contextmenu', (ev) => ev.preventDefault());
}
