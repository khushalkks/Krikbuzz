import { Mic } from 'lucide-react';
import { BallChip } from '../common/BallChip';
import { Card } from '../common/Card';
import { EmptyState } from '../common/EmptyState';

export function CommentaryTab({ commentary = [] }) {
  if (commentary.length === 0) {
    return (
      <EmptyState
        icon={Mic}
        title="Commentary stream standing by"
        description="Ball-by-ball updates will appear as soon as the next delivery is bowled."
      />
    );
  }

  return (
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
  );
}
