import { motion } from 'framer-motion';
import { CheckCircle2, Clock, Flame, Lock, Target, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { ErrorState } from '../components/common/ErrorState';
import { HeroSkeleton } from '../components/common/LoadingState';
import { useAsyncData } from '../hooks/useAsyncData';
import { fetchPredictionsOverview } from '../services/communityService';
import { DESIGN_TOKENS } from '../styles/designTokens';

const OPTIONS = [
  {
    id: '0-5',
    label: '0-5 Runs',
    desc: 'Tight yorkers or wicket-maiden pressure',
    multiplier: '2.8x',
    tint: 'sky',
  },
  {
    id: '6-10',
    label: '6-10 Runs',
    desc: 'Controlled rotation plus one boundary',
    multiplier: '1.9x',
    tint: 'emerald',
  },
  {
    id: '11+',
    label: '11+ Runs',
    desc: 'Death-over boundary surge',
    multiplier: '2.3x',
    tint: 'violet',
  },
];

export function PredictionsPage() {
  const { data, isLoading, error, refetch } = useAsyncData(
    fetchPredictionsOverview,
    []
  );
  const [selectedOption, setSelectedOption] = useState(null);
  const [isLocked, setIsLocked] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(18);
  const [history, setHistory] = useState([]);

  useEffect(() => {
    if (data?.history) {
      Promise.resolve().then(() => setHistory(data.history));
    }
  }, [data]);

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

  const handleLockPrediction = () => {
    if (!selectedOption || isLocked) return;
    setIsLocked(true);
    setHistory((prev) => [
      {
        id: `pred-live-${Date.now()}`,
        match: 'IND vs AUS',
        over: 'Over 18',
        pick: selectedOption,
        actual: 'Pending',
        status: 'LOCKED',
        points: 'Pending',
      },
      ...prev,
    ]);
  };

  const handleResetWindow = () => {
    setSelectedOption(null);
    setIsLocked(false);
    setSecondsLeft(18);
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-violet-50 p-6 shadow-soft">
        <div className="space-y-1">
          <Badge variant="primary">Next-Over Predictions</Badge>
          <h1 className="font-display text-2xl font-extrabold text-[#0F172A] sm:text-3xl">
            Forecast Over 18.{' '}
            <span className="editorial-italic text-3xl text-[#16A34A] sm:text-4xl">
              Lock Your Call.
            </span>
          </h1>
          <p className="text-sm text-[#475569]">
            {data.activeRound.matchLabel} • Choose 0-5, 6-10, or 11+ runs before
            the prediction window closes.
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

      {/* Active Over Prediction Arena */}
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
                How many runs will be scored in Over 18?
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
            {OPTIONS.map((opt) => {
              const isSelected = selectedOption === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isLocked}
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
                  <p className="mt-2 text-xs text-[#475569]">{opt.desc}</p>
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

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <p className="text-xs text-[#475569]">
              {isLocked
                ? selectedOption
                  ? `Your call (${selectedOption}) is locked for Over 18.`
                  : 'Prediction window closed for Over 18.'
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
                disabled={!selectedOption || isLocked}
                onClick={handleLockPrediction}
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                {isLocked ? 'Locked' : 'Lock Prediction'}
              </Button>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Prediction History */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <h2 className="font-display text-base font-bold text-[#0F172A]">
            Recent Prediction History
          </h2>
          <Trophy className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
        </div>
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
      </Card>
    </div>
  );
}
