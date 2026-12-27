// 대회 랭킹 리더보드 (2026-12-12, 12-13 단식·복식 분리 + MMR):
// ranking_log(0009, 0014 doubles 열)를 원본으로 삼아 ranking_mode_standing(0014) 물질화 테이블을 실시간 유지하고,
// 시즌·종목(singles|doubles)별 상위 순위표 + MMR + 내 순위 + 프로필 카드 꾸미기(card)를 반환한다.
// 하위 호환을 위해 ranking_standing(0012)도 함께 유지한다.
import { applyLadder, applyMmr, softResetMmr, DEFAULT_MMR, seasonOf, seasonName } from '../../game/rules/ladder.js';
import { displayName } from '../../game/rules/nickname.js';
import { isMaster } from '../../game/rules/masters.js';

const MAX_LIMIT = 100;
const CARD_RE = /^[a-z0-9_-]{1,24}$/i;
const cleanMode = m => (m === 'doubles' ? 'doubles' : 'singles');
// 12-27 (optimisation): per-DB WeakMap caches keep test DBs isolated while eliminating repeated D1 scans in production.
// - missingSyncedAt: once lazy pre-0014 backfill finds 0 missing non-master accounts, skip the full scan for 5 minutes.
// - boardCache: 5-second micro-cache for the shared public top-N board, invalidated immediately by syncRankingStanding.
const MISSING_CHECK_TTL_MS = 5 * 60 * 1000;
const BOARD_CACHE_TTL_MS = 5000;
const BOARD_CACHE_MAX = 24;
const missingSyncedAt = new WeakMap();
const boardCache = new WeakMap();

export function invalidateLeaderboardCache(db) {
  if (!db || typeof db !== 'object') return;
  boardCache.delete(db);
}

export function parseCardLook(raw) {
  if (typeof raw !== 'string' || !raw) return 'basic';
  try {
    const card = JSON.parse(raw)?.keys?.['astra-equipment']?.card;
    return typeof card === 'string' && CARD_RE.test(card) ? card : 'basic';
  } catch {
    return 'basic';
  }
}

// Replay one account's tournament events (for a single mode or combined) into per-season snapshots.
export function seasonSnapshots(events, now = Date.now()) {
  let s = { rank: 0, points: 0, shield: 0 }, mmr = DEFAULT_MMR, curSeason = 0;
  const bySeason = new Map();
  const advance = target => {
    while (curSeason < target) {
      curSeason++;
      s = { rank: Math.max(0, s.rank - 1), points: 0, shield: 0 };
      mmr = softResetMmr(mmr);
    }
  };
  for (const e of events) {
    const evSeason = seasonOf(e.at ?? 0);
    advance(evSeason);
    s = applyLadder(s, !!e.won, e.margin);
    mmr = applyMmr(mmr, !!e.won, e.margin);
    let rec = bySeason.get(curSeason);
    if (!rec) {
      rec = { season: curSeason, rank: s.rank, points: s.points, mmr, wins: 0, losses: 0, best_tier: s.rank, games: 0, updated: e.at ?? now };
      bySeason.set(curSeason, rec);
    }
    rec.rank = s.rank;
    rec.points = s.points;
    rec.mmr = mmr;
    rec.games++;
    if (e.won) rec.wins++; else rec.losses++;
    if (s.rank > rec.best_tier) rec.best_tier = s.rank;
    rec.updated = e.at ?? now;
  }
  return [...bySeason.values()];
}

