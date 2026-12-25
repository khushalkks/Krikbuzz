import { motion } from 'framer-motion';
import { Bell, BellRing, MapPin, Target, Trophy } from 'lucide-react';
import { useState } from 'react';
import { ROUTES } from '../../constants/routes';
import { DESIGN_TOKENS } from '../../styles/designTokens';
import {
  isNotificationSupported,
  requestWicketNotificationPermission,
} from '../../utils/notifications';
import { Badge } from '../common/Badge';
import { BallChip } from '../common/BallChip';
import { Button } from '../common/Button';
import { Card } from '../common/Card';
import { LiveStatusBadge } from '../common/LiveStatusBadge';
import { TeamFlag } from '../common/TeamFlag';

export function ScoreboardHeader({ match, socketStatus = 'standby' }) {
  const { homeTeam, awayTeam } = match;
  const hasCreaseTelemetry = Boolean(match.striker && match.bowler);
  const [notifPermission, setNotifPermission] = useState(() =>
    isNotificationSupported() ? window.Notification.permission : 'unsupported'
  );

  const handleToggleAlerts = async () => {
    const nextPerm = await requestWicketNotificationPermission();
    setNotifPermission(nextPerm);
  };

  return (
    <motion.section
      aria-label="Live Match Scoreboard"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: DESIGN_TOKENS.motion.easeOut }}
      className="rounded-3xl border border-slate-200 bg-gradient-to-br from-sky-50/75 via-white to-emerald-50/75 p-5 shadow-elevated sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={match.status === 'LIVE' ? 'live' : 'ocean'} pulse={match.status === 'LIVE'}>
            {match.status === 'LIVE' ? 'Match Centre Live' : match.status}
          </Badge>
          <Badge variant="ocean">{match.format}</Badge>
          {match.isDemo && <Badge variant="warning">Demo Fixture</Badge>}
          <LiveStatusBadge status={socketStatus} />
          <span className="text-xs font-semibold text-[#475569] sm:text-sm">
            {match.series}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {notifPermission !== 'unsupported' && (
            <button
              type="button"
              onClick={handleToggleAlerts}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                notifPermission === 'granted'
                  ? 'border-emerald-200 bg-emerald-50 text-[#15803D]'
                  : 'border-slate-200 bg-white text-[#475569] hover:border-slate-300 hover:text-[#0F172A]'
              }`}
              aria-label="Enable wicket push notifications"
            >
              {notifPermission === 'granted' ? (
                <BellRing className="h-3.5 w-3.5 text-[#16A34A]" aria-hidden="true" />
              ) : (
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {notifPermission === 'granted' ? 'Wicket Alerts On' : 'Wicket Alerts'}
              </span>
            </button>
          )}
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569]">
            <MapPin className="h-3.5 w-3.5 text-[#0284C7]" aria-hidden="true" />
            {match.venue}
          </span>
        </div>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {[homeTeam, awayTeam].map((team) => (
          <div
            key={team.code}
            className={`flex items-center justify-between rounded-2xl border p-4 shadow-sm ${
              team.isBatting
                ? 'border-emerald-300 bg-white'
                : 'border-slate-200 bg-white/80'
            }`}
          >
            <div className="flex items-center gap-3">
              <TeamFlag
                flagCode={team.flagCode}
                code={team.code}
                size="lg"
              />
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="font-display text-xl font-extrabold text-[#0F172A]">
                    {team.name}
                  </h1>
                  {team.isBatting && (
                    <Badge variant="primary" className="text-[10px]">
                      Batting
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-[#64748B]">
                  {team.isBatting
                    ? `CRR ${match.runRate}${match.requiredRunRate ? ` • RRR ${match.requiredRunRate}` : ''}`
                    : match.target
                      ? `Target ${match.target}`
                      : 'Match Innings'}
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="font-display text-3xl font-extrabold tabular-nums text-[#0F172A]">
                {team.score}
              </p>
              <p className="font-mono text-xs font-semibold tabular-nums text-[#0284C7]">
                ({team.overs} ov)
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-12">
        {hasCreaseTelemetry ? (
          <>
            <Card className="p-4 lg:col-span-5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                Current Batters
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/70 p-2.5">
                  <p className="font-bold text-[#0F172A]">
                    {match.striker?.name || 'Next batter'}*
                  </p>
                  <p className="font-mono font-bold tabular-nums text-[#16A34A]">
                    {match.striker?.runs ?? 0} ({match.striker?.balls ?? 0})
                  </p>
                  <p className="text-[11px] text-[#475569]">
                    4s: {match.striker?.fours ?? 0} • 6s: {match.striker?.sixes ?? 0}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                  <p className="font-bold text-[#0F172A]">
                    {match.nonStriker?.name || 'Next batter'}
                  </p>
                  <p className="font-mono font-bold tabular-nums text-[#0F172A]">
                    {match.nonStriker?.runs ?? 0} ({match.nonStriker?.balls ?? 0})
                  </p>
                  <p className="text-[11px] text-[#475569]">
                    4s: {match.nonStriker?.fours ?? 0} • 6s: {match.nonStriker?.sixes ?? 0}
                  </p>
                </div>
              </div>
            </Card>

            <Card className="p-4 lg:col-span-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                Current Bowler
              </p>
              <div className="mt-2.5 rounded-xl bg-sky-50/70 border border-sky-200/70 p-2.5 text-xs">
                <p className="font-bold text-[#0F172A]">{match.bowler.name}</p>
                <p className="mt-0.5 font-mono font-bold tabular-nums text-[#0284C7]">
                  {match.bowler.overs}-{match.bowler.maidens}-
                  {match.bowler.runs}-{match.bowler.wickets}
                </p>
                <p className="mt-0.5 text-[11px] text-[#475569]">
                  Economy: {match.bowler.economy}
                </p>
              </div>
            </Card>
          </>
        ) : (
          <Card className="p-4 lg:col-span-8 flex flex-col justify-center">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              Match Status & Toss
            </p>
            <p className="mt-1 text-sm font-bold text-[#0F172A]">
              {match.equation || match.statusNote}
            </p>
            <p className="mt-1 text-xs text-[#475569]">{match.toss}</p>
          </Card>
        )}

        <Card className="flex flex-col justify-between p-4 lg:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              {Array.isArray(match.recentBalls) && match.recentBalls.length > 0
                ? 'Last 6 Balls'
                : 'Match Actions'}
            </p>
            <span className="truncate font-mono text-xs font-semibold text-[#16A34A]">
              {match.equation || match.statusNote}
            </span>
          </div>
          {Array.isArray(match.recentBalls) && match.recentBalls.length > 0 ? (
            <div className="my-2 flex items-center gap-2">
              {match.recentBalls.map((b, idx) => (
                <BallChip key={`${b}-${idx}`} value={b} />
              ))}
            </div>
          ) : (
            <p className="my-2 text-xs text-[#475569]">
              Ball-by-ball timeline will populate once deliveries are scored.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              to={
                match?.id && /^[a-fA-F0-9]{24}$/.test(String(match.id))
                  ? `${ROUTES.PREDICTIONS}?matchId=${encodeURIComponent(match.id)}`
                  : ROUTES.PREDICTIONS
              }
              variant="secondary"
              size="sm"
            >
              <Target className="h-3.5 w-3.5" aria-hidden="true" />
              Predict Next Over
            </Button>
            <Button
              to={
                match?.id && /^[a-fA-F0-9]{24}$/.test(String(match.id))
                  ? `${ROUTES.LEADERBOARD}?matchId=${encodeURIComponent(match.id)}`
                  : ROUTES.LEADERBOARD
              }
              variant="outline"
              size="sm"
            >
              <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
              Match Standings
            </Button>
          </div>
        </Card>
      </div>
    </motion.section>
  );
}
