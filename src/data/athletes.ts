import type { NationCode } from './nations';

export type SkillEvent = 'skijump' | 'skating' | 'slalom' | 'curling' | 'monobob' | 'xc';

export interface AthleteProfile {
  id: string;
  name: string;
  nation: NationCode;
  ski: number;
  prone: number;
  standing: number;
  rangeTime: number;
  consistency: number;
  skills: Record<SkillEvent, number>;
}

type SkillRow = [skijump: number, skating: number, slalom: number, curling: number, monobob: number, xc: number];

function skills([skijump, skating, slalom, curling, monobob, xc]: SkillRow): Record<SkillEvent, number> {
  return { skijump, skating, slalom, curling, monobob, xc };
}

export const CPU_ATHLETES: AthleteProfile[] = [
  { id: 'haugen', name: 'Ingrid Haugen', nation: 'NOR', ski: 99, prone: 0.94, standing: 0.89, rangeTime: 24, consistency: 0.9, skills: skills([95, 94, 93, 90, 92, 98]) },
  { id: 'nordby', name: 'Kari Nordby', nation: 'NOR', ski: 97.5, prone: 0.92, standing: 0.88, rangeTime: 25, consistency: 0.85, skills: skills([97, 90, 88, 86, 90, 96]) },
  { id: 'lunde', name: 'Sigrid Lunde', nation: 'NOR', ski: 96.5, prone: 0.93, standing: 0.86, rangeTime: 24, consistency: 0.8, skills: skills([90, 88, 96, 89, 88, 95]) },
  { id: 'brekke', name: 'Tiril Brekke', nation: 'NOR', ski: 95.5, prone: 0.9, standing: 0.85, rangeTime: 26, consistency: 0.75, skills: skills([92, 95, 90, 88, 91, 94]) },
  { id: 'lindqvist', name: 'Elsa Lindqvist', nation: 'SWE', ski: 95, prone: 0.92, standing: 0.87, rangeTime: 25, consistency: 0.8, skills: skills([86, 89, 91, 97, 87, 94]) },
  { id: 'bergstrom', name: 'Hanna Bergström', nation: 'SWE', ski: 93, prone: 0.9, standing: 0.86, rangeTime: 26, consistency: 0.75, skills: skills([84, 92, 89, 95, 86, 92]) },
  { id: 'moreau', name: 'Julia Moreau', nation: 'FRA', ski: 94.5, prone: 0.95, standing: 0.9, rangeTime: 23, consistency: 0.85, skills: skills([85, 87, 95, 85, 88, 93]) },
  { id: 'roux', name: 'Camille Roux', nation: 'FRA', ski: 92, prone: 0.92, standing: 0.87, rangeTime: 25, consistency: 0.7, skills: skills([83, 86, 92, 84, 87, 90]) },
  { id: 'hofmann', name: 'Lena Hofmann', nation: 'GER', ski: 94, prone: 0.93, standing: 0.85, rangeTime: 26, consistency: 0.8, skills: skills([93, 91, 88, 87, 97, 92]) },
  { id: 'schreiber', name: 'Paula Schreiber', nation: 'GER', ski: 92, prone: 0.91, standing: 0.86, rangeTime: 27, consistency: 0.75, skills: skills([91, 89, 86, 86, 95, 90]) },
  { id: 'bianchi', name: 'Chiara Bianchi', nation: 'ITA', ski: 91.5, prone: 0.96, standing: 0.92, rangeTime: 24, consistency: 0.85, skills: skills([84, 90, 97, 86, 89, 89]) },
  { id: 'virtanen', name: 'Aino Virtanen', nation: 'FIN', ski: 91, prone: 0.9, standing: 0.83, rangeTime: 27, consistency: 0.7, skills: skills([90, 88, 85, 88, 86, 93]) },
  { id: 'novotna', name: 'Tereza Novotná', nation: 'CZE', ski: 92.5, prone: 0.9, standing: 0.84, rangeTime: 26, consistency: 0.7, skills: skills([86, 96, 87, 85, 85, 91]) },
  { id: 'gruber', name: 'Anna Gruber', nation: 'AUT', ski: 90.5, prone: 0.91, standing: 0.86, rangeTime: 27, consistency: 0.7, skills: skills([96, 85, 94, 84, 90, 88]) },
  { id: 'meier', name: 'Lea Meier', nation: 'SUI', ski: 90, prone: 0.92, standing: 0.85, rangeTime: 26, consistency: 0.7, skills: skills([87, 86, 93, 94, 91, 88]) },
  { id: 'carter', name: 'Emma Carter', nation: 'USA', ski: 90, prone: 0.89, standing: 0.83, rangeTime: 28, consistency: 0.65, skills: skills([85, 93, 90, 89, 96, 87]) },
];