// Recompute and upsert one account's ranking_mode_standing (singles & doubles) + legacy ranking_standing rows.
// 12-27 (optimisation): single LEFT JOIN query fetches account name + full ranking_log in 1 D1 RPC.
export async function syncRankingStanding(db, account, now = Date.now()) {
  if (!db || !account) return;
  const { results: joined } = await db.prepare(
    `SELECT a.name, l.won, l.margin, l.at, coalesce(l.doubles, 0) AS doubles
     FROM accounts a
     LEFT JOIN ranking_log l ON l.account = a.id
     WHERE a.id = ?
     ORDER BY l.at, l.rowid`
  ).bind(account).all();
  const owner = joined.length ? { name: joined[0].name } : null;
  const log = joined.filter(r => r.at != null);
  if (!owner || isMaster(owner.name)) {
    await db.batch([
      db.prepare('DELETE FROM ranking_mode_standing WHERE account = ?').bind(account),
      db.prepare('DELETE FROM ranking_standing WHERE account = ?').bind(account),
    ]);
    invalidateLeaderboardCache(db);
    return;
  }
  const singlesSnaps = seasonSnapshots(log.filter(e => !e.doubles), now);
  const doublesSnaps = seasonSnapshots(log.filter(e => !!e.doubles), now);
  const allSnaps = seasonSnapshots(log, now);
  if (!allSnaps.length) {
    await db.batch([
      db.prepare('DELETE FROM ranking_mode_standing WHERE account = ?').bind(account),
      db.prepare('DELETE FROM ranking_standing WHERE account = ?').bind(account),
    ]);
    invalidateLeaderboardCache(db);
    return;
  }
  const stmts = [];
  for (const [mode, snaps] of [['singles', singlesSnaps], ['doubles', doublesSnaps]]) {
    for (const r of snaps) {
      stmts.push(db.prepare(
        `INSERT INTO ranking_mode_standing(account, season, mode, rank, points, mmr, wins, losses, best_tier, games, updated)
         VALUES(?,?,?,?,?,?,?,?,?,?,?)
         ON CONFLICT(account, season, mode) DO UPDATE SET
           rank = excluded.rank, points = excluded.points, mmr = excluded.mmr, wins = excluded.wins,
           losses = excluded.losses, best_tier = excluded.best_tier, games = excluded.games, updated = excluded.updated
         WHERE excluded.games >= ranking_mode_standing.games`
      ).bind(account, r.season, mode, r.rank, r.points, r.mmr, r.wins, r.losses, r.best_tier, r.games, r.updated));
    }
  }
  for (const r of allSnaps) {
    stmts.push(db.prepare(
      `INSERT INTO ranking_standing(account, season, rank, points, wins, losses, best_tier, games, updated)
       VALUES(?,?,?,?,?,?,?,?,?)
       ON CONFLICT(account, season) DO UPDATE SET
         rank = excluded.rank, points = excluded.points, wins = excluded.wins,
         losses = excluded.losses, best_tier = excluded.best_tier, games = excluded.games, updated = excluded.updated
       WHERE excluded.games >= ranking_standing.games`
    ).bind(account, r.season, r.rank, r.points, r.wins, r.losses, r.best_tier, r.games, r.updated));
  }
  if (stmts.length) await db.batch(stmts);
  invalidateLeaderboardCache(db);
}

// Lazily materialize any pre-0014 ranking_log accounts that do not yet have a ranking_mode_standing row.
// Excludes master accounts (which are intentionally absent from ranking_mode_standing) to avoid re-scanning them on
// every request, and skips re-scanning for 5 minutes once clean.
async function syncMissingStandings(db, now) {
  const wall = Date.now();
  const lastClean = missingSyncedAt.get(db);
  if (lastClean && wall - lastClean < MISSING_CHECK_TTL_MS) return;
  const { results } = await db.prepare(
    `SELECT DISTINCT l.account
     FROM ranking_log l
     JOIN accounts a ON a.id = l.account
     LEFT JOIN ranking_mode_standing s ON s.account = l.account
     WHERE s.account IS NULL
       AND lower(a.name) NOT IN ('kimjaemin', 'kimjaemin1')
     LIMIT 100`
  ).all();
  if (!results.length) {
    missingSyncedAt.set(db, wall);
    return;
  }
  for (const row of results) {
    await syncRankingStanding(db, row.account, now);
  }
  if (results.length < 100) missingSyncedAt.set(db, wall);
}

