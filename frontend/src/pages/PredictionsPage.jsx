import { motion } from 'framer-motion';
import {
  Award,
  CheckCircle2,
  Clock,
  Flame,
  Lock,
  LogIn,
  Target,
  Trophy,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorState } from '../components/common/ErrorState';
import { LiveStatusBadge } from '../components/common/LiveStatusBadge';
import { HeroSkeleton } from '../components/common/LoadingState';
import { ROUTES } from '../constants/routes';
import { useAsyncData } from '../hooks/useAsyncData';
import { useAuth } from '../hooks/useAuth';
import { useLiveSocket } from '../hooks/useLiveSocket';
import { isBackendConfigured } from '../services/apiClient';
import {
  fetchMyPredictionHistory,
  fetchMyPredictionStats,
  fetchMyRoundPrediction,
  fetchPredictionsOverview,
  formatBucketLabel,
  formatHistoryEntry,
  submitPrediction,
} from '../services/communityService';
import { DESIGN_TOKENS } from '../styles/designTokens';

const OPTION_DESC = {
  '0_5': 'Tight yorkers or wicket-maiden pressure',
  '6_10': 'Controlled rotation plus one boundary',
  '11_PLUS': 'Death-over boundary surge',
  '0-5': 'Tight yorkers or wicket-maiden pressure',
  '6-10': 'Controlled rotation plus one boundary',
  '11+': 'Death-over boundary surge',
};

const PREDICTION_WS_EVENTS = new Set([
  'PREDICTION_ROUND_CREATED',
  'PREDICTION_ROUND_UPDATED',
  'PREDICTION_ROUND_LOCKED',
  'PREDICTION_SUBMITTED',
  'PREDICTION_SETTLED',
  'PREDICTION_CANCELLED',
  'PREDICTION_STATS_UPDATED',
]);

function computeServerRemainingSeconds(round, nowMs) {
  if (!round) return 0;
  if (!round.locksAt) return Number(round.windowSeconds ?? 18);
  const locksAtMs = Date.parse(round.locksAt);
  if (Number.isNaN(locksAtMs)) return 0;
  const serverBaseMs = round.serverTime ? Date.parse(round.serverTime) : nowMs;
  const syncClockOffsetMs = round._clientSyncMs ? nowMs - round._clientSyncMs : 0;
  const estimatedServerNow = serverBaseMs + syncClockOffsetMs;
  return Math.max(0, Math.ceil((locksAtMs - estimatedServerNow) / 1000));
}

