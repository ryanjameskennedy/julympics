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

export type Category = 'women' | 'men';

export const CATEGORY_NAMES: Record<Category, string> = { women: 'Women', men: 'Men' };

export const WOMEN: AthleteProfile[] = [
  { id: 'jeanmonglobe', name: 'Lou Jeanmon-Globe', nation: 'FRA', ski: 99, prone: 0.95, standing: 0.9, rangeTime: 23, consistency: 0.9, skills: skills([90, 93, 94, 88, 91, 97]) },
  { id: 'kirkespeede', name: 'Maren Kirkespeede', nation: 'NOR', ski: 98.5, prone: 0.93, standing: 0.88, rangeTime: 24, consistency: 0.78, skills: skills([93, 94, 91, 87, 90, 98]) },
  { id: 'brazilbouquet', name: 'Justine Brazil-Bouquet', nation: 'FRA', ski: 98, prone: 0.9, standing: 0.8, rangeTime: 22, consistency: 0.6, skills: skills([92, 91, 90, 84, 92, 96]) },
  { id: 'simonsays', name: 'Julia Simon-Says', nation: 'FRA', ski: 97.5, prone: 0.93, standing: 0.86, rangeTime: 24, consistency: 0.75, skills: skills([87, 92, 93, 88, 89, 95]) },
  { id: 'pretzel', name: 'Franziska Pretzel', nation: 'GER', ski: 97, prone: 0.94, standing: 0.9, rangeTime: 24, consistency: 0.85, skills: skills([91, 90, 88, 87, 97, 94]) },
  { id: 'elvira', name: 'Elvira Överberg', nation: 'SWE', ski: 97, prone: 0.92, standing: 0.87, rangeTime: 25, consistency: 0.78, skills: skills([86, 92, 93, 95, 87, 96]) },
  { id: 'michelinstar', name: 'Océane Michelin-Star', nation: 'FRA', ski: 96.5, prone: 0.94, standing: 0.88, rangeTime: 25, consistency: 0.8, skills: skills([86, 89, 91, 87, 94, 94]) },
  { id: 'vittoriazzi', name: 'Lisa Vittoriazzi', nation: 'ITA', ski: 96, prone: 0.97, standing: 0.93, rangeTime: 23, consistency: 0.85, skills: skills([86, 90, 97, 86, 89, 93]) },
  { id: 'tandemrevold', name: 'Ingrid Tandem-Revold', nation: 'NOR', ski: 96, prone: 0.93, standing: 0.88, rangeTime: 25, consistency: 0.75, skills: skills([90, 95, 89, 88, 90, 95]) },
  { id: 'pinkkinen', name: 'Suvi Pinkkinen', nation: 'FIN', ski: 96, prone: 0.93, standing: 0.88, rangeTime: 25, consistency: 0.8, skills: skills([90, 89, 88, 89, 87, 95]) },
  { id: 'julikleiv', name: 'Juni Julikleiv', nation: 'NOR', ski: 95.5, prone: 0.91, standing: 0.86, rangeTime: 26, consistency: 0.72, skills: skills([96, 88, 90, 86, 88, 94]) },
  { id: 'hanna', name: 'Hanna Överberg', nation: 'SWE', ski: 95, prone: 0.95, standing: 0.9, rangeTime: 25, consistency: 0.82, skills: skills([84, 90, 91, 97, 86, 93]) },
  { id: 'vroomborni', name: 'Tereza Vroomborníková', nation: 'CZE', ski: 94.5, prone: 0.91, standing: 0.86, rangeTime: 26, consistency: 0.72, skills: skills([86, 92, 88, 85, 96, 92]) },
  { id: 'hackysack', name: 'Lena Hacky-Sack', nation: 'SUI', ski: 93, prone: 0.92, standing: 0.87, rangeTime: 26, consistency: 0.75, skills: skills([87, 87, 94, 94, 89, 91]) },
  { id: 'gandalf', name: 'Anna Gandalf', nation: 'AUT', ski: 92, prone: 0.9, standing: 0.85, rangeTime: 27, consistency: 0.7, skills: skills([97, 85, 95, 84, 88, 89]) },
  { id: 'irwinning', name: 'Deedra Irwinning', nation: 'USA', ski: 91.5, prone: 0.91, standing: 0.85, rangeTime: 27, consistency: 0.7, skills: skills([86, 96, 89, 88, 94, 90]) },
];

