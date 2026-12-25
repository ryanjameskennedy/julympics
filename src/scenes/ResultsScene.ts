import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { NATIONS } from '../data/nations';
import { EVENTS } from '../events/events';
import { launchEvent } from '../events/launch';
import { formatScore, type ResultSheet, type SheetRow } from '../events/sheet';
import { biathlonSheet } from '../events/skiFlow';
import { fetchEventBoard, hasAnswered, hasLeaderboard, isSharing, declineSharing, sendResults, startSharing } from '../online/leaderboard';
import { getRace } from '../race/race';
import { CATEGORY_NAMES } from '../data/athletes';
import { getSession, loadChampionship, recordEventResult } from '../session';
import { addRecord, bestFor } from '../storage';
import { drawFlag } from '../ui/flags';
import { addSky, drawMountains } from '../ui/scenery';
import { drawSkier } from '../ui/skier';
import { openSharePrompt } from '../ui/sharePrompt';
import { button, text } from '../ui/widgets';
import { ordinal, shortName } from '../util/format';

export interface ResultsData {
  sheet?: ResultSheet;
}

interface Confetti {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  color: number;
}

export class ResultsScene extends Phaser.Scene {
  private confetti: Confetti[] = [];
  private confettiGfx!: Phaser.GameObjects.Graphics;
  private sheet!: ResultSheet;
  private asking = false;

  constructor() {
    super('Results');
  }

