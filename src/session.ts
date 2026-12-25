import { DEFAULT_PLAYER_NAME, PLAYER_NATION } from './config';
import type { Category } from './data/athletes';
import { NATIONS, type NationCode } from './data/nations';
import { JULYMPICS_ORDER, type EventId } from './events/events';
import type { SheetRow } from './events/sheet';
import type { DifficultyId } from './race/race';
import { clearSaved, loadSettings, readSaved, saveSettings, writeSaved } from './storage';

export interface Session {
  name: string;
  difficulty: DifficultyId;
  category: Category;
  championship: boolean;
}

let session: Session = { name: DEFAULT_PLAYER_NAME, difficulty: 'training', category: 'women', championship: false };

export function getSession(): Session {
  return session;
}

export function setSession(next: Session): void {
  session = next;
}

export interface Medal {
  rank: number;
  name: string;
  nation: NationCode;
  isPlayer: boolean;
}

export interface EventResult {
  rank: number;
  dnf: boolean;
  medals: Medal[];
}

export interface Championship {
  name: string;
  difficulty: DifficultyId;
  category: Category;
  startedAt: string;
  results: Partial<Record<EventId, EventResult>>;
}

const KEY = 'championship';

export function loadChampionship(): Championship | null {
  const c = readSaved<Championship>(KEY);
  return c?.results ? c : null;
}

export function saveChampionship(c: Championship): void {
  writeSaved(KEY, c);
}

export function renamePlayer(name: string): void {
  session = { ...session, name };
  saveSettings({ ...loadSettings(), name });
  const c = loadChampionship();
  if (c) saveChampionship({ ...c, name });
}

export function clearChampionship(): void {
  clearSaved(KEY);
}

export function newChampionship(name: string, difficulty: DifficultyId, category: Category): Championship {
  const c: Championship = { name, difficulty, category, startedAt: new Date().toISOString(), results: {} };
  saveChampionship(c);
  return c;
}

export function nextEvent(c: Championship): EventId | null {
  return JULYMPICS_ORDER.find((e) => !c.results[e]) ?? null;
}

export function eventsDone(c: Championship): number {
  return JULYMPICS_ORDER.filter((e) => c.results[e]).length;
}

export function recordEventResult(c: Championship, event: EventId, rows: SheetRow[]): void {
  const me = rows.find((r) => r.isPlayer)!;
  const medals = rows.filter((r) => !r.dnf && r.rank <= 3).map(({ rank, name, nation, isPlayer }) => ({ rank, name, nation, isPlayer }));
  c.results[event] = { rank: me.rank, dnf: me.dnf, medals };
  saveChampionship(c);
}

export type MedalCount = [gold: number, silver: number, bronze: number];

export interface NationStanding {
  nation: NationCode;
  medals: MedalCount;
  perEvent: Partial<Record<EventId, Medal[]>>;
  rank: number;
}

function compareMedals(a: MedalCount, b: MedalCount): number {
  return b[0] - a[0] || b[1] - a[1] || b[2] - a[2];
}

export function medalTable(c: Championship): NationStanding[] {
  const table = new Map<NationCode, NationStanding>();
  const standing = (nation: NationCode): NationStanding => {
    let s = table.get(nation);
    if (!s) table.set(nation, (s = { nation, medals: [0, 0, 0], perEvent: {}, rank: 0 }));
    return s;
  };
  standing(PLAYER_NATION);
  for (const event of JULYMPICS_ORDER) {
    for (const medal of c.results[event]?.medals ?? []) {
      const s = standing(medal.nation);
      s.medals[medal.rank - 1]++;
      (s.perEvent[event] ??= []).push(medal);
    }
  }
  const list = [...table.values()].sort((a, b) => compareMedals(a.medals, b.medals) || NATIONS[a.nation].name.localeCompare(NATIONS[b.nation].name));
  list.forEach((s, i) => {
    const prev = list[i - 1];
    s.rank = prev && compareMedals(prev.medals, s.medals) === 0 ? prev.rank : i + 1;
  });
  return list;
}

export function playerMedals(c: Championship): MedalCount {
  const count: MedalCount = [0, 0, 0];
  for (const event of JULYMPICS_ORDER) for (const m of c.results[event]?.medals ?? []) if (m.isPlayer) count[m.rank - 1]++;
  return count;
}

export function medalWords([gold, silver, bronze]: MedalCount): string {
  const parts = [
    [gold, 'gold'],
    [silver, 'silver'],
    [bronze, 'bronze'],
  ]
    .filter(([n]) => n)
    .map(([n, label]) => `${n} ${label}`);
  return parts.length ? parts.join(', ') : 'no medals';
}
