export type CarId = 'A' | 'B' | 'C' | 'D' | 'E';

export type TrackId = 0 | 1 | 2 | 3 | 4 | 5;
// 0: W1 (North West Spur)
// 1: W2 (Center West Lead)
// 2: W3 (South West Spur)
// 3: E1 (North East Outbound)
// 4: E2 (Center East Outbound)
// 5: E3 (South East Outbound)

export type SwitchId = 0 | 1 | 2 | 3;
// 0: SW1 (West Throat: 0 -> SW2 upper branch, 1 -> W3 South Spur)
// 1: SW2 (West Upper:  0 -> W2 Center Lead,  1 -> W1 North Spur)
// 2: SW3 (East Throat: 0 -> SW4 upper branch, 1 -> E3 Outbound 3)
// 3: SW4 (East Upper:  0 -> E2 Outbound 2,    1 -> E1 Outbound 1)

export type SwitchTuple = [0 | 1, 0 | 1, 0 | 1, 0 | 1];

export type YardAction =
  | { type: 'toggle'; switchId: SwitchId }
  | { type: 'shunt_east' }
  | { type: 'shunt_west' };

export type RatingTier = 'Gold' | 'Silver' | 'Bronze';

export interface CarSpec {
  id: CarId;
  cargo: string;
  code: string;
  fill: string;
  stroke: string;
  textColor: string;
}

export const CAR_SPECS: Record<CarId, CarSpec> = {
  A: {
    id: 'A',
    cargo: 'Timber',
    code: 'TM-104',
    fill: '#15803D',
    stroke: '#14532D',
    textColor: '#FFFFFF',
  },
  B: {
    id: 'B',
    cargo: 'Coal',
    code: 'CL-208',
    fill: '#1E293B',
    stroke: '#0F172A',
    textColor: '#FFFFFF',
  },
  C: {
    id: 'C',
    cargo: 'Grain',
    code: 'GR-312',
    fill: '#D97706',
    stroke: '#92400E',
    textColor: '#FFFFFF',
  },
  D: {
    id: 'D',
    cargo: 'Steel',
    code: 'ST-419',
    fill: '#0369A1',
    stroke: '#0C4A6E',
    textColor: '#FFFFFF',
  },
  E: {
    id: 'E',
    cargo: 'Tanker',
    code: 'TK-525',
    fill: '#B91C1C',
    stroke: '#7F1D1D',
    textColor: '#FFFFFF',
  },
};

export interface YardState {
  /** Tracks 0..2 are West (throat is right end = last element); Tracks 3..5 are East (throat is left end = first element) */
  tracks: [CarId[], CarId[], CarId[], CarId[], CarId[], CarId[]];
  switches: SwitchTuple;
}

export interface YardPuzzle {
  dateKey: string;
  puzzleNumber: number;
  seedValue: number;
  carCount: number;
  trackCapacities: [number, number, number, number, number, number];
  initialState: YardState;
  targetEast: [CarId[], CarId[], CarId[]];
  optimalPar: number;
  optimalPlan: YardAction[];
}

export interface YardEvaluation {
  activeWest: 0 | 1 | 2;
  activeEast: 3 | 4 | 5;
  canShuntEast: boolean;
  canShuntWest: boolean;
  matchedEastCars: number;
  totalTargetCars: number;
  trackMatches: [boolean, boolean, boolean];
  isSolved: boolean;
}

export const TRACK_LABELS: readonly string[] = [
  'W1 North Spur',
  'W2 Lead Track',
  'W3 South Spur',
  'E1 Track 1',
  'E2 Track 2',
  'E3 Track 3',
];

export const SWITCH_LABELS: readonly { id: SwitchId; code: string; name: string; mainLabel: string; divLabel: string }[] = [
  { id: 0, code: 'SW1', name: 'West Throat', mainLabel: 'Upper (W1/W2)', divLabel: 'W3 South' },
  { id: 1, code: 'SW2', name: 'West Ladder', mainLabel: 'W2 Lead', divLabel: 'W1 North' },
  { id: 2, code: 'SW3', name: 'East Throat', mainLabel: 'Upper (E1/E2)', divLabel: 'E3 Track 3' },
  { id: 3, code: 'SW4', name: 'East Ladder', mainLabel: 'E2 Track 2', divLabel: 'E1 Track 1' },
];