  create(data: ResultsData): void {
    this.input.setDefaultCursor('default');
    this.cameras.main.fadeIn(400, 11, 37, 69);
    const sheet = data?.sheet ?? biathlonSheet(getRace());
    this.sheet = sheet;
    this.asking = false;
    const session = getSession();
    const rows = sheet.rows;
    const me = rows.find((r) => r.isPlayer)!;
    const unit = EVENTS[sheet.event].unit;
    const previousBest = bestFor(sheet.event, sheet.variant, sheet.difficulty);
    const better = (a: number, b: number) => (unit === 'points' ? a > b : a < b);
    const newBest = !me.dnf && (previousBest === null || better(me.score, previousBest.score));
    const winner = rows[0];
    const norwayInField = rows.some((r) => r.nation === 'NOR');
    addRecord({
      date: new Date().toISOString(),
      name: me.name,
      event: sheet.event,
      variant: sheet.variant,
      difficulty: sheet.difficulty,
      category: session.category,
      rank: me.rank,
      field: rows.length,
      score: me.score,
      dnf: me.dnf || undefined,
      misses: sheet.misses ?? [],
      winner: winner.name,
      winnerNation: winner.nation,
      norwayBeaten: norwayInField && rows.every((r) => r.nation !== 'NOR' || r.rank > me.rank),
      championship: session.championship || undefined,
    });
    const championship = session.championship ? loadChampionship() : null;
    if (championship) recordEventResult(championship, sheet.event, rows);

    addSky(this);
    const bg = this.add.graphics();
    drawMountains(bg, 300, 470);
    bg.fillStyle(0xf4f8fc, 1).fillRect(0, 470, GAME_WIDTH, GAME_HEIGHT - 470);
    bg.fillStyle(0x0b2545, 0.92).fillRoundedRect(500, 24, 760, 672, 16);

    text(this, 40, 30, `${championship ? 'JULYMPICS' : 'THE VERDICT IS IN'} · ${CATEGORY_NAMES[session.category].toUpperCase()}`, 18, '#0b2545');
    const title = text(this, 40, 54, sheet.title, 34, '#0b2545');
    if (title.width > 440) title.setScale(440 / title.width);
    text(this, 40, 96, sheet.subtitle, 18, '#24558c');

    this.drawPodium(rows, sheet.event === 'biathlon');
    this.drawTable(sheet);

    const norwayAhead = rows.filter((r) => r.nation === 'NOR' && r.rank < me.rank).length;
    let verdict: string;
    if (me.dnf) verdict = `${me.main} this time.\n${winner.name} (${winner.nation}) wins.`;
    else if (me.rank === 1) verdict = `GOLD FOR SWEDEN!\n${me.name} beats Norway!`;
    else if (norwayInField && norwayAhead === 0) verdict = `${ordinal(me.rank)} place, ahead of\nevery Norwegian!`;
    else if (winner.nation === 'NOR') verdict = `Norway on top again.\n${winner.name} wins. Revenge next time!`;
    else verdict = `${winner.name} (${winner.nation}) wins.\nYou were ${ordinal(me.rank)}.`;
    text(this, 250, 470, verdict, 24, me.rank === 1 && !me.dnf ? '#c99a00' : '#0b2545', { align: 'center' }).setOrigin(0.5, 0);

    let pbLine = '';
    if (!me.dnf) {
      const fmt = (v: number) => formatScore(sheet.event, v);
      pbLine = newBest
        ? previousBest === null
          ? 'First result recorded!'
          : `New personal best! (was ${fmt(previousBest.score)})`
        : `Personal best ${fmt(previousBest!.score)}`;
    }
    text(this, 250, 548, `${sheet.summary}\n${pbLine}`, 18, '#24558c', { align: 'center' }).setOrigin(0.5, 0);

    if (championship) {
      button(this, 92, 650, 150, 52, 'Continue', () => this.scene.start('Standings'), { primary: true, size: 20 });
      button(this, 252, 650, 150, 52, 'Records', () => this.scene.start('Records'), { size: 19 });
      button(this, 412, 650, 150, 52, 'Main menu', () => this.scene.start('Menu'), { size: 19 });
      this.onEnter(() => this.scene.start('Standings'));
    } else {
      button(this, 92, 650, 150, 52, 'Go again', () => this.again(), { primary: true, size: 20 });
      button(this, 252, 650, 150, 52, 'Records', () => this.scene.start('Records'), { size: 19 });
      button(this, 412, 650, 150, 52, 'Main menu', () => this.scene.start('Menu'), { size: 19 });
      this.onEnter(() => this.again());
    }

    if (!me.dnf) this.share(me.name);

    this.confettiGfx = this.add.graphics().setDepth(10);
    this.confetti = [];
    if (!me.dnf && me.rank <= 3) {
      sfx.fanfare();
      const colors = me.rank === 1 ? [0x006aa7, 0xfecc02, 0xffffff] : [0x006aa7, 0xfecc02, 0xcd7f32, 0xc0c0c0];
      for (let i = 0; i < 160; i++) {
        this.confetti.push({
          x: Math.random() * GAME_WIDTH,
          y: -Math.random() * GAME_HEIGHT,
          vx: (Math.random() - 0.5) * 60,
          vy: 80 + Math.random() * 120,
          rot: Math.random() * Math.PI,
          spin: (Math.random() - 0.5) * 8,
          color: colors[i % colors.length],
        });
      }
    }
  }

  private onEnter(go: () => void): void {
    this.input.keyboard?.on('keydown-ENTER', (ev: KeyboardEvent) => !ev.repeat && !this.asking && go());
  }

  private share(playedAs: string): void {
    if (!hasLeaderboard()) return;
    const status = text(this, 250, 607, '', 16, '#9b6a00').setOrigin(0.5);
    const show = (sending: Promise<void>) => {
      status.setText('Sending to the leaderboard…');
      sending
        .then(() => fetchEventBoard(this.sheet.event, this.sheet.variant))
        .then(({ rows, total }) => {
          const place = rows.findIndex((r) => r.mine) + 1;
          return place ? `Shared leaderboard: ${ordinal(place)} of ${total}` : 'Added to the shared leaderboard';
        })
        .catch(() => 'Leaderboard not reachable: it will be sent next time')
        .then((line) => status.active && status.setText(line));
    };
    if (isSharing()) show(sendResults());
    else if (!hasAnswered()) {
      this.time.delayedCall(1200, () => {
        this.asking = true;
        openSharePrompt(this, playedAs, (name) => {
          this.asking = false;
          if (name) show(startSharing(name, playedAs));
          else declineSharing();
        });
      });
    }
  }

