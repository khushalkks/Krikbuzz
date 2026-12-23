import { Mic, Sparkles } from 'lucide-react';
import { Badge } from '../common/Badge';
import { BallChip } from '../common/BallChip';
import { Card } from '../common/Card';
import { EmptyState } from '../common/EmptyState';

export function CommentaryTab({
  commentary = [],
  aiCommentary = [],
  aiStatusNote = null,
}) {
  if (commentary.length === 0 && aiCommentary.length === 0) {
    return (
      <EmptyState
        icon={Mic}
        title="Commentary stream standing by"
        description="Ball-by-ball updates will appear as soon as the next delivery is bowled."
      />
    );
  }

  return (
    <div className="space-y-5">
      {(aiCommentary.length > 0 || aiStatusNote) && (
        <section aria-label="AI Broadcast Commentary" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#7C3AED]" aria-hidden="true" />
              <h2 className="font-display text-sm font-extrabold text-[#0F172A]">
                AI Broadcast Commentary
              </h2>
            </div>
            <Badge variant="secondary">Grounded in Authoritative Deliveries</Badge>
          </div>

          {aiStatusNote && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900">
              {aiStatusNote}
            </p>
          )}

          <Card className="divide-y divide-violet-100 border-violet-200/80">
            {aiCommentary.map((item) => (
              <div
                key={item.id || item._id || item.idempotencyKey || item.ballSequenceNumber}
                className="space-y-1.5 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant={item.isFallback ? 'warning' : 'secondary'}>
                      {item.commentaryStyle || item.style || 'PROFESSIONAL'}
                    </Badge>
                    <span className="font-mono text-xs font-bold text-[#0F172A]">
                      Ball #{item.ballSequenceNumber}
                    </span>
                    {item.isFallback && (
                      <span className="text-[11px] font-medium text-amber-700">
                        (Fallback)
                      </span>
                    )}
                  </div>
                  {item.generatedAt && (
                    <time className="font-mono text-[11px] text-[#64748B]">
                      {new Date(item.generatedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </time>
                  )}
                </div>
                <p className="text-sm leading-relaxed text-[#1E293B]">
                  {item.commentary}
                </p>
              </div>
            ))}
          </Card>
        </section>
      )}

      {commentary.length > 0 && (
        <Card className="divide-y divide-slate-200/80">
          {commentary.map((item, idx) => (
            <div
              key={item.id || `${item.over}-${item.outcome}-${idx}`}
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
    </div>
  );
}
