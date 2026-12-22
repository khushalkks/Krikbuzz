import { ClipboardList } from 'lucide-react';
import { Card } from '../common/Card';
import { EmptyState } from '../common/EmptyState';

export function ScorecardTab({ details }) {
  const battingCard = details?.battingCard || [];
  const bowlingCard = details?.bowlingCard || [];

  if (battingCard.length === 0 && bowlingCard.length === 0) {
    return (
      <EmptyState
        icon={ClipboardList}
        title="Scorecard not available yet"
        description="Batting and bowling tables will populate once play begins."
      />
    );
  }

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <h2 className="font-display text-base font-bold text-[#0F172A]">
            {details.battingTeamName} Batting Card
          </h2>
        </div>
        {battingCard.length === 0 ? (
          <p className="p-5 text-sm text-[#475569]">No batting entries yet.</p>
        ) : (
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
        )}
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <h2 className="font-display text-base font-bold text-[#0F172A]">
            {details.bowlingTeamName} Bowling Card
          </h2>
        </div>
        {bowlingCard.length === 0 ? (
          <p className="p-5 text-sm text-[#475569]">No bowling entries yet.</p>
        ) : (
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
        )}
      </Card>
    </div>
  );
}