  private again(): void {
    launchEvent(this.scene, this.sheet.event, this.sheet.variant);
  }

  private drawPodium(rows: SheetRow[], rifle: boolean): void {
    const g = this.add.graphics();
    const base = 420;
    const blocks: [number, number, number, string][] = [
      [0, 250, 120, '1'],
      [1, 120, 85, '2'],
      [2, 380, 60, '3'],
    ];
    for (const [idx, x, h, label] of blocks) {
      const r = rows[idx];
      if (!r || r.dnf) continue;
      g.fillStyle(idx === 0 ? 0xfecc02 : idx === 1 ? 0xc0c7d0 : 0xd09a5c, 1).fillRect(x - 58, base - h, 116, h);
      g.lineStyle(2, 0x0b2545, 0.4).strokeRect(x - 58, base - h, 116, h);
      text(this, x, base - h / 2, label, 40, '#0b2545').setOrigin(0.5);
      drawSkier(g, x, base - h, 0, 0, 'stand', NATIONS[r.nation], 1.1, 1, rifle);
      drawFlag(g, r.nation, x - 18, base - h - 132, 36, 24);
      const who = r.isPlayer ? r.name.split(' ')[0] : shortName(r.name);
      text(this, x, base - h - 150, who, 17, r.isPlayer ? '#c99a00' : '#0b2545').setOrigin(0.5);
    }
  }

  private drawTable(sheet: ResultSheet): void {
    const g = this.add.graphics();
    const x = 520;
    const top = 44;
    const rows = sheet.rows;
    const rowH = Math.min(36, (GAME_HEIGHT - 100) / rows.length);
    const extraX = sheet.extraLabels.length > 1 ? [470, 552] : [552];
    text(this, x + 8, top, 'Rk', 14, '#9fb8d6');
    text(this, x + 90, top, 'Athlete', 14, '#9fb8d6');
    sheet.extraLabels.forEach((label, i) => text(this, x + extraX[i], top, label, 14, '#9fb8d6').setOrigin(1, 0));
    text(this, x + 640, top, sheet.mainLabel, 14, '#9fb8d6').setOrigin(1, 0);
    text(this, x + 726, top, 'Behind', 14, '#9fb8d6').setOrigin(1, 0);
    rows.forEach((r, i) => {
      const y = top + 26 + i * rowH;
      if (r.isPlayer) g.fillStyle(0xfecc02, 0.25).fillRoundedRect(x - 4, y - 3, 736, rowH - 2, 6);
      else if (i % 2) g.fillStyle(0xffffff, 0.04).fillRect(x - 4, y - 3, 736, rowH - 2);
      const color = r.isPlayer ? '#fecc02' : r.nation === 'NOR' ? '#ff9b9b' : '#ffffff';
      text(this, x + 8, y, r.dnf ? '–' : String(r.rank), 17, color);
      drawFlag(g, r.nation, x + 48, y + 2, 28, 18);
      const name = text(this, x + 90, y, r.name, 17, color);
      if (name.width > 220) name.setScale(220 / name.width);
      text(this, x + 318, y + 2, r.nation, 14, '#9fb8d6');
      r.extra.forEach((value, k) => text(this, x + extraX[k], y, value, 17, color).setOrigin(1, 0));
      text(this, x + 640, y, r.main, 17, color).setOrigin(1, 0);
      text(this, x + 726, y, r.behind, 17, color).setOrigin(1, 0);
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    const g = this.confettiGfx.clear();
    for (const p of this.confetti) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      if (p.y > GAME_HEIGHT + 10) {
        p.y = -10;
        p.x = Math.random() * GAME_WIDTH;
      }
      const w = 9 * Math.abs(Math.cos(p.rot));
      g.fillStyle(p.color, 1).fillRect(p.x - w / 2, p.y - 3, Math.max(1, w), 6);
    }
  }
}
