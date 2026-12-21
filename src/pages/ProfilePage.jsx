import { Award, CheckCircle2, Flame, Shield, Trophy, User } from 'lucide-react';
import { Badge } from '../components/common/Badge';
import { Card } from '../components/common/Card';
import { ErrorState } from '../components/common/ErrorState';
import { HeroSkeleton } from '../components/common/LoadingState';
import { useAsyncData } from '../hooks/useAsyncData';
import { fetchUserProfile } from '../services/communityService';

export function ProfilePage() {
  const { data, isLoading, error, refetch } = useAsyncData(
    fetchUserProfile,
    []
  );

  if (isLoading) return <HeroSkeleton />;
  if (error || !data) {
    return (
      <ErrorState
        title="Could not load profile"
        message={error?.message}
        onRetry={refetch}
      />
    );
  }

  const { profile, predictionHistory } = data;

  return (
    <div className="space-y-8">
      {/* User Info Card */}
      <Card
        tint="sky"
        className="flex flex-wrap items-center justify-between gap-6 p-6 sm:p-8"
      >
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#16A34A] to-[#0284C7] text-white shadow-sm">
            <User className="h-8 w-8" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-extrabold text-[#0F172A]">
                {profile.name}
              </h1>
              <Badge variant="primary">Rank #{profile.globalRank}</Badge>
            </div>
            <p className="text-sm text-[#475569]">
              {profile.handle} • {profile.favoriteTeam} • Member since{' '}
              {profile.joinedDate}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5">
            <p className="text-[10px] font-bold uppercase text-[#64748B]">
              Points
            </p>
            <p className="font-mono text-lg font-extrabold tabular-nums text-[#16A34A]">
              {profile.points.toLocaleString()}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5">
            <p className="text-[10px] font-bold uppercase text-[#64748B]">
              Accuracy
            </p>
            <p className="font-mono text-lg font-extrabold tabular-nums text-[#0284C7]">
              {profile.accuracy}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5">
            <p className="text-[10px] font-bold uppercase text-[#64748B]">
              Streak
            </p>
            <p className="inline-flex items-center gap-1 font-mono text-lg font-extrabold tabular-nums text-[#D97706]">
              <Flame className="h-4 w-4" aria-hidden="true" />
              {profile.currentStreak}
            </p>
          </div>
        </div>
      </Card>

      {/* Achievement Cards */}
      <section aria-labelledby="achievements-heading" className="space-y-4">
        <div className="flex items-center gap-2">
          <Award className="h-5 w-5 text-[#7C3AED]" aria-hidden="true" />
          <h2
            id="achievements-heading"
            className="font-display text-xl font-bold text-[#0F172A]"
          >
            Achievement{' '}
            <span className="editorial-italic text-2xl text-[#7C3AED]">
              Badges
            </span>
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {profile.achievements.map((ach) => (
            <Card key={ach.id} tint={ach.tone} className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <Shield
                  className={`h-5 w-5 ${
                    ach.unlocked ? 'text-[#16A34A]' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                {ach.unlocked ? (
                  <Badge variant="primary">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Unlocked
                  </Badge>
                ) : (
                  <Badge variant="neutral">{ach.progress}%</Badge>
                )}
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  {ach.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                  {ach.description}
                </p>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#16A34A] to-[#0284C7]"
                  style={{ width: `${ach.progress}%` }}
                />
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* Prediction History */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <h2 className="font-display text-base font-bold text-[#0F172A]">
            Prediction History
          </h2>
          <Trophy className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
        </div>
        <div className="divide-y divide-slate-100">
          {predictionHistory.map((item) => (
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
                <Badge variant={item.status === 'WON' ? 'primary' : 'neutral'}>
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
