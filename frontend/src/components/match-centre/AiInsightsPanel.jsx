import { Activity, Info, Sparkles, TrendingUp, Zap } from 'lucide-react';
import { Badge } from '../common/Badge';
import { Card } from '../common/Card';

const IMPORTANCE_VARIANT = {
  HIGH: 'live',
  MEDIUM: 'warning',
  LOW: 'neutral',
};

export function AiInsightsPanel({ summary = null, analysis = null, insightsData = null }) {
  if (!summary && !analysis && !insightsData) {
    return null;
  }

  const insights = insightsData?.insights || summary?.turningPoints || [];
  const topBatters = analysis?.battingAnalysis?.slice(0, 3) || summary?.topBatters || [];
  const topBowlers = analysis?.bowlingAnalysis?.slice(0, 3) || summary?.topBowlers || [];

  return (
    <section aria-label="AI Match Intelligence" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#7C3AED]" aria-hidden="true" />
          <h2 className="font-display text-base font-extrabold text-[#0F172A]">
            AI Match Summary &amp; Tactical Insights
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={summary?.isFallback || insightsData?.isFallback ? 'warning' : 'secondary'}>
            {summary?.isFallback || insightsData?.isFallback
              ? 'Deterministic Fallback'
              : 'AI Tactical Interpretation'}
          </Badge>
          {summary?.contextSequenceNumber !== undefined && (
            <Badge variant="ocean">Seq #{summary.contextSequenceNumber}</Badge>
          )}
        </div>
      </div>

      {summary && (
        <Card tint="violet" className="space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-extrabold text-[#0F172A]">
              {summary.headline}
            </h3>
            <span className="font-mono text-[11px] text-[#64748B]">
              {summary.summaryType || 'CURRENT'}
            </span>
          </div>
          <p className="text-sm leading-relaxed text-[#334155]">{summary.summary}</p>
          {Array.isArray(summary.keyHighlights) && summary.keyHighlights.length > 0 && (
            <ul className="space-y-1 text-xs text-[#475569]">
              {summary.keyHighlights.map((hl, idx) => (
                <li key={idx}>• {hl}</li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3 p-5">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
            <h3 className="font-display text-sm font-bold text-[#0F172A]">
              Turning Points &amp; Evidence
            </h3>
          </div>
          {insights.length === 0 ? (
            <p className="text-xs text-[#64748B]">
              Turning-point telemetry will populate once overs build sufficient statistical signals.
            </p>
          ) : (
            <div className="space-y-2.5">
              {insights.map((item, idx) => (
                <div
                  key={`${item.category || 'INSIGHT'}-${idx}`}
                  className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#0F172A]">{item.title}</span>
                    <div className="flex items-center gap-1.5">
                      <Badge variant={IMPORTANCE_VARIANT[item.importance] || 'neutral'}>
                        {item.importance || 'MEDIUM'}
                      </Badge>
                      {item.evidence?.toSequence && (
                        <span className="font-mono text-[10px] text-[#64748B]">
                          Seq {item.evidence.fromSequence}–{item.evidence.toSequence}
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 text-[#475569]">{item.description}</p>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-3 p-5">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#16A34A]" aria-hidden="true" />
            <h3 className="font-display text-sm font-bold text-[#0F172A]">
              Authoritative Batting &amp; Bowling Leaders
            </h3>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#0284C7]">
                Top Batters
              </p>
              {topBatters.length === 0 ? (
                <p className="text-xs text-[#64748B]">No batting entries yet.</p>
              ) : (
                topBatters.map((b) => (
                  <div
                    key={b.playerId || b.name}
                    className="flex items-center justify-between text-xs text-[#334155]"
                  >
                    <span className="truncate font-semibold">{b.name}</span>
                    <span className="font-mono tabular-nums">
                      {b.runs} ({b.ballsFaced ?? b.balls}b) SR {b.strikeRate}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#7C3AED]">
                Top Bowlers
              </p>
              {topBowlers.length === 0 ? (
                <p className="text-xs text-[#64748B]">No bowling entries yet.</p>
              ) : (
                topBowlers.map((bw) => (
                  <div
                    key={bw.playerId || bw.name}
                    className="flex items-center justify-between text-xs text-[#334155]"
                  >
                    <span className="truncate font-semibold">{bw.name}</span>
                    <span className="font-mono tabular-nums">
                      {bw.wickets}/{bw.runsConceded} ({bw.overs}) Ec {bw.economy}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {analysis?.qualitativeOutlook && (
            <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50/60 p-3 text-xs text-[#0F172A]">
              <Activity className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0284C7]" />
              <span>{analysis.qualitativeOutlook}</span>
            </div>
          )}
        </Card>
      </div>

      <p className="flex items-center gap-1.5 text-[11px] text-[#64748B]">
        <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Authoritative scores &amp; player metrics come directly from MongoDB scoring data; commentary and tactical notes are advisory AI interpretation without fabricated win probabilities.
      </p>
    </section>
  );
}
