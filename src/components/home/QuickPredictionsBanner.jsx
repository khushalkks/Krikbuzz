import { motion } from 'framer-motion';
import { ArrowRight, Flame, Target, Trophy, Users } from 'lucide-react';
import { ROUTES } from '../../constants/routes';
import { DESIGN_TOKENS } from '../../styles/designTokens';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { LoadingSkeleton } from '../common/LoadingState';

export function QuickPredictionsBanner({ highlight, isLoading }) {
  if (isLoading) {
    return <LoadingSkeleton className="h-44 w-full rounded-3xl" />;
  }

  if (!highlight) {
    return null;
  }

  return (
    <motion.section
      aria-labelledby="quick-predictions-heading"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: DESIGN_TOKENS.motion.easeOut }}
      className="relative overflow-hidden rounded-3xl border border-violet-200 bg-gradient-to-r from-violet-50 via-white to-emerald-50 p-6 shadow-soft sm:p-7"
    >
      <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
        <div className="space-y-3 lg:col-span-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">
              <Flame className="h-3 w-3" aria-hidden="true" />
              Next-Over Arena
            </Badge>
            <span className="font-mono text-xs font-semibold text-[#16A34A]">
              {highlight.matchLabel}
            </span>
          </div>

          <h2
            id="quick-predictions-heading"
            className="font-display text-2xl font-bold text-[#0F172A]"
          >
            Predict the Next Over.{' '}
            <span className="editorial-italic text-3xl text-[#7C3AED]">
              Climb the Podium.
            </span>
          </h2>

          <p className="text-sm text-[#475569]">
            Lock your 0-5, 6-10, or 11+ run forecast before the bowler begins
            the run-up and compete for the{' '}
            <span className="font-bold text-[#0F172A]">
              {highlight.rewardPool}
            </span>{' '}
            match pool.
          </p>

          <div className="flex flex-wrap items-center gap-5 pt-1 text-xs text-[#475569]">
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-4 w-4 text-[#16A34A]" aria-hidden="true" />
              <strong className="font-mono tabular-nums text-[#0F172A]">
                {highlight.activePlayers.toLocaleString()}
              </strong>{' '}
              fans predicting
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Trophy className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
              Leader accuracy:{' '}
              <strong className="font-mono tabular-nums text-[#0F172A]">
                {highlight.topAccuracy}
              </strong>
            </span>
          </div>
        </div>

        <div className="space-y-4 lg:col-span-6">
          <div className="grid grid-cols-3 gap-2.5">
            {highlight.options.map((opt, idx) => (
              <div
                key={opt.id}
                className={`rounded-2xl border p-3 text-center bg-white shadow-sm ${
                  idx === 0
                    ? 'border-sky-200'
                    : idx === 1
                      ? 'border-emerald-200'
                      : 'border-violet-200'
                }`}
              >
                <p className="font-display text-sm font-bold text-[#0F172A]">
                  {opt.label}
                </p>
                <p className="mt-1 font-mono text-xs font-semibold tabular-nums text-[#16A34A]">
                  {opt.share}% fans
                </p>
                <span className="mt-1 inline-block rounded-md bg-violet-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#7C3AED]">
                  {opt.multiplier}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <Button to={ROUTES.LEADERBOARD} variant="outline" size="md">
              <Trophy className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
              View Leaderboard
            </Button>
            <Button to={ROUTES.PREDICTIONS} variant="primary" size="md">
              <Target className="h-4 w-4" aria-hidden="true" />
              Play Predictions
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>
    </motion.section>
  );
}
