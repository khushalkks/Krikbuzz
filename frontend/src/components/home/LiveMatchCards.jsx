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
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
            <Activity className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="live-matches-heading"
              className="font-display text-xl font-bold text-[#0F172A]"
            >
              Live{' '}
              <span className="editorial-italic text-2xl text-[#E11D48]">
                Scoreboards
              </span>
            </h2>
            <p className="text-xs text-[#475569]">
              Real-time fixtures streaming from international & league stadiums
            </p>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Filter live matches by format"
          className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm"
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
                    ? 'bg-[#0284C7] text-white'
                    : 'text-[#475569] hover:text-[#0F172A]'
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
                className="group block h-full focus-visible:outline-none"
              >
                <Card
                  hoverable
                  tint={index === 0 ? 'sky' : index === 1 ? 'emerald' : 'amber'}
                  className="flex h-full flex-col justify-between p-5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-[#475569]">
                        {match.series}
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {match.isDemo && <Badge variant="warning">Demo</Badge>}
                        <Badge variant="ocean">{match.format}</Badge>
                        <Badge variant="live" pulse>
                          LIVE
                        </Badge>
                      </div>
                    </div>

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
                              className={`text-sm font-bold ${
                                team.isBatting
                                  ? 'text-[#0F172A]'
                                  : 'text-[#475569]'
                              }`}
                            >
                              {team.name}
                            </span>
                            {team.isBatting && (
                              <span
                                className="h-2 w-2 rounded-full bg-[#16A34A]"
                                aria-label="Batting"
                              />
                            )}
                          </div>
                          <div className="text-right font-mono tabular-nums">
                            <span className="text-sm font-bold text-[#0F172A]">
                              {team.score}
                            </span>
                            <span className="ml-1.5 text-xs text-[#64748B]">
                              ({team.overs})
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4 space-y-3 border-t border-slate-200/80 pt-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-[#15803D]">
                        {match.statusNote}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-[#475569]">
                        RR {match.runRate}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      {Array.isArray(match.recentBalls) &&
                      match.recentBalls.length > 0 ? (
                        <div className="flex items-center gap-1">
                          {match.recentBalls.map((ball, idx) => (
                            <BallChip
                              key={`${match.id}-${idx}`}
                              value={ball}
                              size="sm"
                            />
                          ))}
                        </div>
                      ) : (
                        <span className="text-[11px] text-[#64748B]">
                          {match.venue}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0284C7] group-hover:translate-x-0.5 transition-transform">
                        Open Centre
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
