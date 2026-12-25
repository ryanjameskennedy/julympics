import type { Category } from '../data/athletes';
import { EVENTS, type EventId } from '../events/events';
import { distancePoints } from '../events/skijump';
import type { DifficultyId } from '../race/race';

export const NAME_LENGTH = 24;
export const BATCH_SIZE = 50;
export const BOARD_ROWS = 14;

const DIFFICULTY_IDS: DifficultyId[] = ['training', 'worldcup', 'olympics'];
const CATEGORIES: Category[] = ['women', 'men'];
const FIRST_PLAY = Date.UTC(2026, 10, 1);
const CLOCK_SLACK_MS = 10 * 60 * 1000;
const THREE_HOURS = 3 * 60 * 60;
const LONGEST_JUMP = 112;
const BEST_STYLE = 60;
export const BEST_TWO_JUMPS = 2 * (distancePoints(LONGEST_JUMP) + BEST_STYLE);

interface BoardRule {
  event: EventId;
  variant: string;
  min: number;
  max: number;
  whole?: boolean;
}

export const BOARD_RULES: BoardRule[] = [
  { event: 'biathlon', variant: 'sprint', min: 900, max: THREE_HOURS },
  { event: 'biathlon', variant: 'individual', min: 1500, max: THREE_HOURS },
  { event: 'biathlon', variant: 'mass', min: 1500, max: THREE_HOURS },
  { event: 'biathlon', variant: 'timetrial', min: 300, max: THREE_HOURS },
  { event: 'skijump', variant: 'skijump', min: 0, max: BEST_TWO_JUMPS },
  { event: 'slalom', variant: 'slalom', min: 70, max: THREE_HOURS },
  { event: 'skating', variant: 'skating', min: 34, max: THREE_HOURS },
  { event: 'curling', variant: 'curling', min: 0, max: 60, whole: true },
  { event: 'monobob', variant: 'monobob', min: 105, max: THREE_HOURS },
  { event: 'xc', variant: 'xc', min: 150, max: THREE_HOURS },
];

export interface SharedResult {
  playedAt: number;
  name: string;
  event: EventId;
  variant: string;
  difficulty: DifficultyId;
  category: Category;
  score: number;
  rank: number;
  field: number;
}

export interface SharedChampionship {
  playedAt: number;
  name: string;
  difficulty: DifficultyId;
  category: Category;
  swedenRank: number;
  gold: number;
  silver: number;
  bronze: number;
}

export interface ResultRow extends SharedResult {
  mine: boolean;
}

export interface ChampionshipRow extends SharedChampionship {
  mine: boolean;
}

export interface Board<Row> {
  total: number;
  rows: Row[];
}

export interface Latest extends Board<ResultRow> {
  players: number;
}

export function boardRule(event: unknown, variant: unknown): BoardRule | undefined {
  return BOARD_RULES.find((b) => b.event === event && b.variant === variant);
}

export function higherWins(event: EventId): boolean {
  return EVENTS[event].unit === 'points';
}

export function cleanName(value: unknown): string {
  if (typeof value !== 'string') return '';
  const visible = value.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ');
  return [...visible.trim()].slice(0, NAME_LENGTH).join('').trim();
}

export function isDifficulty(value: unknown): value is DifficultyId {
  return DIFFICULTY_IDS.includes(value as DifficultyId);
}

function whole(value: unknown, min: number, max: number): value is number {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
}

function cleanShared(input: Record<string, unknown>, now: number) {
  const name = cleanName(input.name);
  const { playedAt, difficulty, category } = input;
  if (!name || !whole(playedAt, FIRST_PLAY, now + CLOCK_SLACK_MS) || !isDifficulty(difficulty)) return null;
  if (!CATEGORIES.includes(category as Category)) return null;
  return { playedAt, name, difficulty, category: category as Category };
}

export function cleanResult(input: Record<string, unknown>, now: number): SharedResult | null {
  const shared = cleanShared(input, now);
  const rule = boardRule(input.event, input.variant);
  const { score, rank, field } = input;
  if (!shared || !rule || typeof score !== 'number' || !Number.isFinite(score)) return null;
  if (score < rule.min || score > rule.max || (rule.whole && !Number.isInteger(score))) return null;
  if (!whole(field, 1, 40) || !whole(rank, 1, field)) return null;
  return { ...shared, event: rule.event, variant: rule.variant, score, rank, field };
}

export function cleanChampionship(input: Record<string, unknown>, now: number): SharedChampionship | null {
  const shared = cleanShared(input, now);
  const { swedenRank, gold, silver, bronze } = input;
  if (!shared || !whole(swedenRank, 1, 40)) return null;
  if (!whole(gold, 0, 7) || !whole(silver, 0, 7) || !whole(bronze, 0, 7) || gold + silver + bronze > 7) return null;
  return { ...shared, swedenRank, gold, silver, bronze };
}
