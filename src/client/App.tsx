import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Copy,
  HelpCircle,
  Lightbulb,
  RotateCcw,
  Send,
  Shuffle,
  TrainTrack,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  applyYardAction,
  buildSpoilerFreeShareCard,
  CAR_SPECS,
  computeRatingTier,
  evaluateYardState,
  generateDailyPuzzle,
  getOptimalHint,
  getPrevUtcDateKey,
  getUtcDateKey,
  SWITCH_LABELS,
  TRACK_LABELS,
  type RatingTier,
  type SwitchId,
  type YardAction,
  type YardPuzzle,
  type YardState,
} from '../shared/yardEngine';
import type { DailyStatsSummary, LeaderboardEntry } from '../server/app';
import { YardSchematic } from './components/YardSchematic';
import { playYardSound } from './utils/sound';

type GameMode = 'daily' | 'archive' | 'practice';

interface StoredClear {
  movesUsed: number;
  elapsedSec: number;
  hintsUsed: number;
  tier: RatingTier;
  streak: number;
  shareCard: string;
}

const STORAGE_PREFIX = 'switchyard:local:v1:';

function readLocalClear(key: string): StoredClear | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}clear:${key}`);
    return raw ? (JSON.parse(raw) as StoredClear) : null;
  } catch {
    return null;
  }
}

function writeLocalClear(key: string, val: StoredClear) {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}clear:${key}`, JSON.stringify(val));
  } catch {
    // ignore storage errors
  }
}

function formatActionLabel(action: YardAction): string {
  if (action.type === 'shunt_east') return 'Shunt Car East';
  if (action.type === 'shunt_west') return 'Shunt Car West';
  const sw = SWITCH_LABELS.find((s) => s.id === action.switchId);
  return sw ? `Throw ${sw.code} (${sw.name})` : `Throw Switch`;
}

