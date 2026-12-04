import type { NationCode } from './nations';

export type SkillEvent = 'skijump' | 'skating' | 'slalom' | 'curling' | 'monobob' | 'xc';

export type FieldEvent = 'biathlon' | SkillEvent;

export interface Rifle {
  prone: number;
  standing: number;
  rangeTime: number;
}

export interface Athlete {
  id: string;
  name: string;
  nation: NationCode;
  skill: number;
  consistency: number;
  rifle?: Rifle;
}

export type Category = 'women' | 'men';

export const CATEGORY_NAMES: Record<Category, string> = { women: 'Women', men: 'Men' };

type BiathleteRow = [id: string, name: string, nation: NationCode, skill: number, prone: number, standing: number, rangeTime: number, consistency: number];

function biathletes(rows: BiathleteRow[]): Athlete[] {
  return rows.map(([id, name, nation, skill, prone, standing, rangeTime, consistency]) => ({
    id,
    name,
    nation,
    skill,
    consistency,
    rifle: { prone, standing, rangeTime },
  }));
}

type SpecialistRow = [id: string, name: string, nation: NationCode, skill: number, consistency: number];

function specialists(rows: SpecialistRow[]): Athlete[] {
  return rows.map(([id, name, nation, skill, consistency]) => ({ id, name, nation, skill, consistency }));
}

const WOMEN: Record<FieldEvent, Athlete[]> = {
  biathlon: biathletes([
    ['jeanmonglobe', 'Lou Jeanmon-Globe', 'FRA', 99, 0.95, 0.9, 23, 0.9],
    ['kirkespeede', 'Maren Kirkespeede', 'NOR', 98.5, 0.93, 0.88, 24, 0.78],
    ['brazilbouquet', 'Justine Brazil-Bouquet', 'FRA', 98, 0.9, 0.8, 22, 0.6],
    ['simonsays', 'Julia Simon-Says', 'FRA', 97.5, 0.93, 0.86, 24, 0.75],
    ['pretzel', 'Franziska Pretzel', 'GER', 97, 0.94, 0.9, 24, 0.85],
    ['elvira', 'Elvira Överberg', 'SWE', 97, 0.92, 0.87, 25, 0.78],
    ['michelinstar', 'Océane Michelin-Star', 'FRA', 96.5, 0.94, 0.88, 25, 0.8],
    ['vittoriazzi', 'Lisa Vittoriazzi', 'ITA', 96, 0.97, 0.93, 23, 0.85],
    ['tandemrevold', 'Ingrid Tandem-Revold', 'NOR', 96, 0.93, 0.88, 25, 0.75],
    ['pinkkinen', 'Suvi Pinkkinen', 'FIN', 96, 0.93, 0.88, 25, 0.8],
    ['julikleiv', 'Juni Julikleiv', 'NOR', 95.5, 0.91, 0.86, 26, 0.72],
    ['hanna', 'Hanna Överberg', 'SWE', 95, 0.95, 0.9, 25, 0.82],
    ['vroomborni', 'Tereza Vroomborníková', 'CZE', 94.5, 0.91, 0.86, 26, 0.72],
    ['hackysack', 'Lena Hacky-Sack', 'SUI', 93, 0.92, 0.87, 26, 0.75],
    ['gandalf', 'Anna Gandalf', 'AUT', 92, 0.9, 0.85, 27, 0.7],
    ['irwinning', 'Deedra Irwinning', 'USA', 91.5, 0.91, 0.85, 27, 0.7],
  ]),
  skijump: specialists([
    ['prevcision', 'Nika Prevcision', 'SLO', 97.5, 0.9],
    ['storm', 'Anna Odine Storm', 'NOR', 96.5, 0.8],
    ['marvelyama', 'Nozomi Marvelyama', 'JPN', 96, 0.75],
    ['flytag', 'Selina Flytag', 'GER', 94.5, 0.78],
    ['eider', 'Lisa Eider', 'AUT', 94, 0.75],
    ['takeoffnashi', 'Sara Takeoffnashi', 'JPN', 93.5, 0.85],
    ['liftit', 'Alexandria Lift-It', 'CAN', 93, 0.7],
    ['straight', 'Abigail Straight', 'CAN', 91.5, 0.72],
  ]),
  slalom: specialists([
    ['bringitone', 'Federica Bring-it-one', 'ITA', 97, 0.8],
    ['schussheib', 'Julia Schussheib', 'AUT', 96.5, 0.8],
    ['vector', 'Sara Vector', 'SWE', 96, 0.82],
    ['starnesund', 'Thea Louise Starnesund', 'NOR', 96, 0.75],
    ['fast', 'Camille Fast', 'SUI', 95.5, 0.78],
    ['shiftrin', 'Mikaela Shiftrin', 'USA', 95, 0.85],
    ['robinsonic', 'Alice Robinsonic', 'NZL', 94.5, 0.7],
    ['gutfeeling', 'Lara Gut-Feeling', 'SUI', 94, 0.8],
  ]),
  skating: specialists([
    ['clock', 'Femke Clock', 'NED', 97.5, 0.92],
    ['leerglam', 'Jutta Leerglam', 'NED', 96.5, 0.8],
    ['takago', 'Miho Takago', 'JPN', 95.5, 0.85],
    ['jackrabbit', 'Erin Jackrabbit', 'USA', 95.5, 0.75],
    ['zipmek', 'Kaja Zipmek-Nogal', 'POL', 95, 0.78],
    ['fleetderus', 'Marrit Fleetderus', 'NED', 94.5, 0.78],
    ['goes', 'Kimi Goes', 'USA', 94, 0.75],
    ['minzoom', 'Kim Min-zoom', 'KOR', 93.5, 0.72],
  ]),
  curling: specialists([
    ['hasslefree', 'Anna Hassle-Free', 'SWE', 97, 0.88],
    ['tirinzone', 'Silvana Tirin-Zone', 'SUI', 96.5, 0.88],
    ['homerun', 'Rachel Home-Run', 'CAN', 96, 0.8],
    ['fujisweepa', 'Satsuki Fujisweepa', 'JPN', 95, 0.82],
    ['peterstone', 'Tabitha Peterstone', 'USA', 94.5, 0.8],
    ['constantwini', 'Stefania Constant-Win-i', 'ITA', 94.5, 0.78],
    ['iceji', 'Gim Ice-ji', 'KOR', 94, 0.78],
    ['rockvik', 'Marianne Rockvik', 'NOR', 93.5, 0.75],
  ]),
  monobob: specialists([
    ['tailwind', 'Elana Meyers Tailwind', 'USA', 97, 0.85],
    ['bolte', 'Laura Bolte', 'GER', 97, 0.88],
    ['humfreeze', 'Kaillie Hum-Freeze', 'USA', 96.5, 0.85],
    ['bucklewitz', 'Lisa Buckle-Witz', 'GER', 95.5, 0.8],
    ['quickicki', 'Kim Quickicki', 'GER', 95, 0.78],
    ['skywalker', 'Breeana Skywalker', 'AUS', 94.5, 0.75],
    ['lovebob', 'Kaysha Lovebob', 'USA', 94, 0.72],
    ['appiyay', 'Cynthia App-i-yay', 'CAN', 93.5, 0.75],
  ]),
  xc: specialists([
    ['swan', 'Linn Swan', 'SWE', 98, 0.85],
    ['sundaeling', 'Jonna Sundae-ling', 'SWE', 97.5, 0.88],
    ['dahlquick', 'Maja Dahl-Quick', 'SWE', 97, 0.82],
    ['skistadium', 'Kristine Skistadium', 'NOR', 96, 0.8],
    ['glitterdiggins', 'Jessie Glitter-Diggins', 'USA', 95.5, 0.9],
    ['fandrich', 'Nadine Fandrich', 'SUI', 95, 0.8],
    ['hagstorm', 'Johanna Hagstorm', 'SWE', 94, 0.75],
    ['udneswing', 'Lotta Udnes Wing', 'NOR', 93, 0.75],
  ]),
};

