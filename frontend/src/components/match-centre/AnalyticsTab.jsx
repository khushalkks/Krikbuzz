import { BarChart3 } from 'lucide-react';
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
import { Card } from '../common/Card';
import { EmptyState } from '../common/EmptyState';
import { AiInsightsPanel } from './AiInsightsPanel';

export function AnalyticsTab({
  match,
  overAnalytics = [],
  summary = null,
  analysis = null,
  insightsData = null,
}) {
  if (
    overAnalytics.length === 0 &&
    !summary &&
    !analysis &&
    !insightsData
  ) {
    return (
      <EmptyState
        icon={BarChart3}
        title="Analytics telemetry unavailable"
        description="Over progression charts will populate once overs are completed."
      />
    );
  }

  const homeLabel = match.homeTeam.name;
  const awayLabel = match.awayTeam.name;

  return (
    <div className="space-y-6">
      {overAnalytics.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-5">
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              Cumulative Score Worm ({match.homeTeam.code} vs{' '}
              {match.awayTeam.code})
            </h2>
            <p className="mb-4 text-xs text-[#64748B]">
              Innings progression across key powerplay &amp; phase checkpoints
            </p>
            <div className="h-64 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <LineChart data={overAnalytics}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="over" stroke="#64748B" fontSize={12} />
                  <YAxis stroke="#64748B" fontSize={12} />
                  <Tooltip />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="homeTotal"
                    name={homeLabel}
                    stroke="#16A34A"
                    strokeWidth={3}
                    dot={{ r: 4 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="awayTotal"
                    name={awayLabel}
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
              Runs Per Phase Comparison
            </h2>
            <p className="mb-4 text-xs text-[#64748B]">
              Scoring bursts across innings checkpoints
            </p>
            <div className="h-64 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart data={overAnalytics}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="over" stroke="#64748B" fontSize={12} />
                  <YAxis stroke="#64748B" fontSize={12} />
                  <Tooltip />
                  <Legend />
                  <Bar
                    dataKey="home"
                    name={homeLabel}
                    fill="#0284C7"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="away"
                    name={awayLabel}
                    fill="#D97706"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      )}

      <AiInsightsPanel
        summary={summary}
        analysis={analysis}
        insightsData={insightsData}
      />
    </div>
  );
}
