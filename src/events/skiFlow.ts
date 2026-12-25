import type Phaser from 'phaser';
import { Race, getRace, startRace, type Standing } from '../race/race';
import type { InterimData } from '../scenes/InterimScene';
import { getSession } from '../session';
import { formatGap, formatTime, ordinal } from '../util/format';
import type { ResultSheet, SheetRow } from './sheet';

type Scenes = Phaser.Scenes.ScenePlugin;

const FINALISTS = 6;

let qualification: Standing[] = [];

export function startXcSprint(): void {
  const s = getSession();
  startRace('xcqual', s.difficulty, s.name, { category: s.category });
}

export function restartSkiEvent(scenes: Scenes): void {
  const race = getRace();
  if (race.format.xc) startXcSprint();
  else startRace(race.format.id, race.difficulty.id, race.player.name, { category: race.category });
  scenes.start('Ski', {});
}

export function finishSkiRace(scenes: Scenes, race: Race): void {
  if (race.format.id === 'xcqual') {
    qualification = race.finalStandings();
    scenes.start('Interim', qualificationInterim(race));
  } else if (race.format.id === 'xcfinal') {
    scenes.start('Results', { sheet: xcSheet(race.finalStandings(), race) });
  } else {
    scenes.start('Results', { sheet: biathlonSheet(race) });
  }
}

function row(s: Standing, main: string, behind: string, extra: string[], score: number, rank = s.rank): SheetRow {
  const c = s.competitor;
  return { id: c.id, name: c.name, nation: c.nation, isPlayer: c.isPlayer, rank, score, main, behind, extra, dnf: false };
}

export function biathlonSheet(race: Race): ResultSheet {
  const standings = race.finalStandings();
  const shooting = race.format.stages.length > 0;
  const me = standings.find((s) => s.competitor.isPlayer)!;
  const misses = race.totalShootingMisses(race.player);
  const shots = race.format.stages.length * 5;
  return {
    event: 'biathlon',
    variant: race.format.id,
    difficulty: race.difficulty.id,
    title: race.format.name,
    subtitle: `Biathlon · ${race.difficulty.name}`,
    mainLabel: 'Time',
    extraLabels: shooting ? ['Shooting'] : [],
    rows: standings.map((s) =>
      row(s, formatTime(s.time), formatGap(s.gap), shooting ? [s.competitor.misses.join(' + ')] : [], s.time),
    ),
    summary: `${formatTime(me.time)}${shots ? ` · shooting ${shots - misses}/${shots}` : ''}`,
    misses: [...race.player.misses],
  };
}

function finalistIds(): string[] {
  return qualification.slice(0, FINALISTS).map((s) => s.competitor.id);
}

function qualificationInterim(race: Race): InterimData {
  const me = qualification.find((s) => s.competitor.isPlayer)!;
  const through = me.rank <= FINALISTS;
  return {
    title: 'Sprint Qualification',
    subtitle: `Cross-Country Sprint · ${race.difficulty.name}`,
    mainLabel: 'Time',
    rows: qualification.map((s) => ({
      rank: s.rank,
      name: s.competitor.name,
      nation: s.competitor.nation,
      isPlayer: s.competitor.isPlayer,
      main: formatTime(s.time),
      behind: formatGap(s.gap),
    })),
    cutoff: FINALISTS,
    message: through
      ? `${ordinal(me.rank)} in qualification: you're in the final!`
      : `${ordinal(me.rank)} in qualification. The top ${FINALISTS} race the final.`,
    button: through ? 'Race the final' : 'Watch the final',
    next: (scenes) => {
      const ids = finalistIds();
      if (through) {
        const cpuIds = ids.filter((id) => id !== 'player');
        startRace('xcfinal', race.difficulty.id, race.player.name, { category: race.category, entrants: cpuIds, playerSlot: me.rank - 1 });
        scenes.start('Ski', {});
      } else {
        const sim = new Race('xcfinal', race.difficulty.id, race.player.name, { category: race.category, entrants: ids, playerSlot: FINALISTS });
        const result = sim.competitors
          .filter((c) => !c.isPlayer)
          .map((c) => ({ competitor: c, time: sim.cumulative(c, sim.legs.length - 1), gap: 0, rank: 0 }))
          .sort((a, b) => a.time - b.time);
        result.forEach((s, i) => {
          s.gap = s.time - result[0].time;
          s.rank = i + 1;
        });
        scenes.start('Results', { sheet: xcSheet(result, null) });
      }
    },
  };
}

function xcSheet(final: Standing[], race: Race | null): ResultSheet {
  const qualTime = new Map(qualification.map((s) => [s.competitor.id, s]));
  const finalIds = new Set(final.map((s) => s.competitor.id));
  const rows: SheetRow[] = final.map((s) => {
    const q = qualTime.get(s.competitor.id)!;
    return row(s, formatTime(s.time), formatGap(s.gap), [formatTime(q.time)], q.time);
  });
  qualification
    .filter((s) => !finalIds.has(s.competitor.id))
    .forEach((s, i) => rows.push(row(s, '–', '', [formatTime(s.time)], s.time, final.length + i + 1)));
  const myQual = qualification.find((s) => s.competitor.isPlayer)!;
  const myFinal = final.find((s) => s.competitor.isPlayer);
  const difficulty = race?.difficulty ?? getRace().difficulty;
  return {
    event: 'xc',
    variant: 'xc',
    difficulty: difficulty.id,
    title: 'Cross-Country Sprint',
    subtitle: `1.4 km freestyle · ${difficulty.name}`,
    mainLabel: 'Final',
    extraLabels: ['Qual'],
    rows,
    summary: myFinal
      ? `Final ${formatTime(myFinal.time)} · qualified ${ordinal(myQual.rank)} in ${formatTime(myQual.time)}`
      : `Qualified ${ordinal(myQual.rank)} in ${formatTime(myQual.time)}`,
  };
}
