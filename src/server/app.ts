import express from 'express';
import {
  buildSpoilerFreeShareCard,
  CAR_SPECS,
  computeRatingTier,
  evaluateYardState,
  generateDailyPuzzle,
  getPrevUtcDateKey,
  getUtcDateKey,
  type CarId,
  type RatingTier,
  type SwitchTuple,
  type YardPuzzle,
  type YardState,
} from '../shared/yardEngine.js';

export interface LeaderboardEntry {
  username: string;
  movesUsed: number;
  elapsedSec: number;
  hintsUsed: number;
  streak: number;
  tier: RatingTier;
}

export interface DailyStatsSummary {
  dateKey: string;
  optimalPar: number;
  totalClears: number;
  goldClears: number;
  silverClears: number;
  bronzeClears: number;
  totalMovesSum: number;
  avgMoves: number;
}

export interface RedisLike {
  get(key: string): Promise<string | undefined | null>;
  set(key: string, value: string): Promise<unknown>;
}

export interface RedditLike {
  getCurrentUser(): Promise<{ username?: string } | null | undefined>;
  setUserFlair(opts: { subredditName: string; username: string; text: string }): Promise<unknown>;
  submitComment(opts: { id: `t1_${string}` | `t3_${string}`; text: string }): Promise<unknown>;
  submitCustomPost(opts: {
    subredditName: string;
    title: string;
    entry: string;
  }): Promise<{ id: string; url?: string }>;
}

export interface ContextLike {
  subredditName?: string;
  postId?: string;
}

export interface ServerDeps {
  redis: RedisLike;
  reddit: RedditLike;
  context: ContextLike;
}

export function isValidDateKey(raw: unknown): raw is string {
  return typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw);
}

const VALID_CAR_IDS = new Set<string>(Object.keys(CAR_SPECS));

export function sanitizeYardState(raw: unknown, puzzle: YardPuzzle): YardState | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as { tracks?: unknown; switches?: unknown };
  if (!Array.isArray(candidate.tracks) || candidate.tracks.length !== 6) return null;
  if (!Array.isArray(candidate.switches) || candidate.switches.length !== 4) return null;

  const switches: (0 | 1)[] = [];
  for (const s of candidate.switches) {
    if (s !== 0 && s !== 1) return null;
    switches.push(s);
  }

  const tracks: CarId[][] = [];
  const seenCars: string[] = [];
  for (let i = 0; i < 6; i++) {
    const t = candidate.tracks[i];
    if (!Array.isArray(t) || t.length > puzzle.trackCapacities[i]) return null;
    const cleanTrack: CarId[] = [];
    for (const c of t) {
      if (typeof c !== 'string' || !VALID_CAR_IDS.has(c)) return null;
      cleanTrack.push(c as CarId);
      seenCars.push(c);
    }
    tracks.push(cleanTrack);
  }

  // Verify exact car multiset matches puzzle
  const expectedCars = puzzle.targetEast.flat().sort();
  const actualCars = [...seenCars].sort();
  if (expectedCars.length !== actualCars.length) return null;
  for (let i = 0; i < expectedCars.length; i++) {
    if (expectedCars[i] !== actualCars[i]) return null;
  }

  return {
    tracks: tracks as YardState['tracks'],
    switches: switches as SwitchTuple,
  };
}

function emptyStats(dateKey: string, optimalPar: number): DailyStatsSummary {
  return {
    dateKey,
    optimalPar,
    totalClears: 0,
    goldClears: 0,
    silverClears: 0,
    bronzeClears: 0,
    totalMovesSum: 0,
    avgMoves: 0,
  };
}

