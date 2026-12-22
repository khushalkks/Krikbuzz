import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Clock,
  Flame,
  Lock,
  Target,
  Trophy,
  Wifi,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorState } from '../components/common/ErrorState';
import { HeroSkeleton } from '../components/common/LoadingState';
import { useAsyncData } from '../hooks/useAsyncData';
import { useLiveSocket } from '../hooks/useLiveSocket';
import {
  fetchPredictionsOverview,
  submitPrediction,
} from '../services/communityService';
import { DESIGN_TOKENS } from '../styles/designTokens';

const OPTION_META = {
  '0-5': {
    desc: 'Tight yorkers or wicket-maiden pressure',
  },
  '6-10': {
    desc: 'Controlled rotation plus one boundary',
  },
  '11+': {
    desc: 'Death-over boundary surge',
  },
};

export function PredictionsPage() {
  const { data, isLoading, error, refetch } = useAsyncData(
    fetchPredictionsOverview,
    []
  );
  const { status: socketStatus } = useLiveSocket({
    channel: 'predictions',
    autoConnect: true,
  });

  const [selectedOption, setSelectedOption] = useState(null);
  const [isLocked, setIsLocked] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(18);
  const [submittedEntries, setSubmittedEntries] = useState([]);
  const [submitError, setSubmitError] = useState(null);

  useEffect(() => {
    if (isLocked || secondsLeft <= 0) return undefined;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setIsLocked(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isLocked, secondsLeft]);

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

  const { activeRound } = data;
  const history = [...submittedEntries, ...(data.history || [])];

  const handleLockPrediction = async () => {
    if (!selectedOption || isLocked || isSubmitting) return;
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const entry = await submitPrediction({
        matchId: activeRound.matchId,
        matchTitle: activeRound.matchTitle,
        overNumber: activeRound.overNumber,
        pick: selectedOption,
      });
      setIsLocked(true);
      setSubmittedEntries((prev) => [entry, ...prev]);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to lock prediction.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetWindow = () => {
    setSelectedOption(null);
    setIsLocked(false);
    setSubmitError(null);
    setSecondsLeft(activeRound.windowSeconds || 18);
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-violet-50 p-6 shadow-soft">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="primary">Next-Over Predictions</Badge>
            <Badge variant={socketStatus === 'connected' ? 'ocean' : 'neutral'}>
              <Wifi className="h-3 w-3" aria-hidden="true" />
              {socketStatus === 'connected' ? 'Live Lock Sync' : 'Arena Ready'}
            </Badge>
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
              {data.userPoints.toLocaleString()}
            </p>
          </Card>
          <Card className="px-4 py-2.5 text-center">
            <p className="text-[11px] font-bold uppercase text-[#64748B]">
              Active Streak
            </p>
            <p className="inline-flex items-center gap-1 font-mono text-lg font-extrabold tabular-nums text-[#D97706]">
              <Flame className="h-4 w-4" aria-hidden="true" />
              {data.streak}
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

            {isLocked ? (
              <Badge variant="warning">
                <Lock className="h-3 w-3" aria-hidden="true" />
                Prediction Locked
              </Badge>
            ) : (
              <Badge variant="live" pulse>
                <Clock className="h-3 w-3" aria-hidden="true" />
                Locks in {secondsLeft}s
              </Badge>
            )}
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {activeRound.options.map((opt) => {
              const isSelected = selectedOption === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isLocked || isSubmitting}
                  onClick={() => setSelectedOption(opt.id)}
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
                    <span className="rounded-lg bg-violet-50 px-2 py-0.5 font-mono text-xs font-bold text-[#7C3AED]">
                      {opt.multiplier}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-[#475569]">
                    {OPTION_META[opt.id]?.desc || `${opt.share}% fan share`}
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
              {isLocked
                ? selectedOption
                  ? `Your call (${selectedOption}) is locked for Over ${activeRound.overNumber}.`
                  : `Prediction window closed for Over ${activeRound.overNumber}.`
                : 'Select one outcome and lock before the countdown reaches zero.'}
            </p>
            <div className="flex items-center gap-2.5">
              {isLocked && (
                <Button variant="outline" size="md" onClick={handleResetWindow}>
                  Preview Next Over Window
                </Button>
              )}
              <Button
                variant="primary"
                size="md"
                disabled={!selectedOption || isLocked || isSubmitting}
                onClick={handleLockPrediction}
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                {isSubmitting
                  ? 'Locking...'
                  : isLocked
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
        {history.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Target}
              title="No predictions yet"
              description="Lock your first next-over prediction above to start building your history."
            />
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {history.map((item) => (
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
