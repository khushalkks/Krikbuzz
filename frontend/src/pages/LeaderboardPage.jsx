import { motion } from 'framer-motion';
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crown,
  Flame,
  Lock,
  Medal,
  Sparkles,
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
import { useAsyncData } from '../hooks/useAsyncData';
import { useAuth } from '../hooks/useAuth';
import { useLiveSocket } from '../hooks/useLiveSocket';
import { isBackendConfigured } from '../services/apiClient';
import { fetchLeaderboard } from '../services/communityService';
import { DESIGN_TOKENS } from '../styles/designTokens';

const LEADERBOARD_TABS = [
  { id: 'GLOBAL', label: 'Global' },
  { id: 'WEEKLY', label: 'Weekly' },
  { id: 'MONTHLY', label: 'Monthly' },
  { id: 'TOURNAMENT', label: 'Tournament' },
  { id: 'MATCH', label: 'Match' },
];

const PODIUM_STYLES = {
  1: {
    tint: 'amber',
    ring: 'border-amber-300',
    badge: 'bg-amber-100 text-amber-800',
    order: 'md:order-2 md:-translate-y-2',
    label: 'Gold',
  },
  2: {
    tint: 'sky',
    ring: 'border-slate-300',
    badge: 'bg-slate-200 text-slate-800',
    order: 'md:order-1',
    label: 'Silver',
  },
  3: {
    tint: 'emerald',
    ring: 'border-orange-300',
    badge: 'bg-orange-100 text-orange-800',
    order: 'md:order-3',
    label: 'Bronze',
  },
};

const RARITY_VARIANT = {
  COMMON: 'neutral',
  RARE: 'ocean',
  EPIC: 'secondary',
  LEGENDARY: 'warning',
};

function formatUnlockRequirement(cfg = {}) {
  switch (cfg.metric) {
    case 'settledPredictions':
      return `Requires ${cfg.threshold} settled prediction${cfg.threshold > 1 ? 's' : ''}`;
    case 'correctPredictions':
      return `Requires ${cfg.threshold} correct prediction${cfg.threshold > 1 ? 's' : ''}`;
    case 'accuracyPercentage':
      return `Requires ${cfg.threshold}%+ accuracy (${cfg.minSettled || 20}+ settled)`;
    case 'longestPredictionStreak':
      return `Requires a ${cfg.threshold}-prediction win streak`;
    case 'globalRank':
      return `Reach Global Top ${cfg.threshold}`;
    case 'tournamentRank':
      return 'Finish #1 in a completed tournament';
    default:
      return 'Complete challenge requirement';
  }
}

function getInitials(name = '') {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('') || 'KB'
  );
}

const LEADERBOARD_WS_EVENTS = new Set([
  'LEADERBOARD_UPDATED',
  'USER_RANK_CHANGED',
  'ACHIEVEMENT_UNLOCKED',
  'TOURNAMENT_LEADERBOARD_UPDATED',
  'MATCH_SNAPSHOT',
]);

