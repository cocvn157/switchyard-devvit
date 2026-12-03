import http from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, isValidDateKey, sanitizeYardState } from '../src/server/app';
import {
  applyYardAction,
  cloneState,
  generateDailyPuzzle,
  getPrevUtcDateKey,
  getUtcDateKey,
  type YardState,
} from '../src/shared/yardEngine';

function createMockDeps(username = 'yardmaster_test', subredditName = 'SwitchYardTest') {
  const store = new Map<string, string>();
  const flairs: { username: string; text: string }[] = [];
  const comments: { id: string; text: string }[] = [];
  const posts: { title: string }[] = [];

  const app = createApp({
    redis: {
      async get(k) {
        return store.get(k);
      },
      async set(k, v) {
        store.set(k, v);
      },
    },
    reddit: {
      async getCurrentUser() {
        return { username };
      },
      async setUserFlair(opts) {
        flairs.push({ username: opts.username, text: opts.text });
      },
      async submitComment(opts) {
        comments.push({ id: opts.id, text: opts.text });
      },
      async submitCustomPost(opts) {
        posts.push({ title: opts.title });
        return { id: 't3_abc999', url: `https://reddit.com/r/${opts.subredditName}/comments/abc999` };
      },
    },
    context: {
      subredditName,
      postId: 't3_abc999',
    },
  });

  return { app, store, flairs, comments, posts };
}

async function startServer(app: ReturnType<typeof createApp>) {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return { server, baseUrl };
}

function getSolvedState(dateKey: string): YardState {
  const puzzle = generateDailyPuzzle(dateKey);
  let state = cloneState(puzzle.initialState);
  for (const act of puzzle.optimalPlan) {
    state = applyYardAction(state, act, puzzle.trackCapacities)!;
  }
  return state;
}

describe('SwitchYard Express API', () => {
  let activeServer: http.Server | null = null;

  afterEach(async () => {
    if (activeServer) {
      await new Promise<void>((resolve) => activeServer!.close(() => resolve()));
      activeServer = null;
    }
  });

  it('validates date keys and sanitizes yard payloads strictly', () => {
    expect(isValidDateKey('2026-12-03')).toBe(true);
    expect(isValidDateKey('bad-date')).toBe(false);

    const puzzle = generateDailyPuzzle('2026-12-03');
    const solved = getSolvedState('2026-12-03');
    expect(sanitizeYardState(solved, puzzle)).not.toBeNull();
    expect(sanitizeYardState({ tracks: [], switches: [0, 0, 0, 0] }, puzzle)).toBeNull();
    // Duplicate car multiset tampering rejected
    const tampered: YardState = {
      tracks: [[], [], [], ['A', 'A'], ['A'], []],
      switches: [0, 0, 0, 0],
    };
    expect(sanitizeYardState(tampered, puzzle)).toBeNull();
  });

  it('hydrates /api/init with today puzzle, stats, and streak', async () => {
    const { app } = createMockDeps();
    const { server, baseUrl } = await startServer(app);
    activeServer = server;

    const today = getUtcDateKey();
    const res = await fetch(`${baseUrl}/api/init?date=${today}`);
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      mode: string;
      username: string;
      dateKey: string;
      puzzle: { optimalPar: number };
      streak: number;
    };
    expect(data.mode).toBe('devvit');
    expect(data.username).toBe('yardmaster_test');
    expect(data.dateKey).toBe(today);
    expect(data.puzzle.optimalPar).toBeGreaterThanOrEqual(5);
    expect(data.streak).toBe(0);
  });

  it('rejects unsolved submissions on POST /api/submit-clear', async () => {
    const { app } = createMockDeps();
    const { server, baseUrl } = await startServer(app);
    activeServer = server;

    const today = getUtcDateKey();
    const puzzle = generateDailyPuzzle(today);
    const res = await fetch(`${baseUrl}/api/submit-clear`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dateKey: today,
        finalState: puzzle.initialState,
        movesUsed: 1,
        elapsedSec: 12,
        hintsUsed: 0,
      }),
    });
    expect(res.status).toBe(400);
  });

  it('records valid clear, increments yesterday streak, sets flair, and sorts leaderboard', async () => {
    const { app, store, flairs } = createMockDeps('engineer_one');
    const { server, baseUrl } = await startServer(app);
    activeServer = server;

    const today = getUtcDateKey();
    const yesterday = getPrevUtcDateKey(today, 1);
    await store.set('switchyard:streak:engineer_one', '3');
    await store.set('switchyard:last_solved:engineer_one', yesterday);

    const puzzle = generateDailyPuzzle(today);
    const solved = getSolvedState(today);

    const res = await fetch(`${baseUrl}/api/submit-clear`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dateKey: today,
        finalState: solved,
        movesUsed: puzzle.optimalPar,
        elapsedSec: 24,
        hintsUsed: 0,
      }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      streak: number;
      tier: string;
      shareCard: string;
      leaderboard: { username: string }[];
      stats: { totalClears: number; goldClears: number };
    };
    expect(body.ok).toBe(true);
    expect(body.streak).toBe(4);
    expect(body.tier).toBe('Gold');
    expect(body.shareCard).toContain('Streak: 4d');
    expect(body.leaderboard[0].username).toBe('engineer_one');
    expect(body.stats.totalClears).toBe(1);
    expect(body.stats.goldClears).toBe(1);
    expect(flairs[0].text).toBe('4d SwitchYard Streak');
  });

  it('returns daily stats via GET /api/daily-stats', async () => {
    const { app } = createMockDeps();
    const { server, baseUrl } = await startServer(app);
    activeServer = server;

    const res = await fetch(`${baseUrl}/api/daily-stats?date=2026-12-03`);
    expect(res.status).toBe(200);
    const data = (await res.json()) as { dateKey: string; optimalPar: number };
    expect(data.dateKey).toBe('2026-12-03');
    expect(data.optimalPar).toBeGreaterThanOrEqual(5);
  });

  it('submits Reddit comment via POST /api/share-comment and creates custom posts on internal hooks', async () => {
    const { app, comments, posts } = createMockDeps();
    const { server, baseUrl } = await startServer(app);
    activeServer = server;

    const cRes = await fetch(`${baseUrl}/api/share-comment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shareCard: 'SwitchYard Daily #337\nTier: Gold' }),
    });
    expect(cRes.status).toBe(200);
    expect(comments).toHaveLength(1);

    const iRes = await fetch(`${baseUrl}/internal/on-app-install`, { method: 'POST' });
    expect(iRes.status).toBe(200);
    const mRes = await fetch(`${baseUrl}/internal/menu/post-create`, { method: 'POST' });
    expect(mRes.status).toBe(200);
    expect(posts).toHaveLength(2);
  });
});
