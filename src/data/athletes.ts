import type { NationCode } from './nations';

export interface AthleteProfile {
  id: string;
  name: string;
  nation: NationCode;
  ski: number;
  prone: number;
  standing: number;
  rangeTime: number;
  consistency: number;
}

export const CPU_ATHLETES: AthleteProfile[] = [
  { id: 'haugen', name: 'Ingrid Haugen', nation: 'NOR', ski: 99, prone: 0.94, standing: 0.89, rangeTime: 24, consistency: 0.9 },
  { id: 'nordby', name: 'Kari Nordby', nation: 'NOR', ski: 97.5, prone: 0.92, standing: 0.88, rangeTime: 25, consistency: 0.85 },
  { id: 'lunde', name: 'Sigrid Lunde', nation: 'NOR', ski: 96.5, prone: 0.93, standing: 0.86, rangeTime: 24, consistency: 0.8 },
  { id: 'brekke', name: 'Tiril Brekke', nation: 'NOR', ski: 95.5, prone: 0.9, standing: 0.85, rangeTime: 26, consistency: 0.75 },
  { id: 'lindqvist', name: 'Elsa Lindqvist', nation: 'SWE', ski: 95, prone: 0.92, standing: 0.87, rangeTime: 25, consistency: 0.8 },
  { id: 'bergstrom', name: 'Hanna Bergström', nation: 'SWE', ski: 93, prone: 0.9, standing: 0.86, rangeTime: 26, consistency: 0.75 },
  { id: 'moreau', name: 'Julia Moreau', nation: 'FRA', ski: 94.5, prone: 0.95, standing: 0.9, rangeTime: 23, consistency: 0.85 },
  { id: 'roux', name: 'Camille Roux', nation: 'FRA', ski: 92, prone: 0.92, standing: 0.87, rangeTime: 25, consistency: 0.7 },
  { id: 'hofmann', name: 'Lena Hofmann', nation: 'GER', ski: 94, prone: 0.93, standing: 0.85, rangeTime: 26, consistency: 0.8 },
  { id: 'schreiber', name: 'Paula Schreiber', nation: 'GER', ski: 92, prone: 0.91, standing: 0.86, rangeTime: 27, consistency: 0.75 },
  { id: 'bianchi', name: 'Chiara Bianchi', nation: 'ITA', ski: 91.5, prone: 0.96, standing: 0.92, rangeTime: 24, consistency: 0.85 },
  { id: 'virtanen', name: 'Aino Virtanen', nation: 'FIN', ski: 91, prone: 0.9, standing: 0.83, rangeTime: 27, consistency: 0.7 },
  { id: 'novotna', name: 'Tereza Novotná', nation: 'CZE', ski: 92.5, prone: 0.9, standing: 0.84, rangeTime: 26, consistency: 0.7 },
  { id: 'gruber', name: 'Anna Gruber', nation: 'AUT', ski: 90.5, prone: 0.91, standing: 0.86, rangeTime: 27, consistency: 0.7 },
  { id: 'meier', name: 'Lea Meier', nation: 'SUI', ski: 90, prone: 0.92, standing: 0.85, rangeTime: 26, consistency: 0.7 },
  { id: 'carter', name: 'Emma Carter', nation: 'USA', ski: 90, prone: 0.89, standing: 0.83, rangeTime: 28, consistency: 0.65 },
];
