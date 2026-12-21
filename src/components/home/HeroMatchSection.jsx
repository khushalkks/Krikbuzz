import { motion } from 'framer-motion';
import { ArrowUpRight, Flame, MapPin, Target } from 'lucide-react';
import { ROUTES } from '../../constants/routes';
import { DESIGN_TOKENS } from '../../styles/designTokens';
import { Badge } from '../common/Badge';
import { BallChip } from '../common/BallChip';
import { Button } from '../common/Button';
import { ErrorState } from '../common/ErrorState';
import { HeroSkeleton } from '../common/LoadingState';
import { TeamFlag } from '../common/TeamFlag';

export function HeroMatchSection({ match, isLoading, error, onRetry }) {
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

  return (
    <motion.section
      aria-labelledby="featured-match-heading"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: DESIGN_TOKENS.motion.easeOut }}
      className="relative overflow-hidden rounded-3xl border border-slate-800/90 bg-gradient-to-br from-[#132036] via-[#111B2B] to-[#0B1220] p-5 shadow-broadcast sm:p-7 lg:p-8"
    >
      {/* Ambient studio glow */}
      <div
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#22C55E]/10 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-[#8B5CF6]/10 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative z-10 space-y-6">
        {/* Top Meta Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge variant="live" pulse>
              Live Broadcast
            </Badge>
            <Badge variant="neutral">{match.format}</Badge>
            <span className="text-xs font-medium text-[#94A3B8] sm:text-sm">
              {match.series}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-[#94A3B8]">
            <MapPin className="h-3.5 w-3.5 text-[#22C55E]" aria-hidden="true" />
            <span>{match.venue}</span>
          </div>
        </div>

        {/* Main Scoreboard Grid */}
        <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
          {/* Teams & Scores */}
          <div className="space-y-4 lg:col-span-7">
            <h1 id="featured-match-heading" className="sr-only">
              Featured Live Match: {homeTeam.name} vs {awayTeam.name}
            </h1>

            <div className="grid gap-3 sm:grid-cols-2">
              {/* Batting Team */}
              <div className="rounded-2xl border border-[#22C55E]/30 bg-[#080E19]/70 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <TeamFlag
                      flagCode={homeTeam.flagCode}
                      code={homeTeam.code}
                      size="lg"
                    />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-display text-lg font-bold text-[#F8FAFC]">
                          {homeTeam.name}
                        </span>
                        {homeTeam.isBatting && (
                          <span
                            className="h-2 w-2 rounded-full bg-[#22C55E]"
                            title="Currently batting"
                          />
                        )}
                      </div>
                      <span className="text-xs text-[#94A3B8]">
                        CRR {match.runRate} • RRR {match.requiredRunRate}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-display text-2xl font-bold tabular-nums text-[#F8FAFC] sm:text-3xl">
                      {homeTeam.score}
                    </p>
                    <p className="font-mono text-xs tabular-nums text-[#22C55E]">
                      ({homeTeam.overs} ov)
                    </p>
                  </div>
                </div>
              </div>

              {/* Bowling Team */}
              <div className="rounded-2xl border border-slate-800 bg-[#080E19]/50 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <TeamFlag
                      flagCode={awayTeam.flagCode}
                      code={awayTeam.code}
                      size="lg"
                    />
                    <div>
                      <span className="font-display text-lg font-bold text-[#F8FAFC]">
                        {awayTeam.name}
                      </span>
                      <p className="text-xs text-[#94A3B8]">
                        Target {match.target}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-display text-2xl font-bold tabular-nums text-[#F8FAFC]/90 sm:text-3xl">
                      {awayTeam.score}
                    </p>
                    <p className="font-mono text-xs tabular-nums text-[#94A3B8]">
                      ({awayTeam.overs} ov)
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Equation & Win Probability */}
            <div className="rounded-2xl border border-slate-800/80 bg-[#080E19]/60 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-semibold text-[#22C55E]">
                  <Flame className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{match.equation}</span>
                </p>
                <span className="text-xs text-[#94A3B8]">{match.toss}</span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span className="text-[#F8FAFC]">
                    {homeTeam.code}{' '}
                    <span className="font-mono tabular-nums text-[#22C55E]">
                      {winProbability.home}%
                    </span>
                  </span>
                  <span className="text-[11px] uppercase tracking-wider text-[#94A3B8]">
                    Live Win Probability
                  </span>
                  <span className="text-[#F8FAFC]">
                    <span className="font-mono tabular-nums text-[#C4B5FD]">
                      {winProbability.away}%
                    </span>{' '}
                    {awayTeam.code}
                  </span>
                </div>
                <div
                  className="flex h-2 w-full overflow-hidden rounded-full bg-slate-800"
                  role="img"
                  aria-label={`Win probability: ${homeTeam.code} ${winProbability.home} percent, ${awayTeam.code} ${winProbability.away} percent`}
                >
                  <div
                    className="bg-[#22C55E] transition-all duration-500"
                    style={{ width: `${winProbability.home}%` }}
                  />
                  <div
                    className="bg-[#8B5CF6] transition-all duration-500"
                    style={{ width: `${winProbability.away}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Crease Telemetry & Actions */}
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800/90 bg-[#080E19]/75 p-4 sm:p-5 lg:col-span-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-widest text-[#94A3B8]">
                  On The Crease
                </span>
                <span className="font-mono text-xs text-[#22C55E]">
                  Over {match.currentOver}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl border border-slate-800 bg-[#111B2B]/80 p-2.5">
                  <p className="font-semibold text-[#F8FAFC]">
                    {match.striker.name}*
                  </p>
                  <p className="mt-0.5 font-mono tabular-nums text-[#22C55E]">
                    {match.striker.runs} ({match.striker.balls})
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                    SR {match.striker.strikeRate}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#111B2B]/80 p-2.5">
                  <p className="font-semibold text-[#F8FAFC]">
                    {match.nonStriker.name}
                  </p>
                  <p className="mt-0.5 font-mono tabular-nums text-[#F8FAFC]">
                    {match.nonStriker.runs} ({match.nonStriker.balls})
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                    SR {match.nonStriker.strikeRate}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#111B2B]/60 px-3 py-2 text-xs">
                <span className="font-medium text-[#94A3B8]">
                  Bowling:{' '}
                  <strong className="text-[#F8FAFC]">{match.bowler.name}</strong>
                </span>
                <span className="font-mono tabular-nums text-[#F8FAFC]">
                  {match.bowler.wickets}-{match.bowler.runs} ({match.bowler.overs})
                </span>
              </div>

              {/* Last 6 Balls */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                  Last 6 Balls
                </span>
                <div className="flex items-center gap-1.5">
                  {match.recentBalls.map((ball, idx) => (
                    <BallChip key={`${ball}-${idx}`} value={ball} size="sm" />
                  ))}
                </div>
              </div>
            </div>

            {/* Primary CTAs */}
            <div className="grid gap-2.5 pt-2 sm:grid-cols-2">
              <Button to={`/match/${match.id}`} variant="primary" size="md">
                <span>Match Centre</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button to={ROUTES.PREDICTIONS} variant="secondary" size="md">
                <Target className="h-4 w-4" aria-hidden="true" />
                <span>Predict Over {match.nextOverPrediction.overNumber}</span>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </motion.section>
  );
}
