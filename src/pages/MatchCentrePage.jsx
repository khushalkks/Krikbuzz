import { motion } from 'framer-motion';
import { Activity, CloudSun, MapPin, ShieldCheck, Target } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge } from '../components/common/Badge';
import { BallChip } from '../components/common/BallChip';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { ErrorState } from '../components/common/ErrorState';
import { HeroSkeleton } from '../components/common/LoadingState';
import { TeamFlag } from '../components/common/TeamFlag';
import { ROUTES } from '../constants/routes';
import { useAsyncData } from '../hooks/useAsyncData';
import { fetchMatchCentreData } from '../services/matchService';
import { DESIGN_TOKENS } from '../styles/designTokens';

const MATCH_TABS = ['Overview', 'Scorecard', 'Commentary', 'Analytics'];

export function MatchCentrePage() {
  const { matchId = 'ind-aus-t20-live' } = useParams();
  const [activeTab, setActiveTab] = useState('Overview');

  const { data, isLoading, error, refetch } = useAsyncData(
    ({ signal }) => fetchMatchCentreData(matchId, { signal }),
    [matchId]
  );

  if (isLoading) {
    return <HeroSkeleton />;
  }

  if (error || !data) {
    return (
      <ErrorState
        title="Match Centre feed unavailable"
        message={error?.message || 'Unable to locate this fixture.'}
        onRetry={refetch}
      />
    );
  }

  const { match, details } = data;
  const { homeTeam, awayTeam } = match;

  return (
    <div className="space-y-6">
      {/* Large Live Scoreboard */}
      <motion.section
        aria-label="Live Match Scoreboard"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: DESIGN_TOKENS.motion.easeOut }}
        className="rounded-3xl border border-slate-200 bg-gradient-to-br from-sky-50/75 via-white to-emerald-50/75 p-5 shadow-elevated sm:p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="live" pulse>
              Match Centre Live
            </Badge>
            <Badge variant="ocean">{match.format}</Badge>
            <span className="text-xs font-semibold text-[#475569] sm:text-sm">
              {match.series}
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569]">
            <MapPin className="h-3.5 w-3.5 text-[#0284C7]" aria-hidden="true" />
            {match.venue}
          </span>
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
                      ? `CRR ${match.runRate} • RRR ${match.requiredRunRate}`
                      : `Target ${match.target}`}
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

        {/* Batsmen, Bowler & Last 6 Balls */}
        <div className="mt-4 grid gap-3 lg:grid-cols-12">
          <Card className="p-4 lg:col-span-5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              Current Batters
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/70 p-2.5">
                <p className="font-bold text-[#0F172A]">
                  {match.striker.name}*
                </p>
                <p className="font-mono font-bold tabular-nums text-[#16A34A]">
                  {match.striker.runs} ({match.striker.balls})
                </p>
                <p className="text-[11px] text-[#475569]">
                  4s: {match.striker.fours} • 6s: {match.striker.sixes}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                <p className="font-bold text-[#0F172A]">
                  {match.nonStriker.name}
                </p>
                <p className="font-mono font-bold tabular-nums text-[#0F172A]">
                  {match.nonStriker.runs} ({match.nonStriker.balls})
                </p>
                <p className="text-[11px] text-[#475569]">
                  4s: {match.nonStriker.fours} • 6s: {match.nonStriker.sixes}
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
                {match.bowler.overs}-{match.bowler.maidens}-{match.bowler.runs}-
                {match.bowler.wickets}
              </p>
              <p className="mt-0.5 text-[11px] text-[#475569]">
                Economy: {match.bowler.economy}
              </p>
            </div>
          </Card>

          <Card className="flex flex-col justify-between p-4 lg:col-span-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                Last 6 Balls
              </p>
              <span className="font-mono text-xs font-semibold text-[#16A34A]">
                {match.equation}
              </span>
            </div>
            <div className="my-2 flex items-center gap-2">
              {match.recentBalls.map((b, idx) => (
                <BallChip key={`${b}-${idx}`} value={b} />
              ))}
            </div>
            <Button to={ROUTES.PREDICTIONS} variant="secondary" size="sm">
              <Target className="h-3.5 w-3.5" aria-hidden="true" />
              Predict Next Over
            </Button>
          </Card>
        </div>
      </motion.section>

      {/* Match Centre Tabs */}
      <div
        role="tablist"
        aria-label="Match Centre sections"
        className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm"
      >
        {MATCH_TABS.map((tab) => {
          const active = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab)}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
                active
                  ? 'bg-[#0284C7] text-white shadow-sm'
                  : 'text-[#475569] hover:bg-slate-100 hover:text-[#0F172A]'
              }`}
            >
              {tab}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'Overview' && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card tint="emerald" className="p-5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#16A34A]">
              <Activity className="h-4 w-4" aria-hidden="true" />
              Partnership & Momentum
            </div>
            <p className="font-display text-xl font-bold text-[#0F172A]">
              {match.partnership}
            </p>
            <p className="text-sm text-[#475569]">
              Suryakumar & Pandya have accelerated to 12.96 runs per over in the
              last 4 overs.
            </p>
          </Card>

          <Card tint="sky" className="p-5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0284C7]">
              <CloudSun className="h-4 w-4" aria-hidden="true" />
              Pitch & Weather
            </div>
            <p className="text-sm font-semibold text-[#0F172A]">
              {details.weather}
            </p>
            <p className="text-sm text-[#475569]">{details.pitchReport}</p>
          </Card>

          <Card tint="violet" className="p-5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#7C3AED]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Match Officials & Toss
            </div>
            <p className="text-sm font-semibold text-[#0F172A]">{match.toss}</p>
            <p className="text-sm text-[#475569]">Umpires: {details.umpires}</p>
          </Card>
        </div>
      )}

      {activeTab === 'Scorecard' && (
        <div className="space-y-6">
          <Card className="overflow-hidden">
            <div className="border-b border-slate-200 bg-slate-50 px-5 py-3.5">
              <h2 className="font-display text-base font-bold text-[#0F172A]">
                {homeTeam.name} Batting Card
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-white text-xs uppercase text-[#64748B]">
                  <tr>
                    <th className="px-5 py-3">Batter</th>
                    <th className="px-4 py-3">Dismissal</th>
                    <th className="px-4 py-3 text-right">R</th>
                    <th className="px-4 py-3 text-right">B</th>
                    <th className="px-4 py-3 text-right">4s</th>
                    <th className="px-4 py-3 text-right">6s</th>
                    <th className="px-5 py-3 text-right">SR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {details.battingCard.map((row) => (
                    <tr
                      key={row.name}
                      className={
                        row.isStriker ? 'bg-emerald-50/50 font-semibold' : ''
                      }
                    >
                      <td className="px-5 py-3 font-semibold text-[#0F172A]">
                        {row.name}
                        {row.isStriker ? '*' : ''}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#475569]">
                        {row.status}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[#0F172A]">
                        {row.runs}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#475569]">
                        {row.balls}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#475569]">
                        {row.fours}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#475569]">
                        {row.sixes}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-[#0284C7]">
                        {row.sr}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="border-b border-slate-200 bg-slate-50 px-5 py-3.5">
              <h2 className="font-display text-base font-bold text-[#0F172A]">
                {awayTeam.name} Bowling Card
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-white text-xs uppercase text-[#64748B]">
                  <tr>
                    <th className="px-5 py-3">Bowler</th>
                    <th className="px-4 py-3 text-right">O</th>
                    <th className="px-4 py-3 text-right">M</th>
                    <th className="px-4 py-3 text-right">R</th>
                    <th className="px-4 py-3 text-right">W</th>
                    <th className="px-5 py-3 text-right">Econ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {details.bowlingCard.map((row) => (
                    <tr
                      key={row.name}
                      className={row.isCurrent ? 'bg-sky-50/50 font-semibold' : ''}
                    >
                      <td className="px-5 py-3 font-semibold text-[#0F172A]">
                        {row.name}
                        {row.isCurrent ? ' •' : ''}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#475569]">
                        {row.overs}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#475569]">
                        {row.maidens}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#475569]">
                        {row.runs}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[#16A34A]">
                        {row.wickets}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-[#0284C7]">
                        {row.econ}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {activeTab === 'Commentary' && (
        <Card className="divide-y divide-slate-200/80">
          {details.commentary.map((item) => (
            <div
              key={item.over}
              className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start"
            >
              <div className="flex items-center gap-3 sm:w-28 sm:shrink-0">
                <span className="font-mono text-sm font-bold tabular-nums text-[#0F172A]">
                  {item.over}
                </span>
                <BallChip value={item.outcome} size="sm" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-[#0284C7]">
                  {item.bowler} to {item.batter}
                </p>
                <p className="text-sm leading-relaxed text-[#334155]">
                  {item.text}
                </p>
              </div>
            </div>
          ))}
        </Card>
      )}

      {activeTab === 'Analytics' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-5">
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              Cumulative Score Worm (IND vs AUS)
            </h2>
            <p className="mb-4 text-xs text-[#64748B]">
              Innings progression across key powerplay & death checkpoints
            </p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={details.overAnalytics}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="over" stroke="#64748B" fontSize={12} />
                  <YAxis stroke="#64748B" fontSize={12} />
                  <Tooltip />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="indTotal"
                    name="India"
                    stroke="#16A34A"
                    strokeWidth={3}
                    dot={{ r: 4 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="ausTotal"
                    name="Australia"
                    stroke="#7C3AED"
                    strokeWidth={3}
                    dot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              Runs Per Over Comparison
            </h2>
            <p className="mb-4 text-xs text-[#64748B]">
              Over-by-over scoring bursts
            </p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={details.overAnalytics}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="over" stroke="#64748B" fontSize={12} />
                  <YAxis stroke="#64748B" fontSize={12} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="ind" name="India" fill="#0284C7" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="aus" name="Australia" fill="#D97706" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