export function PredictionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedMatchId = searchParams.get('matchId') || null;
  const backendEnabled = isBackendConfigured();
  const { isAuthenticated, updateUserState } = useAuth();

  const { data, isLoading, error, refetch } = useAsyncData(
    ({ signal }) =>
      fetchPredictionsOverview({ matchId: requestedMatchId, signal }),
    [requestedMatchId, isAuthenticated]
  );

  const handleSelectPredictionMatch = (nextId) => {
    setLiveRound(null);
    setLiveMyPrediction(null);
    setBucketDraft({ roundId: null, bucket: null });
    setFeedback(null);
    setSubmitError(null);
    if (nextId) {
      setSearchParams({ matchId: nextId });
    } else {
      setSearchParams({});
    }
  };

  // Mock-mode local interactive state (preserved when VITE_API_BASE_URL is unset)
  const [mockSelected, setMockSelected] = useState(null);
  const [mockLocked, setMockLocked] = useState(false);
  const [mockSecondsLeft, setMockSecondsLeft] = useState(18);
  const [mockSubmittedEntries, setMockSubmittedEntries] = useState([]);

  // Live backend state synced via HTTP + Phase 5/6 WebSocket events
  const [liveRound, setLiveRound] = useState(null);
  const [liveMyPrediction, setLiveMyPrediction] = useState(null);
  const [liveStats, setLiveStats] = useState(null);
  const [liveHistory, setLiveHistory] = useState(null);
  const [bucketDraft, setBucketDraft] = useState({ roundId: null, bucket: null });
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [submitError, setSubmitError] = useState(null);

  const refetchRef = useRef(refetch);
  useEffect(() => {
    refetchRef.current = refetch;
  }, [refetch]);

  const activeRound = backendEnabled
    ? liveRound || data?.activeRound || null
    : data?.activeRound || null;
  const activeRoundId = activeRound
    ? String(activeRound.id || activeRound._id)
    : null;
  const activeMatch = data?.match || null;
  const activeMatchId = activeMatch?._id ? String(activeMatch._id) : null;
  const effectiveMyPrediction = backendEnabled
    ? liveMyPrediction ?? data?.myPrediction ?? null
    : null;
  const selectedBucket =
    backendEnabled && bucketDraft.roundId === activeRoundId && bucketDraft.bucket !== null
      ? bucketDraft.bucket
      : effectiveMyPrediction?.selectedBucket ?? null;
  const effectiveStats = liveStats || data?.stats || {
    points: data?.userPoints ?? 0,
    totalPredictions: 0,
    correctPredictions: 0,
    settledPredictions: 0,
    accuracyPercentage: 0,
    currentStreak: data?.streak ?? 0,
    longestStreak: 0,
  };
  const effectiveHistory = backendEnabled
    ? liveHistory ?? data?.history ?? []
    : [...mockSubmittedEntries, ...(data?.history || [])];

  // Hydrate countdown & initial bucket from fetched server round
  useEffect(() => {
    if (!backendEnabled) return undefined;
    const round = liveRound || data?.activeRound;
    if (!round) return undefined;

    const taggedRound = round._clientSyncMs
      ? round
      : { ...round, _clientSyncMs: Date.now() };

    const updateTick = () => {
      const rem = computeServerRemainingSeconds(taggedRound, Date.now());
      setSecondsLeft(rem);
      if (rem <= 0 && round.status === 'OPEN') {
        setLiveRound((prev) =>
          prev ? { ...prev, status: 'LOCKED' } : { ...round, status: 'LOCKED' }
        );
        refetchRef.current?.();
      }
    };

    updateTick();
    if (round.status !== 'OPEN') return undefined;
    const timer = setInterval(updateTick, 1000);
    return () => clearInterval(timer);
  }, [backendEnabled, data?.activeRound, liveRound]);

  // Legacy mock-mode countdown timer
  useEffect(() => {
    if (backendEnabled || mockLocked || mockSecondsLeft <= 0) return undefined;
    const timer = setInterval(() => {
      setMockSecondsLeft((prev) => {
        if (prev <= 1) {
          setMockLocked(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [backendEnabled, mockLocked, mockSecondsLeft]);

  const refreshPrivatePredictionState = useCallback(
    async (roundIdToSync) => {
      if (!isAuthenticated || !backendEnabled) return;
      try {
        const [pred, stats, hist] = await Promise.all([
          roundIdToSync ? fetchMyRoundPrediction(roundIdToSync) : null,
          fetchMyPredictionStats(),
          fetchMyPredictionHistory(),
        ]);
        if (pred) setLiveMyPrediction(pred);
        if (stats) {
          setLiveStats(stats);
          updateUserState({
            points: stats.points,
            predictionStreak: stats.currentStreak,
          });
        }
        if (hist?.predictions) {
          setLiveHistory(hist.predictions.map(formatHistoryEntry));
        }
      } catch {
        // Silent recovery fallback; full refetch handles errors
      }
    },
    [backendEnabled, isAuthenticated, updateUserState]
  );

  const handleWsEvent = useCallback(
    (event) => {
      if (!backendEnabled || !event) return;
      if (event.type === 'MATCH_SNAPSHOT') {
        refetchRef.current?.();
        return;
      }
      if (!PREDICTION_WS_EVENTS.has(event.type)) return;

      const p = event.payload || {};
      const syncNow = Date.now();
      const normalizedRound = p.roundId
        ? {
            id: p.roundId,
            _id: p.roundId,
            match: p.matchId,
            innings: p.inningsId,
            overNumber: p.overNumber,
            targetTeamName: p.targetTeamName,
            question: p.question,
            status: p.status,
            opensAt: p.opensAt,
            locksAt: p.locksAt,
            settledAt: p.settledAt,
            actualRuns: p.actualRuns,
            actualBucket: p.actualBucket,
            totalParticipants: p.totalParticipants,
            settlementVersion: p.settlementVersion,
            bucketCounts: p.bucketCounts,
            serverTime: event.timestamp,
            _clientSyncMs: syncNow,
          }
        : null;

      if (event.type === 'PREDICTION_ROUND_CREATED' && normalizedRound) {
        setLiveRound(normalizedRound);
        setLiveMyPrediction(null);
        setBucketDraft({ roundId: normalizedRound.id, bucket: null });
        setFeedback(null);
        setSubmitError(null);
        return;
      }

      if (
        normalizedRound &&
        (event.type === 'PREDICTION_ROUND_LOCKED' ||
          event.type === 'PREDICTION_ROUND_UPDATED' ||
          event.type === 'PREDICTION_SUBMITTED' ||
          event.type === 'PREDICTION_CANCELLED' ||
          event.type === 'PREDICTION_SETTLED')
      ) {
        setLiveRound((prev) =>
          !prev || String(prev.id || prev._id) === normalizedRound.id
            ? { ...(prev || {}), ...normalizedRound }
            : normalizedRound
        );
      }

      if (
        event.type === 'PREDICTION_SETTLED' ||
        event.type === 'PREDICTION_CANCELLED' ||
        event.type === 'PREDICTION_STATS_UPDATED'
      ) {
        refreshPrivatePredictionState(p.roundId);
      }
    },
    [backendEnabled, refreshPrivatePredictionState]
  );

  const { status: socketStatus } = useLiveSocket({
    matchId: activeMatchId,
    autoConnect: Boolean(backendEnabled && activeMatchId),
    onEvent: handleWsEvent,
  });

  if (isLoading) {
    return <HeroSkeleton />;
  }

  if (error || !data) {
    return (
      <ErrorState
        title="Predictions arena unavailable"
        message={error?.message}
        onRetry={refetch}
      />
    );
  }

  if (!activeRound) {
    const selectableMatches = data?.matches || [];
    return (
      <div className="space-y-6">
        {backendEnabled && selectableMatches.length > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-soft">
            <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
              Switch Live Match
            </span>
            <select
              aria-label="Select match for predictions"
              value={requestedMatchId || activeMatchId || ''}
              onChange={(e) => handleSelectPredictionMatch(e.target.value)}
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-[#0F172A] focus:border-[#16A34A] focus:outline-none"
            >
              {selectableMatches.map((m) => (
                <option key={String(m._id)} value={String(m._id)}>
                  {m.shortTitle || m.title} ({m.status})
                </option>
              ))}
            </select>
          </div>
        )}
        <EmptyState
          icon={Target}
          title="No active over prediction round yet"
          description="Live prediction rounds automatically open as soon as a live innings starts."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {requestedMatchId && (
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => handleSelectPredictionMatch(null)}
                >
                  Find Open Prediction Match
                </Button>
              )}
              <Button to={ROUTES.LIVE} variant="outline" size="md">
                Explore Live Matches
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  // Mock fallback handler
  if (!backendEnabled) {
    const handleMockLock = async () => {
      if (!mockSelected || mockLocked || isSubmitting) return;
      setIsSubmitting(true);
      setSubmitError(null);
      try {
        const entry = await submitPrediction({
          matchId: activeRound.matchId,
          matchTitle: activeRound.matchTitle,
          overNumber: activeRound.overNumber,
          pick: mockSelected,
        });
        setMockLocked(true);
        setMockSubmittedEntries((prev) => [entry, ...prev]);
      } catch (err) {
        setSubmitError(
          err instanceof Error ? err.message : 'Unable to lock prediction.'
        );
      } finally {
        setIsSubmitting(false);
      }
    };

    const handleResetWindow = () => {
      setMockSelected(null);
      setMockLocked(false);
      setSubmitError(null);
      setMockSecondsLeft(activeRound.windowSeconds || 18);
    };

    return (
      <div className="space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-violet-50 p-6 shadow-soft">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="primary">Next-Over Predictions</Badge>
              <LiveStatusBadge status={socketStatus} />
            </div>
            <h1 className="font-display text-2xl font-extrabold text-[#0F172A] sm:text-3xl">
              Forecast Over {activeRound.overNumber}.{' '}
              <span className="editorial-italic text-3xl text-[#16A34A] sm:text-4xl">
                Lock Your Call.
              </span>
            </h1>
            <p className="text-sm text-[#475569]">
              {activeRound.matchLabel} • Choose 0-5, 6-10, or 11+ runs before the
              prediction window closes.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Card className="px-4 py-2.5 text-center">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Your Points
              </p>
              <p className="font-mono text-lg font-extrabold tabular-nums text-[#16A34A]">
                {effectiveStats.points.toLocaleString()}
              </p>
            </Card>
            <Card className="px-4 py-2.5 text-center">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Active Streak
              </p>
              <p className="inline-flex items-center gap-1 font-mono text-lg font-extrabold tabular-nums text-[#D97706]">
                <Flame className="h-4 w-4" aria-hidden="true" />
                {effectiveStats.currentStreak}
              </p>
            </Card>
          </div>
        </header>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: DESIGN_TOKENS.motion.easeOut }}
        >
          <Card className="p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Target className="h-5 w-5 text-[#16A34A]" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-[#0F172A]">
                  How many runs will be scored in Over {activeRound.overNumber}?
                </h2>
              </div>

              {mockLocked ? (
                <Badge variant="warning">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  Prediction Locked
                </Badge>
              ) : (
                <Badge variant="live" pulse>
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  Locks in {mockSecondsLeft}s
                </Badge>
              )}
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {(activeRound.options || []).map((opt) => {
                const isSelected = mockSelected === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={mockLocked || isSubmitting}
                    onClick={() => setMockSelected(opt.id)}
                    className={`rounded-2xl border p-5 text-left transition-all ${
                      isSelected
                        ? 'border-[#16A34A] bg-emerald-50 ring-2 ring-[#16A34A]/25'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                    } disabled:cursor-not-allowed disabled:opacity-75`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-xl font-extrabold text-[#0F172A]">
                        {opt.label}
                      </span>
                      {opt.multiplier && (
                        <span className="rounded-lg bg-violet-50 px-2 py-0.5 font-mono text-xs font-bold text-[#7C3AED]">
                          {opt.multiplier}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-xs text-[#475569]">
                      {OPTION_DESC[opt.id] || `${opt.share || 0}% fan share`}
                    </p>
                    {isSelected && (
                      <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#16A34A]">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        Selected
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {submitError && (
              <p role="alert" className="text-xs font-semibold text-rose-600">
                {submitError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
              <p className="text-xs text-[#475569]">
                {mockLocked
                  ? mockSelected
                    ? `Your call (${mockSelected}) is locked for Over ${activeRound.overNumber}.`
                    : `Prediction window closed for Over ${activeRound.overNumber}.`
                  : 'Select one outcome and lock before the countdown reaches zero.'}
              </p>
              <div className="flex items-center gap-2.5">
                {mockLocked && (
                  <Button variant="outline" size="md" onClick={handleResetWindow}>
                    Preview Next Over Window
                  </Button>
                )}
                <Button
                  variant="primary"
                  size="md"
                  disabled={!mockSelected || mockLocked || isSubmitting}
                  onClick={handleMockLock}
                >
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  {isSubmitting
                    ? 'Locking...'
                    : mockLocked
                      ? 'Locked'
                      : 'Lock Prediction'}
                </Button>
              </div>
            </div>
          </Card>
        </motion.div>

        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              Recent Prediction History
            </h2>
            <Trophy className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
          </div>
          {effectiveHistory.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Target}
                title="No predictions yet"
                description="Lock your first next-over prediction above to start building your history."
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {effectiveHistory.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm"
                >
                  <div>
                    <p className="font-bold text-[#0F172A]">
                      {item.match} • {item.over}
                    </p>
                    <p className="text-xs text-[#475569]">
                      Pick: <strong>{item.pick}</strong> • Actual: {item.actual}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge
                      variant={
                        item.status === 'WON'
                          ? 'primary'
                          : item.status === 'LOCKED'
                            ? 'ocean'
                            : 'neutral'
                      }
                    >
                      {item.status}
                    </Badge>
                    <span className="font-mono font-bold tabular-nums text-[#0F172A]">
                      {item.points}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    );
  }

  // Live Backend Predictions Mode
  const roundId = String(activeRound.id || activeRound._id);
  const isRoundOpen = activeRound.status === 'OPEN' && secondsLeft > 0;
  const isSettled = activeRound.status === 'SETTLED';
  const isCancelled = activeRound.status === 'CANCELLED';
  const bucketCounts = activeRound.bucketCounts || {};
  const totalParticipants = activeRound.totalParticipants || 0;

  const handleBackendSubmit = async () => {
    if (!selectedBucket || !isRoundOpen || isSubmitting || !isAuthenticated) {
      return;
    }
    setIsSubmitting(true);
    setSubmitError(null);
    setFeedback(null);

    try {
      const isEdit = Boolean(effectiveMyPrediction);
      const res = await submitPrediction({
        roundId,
        selectedBucket,
        isEdit,
      });
      if (res?.prediction) {
        setLiveMyPrediction(res.prediction);
      }
      if (res?.round) {
        setLiveRound({ ...res.round, _clientSyncMs: Date.now() });
      }
      setFeedback(
        isEdit
          ? 'Prediction updated before lock!'
          : 'Prediction submitted for this over!'
      );
      refreshPrivatePredictionState(roundId);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to submit prediction.'
      );
      if (err?.status === 409) {
        refetch();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const matchHeadline = activeMatch
    ? `${activeMatch.teamA?.shortName || activeMatch.teamA?.name || 'Team A'} vs ${activeMatch.teamB?.shortName || activeMatch.teamB?.name || 'Team B'}`
    : 'Live Fixture';

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-violet-50 p-6 shadow-soft">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="primary">Next-Over Predictions</Badge>
            <LiveStatusBadge status={socketStatus} />
            <Badge variant="ocean">{matchHeadline}</Badge>
            {(data?.matches || []).length > 1 && (
              <select
                aria-label="Select match for predictions"
                value={activeMatchId || ''}
                onChange={(e) => handleSelectPredictionMatch(e.target.value)}
                className="h-8 rounded-xl border border-emerald-200 bg-white px-2.5 text-xs font-semibold text-[#0F172A] focus:border-[#16A34A] focus:outline-none"
              >
                {(data?.matches || []).map((m) => (
                  <option key={String(m._id)} value={String(m._id)}>
                    {m.shortTitle || m.title}
                  </option>
                ))}
              </select>
            )}
          </div>
          <h1 className="font-display text-2xl font-extrabold text-[#0F172A] sm:text-3xl">
            Forecast Over {activeRound.overNumber}.{' '}
            <span className="editorial-italic text-3xl text-[#16A34A] sm:text-4xl">
              Lock Your Call.
            </span>
          </h1>
          <p className="text-sm text-[#475569]">
            {activeMatch?.title || matchHeadline} •{' '}
            {activeRound.targetTeamName
              ? `${activeRound.targetTeamName} batting`
              : 'Live Innings'}{' '}
            • {totalParticipants} participants
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Card className="px-4 py-2.5 text-center">
            <p className="text-[11px] font-bold uppercase text-[#64748B]">
              Total Points
            </p>
            <p className="font-mono text-lg font-extrabold tabular-nums text-[#16A34A]">
              {(effectiveStats.points ?? 0).toLocaleString()}
            </p>
          </Card>
          <Card className="px-4 py-2.5 text-center">
            <p className="text-[11px] font-bold uppercase text-[#64748B]">
              Current Streak
            </p>
            <p className="inline-flex items-center gap-1 font-mono text-lg font-extrabold tabular-nums text-[#D97706]">
              <Flame className="h-4 w-4" aria-hidden="true" />
              {effectiveStats.currentStreak ?? 0}
            </p>
          </Card>
          <Card className="px-4 py-2.5 text-center">
            <p className="text-[11px] font-bold uppercase text-[#64748B]">
              Accuracy
            </p>
            <p className="font-mono text-lg font-extrabold tabular-nums text-[#0284C7]">
              {effectiveStats.accuracyPercentage ?? 0}%
            </p>
          </Card>
        </div>
      </header>

      {/* Active Prediction Card */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: DESIGN_TOKENS.motion.easeOut }}
      >
        <Card className="p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Target className="h-5 w-5 text-[#16A34A]" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-[#0F172A]">
                  {activeRound.question}
                </h2>
              </div>
              <p className="text-xs text-[#64748B]">
                Over {activeRound.overNumber} • Participants: {totalParticipants}
              </p>
            </div>

            {isRoundOpen ? (
              <Badge variant="live" pulse>
                <Clock className="h-3 w-3" aria-hidden="true" />
                OPEN • Locks in {secondsLeft}s
              </Badge>
            ) : isSettled ? (
              <Badge variant="primary">SETTLED</Badge>
            ) : isCancelled ? (
              <Badge variant="neutral">CANCELLED</Badge>
            ) : (
              <Badge variant="warning">
                <Lock className="h-3 w-3" aria-hidden="true" />
                Prediction Locked
              </Badge>
            )}
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {(activeRound.options || []).map((opt) => {
              const isSelected = selectedBucket === opt.id;
              const isWinnerOption =
                isSettled && activeRound.actualBucket === opt.id;
              const count = bucketCounts[opt.id] || 0;
              const sharePct =
                totalParticipants > 0
                  ? Math.round((count / totalParticipants) * 100)
                  : 0;

              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={!isRoundOpen || isSubmitting || !isAuthenticated}
                  onClick={() =>
                    setBucketDraft({ roundId: activeRoundId, bucket: opt.id })
                  }
                  className={`rounded-2xl border p-5 text-left transition-all ${
                    isWinnerOption
                      ? 'border-[#16A34A] bg-emerald-50 ring-2 ring-[#16A34A]/30'
                      : isSelected
                        ? 'border-[#0284C7] bg-sky-50 ring-2 ring-[#0284C7]/25'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  } disabled:cursor-not-allowed disabled:opacity-75`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-xl font-extrabold text-[#0F172A]">
                      {opt.label}
                    </span>
                    <span className="rounded-lg bg-violet-50 px-2 py-0.5 font-mono text-xs font-bold text-[#7C3AED]">
                      {sharePct}%
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-[#475569]">
                    {OPTION_DESC[opt.id] || opt.label}
                  </p>
                  {isSelected && (
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#0284C7]">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      Your Pick
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {submitError && (
            <p role="alert" className="text-xs font-semibold text-rose-600">
              {submitError}
            </p>
          )}
          {feedback && (
            <p role="status" className="text-xs font-semibold text-[#16A34A]">
              {feedback}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            {!isAuthenticated ? (
              <div className="flex w-full flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#475569]">
                  Sign in to lock your next-over prediction and climb the streak leaderboard.
                </p>
                <Button to={ROUTES.LOGIN} variant="primary" size="md">
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  Sign In to Predict
                </Button>
              </div>
            ) : (
              <>
                <p className="text-xs text-[#475569]">
                  {isRoundOpen
                    ? effectiveMyPrediction
                      ? `Locked pick: ${formatBucketLabel(effectiveMyPrediction.selectedBucket)}. You can still edit before Over ${activeRound.overNumber} starts.`
                      : `Choose an outcome before Over ${activeRound.overNumber} begins (+10 pts for exact match).`
                    : effectiveMyPrediction
                      ? `Round closed • Your pick: ${formatBucketLabel(effectiveMyPrediction.selectedBucket)}`
                      : `Prediction window closed for Over ${activeRound.overNumber}.`}
                </p>
                <Button
                  variant="primary"
                  size="md"
                  disabled={!selectedBucket || !isRoundOpen || isSubmitting}
                  onClick={handleBackendSubmit}
                >
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  {isSubmitting
                    ? 'Saving...'
                    : !isRoundOpen
                      ? 'Locked'
                      : effectiveMyPrediction
                        ? 'Update Prediction'
                        : 'Submit Prediction'}
                </Button>
              </>
            )}
          </div>
        </Card>
      </motion.div>

      {/* Settlement / Result Card */}
      {(isSettled || isCancelled) && (
        <Card tint={effectiveMyPrediction?.status === 'WON' ? 'emerald' : 'sky'} className="p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              Over {activeRound.overNumber} Settlement Result
            </h2>
            <Badge
              variant={
                effectiveMyPrediction?.status === 'WON'
                  ? 'primary'
                  : effectiveMyPrediction?.status === 'LOST'
                    ? 'warning'
                    : 'neutral'
              }
            >
              {effectiveMyPrediction?.status || activeRound.status}
            </Badge>
          </div>
          <div className="grid gap-3 sm:grid-cols-4 text-sm">
            <div>
              <p className="text-xs text-[#64748B]">Actual Over Runs</p>
              <p className="font-mono text-lg font-bold text-[#0F172A]">
                {activeRound.actualRuns ?? '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Correct Bucket</p>
              <p className="font-semibold text-[#0F172A]">
                {formatBucketLabel(activeRound.actualBucket)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Your Prediction</p>
              <p className="font-semibold text-[#0F172A]">
                {effectiveMyPrediction
                  ? formatBucketLabel(effectiveMyPrediction.selectedBucket)
                  : 'None'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Points Earned</p>
              <p className="font-mono text-lg font-bold text-[#16A34A]">
                +{effectiveMyPrediction?.pointsAwarded ?? 0} pts
              </p>
            </div>
          </div>
        </Card>
      )}

      {/* My Prediction Statistics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-semibold text-[#64748B]">Total Predictions</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-[#0F172A]">
            {effectiveStats.totalPredictions ?? 0}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold text-[#64748B]">Correct Predictions</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-[#16A34A]">
            {effectiveStats.correctPredictions ?? 0}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold text-[#64748B]">Accuracy Rate</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-[#0284C7]">
            {effectiveStats.accuracyPercentage ?? 0}%
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold text-[#64748B]">Longest Streak</p>
          <p className="mt-1 inline-flex items-center gap-1.5 font-mono text-2xl font-extrabold text-[#7C3AED]">
            <Award className="h-5 w-5" aria-hidden="true" />
            {effectiveStats.longestStreak ?? 0}
          </p>
        </Card>
      </div>

      {/* Prediction History */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <h2 className="font-display text-base font-bold text-[#0F172A]">
            My Prediction History
          </h2>
          <Trophy className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
        </div>
        {effectiveHistory.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Target}
              title="No predictions yet"
              description="Submit your first over prediction above to track wins, accuracy, and streaks."
            />
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {effectiveHistory.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm"
              >
                <div>
                  <p className="font-bold text-[#0F172A]">
                    {item.match} • {item.over}
                  </p>
                  <p className="text-xs text-[#475569]">
                    Pick: <strong>{item.pick}</strong> • Actual: {item.actual}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Badge
                    variant={
                      item.status === 'WON'
                        ? 'primary'
                        : item.status === 'LOST'
                          ? 'warning'
                          : 'neutral'
                    }
                  >
                    {item.status}
                  </Badge>
                  <span className="font-mono font-bold tabular-nums text-[#0F172A]">
                    {item.points}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
