import { motion } from 'framer-motion';
import { Activity, ArrowRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { DESIGN_TOKENS } from '../../styles/designTokens';
import { Badge } from '../common/Badge';
import { BallChip } from '../common/BallChip';
import { Card } from '../common/Card';
import { EmptyState } from '../common/EmptyState';
import { ErrorState } from '../common/ErrorState';
import { MatchCardSkeleton } from '../common/LoadingState';
import { TeamFlag } from '../common/TeamFlag';

const FORMAT_FILTERS = ['ALL', 'T20', 'ODI', 'TEST'];

export function LiveMatchCards({
  matches,
  isLoading,
  error,
  onRetry,
  searchQuery = '',
}) {
  const [selectedFormat, setSelectedFormat] = useState('ALL');

  const filteredMatches = useMemo(() => {
    if (!Array.isArray(matches)) return [];
    return matches.filter((m) => {
      const formatOk =
        selectedFormat === 'ALL' ||
        m.format.toUpperCase().includes(selectedFormat);
      const q = searchQuery.trim().toLowerCase();
      const queryOk =
        !q ||
        m.series.toLowerCase().includes(q) ||
        m.homeTeam.name.toLowerCase().includes(q) ||
        m.awayTeam.name.toLowerCase().includes(q) ||
        m.venue.toLowerCase().includes(q);
      return formatOk && queryOk;
    });
  }, [matches, selectedFormat, searchQuery]);

  return (
    <section aria-labelledby="live-matches-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-500/15 text-red-400">
            <Activity className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="live-matches-heading"
              className="font-display text-xl font-bold text-[#F8FAFC]"
            >
              Live Matches
            </h2>
            <p className="text-xs text-[#94A3B8]">
              Real-time scorecards from global stadiums
            </p>
          </div>
        </div>

        {/* Format Filter Tabs */}
        <div
          role="tablist"
          aria-label="Filter live matches by format"
          className="inline-flex rounded-xl border border-slate-800 bg-[#111B2B] p-1"
        >
          {FORMAT_FILTERS.map((fmt) => {
            const active = selectedFormat === fmt;
            return (
              <button
                key={fmt}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedFormat(fmt)}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#22C55E] text-[#04120A]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {fmt}
              </button>
            );
          })}
        </div>
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((item) => (
            <MatchCardSkeleton key={item} />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          title="Could not load live matches"
          message={error.message}
          onRetry={onRetry}
        />
      ) : filteredMatches.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No live matches match this filter"
          description="Try switching to ALL formats or clearing your search query."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredMatches.map((match, index) => (
            <motion.div
              key={match.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.35,
                delay: index * 0.06,
                ease: DESIGN_TOKENS.motion.easeOut,
              }}
            >
              <Link
                to={`/match/${match.id}`}
                className="block h-full focus-visible:outline-none"
              >
                <Card
                  hoverable
                  className="flex h-full flex-col justify-between p-5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-medium text-[#94A3B8]">
                        {match.series}
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Badge variant="neutral">{match.format}</Badge>
                        <Badge variant="live" pulse>
                          LIVE
                        </Badge>
                      </div>
                    </div>

                    {/* Teams */}
                    <div className="mt-4 space-y-3">
                      {[match.homeTeam, match.awayTeam].map((team) => (
                        <div
                          key={team.code}
                          className="flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2.5">
                            <TeamFlag
                              flagCode={team.flagCode}
                              code={team.code}
                              size="sm"
                            />
                            <span
                              className={`text-sm font-semibold ${
                                team.isBatting
                                  ? 'text-[#F8FAFC]'
                                  : 'text-[#F8FAFC]/80'
                              }`}
                            >
                              {team.name}
                            </span>
                            {team.isBatting && (
                              <span
                                className="h-1.5 w-1.5 rounded-full bg-[#22C55E]"
                                aria-label="Batting"
                              />
                            )}
                          </div>
                          <div className="text-right font-mono tabular-nums">
                            <span className="text-sm font-bold text-[#F8FAFC]">
                              {team.score}
                            </span>
                            <span className="ml-1.5 text-xs text-[#94A3B8]">
                              ({team.overs})
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="mt-4 space-y-3 border-t border-slate-800/80 pt-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-medium text-[#22C55E]">
                        {match.statusNote}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#94A3B8]">
                        RR {match.runRate}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1">
                        {match.recentBalls.map((ball, idx) => (
                          <BallChip
                            key={`${match.id}-${idx}`}
                            value={ball}
                            size="sm"
                          />
                        ))}
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#94A3B8] group-hover:text-[#F8FAFC]">
                        Scorecard
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </div>
                  </div>
                </Card>
              </Link>
            </motion.div>
          ))}
        </div>
      )}
    </section>
  );
}
