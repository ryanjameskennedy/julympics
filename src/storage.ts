import type { DifficultyId, FormatId } from './race/race';

const PREFIX = 'julympics.';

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
}

export function loadSettings(): Settings {
  return read<Settings>('settings', { format: 'sprint', difficulty: 'training' });
}

export function saveSettings(settings: Settings): void {
  write('settings', settings);
}

export function personalBest(format: FormatId, difficulty: DifficultyId): number | null {
  return read<number | null>(`pb.${format}.${difficulty}`, null);
}

export function recordResult(format: FormatId, difficulty: DifficultyId, time: number): boolean {
  const best = personalBest(format, difficulty);
  if (best === null || time < best) {
    write(`pb.${format}.${difficulty}`, time);
    return true;
  }
  return false;
}

export function bestRank(format: FormatId, difficulty: DifficultyId): number | null {
  return read<number | null>(`rank.${format}.${difficulty}`, null);
}

export function recordRank(format: FormatId, difficulty: DifficultyId, rank: number): void {
  const best = bestRank(format, difficulty);
  if (best === null || rank < best) write(`rank.${format}.${difficulty}`, rank);
}