export const App: React.FC = () => {
  const todayKey = useMemo(() => getUtcDateKey(), []);
  const archiveDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => getPrevUtcDateKey(todayKey, i)),
    [todayKey]
  );

  const [mode, setMode] = useState<GameMode>('daily');
  const [activeKey, setActiveKey] = useState<string>(todayKey);
  const [practiceCounter, setPracticeCounter] = useState<number>(1);
  const [puzzle, setPuzzle] = useState<YardPuzzle>(() => generateDailyPuzzle(todayKey));
  const [yardState, setYardState] = useState<YardState>(() => puzzle.initialState);
  const [history, setHistory] = useState<YardState[]>([]);
  const [movesUsed, setMovesUsed] = useState<number>(0);
  const [hintsUsed, setHintsUsed] = useState<number>(0);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [soundOn, setSoundOn] = useState<boolean>(true);
  const [hintAction, setHintAction] = useState<YardAction | null>(null);
  const [showRules, setShowRules] = useState<boolean>(false);
  const [showVictoryModal, setShowVictoryModal] = useState<boolean>(false);

  // Server / Devvit state
  const [isDevvitConnected, setIsDevvitConnected] = useState<boolean>(false);
  const [username, setUsername] = useState<string>('redditor');
  const [streak, setStreak] = useState<number>(0);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [stats, setStats] = useState<DailyStatsSummary | null>(null);
  const [shareCard, setShareCard] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);
  const [redditPosted, setRedditPosted] = useState<boolean>(false);
  const [postingReddit, setPostingReddit] = useState<boolean>(false);
  const [submittedForKey, setSubmittedForKey] = useState<string | null>(null);

  const loadPuzzle = useCallback((seedKey: string) => {
    const nextPuzzle = generateDailyPuzzle(seedKey);
    setPuzzle(nextPuzzle);
    setYardState(nextPuzzle.initialState);
    setHistory([]);
    setMovesUsed(0);
    setHintsUsed(0);
    setElapsedSec(0);
    setHintAction(null);
    setShowVictoryModal(false);
    setCopied(false);
    setRedditPosted(false);
    setSubmittedForKey(null);
    setShareCard('');
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const res = await fetch(`/api/init?date=${encodeURIComponent(todayKey)}`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          mode?: string;
          username?: string;
          streak?: number;
          leaderboard?: LeaderboardEntry[];
          stats?: DailyStatsSummary;
          todayResult?: StoredClear | null;
        };
        if (cancelled || data.mode !== 'devvit') return;
        setIsDevvitConnected(true);
        if (data.username) setUsername(data.username);
        if (typeof data.streak === 'number') setStreak(data.streak);
        if (data.leaderboard) setLeaderboard(data.leaderboard);
        if (data.stats) setStats(data.stats);
        if (data.todayResult) {
          setSubmittedForKey(todayKey);
        }
      } catch {
        // Standalone static mode
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [todayKey]);

  const evalRes = useMemo(() => evaluateYardState(puzzle, yardState), [puzzle, yardState]);

  useEffect(() => {
    if (evalRes.isSolved) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [evalRes.isSolved, activeKey]);

  useEffect(() => {
    if (!evalRes.isSolved || submittedForKey === activeKey) return;

    setSubmittedForKey(activeKey);
    playYardSound('solve', soundOn);

    const isDailyOrArchive = mode === 'daily' || mode === 'archive';
    const localStreak = (() => {
      try {
        const cur = parseInt(localStorage.getItem(`${STORAGE_PREFIX}streak`) || '0', 10) || 0;
        if (mode === 'daily') {
          const last = localStorage.getItem(`${STORAGE_PREFIX}last_daily`);
          if (last === activeKey) return cur;
          const prevDay = getPrevUtcDateKey(activeKey, 1);
          const next = last === prevDay ? cur + 1 : 1;
          localStorage.setItem(`${STORAGE_PREFIX}streak`, String(next));
          localStorage.setItem(`${STORAGE_PREFIX}last_daily`, activeKey);
          return next;
        }
        return cur;
      } catch {
        return streak;
      }
    })();

    const effectiveMoves = Math.max(1, movesUsed);
    const effectiveElapsed = Math.max(1, elapsedSec);
    const localCard = buildSpoilerFreeShareCard({
      puzzle,
      finalState: yardState,
      movesUsed: effectiveMoves,
      elapsedSec: effectiveElapsed,
      hintsUsed,
      streak: isDevvitConnected ? streak : localStreak,
    });

    if (!isDevvitConnected) {
      setStreak(localStreak);
      setShareCard(localCard);
      const tier = computeRatingTier(effectiveMoves, puzzle.optimalPar, hintsUsed);
      writeLocalClear(activeKey, {
        movesUsed: effectiveMoves,
        elapsedSec: effectiveElapsed,
        hintsUsed,
        tier,
        streak: localStreak,
        shareCard: localCard,
      });
      setShowVictoryModal(true);
      return;
    }

    if (isDailyOrArchive) {
      fetch('/api/submit-clear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dateKey: activeKey,
          finalState: yardState,
          movesUsed: effectiveMoves,
          elapsedSec: effectiveElapsed,
          hintsUsed,
        }),
      })
        .then((r) => r.json())
        .then(
          (res: {
            ok?: boolean;
            streak?: number;
            shareCard?: string;
            leaderboard?: LeaderboardEntry[];
            stats?: DailyStatsSummary;
          }) => {
            if (res.ok) {
              if (typeof res.streak === 'number') setStreak(res.streak);
              if (res.shareCard) setShareCard(res.shareCard);
              if (res.leaderboard) setLeaderboard(res.leaderboard);
              if (res.stats) setStats(res.stats);
            } else {
              setShareCard(localCard);
            }
            setShowVictoryModal(true);
          }
        )
        .catch(() => {
          setShareCard(localCard);
          setShowVictoryModal(true);
        });
    } else {
      setShareCard(localCard);
      setShowVictoryModal(true);
    }
  }, [
    evalRes.isSolved,
    submittedForKey,
    activeKey,
    mode,
    movesUsed,
    elapsedSec,
    hintsUsed,
    puzzle,
    yardState,
    isDevvitConnected,
    streak,
    soundOn,
  ]);

  const dispatchAction = useCallback(
    (action: YardAction) => {
      if (evalRes.isSolved) return;
      const next = applyYardAction(yardState, action, puzzle.trackCapacities);
      if (!next) {
        playYardSound('blocked', soundOn);
        return;
      }
      setHistory((prev) => [...prev, yardState]);
      setYardState(next);
      setMovesUsed((prev) => prev + 1);
      setHintAction(null);
      playYardSound(action.type === 'toggle' ? 'switch' : 'shunt', soundOn);
    },
    [evalRes.isSolved, yardState, puzzle.trackCapacities, soundOn]
  );

  const handleToggleSwitch = useCallback(
    (switchId: SwitchId) => {
      dispatchAction({ type: 'toggle', switchId });
    },
    [dispatchAction]
  );

  const handleShuntEast = useCallback(() => {
    dispatchAction({ type: 'shunt_east' });
  }, [dispatchAction]);

  const handleShuntWest = useCallback(() => {
    dispatchAction({ type: 'shunt_west' });
  }, [dispatchAction]);

  const handleUndo = useCallback(() => {
    if (history.length === 0 || evalRes.isSolved) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setYardState(prev);
    setHintAction(null);
  }, [history, evalRes.isSolved]);

  const handleReset = useCallback(() => {
    setHistory([]);
    setYardState(puzzle.initialState);
    setMovesUsed(0);
    setHintAction(null);
    setShowVictoryModal(false);
    setSubmittedForKey(null);
  }, [puzzle]);

  const handleHint = useCallback(() => {
    if (evalRes.isSolved) return;
    const nextHint = getOptimalHint(puzzle, yardState);
    if (!nextHint) return;
    setHintsUsed((prev) => prev + 1);
    setHintAction(nextHint);
    playYardSound('hint', soundOn);
  }, [puzzle, yardState, evalRes.isSolved, soundOn]);

  // Keyboard shortcuts
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (showRules || showVictoryModal) {
        if (e.key === 'Escape') {
          setShowRules(false);
          setShowVictoryModal(false);
        }
        return;
      }

      if (e.key === '1') {
        e.preventDefault();
        handleToggleSwitch(0);
      } else if (e.key === '2') {
        e.preventDefault();
        handleToggleSwitch(1);
      } else if (e.key === '3') {
        e.preventDefault();
        handleToggleSwitch(2);
      } else if (e.key === '4') {
        e.preventDefault();
        handleToggleSwitch(3);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        handleShuntEast();
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        handleShuntWest();
      } else if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        handleUndo();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleReset();
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        handleHint();
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    showRules,
    showVictoryModal,
    handleToggleSwitch,
    handleShuntEast,
    handleShuntWest,
    handleUndo,
    handleReset,
    handleHint,
  ]);

  const handleCopyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareCard);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handlePostReddit = async () => {
    if (!isDevvitConnected || postingReddit || redditPosted) return;
    setPostingReddit(true);
    try {
      const res = await fetch('/api/share-comment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shareCard }),
      });
      if (res.ok) setRedditPosted(true);
    } finally {
      setPostingReddit(false);
    }
  };

  const currentTier = computeRatingTier(Math.max(1, movesUsed), puzzle.optimalPar, hintsUsed);

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand-group">
          <div className="brand-mark" aria-hidden="true">
            <TrainTrack size={18} strokeWidth={1.75} />
          </div>
          <div>
            <h1 className="brand-title">SwitchYard Daily</h1>
            <p className="brand-meta">
              {mode === 'practice'
                ? 'Practice yard schematic'
                : `Dispatch #${puzzle.puzzleNumber} · ${puzzle.dateKey} UTC`}
              {isDevvitConnected ? ` · u/${username}` : ''}
            </p>
          </div>
        </div>

        <div className="btn-group">
          <nav className="mode-tabs" aria-label="Puzzle modes">
            <button
              type="button"
              className={`mode-tab ${mode === 'daily' ? 'active' : ''}`}
              onClick={() => {
                setMode('daily');
                setActiveKey(todayKey);
                loadPuzzle(todayKey);
              }}
            >
              Daily
            </button>
            <button
              type="button"
              className={`mode-tab ${mode === 'archive' ? 'active' : ''}`}
              onClick={() => {
                setMode('archive');
                const prev = archiveDates[1];
                setActiveKey(prev);
                loadPuzzle(prev);
              }}
            >
              <Calendar size={15} strokeWidth={1.5} />
              7-Day Archive
            </button>
            <button
              type="button"
              className={`mode-tab ${mode === 'practice' ? 'active' : ''}`}
              onClick={() => {
                setMode('practice');
                const seed = `practice-${practiceCounter}`;
                setActiveKey(seed);
                loadPuzzle(seed);
              }}
            >
              <Shuffle size={15} strokeWidth={1.5} />
              Practice
            </button>
          </nav>

          <button
            type="button"
            className="icon-btn"
            aria-label={soundOn ? 'Mute sound' : 'Enable sound'}
            onClick={() => setSoundOn((s) => !s)}
          >
            {soundOn ? <Volume2 size={16} strokeWidth={1.5} /> : <VolumeX size={16} strokeWidth={1.5} />}
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="How to play"
            onClick={() => setShowRules(true)}
          >
            <HelpCircle size={16} strokeWidth={1.5} />
          </button>
        </div>
      </header>

      <main className="workspace-grid">
        <section className="schematic-card" aria-label="Classification yard schematic">
          <div className="telemetry-strip">
            <div className="stat-cell">
              <span className="stat-label">Moves / Par</span>
              <span className="stat-value mono">
                {movesUsed} / {puzzle.optimalPar}
              </span>
            </div>
            <div className="stat-cell">
              <span className="stat-label">Cars aligned</span>
              <span className={`stat-value mono ${evalRes.isSolved ? 'accent' : ''}`}>
                {evalRes.matchedEastCars} / {evalRes.totalTargetCars}
              </span>
            </div>
            <div className="stat-cell">
              <span className="stat-label">Lined route</span>
              <span className="stat-value mono accent">
                W{evalRes.activeWest + 1} → E{evalRes.activeEast - 2}
              </span>
            </div>
            <div className="stat-cell">
              <span className="stat-label">Elapsed · Streak</span>
              <span className="stat-value mono">
                {elapsedSec}s · {streak}d
              </span>
            </div>
          </div>

          {hintAction && !evalRes.isSolved && (
            <div className="alert-banner hint" role="status">
              <Lightbulb size={16} strokeWidth={1.75} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>Recommended next step: {formatActionLabel(hintAction)}</span>
            </div>
          )}

          {evalRes.isSolved && (
            <div className="alert-banner success" role="status">
              <Check size={16} strokeWidth={1.75} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                Outbound consist verified. All {evalRes.totalTargetCars} freight cars coupled in exact manifest order.
              </span>
            </div>
          )}

          <div className="board-frame">
            <YardSchematic
              puzzle={puzzle}
              state={yardState}
              evalRes={evalRes}
              hintAction={hintAction}
              onToggleSwitch={handleToggleSwitch}
              onShuntEast={handleShuntEast}
              onShuntWest={handleShuntWest}
            />
          </div>

          <div className="dispatch-controls">
            <button
              type="button"
              className={`btn btn-dispatch ${hintAction?.type === 'shunt_west' ? 'hint-ring' : ''}`}
              onClick={handleShuntWest}
              disabled={!evalRes.canShuntWest || evalRes.isSolved}
            >
              <ArrowLeft size={16} strokeWidth={1.75} />
              Shunt West (E{evalRes.activeEast - 2} → W{evalRes.activeWest + 1})
              <span className="keycap">A</span>
            </button>
            <button
              type="button"
              className={`btn btn-primary btn-dispatch ${hintAction?.type === 'shunt_east' ? 'hint-ring' : ''}`}
              onClick={handleShuntEast}
              disabled={!evalRes.canShuntEast || evalRes.isSolved}
            >
              Shunt East (W{evalRes.activeWest + 1} → E{evalRes.activeEast - 2})
              <ArrowRight size={16} strokeWidth={1.75} />
              <span className="keycap keycap-light">D</span>
            </button>
          </div>

          <div className="action-bar">
            <div className="btn-group">
              <button
                type="button"
                className="btn"
                onClick={handleUndo}
                disabled={history.length === 0 || evalRes.isSolved}
              >
                <Undo2 size={15} strokeWidth={1.5} />
                Undo
                <span className="keycap">Z</span>
              </button>
              <button type="button" className="btn" onClick={handleReset}>
                <RotateCcw size={15} strokeWidth={1.5} />
                Reset
                <span className="keycap">R</span>
              </button>
              <button
                type="button"
                className="btn"
                onClick={handleHint}
                disabled={evalRes.isSolved}
              >
                <Lightbulb size={15} strokeWidth={1.5} />
                Hint
                <span className="keycap">H</span>
              </button>
            </div>

            <div className="btn-group">
              {mode === 'practice' && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    const nextNum = practiceCounter + 1;
                    setPracticeCounter(nextNum);
                    const seed = `practice-${nextNum}`;
                    setActiveKey(seed);
                    loadPuzzle(seed);
                  }}
                >
                  <Shuffle size={15} strokeWidth={1.5} />
                  New Yard
                </button>
              )}
              {evalRes.isSolved && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setShowVictoryModal(true)}
                >
                  <Copy size={15} strokeWidth={1.5} />
                  View Summary
                </button>
              )}
            </div>
          </div>
        </section>

        <aside className="sidebar-stack">
          <div className="panel-card">
            <h2 className="panel-title">
              <span>Turnout Tower</span>
              <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Keys 1–4
              </span>
            </h2>
            <div className="switch-list">
              {SWITCH_LABELS.map((swMeta, idx) => {
                const val = yardState.switches[swMeta.id];
                const isHint = hintAction?.type === 'toggle' && hintAction.switchId === swMeta.id;
                return (
                  <button
                    key={swMeta.code}
                    type="button"
                    className={`switch-row ${val === 1 ? 'diverging' : 'main'} ${isHint ? 'hint-ring' : ''}`}
                    onClick={() => handleToggleSwitch(swMeta.id)}
                    disabled={evalRes.isSolved}
                  >
                    <div className="switch-row-left">
                      <span className="keycap">{idx + 1}</span>
                      <span className="mono" style={{ fontWeight: 600 }}>
                        {swMeta.code}
                      </span>
                      <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                        {swMeta.name}
                      </span>
                    </div>
                    <span className={`switch-pill ${val === 1 ? 'div' : 'main'}`}>
                      {val === 1 ? swMeta.divLabel : swMeta.mainLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="panel-card">
            <h2 className="panel-title">
              <span>Outbound Manifest</span>
              <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {puzzle.carCount} cars
              </span>
            </h2>
            <div className="manifest-list">
              {[0, 1, 2].map((i) => {
                const target = puzzle.targetEast[i];
                const actual = yardState.tracks[3 + i];
                const matched = evalRes.trackMatches[i];
                return (
                  <div key={`manifest-${i}`} className={`manifest-row ${matched ? 'exact' : ''}`}>
                    <div className="manifest-head">
                      <span>{TRACK_LABELS[3 + i]}</span>
                      <span className="mono" style={{ fontSize: 12 }}>
                        {matched ? 'Locked' : `${actual.length}/${target.length}`}
                      </span>
                    </div>
                    <div className="manifest-cars">
                      {target.length === 0 ? (
                        <span className="manifest-empty">Leave empty</span>
                      ) : (
                        target.map((carId) => {
                          const spec = CAR_SPECS[carId];
                          return (
                            <span
                              key={`m-${i}-${carId}`}
                              className="car-chip mono"
                              style={{ background: spec.fill, color: spec.textColor }}
                            >
                              {spec.id} · {spec.cargo}
                            </span>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {mode === 'archive' && (
            <div className="panel-card">
              <h2 className="panel-title">7-Day UTC Archive</h2>
              <div className="archive-list">
                {archiveDates.map((d) => {
                  const local = readLocalClear(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      className={`archive-row ${activeKey === d ? 'active' : ''}`}
                      onClick={() => {
                        setActiveKey(d);
                        loadPuzzle(d);
                      }}
                    >
                      <span className="mono">{d}</span>
                      <span style={{ fontSize: 12, color: local ? 'var(--accent-green)' : 'var(--text-muted)' }}>
                        {local ? `${local.tier} (${local.movesUsed}m)` : d === todayKey ? 'Today' : 'Open'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="panel-card">
            <h2 className="panel-title">
              <span>Daily Leaderboard</span>
              <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {stats ? `${stats.totalClears} clears` : 'Local'}
              </span>
            </h2>
            {leaderboard.length > 0 ? (
              <table className="lb-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Yardmaster</th>
                    <th className="num">Moves</th>
                    <th className="num">Time</th>
                  </tr>
                </thead>
                <tbody>
                  {leaderboard.slice(0, 6).map((row, idx) => (
                    <tr key={row.username}>
                      <td className="mono">{idx + 1}</td>
                      <td>u/{row.username}</td>
                      <td className="num mono">{row.movesUsed}</td>
                      <td className="num mono">{row.elapsedSec}s</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)' }}>
                {isDevvitConnected
                  ? 'No verified clears logged yet today. Be the first to clear the yard.'
                  : 'Play inside a Reddit Devvit post to record daily leaderboard ranks and user streak flair.'}
              </p>
            )}
          </div>
        </aside>
      </main>

      {showRules && (
        <div className="modal-backdrop" onClick={() => setShowRules(false)}>
          <div
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="How to play SwitchYard Daily"
          >
            <div className="panel-title">
              <span>How SwitchYard Works</span>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowRules(false)}
                aria-label="Close rules"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
              Sort all inbound freight cars from the West spurs onto the East outbound tracks in exact manifest order within par moves.
            </p>
            <ul
              style={{
                margin: 0,
                paddingLeft: 18,
                fontSize: 13,
                color: 'var(--text-primary)',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <li>
                <strong>Turnout Switches (SW1–SW4):</strong> Click a turnout on the schematic or press keys 1–4 to line West (W1/W2/W3) and East (E1/E2/E3) tracks.
              </li>
              <li>
                <strong>Shunting Cars:</strong> Only the car closest to the throat can cross. Click a highlighted front car or press A / D to shunt West or East.
              </li>
              <li>
                <strong>Track Capacities:</strong> W1, W2, E1, E2 hold up to 3 cars; South spurs W3 and E3 hold up to 2 cars.
              </li>
              <li>
                <strong>Verified Par:</strong> Every daily UTC puzzle is generated and solved by bidirectional BFS to guarantee an optimal move par.
              </li>
            </ul>
          </div>
        </div>
      )}

      {showVictoryModal && (
        <div className="modal-backdrop" onClick={() => setShowVictoryModal(false)}>
          <div
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Yard manifest cleared summary"
          >
            <div className="panel-title">
              <span>Consist Cleared · {currentTier}</span>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowVictoryModal(false)}
                aria-label="Close summary"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>
            <div className="telemetry-strip" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
              <div className="stat-cell">
                <span className="stat-label">Moves</span>
                <span className="stat-value mono">
                  {movesUsed}/{puzzle.optimalPar}
                </span>
              </div>
              <div className="stat-cell">
                <span className="stat-label">Time</span>
                <span className="stat-value mono">{elapsedSec}s</span>
              </div>
              <div className="stat-cell">
                <span className="stat-label">Streak</span>
                <span className="stat-value mono">{streak}d</span>
              </div>
            </div>

            <pre className="share-preview">{shareCard}</pre>

            <div className="btn-group" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn" onClick={handleCopyShare}>
                {copied ? <Check size={15} strokeWidth={1.5} /> : <Copy size={15} strokeWidth={1.5} />}
                {copied ? 'Copied' : 'Copy Card'}
              </button>
              {isDevvitConnected && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handlePostReddit}
                  disabled={postingReddit || redditPosted}
                >
                  <Send size={15} strokeWidth={1.5} />
                  {redditPosted ? 'Posted' : postingReddit ? 'Posting' : 'Post to Reddit'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
