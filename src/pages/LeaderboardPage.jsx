import { motion } from 'framer-motion';
import { Award, Crown, Flame, Trophy } from 'lucide-react';
import { Badge } from '../components/common/Badge';
import { Card } from '../components/common/Card';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorState } from '../components/common/ErrorState';
import { HeroSkeleton } from '../components/common/LoadingState';
import { useAsyncData } from '../hooks/useAsyncData';
import { fetchLeaderboard } from '../services/communityService';
import { DESIGN_TOKENS } from '../styles/designTokens';

const PODIUM_STYLES = {
  1: {
    tint: 'amber',
    ring: 'border-amber-300',
    badge: 'bg-amber-100 text-amber-800',
    order: 'md:order-2 md:-translate-y-2',
  },
  2: {
    tint: 'sky',
    ring: 'border-sky-300',
    badge: 'bg-sky-100 text-sky-800',
    order: 'md:order-1',
  },
  3: {
    tint: 'emerald',
    ring: 'border-emerald-300',
    badge: 'bg-emerald-100 text-emerald-800',
    order: 'md:order-3',
  },
};

export function LeaderboardPage() {
  const { data: leaders, isLoading, error, refetch } = useAsyncData(
    fetchLeaderboard,
    []
  );

  if (isLoading) return <HeroSkeleton />;
  if (error) {
    return (
      <ErrorState
        title="Could not load leaderboard"
        message={error.message}
        onRetry={refetch}
      />
    );
  }
  if (!leaders || leaders.length === 0) {
    return (
      <EmptyState
        icon={Trophy}
        title="Leaderboard is empty"
        description="Rankings will populate once the first over settles."
      />
    );
  }

  const topThree = leaders.slice(0, 3);

  return (
    <div className="space-y-8">
      <header className="rounded-3xl border border-amber-200 bg-gradient-to-r from-amber-50/80 via-white to-emerald-50/70 p-6 shadow-soft">
        <Badge variant="warning">Global Standings</Badge>
        <h1 className="mt-2 font-display text-2xl font-extrabold text-[#0F172A] sm:text-3xl">
          Season Forecast{' '}
          <span className="editorial-italic text-3xl text-[#D97706] sm:text-4xl">
            Champions Podium
          </span>
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Top cricket minds ranked by lifetime prediction points and strike accuracy.
        </p>
      </header>

      {/* Top 3 Podium */}
      <section aria-label="Top 3 Podium" className="grid gap-4 md:grid-cols-3">
        {topThree.map((user) => {
          const style = PODIUM_STYLES[user.rank];
          return (
            <motion.div
              key={user.handle}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: DESIGN_TOKENS.motion.easeOut }}
              className={style.order}
            >
              <Card
                tint={style.tint}
                className={`p-6 text-center border-2 ${style.ring}`}
              >
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white shadow-sm">
                  {user.rank === 1 ? (
                    <Crown className="h-6 w-6 text-[#D97706]" aria-hidden="true" />
                  ) : (
                    <Award className="h-6 w-6 text-[#0284C7]" aria-hidden="true" />
                  )}
                </div>
                <span
                  className={`mt-3 inline-block rounded-full px-3 py-0.5 font-mono text-xs font-bold ${style.badge}`}
                >
                  Rank #{user.rank}
                </span>
                <h2 className="mt-2 font-display text-lg font-extrabold text-[#0F172A]">
                  {user.name}
                </h2>
                <p className="text-xs text-[#64748B]">
                  {user.handle} • {user.badge}
                </p>

                <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-white/90 p-3 border border-slate-200/80">
                  <div>
                    <p className="text-[10px] font-bold uppercase text-[#64748B]">
                      Points
                    </p>
                    <p className="font-mono text-base font-extrabold tabular-nums text-[#0F172A]">
                      {user.points.toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-[#64748B]">
                      Accuracy
                    </p>
                    <p className="font-mono text-base font-extrabold tabular-nums text-[#16A34A]">
                      {user.accuracy}%
                    </p>
                  </div>
                </div>
              </Card>
            </motion.div>
          );
        })}
      </section>

      {/* Ranked User List */}
      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <h2 className="font-display text-base font-bold text-[#0F172A]">
            Ranked Predictors
          </h2>
        </div>
        <div className="divide-y divide-slate-100">
          {leaders.map((user) => (
            <div
              key={user.handle}
              className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5"
            >
              <div className="flex items-center gap-3.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 font-mono text-xs font-bold text-[#0F172A]">
                  #{user.rank}
                </span>
                <div>
                  <p className="font-display text-sm font-bold text-[#0F172A]">
                    {user.name}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {user.handle} • {user.team}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-5 text-sm">
                <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#D97706]">
                  <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                  {user.streak}
                </span>
                <span className="font-mono text-xs font-bold tabular-nums text-[#16A34A]">
                  {user.accuracy}% acc
                </span>
                <span className="font-mono font-extrabold tabular-nums text-[#0F172A]">
                  {user.points.toLocaleString()} pts
                </span>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
