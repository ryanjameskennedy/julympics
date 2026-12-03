import { DEFAULT_PLAYER_NAME } from './config';
import type { NationCode } from './data/nations';
import type { DifficultyId, FormatId, Stance } from './race/race';

const PREFIX = 'julympics.';
const MAX_HISTORY = 300;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    return;
  }
}

export interface Settings {
  format: FormatId;
  difficulty: DifficultyId;
  name: string;
}

const DEFAULT_SETTINGS: Settings = { format: 'sprint', difficulty: 'training', name: DEFAULT_PLAYER_NAME };

export function loadSettings(): Settings {
  const stored = read<Partial<Settings>>('settings', {});
  const merged = { ...DEFAULT_SETTINGS, ...stored };
  if (!merged.name?.trim()) merged.name = DEFAULT_PLAYER_NAME;
  return merged;
}

export function saveSettings(settings: Settings): void {
  write('settings', settings);
}

export interface RaceRecord {
  date: string;
  name: string;
  format: FormatId;
  difficulty: DifficultyId;
  rank: number;
  field: number;
  time: number;
  misses: number[];
  winner: string;
  winnerNation: NationCode;
  norwayBeaten: boolean;
}

export function loadHistory(): RaceRecord[] {
  return read<RaceRecord[]>('history', []);
}

export function addRecord(record: RaceRecord): void {
  const history = loadHistory();
  history.push(record);
  write('history', history.slice(-MAX_HISTORY));
}

export interface Best {
  time: number;
  rank: number;
  timeHolder: string;
}

export function bestFor(format: FormatId, difficulty: DifficultyId, history = loadHistory()): Best | null {
  const races = history.filter((r) => r.format === format && r.difficulty === difficulty);
  if (races.length === 0) return null;
  const fastest = races.reduce((a, b) => (b.time < a.time ? b : a));
  return { time: fastest.time, rank: Math.min(...races.map((r) => r.rank)), timeHolder: fastest.name };
}

export type PracticeStats = Record<Stance, { shots: number; hits: number; cleanBouts: number; bouts: number }>;

export function loadPractice(): PracticeStats {
  return read<PracticeStats>('practice', {
    prone: { shots: 0, hits: 0, cleanBouts: 0, bouts: 0 },
    standing: { shots: 0, hits: 0, cleanBouts: 0, bouts: 0 },
  });
}

export function recordPracticeBout(stance: Stance, hits: number, shots: number): void {
  const stats = loadPractice();
  const s = stats[stance];
  s.shots += shots;
  s.hits += hits;
  s.bouts += 1;
  if (hits === shots) s.cleanBouts += 1;
  write('practice', stats);
}
