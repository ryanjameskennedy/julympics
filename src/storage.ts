import { DEFAULT_PLAYER_NAME } from './config';
import type { Category } from './data/athletes';
import type { NationCode } from './data/nations';
import { EVENTS, type EventId } from './events/events';
import { BEST_TWO_JUMPS } from './online/rules';
import type { DifficultyId, FormatId, Stance } from './race/race';

const PREFIX = 'julympics.';
const MAX_HISTORY = 400;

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

function remove(key: string): void {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    return;
  }
}

export type MenuChoice = EventId | 'julympics';

export interface Settings {
  choice: MenuChoice;
  format: FormatId;
  difficulty: DifficultyId;
  category: Category;
  name: string;
}

const DEFAULT_SETTINGS: Settings = { choice: 'julympics', format: 'sprint', difficulty: 'training', category: 'women', name: DEFAULT_PLAYER_NAME };

const PREVIOUS_DEFAULT_NAME = 'Malva Bark';

export function loadSettings(): Settings {
  const stored = read<Partial<Settings>>('settings', {});
  const merged = { ...DEFAULT_SETTINGS, ...stored };
  if (!merged.name?.trim() || merged.name === PREVIOUS_DEFAULT_NAME) merged.name = DEFAULT_PLAYER_NAME;
  return merged;
}

export function saveSettings(settings: Settings): void {
  write('settings', settings);
}

export interface ResultRecord {
  date: string;
  name: string;
  event: EventId;
  variant: string;
  difficulty: DifficultyId;
  category: Category;
  rank: number;
  field: number;
  score: number;
  dnf?: boolean;
  misses: number[];
  winner: string;
  winnerNation: NationCode;
  norwayBeaten: boolean;
  championship?: boolean;
}

type StoredRecord = Partial<ResultRecord> & { format?: FormatId; time?: number };

export function loadHistory(): ResultRecord[] {
  return read<StoredRecord[]>('history', []).map((r) => ({
    date: r.date ?? new Date(0).toISOString(),
    name: r.name ?? DEFAULT_PLAYER_NAME,
    event: r.event ?? 'biathlon',
    variant: r.variant ?? r.format ?? 'sprint',
    difficulty: r.difficulty ?? 'training',
    category: r.category ?? 'women',
    rank: r.rank ?? 0,
    field: r.field ?? 0,
    score: r.score ?? r.time ?? 0,
    dnf: r.dnf,
    misses: r.misses ?? [],
    winner: r.winner ?? '',
    winnerNation: r.winnerNation ?? 'NOR',
    norwayBeaten: r.norwayBeaten ?? false,
    championship: r.championship,
  }));
}

export function addRecord(record: ResultRecord): void {
  const history = loadHistory();
  history.push(record);
  write('history', history.slice(-MAX_HISTORY));
}

export function removeImpossibleJumps(): void {
  const history = loadHistory();
  const possible = history.filter((r) => r.event !== 'skijump' || r.score <= BEST_TWO_JUMPS);
  if (possible.length < history.length) write('history', possible);
}

export function renameLastRecord(name: string): void {
  const history = loadHistory();
  const last = history.at(-1);
  if (!last) return;
  last.name = name;
  write('history', history);
}

export interface Best {
  score: number;
  rank: number;
  holder: string;
}

export function bestFor(event: EventId, variant: string, difficulty: DifficultyId, history = loadHistory()): Best | null {
  const races = history.filter((r) => r.event === event && r.variant === variant && r.difficulty === difficulty && !r.dnf);
  if (races.length === 0) return null;
  const higher = EVENTS[event].unit === 'points';
  const top = races.reduce((a, b) => ((higher ? b.score > a.score : b.score < a.score) ? b : a));
  return { score: top.score, rank: Math.min(...races.map((r) => r.rank)), holder: top.name };
}

export interface ChampionshipRecord {
  date: string;
  name: string;
  difficulty: DifficultyId;
  category?: Category;
  rank: number;
  medals?: [gold: number, silver: number, bronze: number];
  winner: string;
  winnerNation: NationCode;
}

export function loadChampionships(): ChampionshipRecord[] {
  return read<ChampionshipRecord[]>('championships', []);
}

export function addChampionship(record: ChampionshipRecord): void {
  write('championships', [...loadChampionships(), record].slice(-100));
}

export function readSaved<T>(key: string): T | null {
  return read<T | null>(key, null);
}

export function writeSaved(key: string, value: unknown): void {
  write(key, value);
}

export function clearSaved(key: string): void {
  remove(key);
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