export const MEN: AthleteProfile[] = [
  { id: 'mrnorway', name: 'Mr Norway', nation: 'NOR', ski: 100, prone: 0.96, standing: 0.91, rangeTime: 22, consistency: 0.92, skills: skills([95, 94, 94, 91, 93, 99]) },
  { id: 'parrot', name: 'Éric Parrot', nation: 'FRA', ski: 98.5, prone: 0.94, standing: 0.9, rangeTime: 24, consistency: 0.88, skills: skills([88, 92, 92, 87, 90, 96]) },
  { id: 'podiumholm', name: 'Sturla Podium-Holm', nation: 'NOR', ski: 98, prone: 0.95, standing: 0.89, rangeTime: 24, consistency: 0.9, skills: skills([90, 91, 90, 88, 89, 95]) },
  { id: 'hyphendale', name: 'Johannes Hyphen-Dale', nation: 'NOR', ski: 97.5, prone: 0.93, standing: 0.88, rangeTime: 25, consistency: 0.78, skills: skills([89, 95, 88, 86, 90, 96]) },
  { id: 'filetmignon', name: 'Quentin Filet-Mignon', nation: 'FRA', ski: 97, prone: 0.94, standing: 0.91, rangeTime: 24, consistency: 0.85, skills: skills([86, 90, 96, 86, 89, 94]) },
  { id: 'button', name: 'Johan-Olav Button', nation: 'NOR', ski: 96.5, prone: 0.94, standing: 0.9, rangeTime: 25, consistency: 0.8, skills: skills([87, 88, 89, 97, 88, 94]) },
  { id: 'jackpot', name: 'Émilien Jackpot', nation: 'FRA', ski: 96, prone: 0.93, standing: 0.87, rangeTime: 22, consistency: 0.72, skills: skills([88, 89, 93, 85, 95, 92]) },
  { id: 'caramel', name: 'Tommaso Caramel', nation: 'ITA', ski: 96, prone: 0.92, standing: 0.9, rangeTime: 24, consistency: 0.75, skills: skills([85, 89, 97, 85, 89, 92]) },
  { id: 'christmassen', name: 'Vetle Christmassen', nation: 'NOR', ski: 95.5, prone: 0.92, standing: 0.88, rangeTime: 26, consistency: 0.75, skills: skills([96, 87, 90, 87, 88, 93]) },
  { id: 'semlasson', name: 'Sebastian Semlasson', nation: 'SWE', ski: 95.5, prone: 0.91, standing: 0.88, rangeTime: 25, consistency: 0.78, skills: skills([86, 93, 88, 94, 86, 93]) },
  { id: 'golduoma', name: 'Martin Golduoma', nation: 'SWE', ski: 95, prone: 0.93, standing: 0.92, rangeTime: 25, consistency: 0.78, skills: skills([85, 90, 89, 95, 87, 92]) },
  { id: 'nowrath', name: 'Philipp No-Wrath', nation: 'GER', ski: 95, prone: 0.93, standing: 0.87, rangeTime: 26, consistency: 0.8, skills: skills([92, 88, 87, 87, 97, 91]) },
  { id: 'kiwiwright', name: 'Campbell Kiwi-Wright', nation: 'USA', ski: 94, prone: 0.9, standing: 0.86, rangeTime: 27, consistency: 0.7, skills: skills([86, 96, 89, 88, 93, 90]) },
  { id: 'sisupala', name: 'Tero Sisupälä', nation: 'FIN', ski: 93, prone: 0.9, standing: 0.85, rangeTime: 27, consistency: 0.7, skills: skills([94, 87, 86, 88, 87, 93]) },
  { id: 'cremebrulee', name: 'Michal Crème-Brûlář', nation: 'CZE', ski: 92, prone: 0.91, standing: 0.86, rangeTime: 26, consistency: 0.7, skills: skills([86, 96, 87, 85, 86, 90]) },
  { id: 'elder', name: 'Simon Elder', nation: 'AUT', ski: 91.5, prone: 0.93, standing: 0.89, rangeTime: 26, consistency: 0.82, skills: skills([96, 85, 93, 89, 90, 88]) },
];

export function fieldFor(category: Category): AthleteProfile[] {
  return category === 'men' ? MEN : WOMEN;
}

export function athleteById(id: string): AthleteProfile {
  return [...WOMEN, ...MEN].find((a) => a.id === id)!;
}
