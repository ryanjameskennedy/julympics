import { PLAYER_NATION } from '../config';
import { fieldFor, type AthleteProfile, type Category, type SkillEvent } from '../data/athletes';
import type { NationCode } from '../data/nations';
import type { DifficultyId } from '../race/race';
import { gauss } from '../util/random';

export const PLAYER_ID = 'player';

export interface Entrant {
  id: string;
  name: string;
  nation: NationCode;
  isPlayer: boolean;
  profile: AthleteProfile | null;
}

export function entrants(playerName: string, category: Category): Entrant[] {
  const cpus: Entrant[] = fieldFor(category).map((p) => ({ id: p.id, name: p.name, nation: p.nation, isPlayer: false, profile: p }));
  return [...cpus, { id: PLAYER_ID, name: playerName, nation: PLAYER_NATION, isPlayer: true, profile: null }];
}

const SKILL_OFFSET: Record<DifficultyId, number> = { training: -3, worldcup: 0, olympics: 1.5 };

export function form(profile: AthleteProfile, event: SkillEvent, difficulty: DifficultyId): number {
  return profile.skills[event] + SKILL_OFFSET[difficulty] + gauss() * 2 * (1.6 - profile.consistency);
}