export async function getLeaderboard(db, { season = null, mode = 'singles', viewerAccount = null, limit = 50, now = Date.now() } = {}) {
  await syncMissingStandings(db, now);
  const currentSeason = seasonOf(now);
  const targetSeason = Number.isInteger(season) && season >= 0 && season <= currentSeason ? season : currentSeason;
  const targetMode = cleanMode(mode);
  const take = Math.max(1, Math.min(MAX_LIMIT, Number(limit) | 0 || 50));

  const wall = Date.now();
  const cacheKey = `${currentSeason}:${targetSeason}:${targetMode}:${take}`;
  let dbMap = boardCache.get(db);
  let cached = dbMap?.get(cacheKey);
  if (cached && wall - cached.at >= BOARD_CACHE_TTL_MS) cached = null;

  let entries, seasons, total;
  if (cached) {
    ({ entries, seasons, total } = cached);
  } else {
    const [{ results: rows }, { results: countRows }, { results: seasonRows }] = await db.batch([
      db.prepare(
        `SELECT rs.account, rs.rank, rs.points, rs.mmr, rs.wins, rs.losses, rs.best_tier, rs.games, rs.updated,
                a.name, a.nickname, pd.data AS pdata
         FROM ranking_mode_standing rs
         JOIN accounts a ON a.id = rs.account
         LEFT JOIN player_data pd ON pd.account = rs.account
         WHERE rs.season = ? AND rs.mode = ? AND rs.games > 0
         ORDER BY rs.rank DESC, rs.points DESC, rs.mmr DESC, rs.wins DESC, rs.updated ASC, rs.account ASC
         LIMIT ?`
      ).bind(targetSeason, targetMode, take),
      db.prepare('SELECT count(*) AS total FROM ranking_mode_standing WHERE season = ? AND mode = ? AND games > 0').bind(targetSeason, targetMode),
      db.prepare('SELECT DISTINCT season FROM ranking_mode_standing WHERE games > 0 ORDER BY season DESC'),
    ]);

    entries = rows.map((r, idx) => ({
      pos: idx + 1,
      account: r.account,
      nickname: displayName(r),
      tier: r.rank,
      points: Math.round(Number(r.points) * 10) / 10,
      mmr: Number(r.mmr) || DEFAULT_MMR,
      wins: r.wins,
      losses: r.losses,
      games: r.games,
      card: parseCardLook(r.pdata),
    }));

    const seasonSet = new Set([currentSeason, ...seasonRows.map(r => Number(r.season))]);
    seasons = [...seasonSet].filter(n => Number.isInteger(n) && n >= 0).sort((a, b) => b - a)
      .map(n => ({ id: n, label: seasonName(n), current: n === currentSeason }));
    total = Number(countRows?.[0]?.total) || 0;

    if (!dbMap) { dbMap = new Map(); boardCache.set(db, dbMap); }
    if (dbMap.size >= BOARD_CACHE_MAX) dbMap.delete(dbMap.keys().next().value);
    dbMap.set(cacheKey, { at: wall, entries, seasons, total });
  }

  let me = null;
  if (viewerAccount) {
    // Fast path: if the viewer is already in the top-N board entries, avoid 4 extra D1 queries!
    const inBoard = entries.find(e => e.account === viewerAccount);
    if (inBoard) {
      me = {
        pos: inBoard.pos,
        account: inBoard.account,
        nickname: inBoard.nickname,
        tier: inBoard.tier,
        points: inBoard.points,
        mmr: inBoard.mmr,
        wins: inBoard.wins,
        losses: inBoard.losses,
        games: inBoard.games,
        card: inBoard.card,
        master: false,
        ranked: true,
      };
    } else {
      const [{ results: accRows }, { results: pdRows }, { results: mineRows }] = await db.batch([
        db.prepare('SELECT id, name, nickname FROM accounts WHERE id = ?').bind(viewerAccount),
        db.prepare('SELECT data FROM player_data WHERE account = ?').bind(viewerAccount),
        db.prepare('SELECT rank, points, mmr, wins, losses, games, updated FROM ranking_mode_standing WHERE account = ? AND season = ? AND mode = ? AND games > 0')
          .bind(viewerAccount, targetSeason, targetMode),
      ]);
      const acc = accRows?.[0] ?? null, pd = pdRows?.[0] ?? null, mine = mineRows?.[0] ?? null;
      if (acc) {
        const master = isMaster(acc.name);
        const card = parseCardLook(pd?.data);
        if (master) {
          me = { pos: null, account: acc.id, nickname: displayName(acc), tier: 7, points: 100, mmr: 3000, wins: 0, losses: 0, games: 0, card, master: true, ranked: false };
        } else if (mine) {
          const posRow = await db.prepare(
            `SELECT 1 + count(*) AS pos FROM ranking_mode_standing
             WHERE season = ? AND mode = ? AND games > 0 AND (
               rank > ? OR
               (rank = ? AND points > ?) OR
               (rank = ? AND points = ? AND mmr > ?) OR
               (rank = ? AND points = ? AND mmr = ? AND wins > ?) OR
               (rank = ? AND points = ? AND mmr = ? AND wins = ? AND updated < ?) OR
               (rank = ? AND points = ? AND mmr = ? AND wins = ? AND updated = ? AND account < ?)
             )`
          ).bind(
            targetSeason, targetMode,
            mine.rank,
            mine.rank, mine.points,
            mine.rank, mine.points, mine.mmr,
            mine.rank, mine.points, mine.mmr, mine.wins,
            mine.rank, mine.points, mine.mmr, mine.wins, mine.updated,
            mine.rank, mine.points, mine.mmr, mine.wins, mine.updated, acc.id,
          ).first();
          me = {
            pos: Number(posRow?.pos) || 1,
            account: acc.id,
            nickname: displayName(acc),
            tier: mine.rank,
            points: Math.round(Number(mine.points) * 10) / 10,
            mmr: Number(mine.mmr) || DEFAULT_MMR,
            wins: mine.wins,
            losses: mine.losses,
            games: mine.games,
            card,
            master: false,
            ranked: true,
          };
        } else {
          me = { pos: null, account: acc.id, nickname: displayName(acc), tier: 0, points: 0, mmr: DEFAULT_MMR, wins: 0, losses: 0, games: 0, card, master: false, ranked: false };
        }
      }
    }
  }

  return {
    mode: targetMode,
    season: targetSeason,
    seasonLabel: seasonName(targetSeason),
    currentSeason,
    seasons,
    total,
    updatedAt: now,
    entries,
    me,
  };
}
