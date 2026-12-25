import type { EventId } from '../events/events';
import type { DifficultyId } from '../race/race';
import { renamePlayer } from '../session';
import { loadChampionships, loadHistory, readSaved, renameLastRecord, writeSaved } from '../storage';
import { BATCH_SIZE, cleanName, type Board, type ChampionshipRow, type Latest, type ResultRow, type SharedChampionship, type SharedResult } from './rules';

const SERVER: string = import.meta.env.VITE_LEADERBOARD_URL ?? '';
const KEY = 'sharing';
const TIMEOUT_MS = 8000;

interface Sharing {
  player: string;
  on: boolean;
  name: string;
  since: string;
  sentResults: string;
  sentChampionships: string;
}

export function hasLeaderboard(): boolean {
  return SERVER !== '';
}

function load(): Sharing | null {
  return readSaved<Sharing>(KEY);
}

export function isSharing(): boolean {
  return load()?.on ?? false;
}

export function hasAnswered(): boolean {
  return load() !== null;
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { 'X-Player': load()?.player ?? '' };
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(SERVER + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Leaderboard answered ${response.status}`);
  return (await response.json()) as T;
}

let queue: Promise<unknown> = Promise.resolve();

function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job);
  queue = run.catch(() => undefined);
  return run;
}

async function sendBatches<Row extends { playedAt: number }>(kind: 'results' | 'championships', rows: Row[], sent: (sharing: Sharing, iso: string) => void): Promise<void> {
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE);
    await call('POST', '/results', { [kind]: batch });
    const sharing = load()!;
    sent(sharing, new Date(batch[batch.length - 1].playedAt).toISOString());
    writeSaved(KEY, sharing);
  }
}

export function sendResults(): Promise<void> {
  return inTurn(async () => {
    const sharing = load();
    if (!hasLeaderboard() || !sharing?.on) return;
    const agreed = (r: { date: string; name: string }) => r.date >= sharing.since || r.name === sharing.name;
    const results = loadHistory()
      .filter((r) => !r.dnf && r.date > sharing.sentResults && agreed(r))
      .map(
        ({ date, name, event, variant, difficulty, category, score, rank, field }): SharedResult => ({
          playedAt: Date.parse(date),
          name,
          event,
          variant,
          difficulty,
          category,
          score,
          rank,
          field,
        }),
      );
    const championships = loadChampionships()
      .filter((c) => c.medals && c.date > sharing.sentChampionships && agreed(c))
      .map((c): SharedChampionship => {
        const [gold, silver, bronze] = c.medals!;
        return { playedAt: Date.parse(c.date), name: c.name, difficulty: c.difficulty, category: c.category ?? 'women', swedenRank: c.rank, gold, silver, bronze };
      });
    await sendBatches('results', results, (s, iso) => (s.sentResults = iso));
    await sendBatches('championships', championships, (s, iso) => (s.sentChampionships = iso));
  });
}

export function startSharing(name: string, playedAs: string | null): Promise<void> {
  const chosen = cleanName(name);
  if (playedAs && chosen !== playedAs) renameLastRecord(chosen);
  renamePlayer(chosen);
  const since = (playedAs && loadHistory().at(-1)?.date) || new Date().toISOString();
  writeSaved(KEY, { player: load()?.player || crypto.randomUUID(), on: true, name: chosen, since, sentResults: '', sentChampionships: '' } satisfies Sharing);
  return sendResults();
}

export function declineSharing(): void {
  writeSaved(KEY, { player: '', on: false, name: '', since: '', sentResults: '', sentChampionships: '' } satisfies Sharing);
}

export function stopSharing(): Promise<void> {
  return inTurn(async () => {
    await call('DELETE', '/results');
    declineSharing();
  });
}

export function fetchLatest(): Promise<Latest> {
  return call('GET', '/latest');
}

export function fetchEventBoard(event: EventId, variant: string): Promise<Board<ResultRow>> {
  return call('GET', `/events/${event}/${variant}`);
}

export function fetchJulympicsBoard(difficulty: DifficultyId): Promise<Board<ChampionshipRow>> {
  return call('GET', `/julympics/${difficulty}`);
}