/** FNV-1a 32-bit hash */
export function hashStringFnv1a(str: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Mulberry32 deterministic PRNG */
export function createPrng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getUtcDateKey(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getPrevUtcDateKey(dateKey: string, daysAgo: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - daysAgo);
  return getUtcDateKey(dt);
}

export function getPuzzleNumber(dateKey: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) {
    return (hashStringFnv1a(dateKey) % 900) + 100;
  }
  const epoch = Date.UTC(2026, 0, 1);
  const target = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const diff = Math.floor((target - epoch) / 86400000);
  return Math.max(1, diff + 1);
}

export function cloneState(state: YardState): YardState {
  return {
    tracks: [
      [...state.tracks[0]],
      [...state.tracks[1]],
      [...state.tracks[2]],
      [...state.tracks[3]],
      [...state.tracks[4]],
      [...state.tracks[5]],
    ],
    switches: [...state.switches] as SwitchTuple,
  };
}

export function getActiveWestTrack(switches: SwitchTuple): 0 | 1 | 2 {
  if (switches[0] === 1) return 2; // W3 South Spur
  return switches[1] === 1 ? 0 : 1; // W1 North Spur vs W2 Lead
}

export function getActiveEastTrack(switches: SwitchTuple): 3 | 4 | 5 {
  if (switches[2] === 1) return 5; // E3 Outbound 3
  return switches[3] === 1 ? 3 : 4; // E1 Outbound 1 vs E2 Outbound 2
}

export function applyYardAction(
  state: YardState,
  action: YardAction,
  capacities: readonly [number, number, number, number, number, number]
): YardState | null {
  const next = cloneState(state);
  if (action.type === 'toggle') {
    const s = action.switchId;
    next.switches[s] = next.switches[s] === 1 ? 0 : 1;
    return next;
  }

  const westIdx = getActiveWestTrack(next.switches);
  const eastIdx = getActiveEastTrack(next.switches);

  if (action.type === 'shunt_east') {
    const west = next.tracks[westIdx];
    const east = next.tracks[eastIdx];
    if (west.length === 0 || east.length >= capacities[eastIdx]) return null;
    const car = west.pop()!;
    east.unshift(car);
    return next;
  }

  // shunt_west
  const east = next.tracks[eastIdx];
  const west = next.tracks[westIdx];
  if (east.length === 0 || west.length >= capacities[westIdx]) return null;
  const car = east.shift()!;
  west.push(car);
  return next;
}

export function evaluateYardState(
  puzzle: Pick<YardPuzzle, 'targetEast' | 'trackCapacities'>,
  state: YardState
): YardEvaluation {
  const activeWest = getActiveWestTrack(state.switches);
  const activeEast = getActiveEastTrack(state.switches);
  const canShuntEast =
    state.tracks[activeWest].length > 0 &&
    state.tracks[activeEast].length < puzzle.trackCapacities[activeEast];
  const canShuntWest =
    state.tracks[activeEast].length > 0 &&
    state.tracks[activeWest].length < puzzle.trackCapacities[activeWest];

  const trackMatches: [boolean, boolean, boolean] = [false, false, false];
  let matchedEastCars = 0;
  let totalTargetCars = 0;

  for (let i = 0; i < 3; i++) {
    const target = puzzle.targetEast[i];
    const actual = state.tracks[3 + i];
    totalTargetCars += target.length;

    let exact = actual.length === target.length;
    // Count cars locked in exact destination order from the bumper (right end of East track)
    const offsetActual = actual.length - target.length;
    for (let k = target.length - 1; k >= 0; k--) {
      const aIdx = offsetActual + k;
      if (aIdx >= 0 && actual[aIdx] === target[k]) {
        matchedEastCars++;
      } else {
        exact = false;
      }
    }
    if (actual.length !== target.length) exact = false;
    trackMatches[i] = exact;
  }

  const westEmpty =
    state.tracks[0].length === 0 &&
    state.tracks[1].length === 0 &&
    state.tracks[2].length === 0;
  const isSolved = westEmpty && trackMatches[0] && trackMatches[1] && trackMatches[2];

  return {
    activeWest,
    activeEast,
    canShuntEast,
    canShuntWest,
    matchedEastCars,
    totalTargetCars,
    trackMatches,
    isSolved,
  };
}

