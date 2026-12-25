import {
  Award,
  CheckCircle2,
  Flame,
  LogOut,
  Shield,
  Target,
  Trophy,
  User,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorState } from '../components/common/ErrorState';
import { HeroSkeleton } from '../components/common/LoadingState';
import { ROUTES } from '../constants/routes';
import { useAsyncData } from '../hooks/useAsyncData';
import { useAuth } from '../hooks/useAuth';
import {
  fetchUserProfile,
  updateUserProfile,
} from '../services/communityService';

const TEAM_OPTIONS = [
  'India (IND)',
  'Australia (AUS)',
  'England (ENG)',
  'South Africa (SA)',
  'Pakistan (PAK)',
  'New Zealand (NZ)',
];

export function ProfilePage() {
  const { user: authUser, logout, updateUserState } = useAuth();
  const navigate = useNavigate();
  const { data, isLoading, error, refetch } = useAsyncData(
    fetchUserProfile,
    []
  );
  const [favoriteTeamOverride, setFavoriteTeamOverride] = useState(null);
  const [isSavingTeam, setIsSavingTeam] = useState(false);
  const [teamSaveError, setTeamSaveError] = useState('');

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

  const baseProfile = data.profile;
  const profile = {
    ...baseProfile,
    ...(authUser || {}),
    handle:
      authUser?.handle ||
      (authUser?.username ? `@${authUser.username}` : baseProfile.handle),
    points: authUser?.points ?? baseProfile.points,
    currentStreak: authUser?.predictionStreak ?? baseProfile.currentStreak,
  };

  const predictionHistory = data.predictionHistory || [];
  const achievements = profile.achievements || baseProfile.achievements || [];
  const activeFavoriteTeam = favoriteTeamOverride ?? profile.favoriteTeam;

  const handleTeamChange = async (e) => {
    const nextTeam = e.target.value;
    setIsSavingTeam(true);
    setTeamSaveError('');
    try {
      await updateUserProfile({ favoriteTeam: nextTeam });
      setFavoriteTeamOverride(nextTeam);
      updateUserState({ favoriteTeam: nextTeam });
    } catch (err) {
      setTeamSaveError(err?.message || 'Unable to save favorite team right now.');
    } finally {
      setIsSavingTeam(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate(ROUTES.LOGIN, { replace: true });
  };

  return (
    <div className="space-y-8">
      <Card
        tint="sky"
        className="flex flex-wrap items-center justify-between gap-6 p-6 sm:p-8"
      >
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#16A34A] to-[#0284C7] text-white shadow-sm">
            <User className="h-8 w-8" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-extrabold text-[#0F172A]">
                {profile.name}
              </h1>
              <Badge variant="primary">Rank #{profile.globalRank}</Badge>
              {profile.role && (
                <Badge variant="secondary">{profile.role}</Badge>
              )}
            </div>
            <p className="text-sm text-[#475569]">
              {profile.handle} • {activeFavoriteTeam} • {profile.email}
            </p>
            {teamSaveError && (
              <p role="alert" className="text-xs font-medium text-rose-600">
                {teamSaveError}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="favorite-team-select"
                  className="text-xs font-semibold text-[#475569]"
                >
                  Favorite Team:
                </label>
                <select
                  id="favorite-team-select"
                  value={activeFavoriteTeam}
                  onChange={handleTeamChange}
                  disabled={isSavingTeam}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#0F172A] focus:border-[#0284C7] focus:outline-none"
                >
                  {TEAM_OPTIONS.map((team) => (
                    <option key={team} value={team}>
                      {team}
                    </option>
                  ))}
                </select>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={handleLogout}
                className="text-rose-600 border-rose-200 hover:bg-rose-50"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign Out
              </Button>
            </div>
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

        {achievements.length === 0 ? (
          <EmptyState
            icon={Award}
            title="No achievements earned yet"
            description="Play Next-Over Predictions and join Fan Zone rooms to unlock badges."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {achievements.map((ach) => (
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
        )}
      </section>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <h2 className="font-display text-base font-bold text-[#0F172A]">
            Prediction History
          </h2>
          <Trophy className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
        </div>
        {predictionHistory.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Target}
              title="No prediction history yet"
              description="Your locked over predictions and settled rewards will appear here."
            />
          </div>
        ) : (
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
                  <Badge
                    variant={item.status === 'WON' ? 'primary' : 'neutral'}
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
        )}
      </Card>
    </div>
  );
}
