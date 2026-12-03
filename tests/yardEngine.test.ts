import { describe, expect, it } from 'vitest';
import {
  applyYardAction,
  buildSpoilerFreeShareCard,
  CAR_SPECS,
  cloneState,
  computeRatingTier,
  createPrng,
  evaluateYardState,
  generateDailyPuzzle,
  getActiveEastTrack,
  getActiveWestTrack,
  getOptimalHint,
  getPrevUtcDateKey,
  getPuzzleNumber,
  getUtcDateKey,
  hashStringFnv1a,
  solveYardBfs,
  SWITCH_LABELS,
  TRACK_LABELS,
  type SwitchId,
  type SwitchTuple,
  type YardState,
} from '../src/shared/yardEngine';

describe('yardEngine determinism & metadata', () => {
  it('computes stable FNV-1a hashes', () => {
    expect(hashStringFnv1a('2026-12-03')).toBe(hashStringFnv1a('2026-12-03'));
    expect(hashStringFnv1a('2026-12-03')).not.toBe(hashStringFnv1a('2026-12-04'));
  });

  it('produces reproducible Mulberry32 sequences', () => {
    const a = createPrng(424242);
    const b = createPrng(424242);
    for (let i = 0; i < 10; i++) {
      expect(a()).toBe(b());
    }
  });

  it('formats UTC date keys and walks previous dates accurately', () => {
    expect(getUtcDateKey(new Date('2026-12-03T23:59:59Z'))).toBe('2026-12-03');
    expect(getPrevUtcDateKey('2026-03-01', 1)).toBe('2026-02-28');
    expect(getPrevUtcDateKey('2026-01-01', 1)).toBe('2025-12-31');
  });

  it('computes monotonically increasing daily puzzle numbers', () => {
    expect(getPuzzleNumber('2026-01-01')).toBe(1);
    expect(getPuzzleNumber('2026-12-03')).toBeGreaterThan(300);
    expect(getPuzzleNumber('2026-12-04')).toBe(getPuzzleNumber('2026-12-03') + 1);
  });

  it('defines all 5 freight car specs, 6 track labels, and 4 switch labels', () => {
    expect(Object.keys(CAR_SPECS)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(TRACK_LABELS).toHaveLength(6);
    expect(SWITCH_LABELS).toHaveLength(4);
  });
});

describe('yardEngine turnout routing & shunt physics', () => {
  it('maps switch tuples to active West tracks (W1=0, W2=1, W3=2)', () => {
    expect(getActiveWestTrack([0, 0, 0, 0])).toBe(1);
    expect(getActiveWestTrack([0, 1, 0, 0])).toBe(0);
    expect(getActiveWestTrack([1, 0, 0, 0])).toBe(2);
    expect(getActiveWestTrack([1, 1, 0, 0])).toBe(2);
  });

  it('maps switch tuples to active East tracks (E1=3, E2=4, E3=5)', () => {
    expect(getActiveEastTrack([0, 0, 0, 0])).toBe(4);
    expect(getActiveEastTrack([0, 0, 0, 1])).toBe(3);
    expect(getActiveEastTrack([0, 0, 1, 0])).toBe(5);
    expect(getActiveEastTrack([0, 0, 1, 1])).toBe(5);
  });

  it('shunts the throat-facing car east and west as LIFO/stack ends', () => {
    const caps: [number, number, number, number, number, number] = [3, 3, 2, 3, 3, 2];
    const start: YardState = {
      tracks: [[], ['A', 'B'], [], [], ['C'], []],
      switches: [0, 0, 0, 0], // W2 -> E2
    };
    const afterEast = applyYardAction(start, { type: 'shunt_east' }, caps);
    expect(afterEast?.tracks[1]).toEqual(['A']);
    expect(afterEast?.tracks[4]).toEqual(['B', 'C']);

    const afterWest = applyYardAction(afterEast!, { type: 'shunt_west' }, caps);
    expect(afterWest?.tracks).toEqual(start.tracks);
  });

  it('blocks shunting from an empty track or into a full track', () => {
    const caps: [number, number, number, number, number, number] = [3, 3, 2, 3, 3, 2];
    const fullEast: YardState = {
      tracks: [[], ['D'], [], [], [], ['A', 'B']], // W2 -> E3 (cap 2, full)
      switches: [0, 0, 1, 0],
    };
    expect(applyYardAction(fullEast, { type: 'shunt_east' }, caps)).toBeNull();

    const emptyWest: YardState = {
      tracks: [[], [], [], [], ['A'], []],
      switches: [0, 0, 0, 0],
    };
    expect(applyYardAction(emptyWest, { type: 'shunt_east' }, caps)).toBeNull();
  });

  it('toggles all 4 switches cleanly without mutating the source state', () => {
    const caps: [number, number, number, number, number, number] = [3, 3, 2, 3, 3, 2];
    const base: YardState = {
      tracks: [['A'], [], [], [], [], []],
      switches: [0, 0, 0, 0],
    };
    const copy = cloneState(base);
    for (const sw of [0, 1, 2, 3] as SwitchId[]) {
      const toggled = applyYardAction(base, { type: 'toggle', switchId: sw }, caps)!;
      expect(toggled.switches[sw]).toBe(1);
      expect(base.switches).toEqual(copy.switches);
    }
  });
});

describe('yardEngine generator & bidirectional BFS solver', () => {
  const sampleDates = [
    '2026-12-01',
    '2026-12-02',
    '2026-12-03',
    '2026-12-04',
    '2026-12-05',
    '2026-12-06',
    '2026-12-07',
    '2026-12-08',
    '2026-12-09',
    '2026-12-10',
    '2026-12-11',
    '2026-12-12',
    '2026-12-13',
    '2026-12-14',
    '2026-12-15',
    'practice-1',
    'practice-2',
    'practice-3',
    'practice-4',
    'practice-5',
    'practice-6',
    'practice-7',
    'practice-8',
    'practice-9',
    'practice-10',
    '2026-11-20',
    '2026-11-21',
    '2026-11-22',
    '2026-11-23',
    '2026-11-24',
    '2026-11-25',
    '2026-11-26',
    '2026-11-27',
    '2026-11-28',
    '2026-11-29',
  ];

  it('generates identical puzzles for the same UTC date seed', () => {
    const p1 = generateDailyPuzzle('2026-12-03');
    const p2 = generateDailyPuzzle('2026-12-03');
    expect(p1).toEqual(p2);
  });

  it('generates distinct puzzles across consecutive UTC dates', () => {
    const a = generateDailyPuzzle('2026-12-03');
    const b = generateDailyPuzzle('2026-12-04');
    expect(a.seedValue).not.toBe(b.seedValue);
    expect(JSON.stringify(a.targetEast)).not.toBe(JSON.stringify(b.targetEast));
  });

  it.each(sampleDates)('solves %s deterministically in optimalPar (5..9) steps', (seed) => {
    const puzzle = generateDailyPuzzle(seed);
    expect(puzzle.optimalPar).toBeGreaterThanOrEqual(5);
    expect(puzzle.optimalPar).toBeLessThanOrEqual(9);
    expect(puzzle.optimalPlan).toHaveLength(puzzle.optimalPar);

    let state = cloneState(puzzle.initialState);
    expect(evaluateYardState(puzzle, state).isSolved).toBe(false);

    for (const action of puzzle.optimalPlan) {
      const next = applyYardAction(state, action, puzzle.trackCapacities);
      expect(next).not.toBeNull();
      state = next!;
    }

    const finalEval = evaluateYardState(puzzle, state);
    expect(finalEval.isSolved).toBe(true);
    expect(finalEval.matchedEastCars).toBe(puzzle.carCount);
  });

  it('verifies no shorter solution exists than optimalPar', () => {
    const puzzle = generateDailyPuzzle('2026-12-03');
    const shorter = solveYardBfs(puzzle, puzzle.initialState, puzzle.optimalPar - 1);
    expect(shorter).toBeNull();
  });

  it('guides a player from start to solved using getOptimalHint step-by-step', () => {
    const puzzle = generateDailyPuzzle('2026-12-07');
    let state = cloneState(puzzle.initialState);
    let steps = 0;

    while (!evaluateYardState(puzzle, state).isSolved && steps < 20) {
      const hint = getOptimalHint(puzzle, state);
      expect(hint).not.toBeNull();
      state = applyYardAction(state, hint!, puzzle.trackCapacities)!;
      steps++;
    }

    expect(evaluateYardState(puzzle, state).isSolved).toBe(true);
    expect(steps).toBe(puzzle.optimalPar);
  });

  it('evaluates rating tiers & builds spoiler-free Reddit share cards', () => {
    expect(computeRatingTier(6, 6, 0)).toBe('Gold');
    expect(computeRatingTier(7, 6, 0)).toBe('Silver');
    expect(computeRatingTier(6, 6, 1)).toBe('Silver');
    expect(computeRatingTier(9, 6, 0)).toBe('Bronze');
    expect(computeRatingTier(6, 6, 2)).toBe('Bronze');

    const puzzle = generateDailyPuzzle('2026-12-03');
    let solved = cloneState(puzzle.initialState);
    for (const act of puzzle.optimalPlan) {
      solved = applyYardAction(solved, act, puzzle.trackCapacities)!;
    }

    const card = buildSpoilerFreeShareCard({
      puzzle,
      finalState: solved,
      movesUsed: puzzle.optimalPar,
      elapsedSec: 28,
      hintsUsed: 0,
      streak: 4,
    });

    expect(card).toContain(`SwitchYard Daily #${puzzle.puzzleNumber}`);
    expect(card).toContain('Tier: Gold');
    expect(card).toContain('Streak: 4d');
    expect(card).toContain('No hints used');
    expect(card).not.toContain('SW1');
    expect(card).not.toContain('TM-104');
  });

  it('returns null hint when already solved', () => {
    const puzzle = generateDailyPuzzle('2026-12-03');
    const solved: YardState = {
      tracks: [[], [], [], [...puzzle.targetEast[0]], [...puzzle.targetEast[1]], [...puzzle.targetEast[2]]],
      switches: [0, 0, 0, 0] as SwitchTuple,
    };
    expect(getOptimalHint(puzzle, solved)).toBeNull();
  });
});