export function LeaderboardPage() {
  const [searchParams] = useSearchParams();
  const initialMatchParam = searchParams.get('matchId') || null;
  const backendEnabled = isBackendConfigured();
  const { user: authUser, isAuthenticated } = useAuth();

  const [category, setCategory] = useState(
    initialMatchParam ? 'MATCH' : 'GLOBAL'
  );
  const [page, setPage] = useState(1);
  const [weekOffset, setWeekOffset] = useState(0);
  const [monthOffset, setMonthOffset] = useState(0);
  const [selectedTournamentId, setSelectedTournamentId] = useState(null);
  const [selectedMatchId, setSelectedMatchId] = useState(initialMatchParam);
  const [unlockedToast, setUnlockedToast] = useState(null);

  const { data, isLoading, error, refetch } = useAsyncData(
    ({ signal }) =>
      fetchLeaderboard(
        {
          category,
          page,
          limit: 20,
          weekOffset,
          monthOffset,
          tournamentId: selectedTournamentId,
          matchId: selectedMatchId,
        },
        { signal }
      ),
    [
      category,
      page,
      weekOffset,
      monthOffset,
      selectedTournamentId,
      selectedMatchId,
      isAuthenticated,
    ]
  );

  const refetchRef = useRef(refetch);
  useEffect(() => {
    refetchRef.current = refetch;
  }, [refetch]);

  const wsMatchId =
    selectedMatchId ||
    data?.selectedMatchId ||
    data?.matches?.[0]?._id ||
    null;

  const authUserId = authUser?.id ? String(authUser.id) : null;

  const handleWsEvent = useCallback(
    (event) => {
      if (!backendEnabled || !event) return;
      if (
        event.type === 'ACHIEVEMENT_UNLOCKED' &&
        event.payload?.title &&
        (!authUserId || String(event.payload.userId) === authUserId)
      ) {
        setUnlockedToast(event.payload);
      }
      if (LEADERBOARD_WS_EVENTS.has(event.type)) {
        refetchRef.current?.();
      }
    },
    [authUserId, backendEnabled]
  );

  const { status: socketStatus } = useLiveSocket({
    matchId: wsMatchId,
    autoConnect: Boolean(backendEnabled && wsMatchId),
    onEvent: handleWsEvent,
  });

  if (isLoading) return <HeroSkeleton />;

  if (error || !data) {
    return (
      <ErrorState
        title="Could not load leaderboard"
        message={error?.message}
        onRetry={refetch}
      />
    );
  }

  const {
    entries = [],
    podium = [],
    myEntry = null,
    pagination = { page: 1, totalPages: 1, total: 0 },
    tournaments = [],
    matches = [],
    myProfile = null,
    achievements = [],
    recentPerformance = [],
  } = data;

  const currentUserId = authUser?.id ? String(authUser.id) : null;
  const activeTournamentId =
    selectedTournamentId || data.selectedTournamentId || '';
  const activeMatchId = selectedMatchId || data.selectedMatchId || '';

  const handleTabChange = (nextCategory) => {
    setCategory(nextCategory);
    setPage(1);
  };

  return (
    <div className="space-y-8">
      {/* A. Page Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-amber-200 bg-gradient-to-r from-amber-50/80 via-white to-sky-50/70 p-6 shadow-soft">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="warning">Competitive Standings</Badge>
            <LiveStatusBadge status={socketStatus} />
          </div>
          <h1 className="font-display text-2xl font-extrabold text-[#0F172A] sm:text-3xl">
            Cricket{' '}
            <span className="editorial-italic text-3xl text-[#D97706] sm:text-4xl">
              Leaderboard
            </span>
          </h1>
          <p className="text-sm text-[#475569]">
            Compete, predict and climb the rankings.
          </p>
        </div>

        {(isAuthenticated || myProfile || myEntry) && (
          <div className="flex flex-wrap items-center gap-3">
            <Card className="px-4 py-2.5 text-center">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Active Rank
              </p>
              <p className="font-mono text-lg font-extrabold text-[#0284C7]">
                {myEntry?.rank
                  ? `#${myEntry.rank}`
                  : myProfile?.globalRank
                    ? `#${myProfile.globalRank}`
                    : 'Unranked'}
              </p>
            </Card>
            <Card className="px-4 py-2.5 text-center">
              <p className="text-[11px] font-bold uppercase text-[#64748B]">
                Points
              </p>
              <p className="font-mono text-lg font-extrabold text-[#16A34A]">
                {(myEntry?.points ?? myProfile?.points ?? authUser?.points ?? 0).toLocaleString()}
              </p>
            </Card>
          </div>
        )}
      </header>

      {/* Achievement Unlock Toast Banner */}
      {unlockedToast && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-sm"
        >
          <div className="flex items-center gap-3">
            <Sparkles className="h-5 w-5 text-[#D97706]" aria-hidden="true" />
            <div>
              <p className="text-sm font-bold text-[#0F172A]">
                Achievement Unlocked: {unlockedToast.title}
              </p>
              <p className="text-xs text-[#475569]">
                {unlockedToast.description}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setUnlockedToast(null)}
          >
            Dismiss
          </Button>
        </motion.div>
      )}

      {/* B. Leaderboard Filter Tabs & Period / Entity Selectors */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
        <div
          role="tablist"
          aria-label="Leaderboard Categories"
          className="flex flex-wrap gap-1.5"
        >
          {LEADERBOARD_TABS.map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleTabChange(tab.id)}
                className={`rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
                  active
                    ? 'bg-[#0284C7] text-white shadow-sm'
                    : 'text-[#475569] hover:bg-slate-100 hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 px-2">
          {category === 'WEEKLY' && (
            <select
              aria-label="Select UTC week"
              value={weekOffset}
              onChange={(e) => {
                setWeekOffset(Number(e.target.value));
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#0F172A]"
            >
              <option value={0}>Current UTC Week</option>
              <option value={1}>Last UTC Week</option>
              <option value={2}>2 Weeks Ago</option>
            </select>
          )}

          {category === 'MONTHLY' && (
            <select
              aria-label="Select UTC month"
              value={monthOffset}
              onChange={(e) => {
                setMonthOffset(Number(e.target.value));
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#0F172A]"
            >
              <option value={0}>Current UTC Month</option>
              <option value={1}>Previous UTC Month</option>
              <option value={2}>2 Months Ago</option>
            </select>
          )}

          {category === 'TOURNAMENT' && tournaments.length > 0 && (
            <div className="flex items-center gap-2">
              <select
                aria-label="Select tournament"
                value={activeTournamentId}
                onChange={(e) => {
                  setSelectedTournamentId(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#0F172A]"
              >
                {tournaments.map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.name} ({t.status})
                  </option>
                ))}
              </select>
              {data.tournament?.status && (
                <Badge
                  variant={
                    data.tournament.status === 'LIVE' ? 'live' : 'neutral'
                  }
                >
                  {data.tournament.status}
                </Badge>
              )}
            </div>
          )}

          {category === 'MATCH' && matches.length > 0 && (
            <select
              aria-label="Select match"
              value={activeMatchId}
              onChange={(e) => {
                setSelectedMatchId(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#0F172A]"
            >
              {matches.map((m) => (
                <option key={m._id} value={m._id}>
                  {m.shortTitle || m.title}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* C. Top Three Podium */}
      {podium.length > 0 && (
        <section aria-label="Top 3 Podium" className="grid gap-4 md:grid-cols-3">
          {podium.map((player, index) => {
            const podiumPos = index + 1;
            const style = PODIUM_STYLES[podiumPos] || PODIUM_STYLES[3];
            return (
              <motion.div
                key={`${player.userId}-${podiumPos}`}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.35,
                  ease: DESIGN_TOKENS.motion.easeOut,
                }}
                className={style.order}
              >
                <Card
                  tint={style.tint}
                  className={`border-2 p-6 text-center ${style.ring}`}
                >
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white shadow-sm font-display font-bold text-[#0F172A]">
                    {player.avatar ? (
                      <img
                        src={player.avatar}
                        alt={player.displayName}
                        className="h-12 w-12 rounded-2xl object-cover"
                      />
                    ) : podiumPos === 1 ? (
                      <Crown
                        className="h-6 w-6 text-[#D97706]"
                        aria-hidden="true"
                      />
                    ) : (
                      <span>{getInitials(player.displayName)}</span>
                    )}
                  </div>
                  <span
                    className={`mt-3 inline-block rounded-full px-3 py-0.5 font-mono text-xs font-bold ${style.badge}`}
                  >
                    Rank #{player.rank} • {style.label}
                  </span>
                  <h2 className="mt-2 font-display text-lg font-extrabold text-[#0F172A]">
                    {player.displayName}
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    {player.username ? `@${player.username}` : 'Predictor'}
                  </p>

                  <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-slate-200/80 bg-white/90 p-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase text-[#64748B]">
                        Points
                      </p>
                      <p className="font-mono text-base font-extrabold tabular-nums text-[#0F172A]">
                        {player.points.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-[#64748B]">
                        Accuracy
                      </p>
                      <p className="font-mono text-base font-extrabold tabular-nums text-[#16A34A]">
                        {player.accuracyPercentage}%
                      </p>
                    </div>
                  </div>
                </Card>
              </motion.div>
            );
          })}
        </section>
      )}

      {/* E. My Rank Card (shown when authenticated and profile/ranks available) */}
      {myProfile && (
        <Card tint="sky" className="p-5">
          <h2 className="font-display text-base font-bold text-[#0F172A]">
            My Performance & Ranks
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[10px] font-bold uppercase text-[#64748B]">
                Global Rank
              </p>
              <p className="font-mono text-lg font-extrabold text-[#0F172A]">
                {myProfile.globalRank ? `#${myProfile.globalRank}` : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[10px] font-bold uppercase text-[#64748B]">
                Weekly Rank
              </p>
              <p className="font-mono text-lg font-extrabold text-[#0284C7]">
                {myProfile.weeklyRank ? `#${myProfile.weeklyRank}` : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[10px] font-bold uppercase text-[#64748B]">
                Monthly Rank
              </p>
              <p className="font-mono text-lg font-extrabold text-[#7C3AED]">
                {myProfile.monthlyRank ? `#${myProfile.monthlyRank}` : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[10px] font-bold uppercase text-[#64748B]">
                Total Points
              </p>
              <p className="font-mono text-lg font-extrabold text-[#16A34A]">
                {(myProfile.points ?? 0).toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[10px] font-bold uppercase text-[#64748B]">
                Accuracy
              </p>
              <p className="font-mono text-lg font-extrabold text-[#0F172A]">
                {myProfile.accuracyPercentage ?? 0}%
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[10px] font-bold uppercase text-[#64748B]">
                Current Streak
              </p>
              <p className="inline-flex items-center gap-1 font-mono text-lg font-extrabold text-[#D97706]">
                <Flame className="h-4 w-4" aria-hidden="true" />
                {myProfile.currentStreak ?? 0}
              </p>
            </div>
          </div>
        </Card>
      )}

      {/* D. Ranking Table */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <h2 className="font-display text-base font-bold text-[#0F172A]">
            {category} Rankings ({pagination.total ?? entries.length})
          </h2>
          {myEntry && !entries.some((e) => e.userId === myEntry.userId) && (
            <Badge variant="ocean">
              Your Position: #{myEntry.rank} ({myEntry.points} pts)
            </Badge>
          )}
        </div>

        {entries.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Trophy}
              title="No settled rankings yet"
              description="Rankings populate as soon as over predictions settle for this view."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-white text-xs uppercase text-[#64748B]">
                <tr>
                  <th className="px-5 py-3">Rank</th>
                  <th className="px-4 py-3">Player</th>
                  <th className="px-4 py-3 text-right">Points</th>
                  <th className="px-4 py-3 text-right">Accuracy</th>
                  <th className="px-4 py-3 text-right">Correct Predictions</th>
                  <th className="px-4 py-3 text-right">Current Streak</th>
                  <th className="px-5 py-3 text-right">Achievements</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.map((row) => {
                  const isCurrentUser =
                    currentUserId && row.userId === currentUserId;
                  return (
                    <tr
                      key={`${row.userId}-${row.rank}`}
                      className={
                        isCurrentUser
                          ? 'bg-sky-50/70 font-semibold'
                          : 'hover:bg-slate-50/70'
                      }
                    >
                      <td className="px-5 py-3 font-mono font-bold text-[#0F172A]">
                        #{row.rank}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-xs font-bold text-[#0F172A]">
                            {row.avatar ? (
                              <img
                                src={row.avatar}
                                alt={row.displayName}
                                className="h-8 w-8 rounded-xl object-cover"
                              />
                            ) : (
                              getInitials(row.displayName)
                            )}
                          </div>
                          <div>
                            <p className="font-semibold text-[#0F172A]">
                              {row.displayName}
                              {isCurrentUser && (
                                <span className="ml-2 text-xs font-bold text-[#0284C7]">
                                  (You)
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-[#64748B]">
                              {row.username ? `@${row.username}` : 'Predictor'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[#0F172A]">
                        {row.points.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#16A34A]">
                        {row.accuracyPercentage}%
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#475569]">
                        {row.correctPredictions}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#D97706]">
                        {row.currentStreak}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-[#7C3AED]">
                        {row.achievementsCount}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {(pagination.totalPages || 1) > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3">
            <span className="text-xs text-[#64748B]">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Prev
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* F. Achievements Section */}
      {achievements.length > 0 && (
        <section aria-labelledby="leaderboard-achievements" className="space-y-4">
          <div className="flex items-center gap-2">
            <Medal className="h-5 w-5 text-[#7C3AED]" aria-hidden="true" />
            <h2
              id="leaderboard-achievements"
              className="font-display text-xl font-bold text-[#0F172A]"
            >
              Achievements &{' '}
              <span className="editorial-italic text-2xl text-[#7C3AED]">
                Milestones
              </span>
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {achievements.map((ach) => (
              <Card
                key={ach.code || ach.id}
                tint={ach.unlocked ? 'emerald' : 'sky'}
                className="p-5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Award
                      className={`h-5 w-5 ${
                        ach.unlocked ? 'text-[#16A34A]' : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <Badge variant={RARITY_VARIANT[ach.rarity] || 'neutral'}>
                      {ach.rarity}
                    </Badge>
                  </div>
                  {ach.unlocked ? (
                    <Badge variant="primary">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      Unlocked
                    </Badge>
                  ) : (
                    <Badge variant="neutral">
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      Locked
                    </Badge>
                  )}
                </div>

                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  {ach.title}
                </h3>
                <p className="text-xs text-[#475569]">{ach.description}</p>
                <p className="text-[11px] font-semibold text-[#64748B]">
                  {ach.unlocked && ach.unlockedAt
                    ? `Unlocked on ${new Date(ach.unlockedAt).toLocaleDateString()}`
                    : formatUnlockRequirement(ach.conditionConfig)}
                </p>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* G. Recent Performance */}
      {recentPerformance.length > 0 && (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              Recent Prediction Performance
            </h2>
            <Trophy className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
          </div>
          <div className="divide-y divide-slate-100">
            {recentPerformance.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm"
              >
                <div>
                  <p className="font-bold text-[#0F172A]">
                    {item.match} • {item.over}
                  </p>
                  <p className="text-xs text-[#475569]">
                    Prediction: <strong>{item.pick}</strong> • Actual:{' '}
                    {item.actual}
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
        </Card>
      )}
    </div>
  );
}
