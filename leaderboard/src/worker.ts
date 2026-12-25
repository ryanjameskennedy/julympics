import {
  BATCH_SIZE,
  BOARD_ROWS,
  boardRule,
  cleanChampionship,
  cleanResult,
  higherWins,
  isDifficulty,
  type Board,
  type ChampionshipRow,
  type Latest,
  type ResultRow,
} from '../../src/online/rules';

interface Env {
  DB: D1Database;
  WRITES: RateLimit;
  ALLOWED_ORIGINS: string;
}

const PLAYER_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const MAX_BODY_LENGTH = 32_000;

const RESULT_COLUMNS = `played_at AS playedAt, name, event, variant, difficulty, category, score, rank, field, player = ?1 AS mine`;
const CHAMPIONSHIP_COLUMNS = `played_at AS playedAt, name, difficulty, category, sweden_rank AS swedenRank, gold, silver, bronze, player = ?1 AS mine`;

class Refusal extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function withMine<Row extends { mine: boolean }>(rows: Row[]): Row[] {
  return rows.map((row) => ({ ...row, mine: Boolean(row.mine) }));
}

async function latest(db: D1Database, player: string): Promise<Latest> {
  const [rows, counts] = await db.batch([
    db.prepare(`SELECT ${RESULT_COLUMNS} FROM results ORDER BY played_at DESC LIMIT ${BOARD_ROWS}`).bind(player),
    db.prepare(`SELECT COUNT(*) AS total, COUNT(DISTINCT player || name) AS players FROM results`),
  ]);
  const { total, players } = counts.results[0] as { total: number; players: number };
  return { total, players, rows: withMine(rows.results as ResultRow[]) };
}

async function eventBoard(db: D1Database, player: string, event: string, variant: string): Promise<Board<ResultRow>> {
  const rule = boardRule(event, variant);
  if (!rule) throw new Refusal(404, 'No such leaderboard');
  const order = `score ${higherWins(rule.event) ? 'DESC' : 'ASC'}, played_at`;
  const best = `SELECT *, ROW_NUMBER() OVER (PARTITION BY player, name ORDER BY ${order}) AS nth FROM results WHERE event = ?2 AND variant = ?3`;
  const { results } = await db
    .prepare(`SELECT ${RESULT_COLUMNS}, COUNT(*) OVER () AS total FROM (${best}) WHERE nth = 1 ORDER BY ${order} LIMIT ${BOARD_ROWS}`)
    .bind(player, event, variant)
    .all<ResultRow & { total: number }>();
  return { total: results[0]?.total ?? 0, rows: withMine(results.map(({ total: _, ...row }) => row)) };
}

async function championshipBoard(db: D1Database, player: string, difficulty: string): Promise<Board<ChampionshipRow>> {
  if (!isDifficulty(difficulty)) throw new Refusal(404, 'No such leaderboard');
  const order = `gold DESC, silver DESC, bronze DESC, sweden_rank, played_at`;
  const best = `SELECT *, ROW_NUMBER() OVER (PARTITION BY player, name ORDER BY ${order}) AS nth FROM championships WHERE difficulty = ?2`;
  const { results } = await db
    .prepare(`SELECT ${CHAMPIONSHIP_COLUMNS}, COUNT(*) OVER () AS total FROM (${best}) WHERE nth = 1 ORDER BY ${order} LIMIT ${BOARD_ROWS}`)
    .bind(player, difficulty)
    .all<ChampionshipRow & { total: number }>();
  return { total: results[0]?.total ?? 0, rows: withMine(results.map(({ total: _, ...row }) => row)) };
}

function cleanList<T>(list: unknown, clean: (input: Record<string, unknown>, now: number) => T | null): T[] {
  if (!Array.isArray(list)) return [];
  if (list.length > BATCH_SIZE) throw new Refusal(413, 'Too many results at once');
  const now = Date.now();
  return list.map((entry) => (entry && typeof entry === 'object' ? clean(entry, now) : null)).filter((entry) => entry !== null);
}

async function save(db: D1Database, player: string, request: Request): Promise<{ accepted: number }> {
  const body = await request.text();
  if (body.length > MAX_BODY_LENGTH) throw new Refusal(413, 'Too much data at once');
  let input: { results?: unknown; championships?: unknown } | null;
  try {
    input = JSON.parse(body);
  } catch {
    throw new Refusal(400, 'Not valid JSON');
  }
  const results = cleanList(input?.results, cleanResult);
  const championships = cleanList(input?.championships, cleanChampionship);
  const value = (key: string) => `json_extract(value, '$.${key}')`;
  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO results (player, played_at, name, event, variant, difficulty, category, score, rank, field)
         SELECT ?1, ${['playedAt', 'name', 'event', 'variant', 'difficulty', 'category', 'score', 'rank', 'field'].map(value).join(', ')} FROM json_each(?2)`,
      )
      .bind(player, JSON.stringify(results)),
    db
      .prepare(
        `INSERT OR IGNORE INTO championships (player, played_at, name, difficulty, category, sweden_rank, gold, silver, bronze)
         SELECT ?1, ${['playedAt', 'name', 'difficulty', 'category', 'swedenRank', 'gold', 'silver', 'bronze'].map(value).join(', ')} FROM json_each(?2)`,
      )
      .bind(player, JSON.stringify(championships)),
  ]);
  return { accepted: results.length + championships.length };
}

async function forget(db: D1Database, player: string): Promise<{ removed: number }> {
  const done = await db.batch([
    db.prepare('DELETE FROM results WHERE player = ?').bind(player),
    db.prepare('DELETE FROM championships WHERE player = ?').bind(player),
  ]);
  return { removed: done.reduce((sum, r) => sum + r.meta.changes, 0) };
}

async function answer(request: Request, env: Env): Promise<unknown> {
  const [section, ...rest] = new URL(request.url).pathname.split('/').filter(Boolean);
  const player = request.headers.get('X-Player') ?? '';
  if (request.method === 'GET') {
    if (section === 'latest') return latest(env.DB, player);
    if (section === 'events' && rest.length === 2) return eventBoard(env.DB, player, rest[0], rest[1]);
    if (section === 'julympics' && rest.length === 1) return championshipBoard(env.DB, player, rest[0]);
  }
  if (section === 'results' && (request.method === 'POST' || request.method === 'DELETE')) {
    if (!PLAYER_ID.test(player)) throw new Refusal(400, 'Missing player id');
    const { success } = await env.WRITES.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'unknown' });
    if (!success) throw new Refusal(429, 'Slow down a little');
    return request.method === 'POST' ? save(env.DB, player, request) : forget(env.DB, player);
  }
  throw new Refusal(404, 'Not found');
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin') ?? '';
  if (!env.ALLOWED_ORIGINS.split(' ').includes(origin)) return { Vary: 'Origin' };
  return {
    Vary: 'Origin',
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, DELETE',
    'Access-Control-Allow-Headers': 'Content-Type, X-Player',
    'Access-Control-Max-Age': '86400',
  };
}

export default {
  async fetch(request, env): Promise<Response> {
    const headers = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    try {
      return Response.json(await answer(request, env), { headers });
    } catch (error) {
      if (error instanceof Refusal) return Response.json({ error: error.message }, { status: error.status, headers });
      console.error(error);
      return Response.json({ error: 'The leaderboard had a problem' }, { status: 500, headers });
    }
  },
} satisfies ExportedHandler<Env>;
