import { motion } from 'framer-motion';
import { Calendar, Clock, MapPin } from 'lucide-react';
import { useMemo } from 'react';
import { DESIGN_TOKENS } from '../../styles/designTokens';
import { Badge } from '../common/Badge';
import { Card } from '../common/Card';
import { EmptyState } from '../common/EmptyState';
import { ErrorState } from '../common/ErrorState';
import { MatchCardSkeleton } from '../common/LoadingState';
import { TeamFlag } from '../common/TeamFlag';

export function UpcomingMatches({
  matches,
  isLoading,
  error,
  onRetry,
  searchQuery = '',
}) {
  const filteredMatches = useMemo(() => {
    if (!Array.isArray(matches)) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return matches;
    return matches.filter(
      (f) =>
        f.series.toLowerCase().includes(q) ||
        f.homeTeam.name.toLowerCase().includes(q) ||
        f.awayTeam.name.toLowerCase().includes(q) ||
        f.venue.toLowerCase().includes(q)
    );
  }, [matches, searchQuery]);

  return (
    <section aria-labelledby="upcoming-matches-heading" className="space-y-4">
      <div className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
          <Calendar className="h-4 w-4" aria-hidden="true" />
        </div>
        <div>
          <h2
            id="upcoming-matches-heading"
            className="font-display text-xl font-bold text-[#0F172A]"
          >
            Upcoming{' '}
            <span className="editorial-italic text-2xl text-[#16A34A]">
              Fixtures
            </span>
          </h2>
          <p className="text-xs text-[#475569]">
            Next international and franchise clashes on deck
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((item) => (
            <MatchCardSkeleton key={item} />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          title="Could not load upcoming fixtures"
          message={error.message}
          onRetry={onRetry}
        />
      ) : filteredMatches.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title="No upcoming fixtures match"
          description="Upcoming international and league schedules matching your filter will appear here."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {filteredMatches.map((fixture, index) => (
            <motion.div
              key={fixture.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.35,
                delay: index * 0.05,
                ease: DESIGN_TOKENS.motion.easeOut,
              }}
            >
              <Card
                hoverable
                as="article"
                className="flex h-full flex-col justify-between p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="ocean">{fixture.format}</Badge>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#16A34A]">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {fixture.countdown}
                    </span>
                  </div>

                  <p className="mt-2.5 line-clamp-1 text-xs font-semibold text-[#475569]">
                    {fixture.series}
                  </p>

                  <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-3 py-3">
                    <div className="flex items-center gap-2">
                      <TeamFlag
                        flagCode={fixture.homeTeam.flagCode}
                        code={fixture.homeTeam.code}
                        size="sm"
                      />
                      <span className="font-display text-sm font-bold text-[#0F172A]">
                        {fixture.homeTeam.code}
                      </span>
                    </div>
                    <span className="editorial-italic text-sm text-[#64748B]">
                      vs
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-bold text-[#0F172A]">
                        {fixture.awayTeam.code}
                      </span>
                      <TeamFlag
                        flagCode={fixture.awayTeam.flagCode}
                        code={fixture.awayTeam.code}
                        size="sm"
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-4 space-y-1.5 border-t border-slate-200/80 pt-3 text-xs text-[#475569]">
                  <p className="font-semibold text-[#0F172A]">
                    {fixture.startTimeLabel}
                  </p>
                  <p className="flex items-center gap-1.5 truncate">
                    <MapPin
                      className="h-3.5 w-3.5 shrink-0 text-[#0284C7]"
                      aria-hidden="true"
                    />
                    <span className="truncate">{fixture.venue}</span>
                  </p>
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      )}
    </section>
  );
}
