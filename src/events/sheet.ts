import type { NationCode } from '../data/nations';
import type { DifficultyId } from '../race/race';
import { formatGap, shortTime } from '../util/format';
import { EVENTS, type EventId } from './events';
import type { Entrant } from './field';

export interface SheetRow {
  id: string;
  name: string;
  nation: NationCode;
  isPlayer: boolean;
  rank: number;
  score: number;
  main: string;
  behind: string;
  extra: string[];
  dnf: boolean;
}

export interface ResultSheet {
  event: EventId;
  variant: string;
  difficulty: DifficultyId;
  title: string;
  subtitle: string;
  mainLabel: string;
  extraLabels: string[];
  rows: SheetRow[];
  summary: string;
  misses?: number[];
}

export interface Scored {
  entrant: Entrant;
  score: number;
  extra?: string[];
  dnf?: boolean;
  dnfLabel?: string;
}

export function pointsGap(decimals: number): (diff: number) => string {
  return (diff) => (diff < 1e-9 ? '' : `−${diff.toFixed(decimals)}`);
}

export function rankScored(
  list: Scored[],
  event: EventId,
  formatScore: (score: number) => string,
  formatBehind: (diff: number) => string = formatGap,
): SheetRow[] {
  const higher = EVENTS[event].unit === 'points';
  const finishers = list.filter((s) => !s.dnf).sort((a, b) => (higher ? b.score - a.score : a.score - b.score));
  const best = finishers[0]?.score ?? 0;
  const rows: SheetRow[] = [];
  finishers.forEach((s, i) => {
    const previous = rows[i - 1];
    const rank = previous && Math.abs(previous.score - s.score) < 1e-9 ? previous.rank : i + 1;
    rows.push({
      id: s.entrant.id,
      name: s.entrant.name,
      nation: s.entrant.nation,
      isPlayer: s.entrant.isPlayer,
      rank,
      score: s.score,
      main: formatScore(s.score),
      behind: formatBehind(Math.abs(s.score - best)),
      extra: s.extra ?? [],
      dnf: false,
    });
  });
  list
    .filter((s) => s.dnf)
    .forEach((s) =>
      rows.push({
        id: s.entrant.id,
        name: s.entrant.name,
        nation: s.entrant.nation,
        isPlayer: s.entrant.isPlayer,
        rank: rows.length + 1,
        score: s.score,
        main: s.dnfLabel ?? 'DNF',
        behind: '',
        extra: s.extra ?? [],
        dnf: true,
      }),
    );
  return rows;
}

export function formatScore(event: EventId, score: number): string {
  if (EVENTS[event].unit === 'time') return shortTime(score);
  return event === 'skijump' ? `${score.toFixed(1)} pts` : `${score} pts`;
}

export function hundredthsGap(diff: number): string {
  return diff < 0.005 ? '' : `+${shortTime(diff)}`;
}