export function createApp(deps: ServerDeps) {
  const { redis, reddit, context } = deps;
  const app = express();
  app.use(express.json());

  app.get('/api/init', async (req, res) => {
    try {
      const requestedDate = req.query.date;
      const todayKey = getUtcDateKey();
      const dateKey = isValidDateKey(requestedDate) ? requestedDate : todayKey;
      const puzzle = generateDailyPuzzle(dateKey);
      const user = await reddit.getCurrentUser().catch(() => null);
      const username = user?.username || 'redditor';

      const streakKey = `switchyard:streak:${username}`;
      const lastSolvedKey = `switchyard:last_solved:${username}`;
      const solvedKey = `switchyard:solved:${dateKey}:${username}`;
      const lbKey = `switchyard:leaderboard:${dateKey}`;
      const statsKey = `switchyard:stats:${dateKey}`;

      const [streakRaw, lastSolved, solvedRaw, lbRaw, statsRaw] = await Promise.all([
        redis.get(streakKey),
        redis.get(lastSolvedKey),
        redis.get(solvedKey),
        redis.get(lbKey),
        redis.get(statsKey),
      ]);

      const prevDay = getPrevUtcDateKey(todayKey, 1);
      let streak = parseInt(streakRaw || '0', 10) || 0;
      if (lastSolved && lastSolved !== todayKey && lastSolved !== prevDay) {
        streak = 0;
      }

      const leaderboard: LeaderboardEntry[] = lbRaw ? JSON.parse(lbRaw) : [];
      const stats: DailyStatsSummary = statsRaw
        ? JSON.parse(statsRaw)
        : emptyStats(dateKey, puzzle.optimalPar);

      res.json({
        mode: 'devvit',
        username,
        dateKey,
        todayKey,
        puzzle,
        streak,
        todayResult: solvedRaw ? JSON.parse(solvedRaw) : null,
        leaderboard: leaderboard.slice(0, 10),
        stats,
      });
    } catch (err) {
      console.error('GET /api/init error:', err);
      res.status(500).json({ error: 'Failed to initialize SwitchYard Daily state' });
    }
  });

  app.get('/api/daily-stats', async (req, res) => {
    try {
      const requestedDate = req.query.date;
      const dateKey = isValidDateKey(requestedDate) ? requestedDate : getUtcDateKey();
      const puzzle = generateDailyPuzzle(dateKey);

      const lbKey = `switchyard:leaderboard:${dateKey}`;
      const statsKey = `switchyard:stats:${dateKey}`;

      const [lbRaw, statsRaw] = await Promise.all([redis.get(lbKey), redis.get(statsKey)]);
      const leaderboard: LeaderboardEntry[] = lbRaw ? JSON.parse(lbRaw) : [];
      const stats: DailyStatsSummary = statsRaw
        ? JSON.parse(statsRaw)
        : emptyStats(dateKey, puzzle.optimalPar);

      res.json({
        dateKey,
        puzzleNumber: puzzle.puzzleNumber,
        optimalPar: puzzle.optimalPar,
        stats,
        leaderboard: leaderboard.slice(0, 10),
      });
    } catch (err) {
      console.error('GET /api/daily-stats error:', err);
      res.status(500).json({ error: 'Failed to fetch daily stats' });
    }
  });

  app.post('/api/submit-clear', async (req, res) => {
    try {
      const {
        dateKey: requestedDate,
        finalState: rawState,
        movesUsed: rawMovesUsed,
        elapsedSec,
        hintsUsed,
      } = req.body as {
        dateKey?: string;
        finalState?: unknown;
        movesUsed?: number;
        elapsedSec?: number;
        hintsUsed?: number;
      };

      const todayKey = getUtcDateKey();
      const dateKey = isValidDateKey(requestedDate) ? requestedDate : todayKey;
      const puzzle = generateDailyPuzzle(dateKey);
      const finalState = sanitizeYardState(rawState, puzzle);

      if (!finalState) {
        res.status(400).json({ error: 'Invalid yard state payload' });
        return;
      }

      const evalRes = evaluateYardState(puzzle, finalState);
      if (!evalRes.isSolved) {
        res.status(400).json({
          error: 'Submitted yard configuration does not match target outbound manifest',
          matchedEastCars: evalRes.matchedEastCars,
          totalTargetCars: evalRes.totalTargetCars,
        });
        return;
      }

      const user = await reddit.getCurrentUser().catch(() => null);
      const username = user?.username || 'redditor';

      const streakKey = `switchyard:streak:${username}`;
      const lastSolvedKey = `switchyard:last_solved:${username}`;
      const solvedKey = `switchyard:solved:${dateKey}:${username}`;
      const lbKey = `switchyard:leaderboard:${dateKey}`;
      const statsKey = `switchyard:stats:${dateKey}`;

      const [alreadySolved, lastSolved, streakRaw, lbRaw, statsRaw] = await Promise.all([
        redis.get(solvedKey),
        redis.get(lastSolvedKey),
        redis.get(streakKey),
        redis.get(lbKey),
        redis.get(statsKey),
      ]);

      let streak = parseInt(streakRaw || '0', 10) || 0;
      if (!alreadySolved && dateKey === todayKey) {
        const prevDay = getPrevUtcDateKey(dateKey, 1);
        streak = lastSolved === prevDay ? streak + 1 : 1;
        await Promise.all([
          redis.set(streakKey, String(streak)),
          redis.set(lastSolvedKey, dateKey),
        ]);
      }

      const movesUsed = Math.max(
        puzzle.optimalPar,
        Math.floor(Number(rawMovesUsed) || puzzle.optimalPar)
      );
      const safeElapsed = Math.max(1, Math.floor(Number(elapsedSec) || 1));
      const safeHints = Math.max(0, Math.floor(Number(hintsUsed) || 0));
      const tier = computeRatingTier(movesUsed, puzzle.optimalPar, safeHints);

      const resultRecord = {
        movesUsed,
        elapsedSec: safeElapsed,
        hintsUsed: safeHints,
        streak,
        tier,
        solvedAt: new Date().toISOString(),
      };

      const stats: DailyStatsSummary = statsRaw
        ? JSON.parse(statsRaw)
        : emptyStats(dateKey, puzzle.optimalPar);

      if (!alreadySolved) {
        await redis.set(solvedKey, JSON.stringify(resultRecord));
        stats.totalClears += 1;
        stats.totalMovesSum += movesUsed;
        stats.avgMoves = Number((stats.totalMovesSum / stats.totalClears).toFixed(2));
        if (tier === 'Gold') stats.goldClears += 1;
        else if (tier === 'Silver') stats.silverClears += 1;
        else stats.bronzeClears += 1;
        await redis.set(statsKey, JSON.stringify(stats));
      }

      const leaderboard: LeaderboardEntry[] = lbRaw ? JSON.parse(lbRaw) : [];
      const existingIdx = leaderboard.findIndex((e) => e.username === username);
      const entry: LeaderboardEntry = {
        username,
        movesUsed,
        elapsedSec: safeElapsed,
        hintsUsed: safeHints,
        streak,
        tier,
      };

      if (existingIdx >= 0) {
        const prev = leaderboard[existingIdx];
        const better =
          entry.movesUsed < prev.movesUsed ||
          (entry.movesUsed === prev.movesUsed && entry.hintsUsed < prev.hintsUsed) ||
          (entry.movesUsed === prev.movesUsed &&
            entry.hintsUsed === prev.hintsUsed &&
            entry.elapsedSec < prev.elapsedSec);
        if (better) {
          leaderboard[existingIdx] = entry;
        }
      } else {
        leaderboard.push(entry);
      }

      leaderboard.sort(
        (a, b) =>
          a.movesUsed - b.movesUsed ||
          a.hintsUsed - b.hintsUsed ||
          a.elapsedSec - b.elapsedSec
      );
      await redis.set(lbKey, JSON.stringify(leaderboard.slice(0, 50)));

      if (context.subredditName && username !== 'redditor') {
        await reddit
          .setUserFlair({
            subredditName: context.subredditName,
            username,
            text: `${streak}d SwitchYard Streak`,
          })
          .catch(() => {});
      }

      const shareCard = buildSpoilerFreeShareCard({
        puzzle,
        finalState,
        movesUsed,
        elapsedSec: safeElapsed,
        hintsUsed: safeHints,
        streak,
      });

      res.json({
        ok: true,
        streak,
        tier,
        shareCard,
        leaderboard: leaderboard.slice(0, 10),
        stats,
      });
    } catch (err) {
      console.error('POST /api/submit-clear error:', err);
      res.status(500).json({ error: 'Failed to submit SwitchYard clear' });
    }
  });

  app.post('/api/share-comment', async (req, res) => {
    try {
      const { shareCard } = req.body as { shareCard?: string };
      if (!shareCard || !context.postId) {
        res.status(400).json({ error: 'Missing shareCard or postId' });
        return;
      }
      if (!context.postId.startsWith('t1_') && !context.postId.startsWith('t3_')) {
        res.status(400).json({ error: 'Invalid postId prefix' });
        return;
      }
      await reddit.submitComment({
        id: context.postId as `t1_${string}` | `t3_${string}`,
        text: shareCard,
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('POST /api/share-comment error:', err);
      res.status(500).json({ error: 'Failed to post Reddit comment' });
    }
  });

  async function createSwitchYardPost() {
    const dateKey = getUtcDateKey();
    const daily = generateDailyPuzzle(dateKey);
    return reddit.submitCustomPost({
      subredditName: context.subredditName || '',
      title: `SwitchYard #${daily.puzzleNumber} — Daily Freight Shunting & Turnout Puzzle (${dateKey})`,
      entry: 'default',
    });
  }

  app.post('/internal/on-app-install', async (_req, res) => {
    try {
      const post = await createSwitchYardPost();
      res.json({ status: 'ok', postId: post.id, url: post.url });
    } catch (err) {
      console.error('POST /internal/on-app-install error:', err);
      res.status(500).json({ error: 'Failed to create SwitchYard post on install' });
    }
  });

  app.post('/internal/menu/post-create', async (_req, res) => {
    try {
      const post = await createSwitchYardPost();
      const shortId = post.id.replace(/^t3_/, '');
      res.json({
        navigateTo:
          post.url || `https://reddit.com/r/${context.subredditName}/comments/${shortId}`,
      });
    } catch (err) {
      console.error('POST /internal/menu/post-create error:', err);
      res.status(400).json({ status: 'error', message: 'Failed to create post' });
    }
  });

  return app;
}