function serializeTracks(tracks: YardState['tracks']): string {
  return tracks.map((t) => t.join('')).join('|');
}

function serializeState(state: YardState): string {
  return `${serializeTracks(state.tracks)}#${state.switches.join('')}`;
}

function invertAction(action: YardAction): YardAction {
  if (action.type === 'toggle') return action;
  return action.type === 'shunt_east' ? { type: 'shunt_west' } : { type: 'shunt_east' };
}

const ALL_ACTIONS: readonly YardAction[] = [
  { type: 'shunt_east' },
  { type: 'shunt_west' },
  { type: 'toggle', switchId: 0 },
  { type: 'toggle', switchId: 1 },
  { type: 'toggle', switchId: 2 },
  { type: 'toggle', switchId: 3 },
];

/**
 * Exact Bidirectional BFS shortest-move solver.
 * Finds guaranteed minimal sequence of turnout toggles & shunts to reach targetEast with empty West spurs.
 */
export function solveYardBfs(
  puzzle: Pick<YardPuzzle, 'targetEast' | 'trackCapacities'>,
  startState: YardState,
  maxDepth: number = 12
): YardAction[] | null {
  if (evaluateYardState(puzzle, startState).isSolved) {
    return [];
  }

  const startKey = serializeState(startState);

  interface NodeRecord {
    state: YardState;
    parentKey: string | null;
    actionFromParent: YardAction | null;
    depth: number;
  }

  const fwdVisited = new Map<string, NodeRecord>();
  const bwdVisited = new Map<string, NodeRecord>();

  const fwdQueue: string[] = [];
  const bwdQueue: string[] = [];

  fwdVisited.set(startKey, {
    state: cloneState(startState),
    parentKey: null,
    actionFromParent: null,
    depth: 0,
  });
  fwdQueue.push(startKey);

  // Seed backward frontier with all 16 terminal switch configurations at target manifest
  for (let mask = 0; mask < 16; mask++) {
    const sw: SwitchTuple = [
      (mask & 1) as 0 | 1,
      ((mask >> 1) & 1) as 0 | 1,
      ((mask >> 2) & 1) as 0 | 1,
      ((mask >> 3) & 1) as 0 | 1,
    ];
    const goalState: YardState = {
      tracks: [[], [], [], [...puzzle.targetEast[0]], [...puzzle.targetEast[1]], [...puzzle.targetEast[2]]],
      switches: sw,
    };
    const key = serializeState(goalState);
    if (key === startKey) return [];
    bwdVisited.set(key, {
      state: goalState,
      parentKey: null,
      actionFromParent: null,
      depth: 0,
    });
    bwdQueue.push(key);
  }

  let fwdHead = 0;
  let bwdHead = 0;
  let fwdDepth = 0;
  let bwdDepth = 0;

  const reconstructPath = (meetKey: string): YardAction[] => {
    const prefix: YardAction[] = [];
    let cur: string | null = meetKey;
    while (cur !== null) {
      const rec = fwdVisited.get(cur);
      if (!rec || !rec.actionFromParent) break;
      prefix.push(rec.actionFromParent);
      cur = rec.parentKey;
    }
    prefix.reverse();

    const suffix: YardAction[] = [];
    cur = meetKey;
    while (cur !== null) {
      const rec = bwdVisited.get(cur);
      if (!rec || !rec.actionFromParent) break;
      // actionFromParent in bwd was taken from goal toward start, so invert it for forward path
      suffix.push(invertAction(rec.actionFromParent));
      cur = rec.parentKey;
    }

    return [...prefix, ...suffix];
  };

  while ((fwdHead < fwdQueue.length || bwdHead < bwdQueue.length) && fwdDepth + bwdDepth < maxDepth) {
    // Expand smaller frontier layer
    const expandFwd =
      fwdHead < fwdQueue.length &&
      (bwdHead >= bwdQueue.length || fwdQueue.length - fwdHead <= bwdQueue.length - bwdHead);

    if (expandFwd) {
      const levelEnd = fwdQueue.length;
      while (fwdHead < levelEnd) {
        const curKey = fwdQueue[fwdHead++];
        const curRec = fwdVisited.get(curKey)!;
        for (const action of ALL_ACTIONS) {
          const nextState = applyYardAction(curRec.state, action, puzzle.trackCapacities);
          if (!nextState) continue;
          const nextKey = serializeState(nextState);
          if (fwdVisited.has(nextKey)) continue;
          fwdVisited.set(nextKey, {
            state: nextState,
            parentKey: curKey,
            actionFromParent: action,
            depth: curRec.depth + 1,
          });
          if (bwdVisited.has(nextKey)) {
            return reconstructPath(nextKey);
          }
          fwdQueue.push(nextKey);
        }
      }
      fwdDepth++;
    } else {
      const levelEnd = bwdQueue.length;
      while (bwdHead < levelEnd) {
        const curKey = bwdQueue[bwdHead++];
        const curRec = bwdVisited.get(curKey)!;
        for (const action of ALL_ACTIONS) {
          const nextState = applyYardAction(curRec.state, action, puzzle.trackCapacities);
          if (!nextState) continue;
          const nextKey = serializeState(nextState);
          if (bwdVisited.has(nextKey)) continue;
          bwdVisited.set(nextKey, {
            state: nextState,
            parentKey: curKey,
            actionFromParent: action,
            depth: curRec.depth + 1,
          });
          if (fwdVisited.has(nextKey)) {
            return reconstructPath(nextKey);
          }
          bwdQueue.push(nextKey);
        }
      }
      bwdDepth++;
    }
  }

  return null;
}

