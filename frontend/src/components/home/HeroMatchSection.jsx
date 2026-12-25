import { motion } from 'framer-motion';
import { ArrowUpRight, Flame, MapPin, Target } from 'lucide-react';
import { ROUTES } from '../../constants/routes';
import { DESIGN_TOKENS } from '../../styles/designTokens';
import { Badge } from '../common/Badge';
import { BallChip } from '../common/BallChip';
import { Button } from '../common/Button';
import { ErrorState } from '../common/ErrorState';
import { HeroSkeleton } from '../common/LoadingState';
import { LiveStatusBadge } from '../common/LiveStatusBadge';
import { TeamFlag } from '../common/TeamFlag';

export function HeroMatchSection({
  match,
  isLoading,
  error,
  onRetry,
  socketStatus = 'standby',
}) {
  if (isLoading) {
    return <HeroSkeleton />;
  }

  if (error) {
    return (
      <ErrorState
        title="Featured broadcast feed unavailable"
        message={error.message}
        onRetry={onRetry}
      />
    );
  }

  if (!match) {
    return null;
  }

  const { homeTeam, awayTeam, winProbability } = match;
  const hasCreaseTelemetry = Boolean(match.striker && match.bowler);

  return (
    <motion.section
      aria-labelledby="featured-match-heading"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: DESIGN_TOKENS.motion.easeOut }}
      className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-gradient-to-br from-emerald-50/75 via-white to-sky-50/75 p-5 shadow-elevated sm:p-7"
    >
      <div className="relative z-10 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={match.status === 'LIVE' ? 'live' : 'ocean'} pulse={match.status === 'LIVE'}>
              {match.status === 'LIVE' ? 'Live Spotlight' : match.status}
            </Badge>
            <Badge variant="ocean">{match.format}</Badge>
            {match.isDemo && <Badge variant="warning">Demo Fixture</Badge>}
            <LiveStatusBadge status={socketStatus} />
            <span className="text-xs font-semibold text-[#475569] sm:text-sm">
              {match.series}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#475569]">
            <MapPin className="h-3.5 w-3.5 text-[#16A34A]" aria-hidden="true" />
            <span>{match.venue}</span>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-12 lg:items-center">
          <div className="space-y-4 lg:col-span-7">
            <h2 id="featured-match-heading" className="sr-only">
              Featured Live Match: {homeTeam.name} vs {awayTeam.name}
            </h2>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-emerald-200 bg-white/95 p-4 shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <TeamFlag
                      flagCode={homeTeam.flagCode}
                      code={homeTeam.code}
                      size="lg"
                    />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-display text-lg font-bold text-[#0F172A]">
                          {homeTeam.name}
                        </span>
                        {homeTeam.isBatting && (
                          <span
                            className="h-2 w-2 rounded-full bg-[#16A34A]"
                            title="Currently batting"
                          />
                        )}
                      </div>
                      <span className="text-xs text-[#475569]">
                        CRR {match.runRate}
                        {match.requiredRunRate
                          ? ` • RRR ${match.requiredRunRate}`
                          : ''}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-display text-2xl font-extrabold tabular-nums text-[#0F172A] sm:text-3xl">
                      {homeTeam.score}
                    </p>
                    <p className="font-mono text-xs font-semibold tabular-nums text-[#16A34A]">
                      ({homeTeam.overs} ov)
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white/85 p-4 shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <TeamFlag
                      flagCode={awayTeam.flagCode}
                      code={awayTeam.code}
                      size="lg"
                    />
                    <div>
                      <span className="font-display text-lg font-bold text-[#0F172A]">
                        {awayTeam.name}
                      </span>
                      <p className="text-xs text-[#475569]">
                        {match.target ? `Target ${match.target}` : 'Opposition'}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-display text-2xl font-extrabold tabular-nums text-[#334155] sm:text-3xl">
                      {awayTeam.score}
                    </p>
                    <p className="font-mono text-xs tabular-nums text-[#64748B]">
                      ({awayTeam.overs} ov)
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-bold text-[#15803D]">
                  <Flame className="h-4 w-4 shrink-0 text-[#16A34A]" aria-hidden="true" />
                  <span>{match.equation}</span>
                </p>
                <span className="text-xs text-[#64748B]">{match.toss}</span>
              </div>

              {winProbability && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-[#0F172A]">
                      {homeTeam.code}{' '}
                      <span className="font-mono tabular-nums text-[#16A34A]">
                        {winProbability.home}%
                      </span>
                    </span>
                    <span className="editorial-italic text-sm text-[#475569]">
                      Live Win Probability
                    </span>
                    <span className="text-[#0F172A]">
                      <span className="font-mono tabular-nums text-[#7C3AED]">
                        {winProbability.away}%
                      </span>{' '}
                      {awayTeam.code}
                    </span>
                  </div>
                  <div
                    className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
                    role="img"
                    aria-label={`Win probability: ${homeTeam.code} ${winProbability.home} percent, ${awayTeam.code} ${winProbability.away} percent`}
                  >
                    <div
                      className="bg-gradient-to-r from-[#16A34A] to-[#0D9488] transition-all duration-500"
                      style={{ width: `${winProbability.home}%` }}
                    />
                    <div
                      className="bg-gradient-to-r from-[#7C3AED] to-[#A855F7] transition-all duration-500"
                      style={{ width: `${winProbability.away}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white/95 p-4 sm:p-5 lg:col-span-5 shadow-sm">
            {hasCreaseTelemetry ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-[#64748B]">
                    On The Crease
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#0284C7]">
                    Over {match.currentOver}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-2.5">
                    <p className="font-bold text-[#0F172A]">
                      {match.striker.name}*
                    </p>
                    <p className="mt-0.5 font-mono font-semibold tabular-nums text-[#16A34A]">
                      {match.striker.runs} ({match.striker.balls})
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#475569]">
                      SR {match.striker.strikeRate}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                    <p className="font-bold text-[#0F172A]">
                      {match.nonStriker?.name || 'Partner'}
                    </p>
                    <p className="mt-0.5 font-mono font-semibold tabular-nums text-[#0F172A]">
                      {match.nonStriker?.runs ?? 0} ({match.nonStriker?.balls ?? 0})
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#475569]">
                      SR {match.nonStriker?.strikeRate ?? '0.00'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-sky-200/70 bg-sky-50/50 px-3 py-2 text-xs">
                  <span className="font-medium text-[#475569]">
                    Bowling:{' '}
                    <strong className="text-[#0F172A]">
                      {match.bowler.name}
                    </strong>
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-[#0284C7]">
                    {match.bowler.wickets}-{match.bowler.runs} (
                    {match.bowler.overs})
                  </span>
                </div>

                {Array.isArray(match.recentBalls) &&
                  match.recentBalls.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                        Last 6 Balls
                      </span>
                      <div className="flex items-center gap-1.5">
                        {match.recentBalls.map((ball, idx) => (
                          <BallChip
                            key={`${ball}-${idx}`}
                            value={ball}
                            size="sm"
                          />
                        ))}
                      </div>
                    </div>
                  )}
              </div>
            ) : (
              <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  Persisted Innings Summary
                </p>
                <p className="text-sm font-semibold text-[#0F172A]">
                  {match.equation}
                </p>
                <p className="text-xs text-[#475569]">
                  Ball-by-ball batter & bowler tracking activates in Phase 4.
                </p>
              </div>
            )}

            <div className="grid gap-2.5 pt-1 sm:grid-cols-2">
              <Button to={`/match/${match.id}`} variant="primary" size="md">
                <span>Match Centre</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button to={ROUTES.PREDICTIONS} variant="secondary" size="md">
                <Target className="h-4 w-4" aria-hidden="true" />
                <span>
                  {match.nextOverPrediction
                    ? `Predict Over ${match.nextOverPrediction.overNumber}`
                    : 'Predict Next Over'}
                </span>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </motion.section>
  );
}
