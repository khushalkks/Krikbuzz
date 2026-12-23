import { ClipboardList } from 'lucide-react';
import { Badge } from '../common/Badge';
import { Card } from '../common/Card';
import { EmptyState } from '../common/EmptyState';

export function ScorecardTab({ details }) {
  const inningsSummary = details?.inningsSummary || [];
  const battingCard = details?.battingCard || [];
  const bowlingCard = details?.bowlingCard || [];

  if (
    inningsSummary.length === 0 &&
    battingCard.length === 0 &&
    bowlingCard.length === 0
  ) {
    return (
      <EmptyState
        icon={ClipboardList}
        title="Scorecard not available yet"
        description="Innings summaries and batting/bowling tables will populate once play begins."
      />
    );
  }

  return (
    <div className="space-y-6">
      {inningsSummary.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {inningsSummary.map((inn) => (
            <Card key={inn.id} tint="sky" className="p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#0284C7]">
                  Innings {inn.inningsNumber} • {inn.battingTeamName}
                </span>
                <Badge
                  variant={
                    inn.inningsStatus === 'IN_PROGRESS' ? 'primary' : 'neutral'
                  }
                >
                  {inn.inningsStatus}
                </Badge>
              </div>
              <div className="flex items-baseline justify-between">
                <p className="font-display text-3xl font-extrabold tabular-nums text-[#0F172A]">
                  {inn.totalRuns}/{inn.wickets}
                </p>
                <p className="font-mono text-sm font-semibold tabular-nums text-[#475569]">
                  {inn.overs} ov • RR {inn.runRate}
                </p>
              </div>
              <p className="text-xs text-[#64748B]">
                vs {inn.bowlingTeamName} • Extras: {inn.extras}
              </p>
            </Card>
          ))}
        </div>
      )}

      {battingCard.length > 0 && (
        <Card className="overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              {details.battingTeamName} Batting Card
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
                {battingCard.map((row) => (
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
      )}

      {bowlingCard.length > 0 && (
        <Card className="overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              {details.bowlingTeamName} Bowling Card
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
                {bowlingCard.map((row) => (
                  <tr
                    key={row.name}
                    className={
                      row.isCurrent ? 'bg-sky-50/50 font-semibold' : ''
                    }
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
      )}

      {(details?.extrasBreakdown || (details?.fallOfWickets?.length || 0) > 0) && (
        <div className="grid gap-4 md:grid-cols-2">
          {details?.extrasBreakdown && (
            <Card className="p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Extras Breakdown
              </p>
              <p className="mt-2 font-mono text-sm text-[#0F172A]">
                WD {details.extrasBreakdown.wides ?? 0} • NB{' '}
                {details.extrasBreakdown.noBalls ?? 0} • B{' '}
                {details.extrasBreakdown.byes ?? 0} • LB{' '}
                {details.extrasBreakdown.legByes ?? 0} • PEN{' '}
                {details.extrasBreakdown.penalty ?? 0}
              </p>
            </Card>
          )}
          {(details?.fallOfWickets?.length || 0) > 0 && (
            <Card className="p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Fall of Wickets
              </p>
              <div className="mt-2 flex flex-wrap gap-2 text-xs font-mono text-[#334155]">
                {details.fallOfWickets.map((fow) => (
                  <span
                    key={`${fow.wicketNumber}-${fow.legalBalls}`}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1"
                  >
                    {fow.wicketNumber}-{fow.score} ({fow.dismissedPlayerName || 'Out'}, {fow.over} ov)
                  </span>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