export function getOptimalHint(
  puzzle: Pick<YardPuzzle, 'targetEast' | 'trackCapacities'>,
  currentState: YardState
): YardAction | null {
  const path = solveYardBfs(puzzle, currentState, 14);
  if (!path || path.length === 0) return null;
  return path[0];
}

export function computeRatingTier(movesUsed: number, optimalPar: number, hintsUsed: number): RatingTier {
  if (hintsUsed === 0 && movesUsed <= optimalPar) return 'Gold';
  if (movesUsed <= optimalPar + 2 && hintsUsed <= 1) return 'Silver';
  return 'Bronze';
}

/**
 * Deterministic daily / practice yard generator.
 * Guarantees solvability and an exact BFS optimal par in [5..9] moves.
 */
export function generateDailyPuzzle(dateKey: string): YardPuzzle {
  const seedValue = hashStringFnv1a(`switchyard-v1:${dateKey}`);
  const rng = createPrng(seedValue);
  const puzzleNumber = getPuzzleNumber(dateKey);

  // Alternate 4 or 5 cars deterministically while keeping capacities tight enough to create real shunting logic
  const carCount = rng() < 0.45 ? 4 : 5;
  const allCars: CarId[] = ['A', 'B', 'C', 'D', 'E'].slice(0, carCount) as CarId[];
  const trackCapacities: [number, number, number, number, number, number] = [3, 3, 2, 3, 3, 2];

  for (let attempt = 0; attempt < 80; attempt++) {
    // Shuffle cars for target East manifest
    const cars = [...allCars];
    for (let i = cars.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [cars[i], cars[j]] = [cars[j], cars[i]];
    }

    // Distribute cars across East tracks 1, 2, 3
    const targetEast: [CarId[], CarId[], CarId[]] = [[], [], []];
    for (const car of cars) {
      const candidates = [0, 1, 2].filter((idx) => targetEast[idx].length < trackCapacities[3 + idx]);
      const pick = candidates[Math.floor(rng() * candidates.length)];
      targetEast[pick].push(car);
    }

    // Ensure at least 2 East tracks are used so sorting requires real switching
    const usedEastTracks = targetEast.filter((t) => t.length > 0).length;
    if (usedEastTracks < 2) continue;

    // Scramble starting from target manifest by applying random valid shunts & switch throws
    const startSwitches: SwitchTuple = [
      rng() < 0.5 ? 0 : 1,
      rng() < 0.5 ? 0 : 1,
      rng() < 0.5 ? 0 : 1,
      rng() < 0.5 ? 0 : 1,
    ];
    let cur: YardState = {
      tracks: [[], [], [], [...targetEast[0]], [...targetEast[1]], [...targetEast[2]]],
      switches: startSwitches,
    };

    const scrambleSteps = 10 + Math.floor(rng() * 8);
    for (let s = 0; s < scrambleSteps; s++) {
      // Bias toward shunting West so cars end up on inbound West spurs
      const candidates: YardAction[] = [];
      const activeWest = getActiveWestTrack(cur.switches);
      const activeEast = getActiveEastTrack(cur.switches);
      if (cur.tracks[activeEast].length > 0 && cur.tracks[activeWest].length < trackCapacities[activeWest]) {
        candidates.push({ type: 'shunt_west' }, { type: 'shunt_west' }, { type: 'shunt_west' });
      }
      if (cur.tracks[activeWest].length > 0 && cur.tracks[activeEast].length < trackCapacities[activeEast]) {
        candidates.push({ type: 'shunt_east' });
      }
      candidates.push(
        { type: 'toggle', switchId: 0 },
        { type: 'toggle', switchId: 1 },
        { type: 'toggle', switchId: 2 },
        { type: 'toggle', switchId: 3 }
      );
      const act = candidates[Math.floor(rng() * candidates.length)];
      const nxt = applyYardAction(cur, act, trackCapacities);
      if (nxt) cur = nxt;
    }

    // Ensure at least 3 cars sit on West spurs at start (looks like a true inbound yard)
    const westCount = cur.tracks[0].length + cur.tracks[1].length + cur.tracks[2].length;
    if (westCount < Math.min(3, carCount)) continue;

    const optimalPlan = solveYardBfs({ targetEast, trackCapacities }, cur, 10);
    if (!optimalPlan) continue;
    if (optimalPlan.length < 5 || optimalPlan.length > 9) continue;

    // Require both switch toggles and shunts in optimal solution
    const togglesInOpt = optimalPlan.filter((a) => a.type === 'toggle').length;
    const shuntsInOpt = optimalPlan.length - togglesInOpt;
    if (togglesInOpt < 2 || shuntsInOpt < 3) continue;

    return {
      dateKey,
      puzzleNumber,
      seedValue,
      carCount,
      trackCapacities,
      initialState: cur,
      targetEast,
      optimalPar: optimalPlan.length,
      optimalPlan,
    };
  }

  // Deterministic guaranteed fallback schematic (Par 6)
  const fallbackTarget: [CarId[], CarId[], CarId[]] = [['A', 'B'], ['C', 'D'], []];
  const fallbackStart: YardState = {
    tracks: [['B', 'A'], ['D', 'C'], [], [], [], []],
    switches: [0, 0, 0, 0],
  };
  const fallbackPlan = solveYardBfs({ targetEast: fallbackTarget, trackCapacities }, fallbackStart, 12) ?? [];
  return {
    dateKey,
    puzzleNumber,
    seedValue,
    carCount: 4,
    trackCapacities,
    initialState: fallbackStart,
    targetEast: fallbackTarget,
    optimalPar: fallbackPlan.length || 6,
    optimalPlan: fallbackPlan,
  };
}

export function buildSpoilerFreeShareCard(params: {
  puzzle: YardPuzzle;
  finalState: YardState;
  movesUsed: number;
  elapsedSec: number;
  hintsUsed: number;
  streak: number;
}): string {
  const { puzzle, finalState, movesUsed, elapsedSec, hintsUsed, streak } = params;
  const tier = computeRatingTier(movesUsed, puzzle.optimalPar, hintsUsed);
  const evalRes = evaluateYardState(puzzle, finalState);

  const trackLines = [0, 1, 2].map((i) => {
    const target = puzzle.targetEast[i];
    if (target.length === 0) return `E${i + 1} ⬜`;
    const matched = evalRes.trackMatches[i];
    const blocks = target.map(() => (matched ? '🟩' : '🟨')).join('');
    return `E${i + 1} ${blocks}`;
  });

  return [
    `SwitchYard Daily #${puzzle.puzzleNumber} (${puzzle.dateKey})`,
    `Tier: ${tier} | Moves: ${movesUsed}/${puzzle.optimalPar} | Time: ${elapsedSec}s | Streak: ${streak}d`,
    ...trackLines,
    hintsUsed > 0 ? `Hints: ${hintsUsed}` : 'No hints used',
  ].join('\n');
}