const MEN: Record<FieldEvent, Athlete[]> = {
  biathlon: biathletes([
    ['mrnorway', 'Mr Norway', 'NOR', 100, 0.96, 0.91, 22, 0.92],
    ['parrot', 'Éric Parrot', 'FRA', 98.5, 0.94, 0.9, 24, 0.88],
    ['podiumholm', 'Sturla Podium-Holm', 'NOR', 98, 0.95, 0.89, 24, 0.9],
    ['hyphendale', 'Johannes Hyphen-Dale', 'NOR', 97.5, 0.93, 0.88, 25, 0.78],
    ['filetmignon', 'Quentin Filet-Mignon', 'FRA', 97, 0.94, 0.91, 24, 0.85],
    ['button', 'Johan-Olav Button', 'NOR', 96.5, 0.94, 0.9, 25, 0.8],
    ['jackpot', 'Émilien Jackpot', 'FRA', 96, 0.93, 0.87, 22, 0.72],
    ['caramel', 'Tommaso Caramel', 'ITA', 96, 0.92, 0.9, 24, 0.75],
    ['christmassen', 'Vetle Christmassen', 'NOR', 95.5, 0.92, 0.88, 26, 0.75],
    ['semlasson', 'Sebastian Semlasson', 'SWE', 95.5, 0.91, 0.88, 25, 0.78],
    ['golduoma', 'Martin Golduoma', 'SWE', 95, 0.93, 0.92, 25, 0.78],
    ['nowrath', 'Philipp No-Wrath', 'GER', 95, 0.93, 0.87, 26, 0.8],
    ['kiwiwright', 'Campbell Kiwi-Wright', 'USA', 94, 0.9, 0.86, 27, 0.7],
    ['sisupala', 'Tero Sisupälä', 'FIN', 93, 0.9, 0.85, 27, 0.7],
    ['cremebrulee', 'Michal Crème-Brûlář', 'CZE', 92, 0.91, 0.86, 26, 0.7],
    ['elder', 'Simon Elder', 'AUT', 91.5, 0.93, 0.89, 26, 0.82],
  ]),
  skijump: specialists([
    ['domenator', 'Domen-ator Prevc', 'SLO', 97.5, 0.9],
    ['skybayashi', 'Ryoyu Skybayashi', 'JPN', 96.5, 0.85],
    ['highmund', 'Philipp Highmund', 'GER', 96, 0.75],
    ['tomorrowsiak', 'Kacper Tomorrowsiak', 'POL', 95.5, 0.7],
    ['deswanden', 'Gregor De-Swanden', 'SUI', 95, 0.8],
    ['nicelydo', 'Ren Nicely-do', 'JPN', 95, 0.75],
    ['aircraft', 'Stefan Aircraft', 'AUT', 94.5, 0.85],
    ['wellwinger', 'Andreas Wellwinger', 'GER', 94, 0.75],
  ]),
  slalom: specialists([
    ['goldermatt', 'Marco Goldermatt', 'SUI', 97.5, 0.92],
    ['breathtaken', 'Lucas Pinheiro Breathtaken', 'BRA', 97, 0.8],
    ['medallard', 'Loïc Medallard', 'SUI', 96, 0.85],
    ['fastoffersen', 'Henrik Fastoffersen', 'NOR', 95, 0.82],
    ['mcgrit', 'Atle Lie McGrit', 'NOR', 95, 0.65],
    ['crankjec', 'Žan Crankjec', 'SLO', 94, 0.8],
    ['rapidmus', 'River Rapidmus', 'USA', 93.5, 0.75],
    ['burnsteiner', 'Stefan Burnsteiner', 'AUT', 93.5, 0.78],
  ]),
  skating: specialists([
    ['boltz', 'Jordan Boltz', 'USA', 97.5, 0.92],
    ['deboom', 'Jenning de Boom', 'NED', 96.5, 0.85],
    ['zoomrek', 'Damian Żoomrek', 'POL', 95.5, 0.75],
    ['dubrrreuil', 'Laurent Dubrrreuil', 'CAN', 95, 0.8],
    ['machakami', 'Yuma Machakami', 'JPN', 94.5, 0.78],
    ['jungo', 'Kim Jun-go', 'KOR', 94.5, 0.75],
    ['shinhammer', 'Tatsuya Shinhammer', 'JPN', 94, 0.75],
    ['mcspeed', 'Cooper McSpeed', 'USA', 93.5, 0.72],
  ]),
  curling: specialists([
    ['jacuzzi', 'Brad Jacuzzi', 'CAN', 97, 0.85],
    ['moat', 'Bruce Moat', 'GBR', 97, 0.88],
    ['sweller', 'Yannick Swell-er', 'SUI', 96, 0.85],
    ['eden', 'Niklas Eden', 'SWE', 96, 0.82],
    ['slamsfjell', 'Magnus Slamsfjell', 'NOR', 94.5, 0.78],
    ['returnaz', 'Joël Returnaz', 'ITA', 94.5, 0.8],
    ['dropitin', 'Korey Drop-It-In', 'USA', 94, 0.75],
    ['mozzarella', 'Amos Mozzarella', 'ITA', 93.5, 0.75],
  ]),
  monobob: specialists([
    ['lochness', 'Johannes Lochness', 'GER', 97.5, 0.9],
    ['freezedrich', 'Francesco Freezedrich', 'GER', 97, 0.9],
    ['armour', 'Adam Armour', 'GER', 96, 0.82],
    ['delducati', 'Frank Del Ducati', 'USA', 95, 0.78],
    ['haul', 'Brad Haul', 'GBR', 94.5, 0.8],
    ['volt', 'Michael Volt', 'SUI', 94.5, 0.78],
    ['awesome', 'Taylor Awesome', 'CAN', 93.5, 0.75],
    ['jinswoosh', 'Kim Jin-swoosh', 'KOR', 93.5, 0.72],
  ]),
  xc: specialists([
    ['klaebling', 'Johannes Klæbling', 'NOR', 99.5, 0.95],
    ['goden', 'Ben Go-den', 'USA', 97, 0.82],
    ['viking', 'Oskar Opstad Viking', 'NOR', 96.5, 0.8],
    ['pellegrino', 'Federico Pelle-Grin-o', 'ITA', 96, 0.85],
    ['champavat', 'Lucas Champavat', 'FRA', 95.5, 0.75],
    ['danger', 'Edvin Danger', 'SWE', 95.5, 0.78],
    ['valyes', 'Erik Valyes', 'NOR', 95, 0.8],
    ['chappizzazz', 'Jules Chap-pizzazz', 'FRA', 94.5, 0.75],
  ]),
};

const FIELDS: Record<Category, Record<FieldEvent, Athlete[]>> = { women: WOMEN, men: MEN };

export function fieldFor(category: Category, event: FieldEvent): Athlete[] {
  return FIELDS[category][event];
}

const ALL_ATHLETES = Object.values(FIELDS).flatMap((fields) => Object.values(fields).flat());

export function athleteById(id: string): Athlete {
  return ALL_ATHLETES.find((a) => a.id === id)!;
}
