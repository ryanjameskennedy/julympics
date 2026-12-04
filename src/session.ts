import { DEFAULT_PLAYER_NAME } from './config';
import { JULYMPICS_ORDER, championshipPoints, type EventId } from './events/events';
import { entrants, type Entrant } from './events/field';
import type { SheetRow } from './events/sheet';
import type { DifficultyId } from './race/race';
import { clearSaved, readSaved, writeSaved } from './storage';

export interface Session {
  name: string;
  difficulty: DifficultyId;
  championship: boolean;
}

let session: Session = { name: DEFAULT_PLAYER_NAME, difficulty: 'training', championship: false };

export function getSession(): Session {
  return session;
}

export function setSession(next: Session): void {
  session = next;
}

export interface Championship {
  name: string;
  difficulty: DifficultyId;
  startedAt: string;
  ranks: Partial<Record<EventId, Record<string, number>>>;
}

const KEY = 'championship';

export function loadChampionship(): Championship | null {
  return readSaved<Championship>(KEY);
}

export function saveChampionship(c: Championship): void {
  writeSaved(KEY, c);
}

export function clearChampionship(): void {
  clearSaved(KEY);
}

export function newChampionship(name: string, difficulty: DifficultyId): Championship {
  const c: Championship = { name, difficulty, startedAt: new Date().toISOString(), ranks: {} };
  saveChampionship(c);
  return c;
}

export function nextEvent(c: Championship): EventId | null {
  return JULYMPICS_ORDER.find((e) => !c.ranks[e]) ?? null;
}

export function eventsDone(c: Championship): number {
  return JULYMPICS_ORDER.filter((e) => c.ranks[e]).length;
}

export function recordEventRanks(c: Championship, event: EventId, rows: SheetRow[]): void {
  c.ranks[event] = Object.fromEntries(rows.map((r) => [r.id, r.rank]));
  saveChampionship(c);
}

export interface OverallStanding {
  entrant: Entrant;
  points: number;
  perEvent: Partial<Record<EventId, { rank: number; points: number }>>;
  wins: number;
  rank: number;
}

export function overallStandings(c: Championship): OverallStanding[] {
  const list: OverallStanding[] = entrants(c.name).map((entrant) => {
    const perEvent: OverallStanding['perEvent'] = {};
    let points = 0;
    let wins = 0;
    for (const event of JULYMPICS_ORDER) {
      const rank = c.ranks[event]?.[entrant.id];
      if (rank === undefined) continue;
      const p = championshipPoints(rank);
      perEvent[event] = { rank, points: p };
      points += p;
      if (rank === 1) wins++;
    }
    return { entrant, points, perEvent, wins, rank: 0 };
  });
  list.sort((a, b) => b.points - a.points || b.wins - a.wins);
  list.forEach((s, i) => {
    const prev = list[i - 1];
    s.rank = prev && prev.points === s.points && prev.wins === s.wins ? prev.rank : i + 1;
  });
  return list;
}
