import { BarChart3, CheckCircle2, Lock } from 'lucide-react';
import { Badge } from '../common/Badge';

export function FanPollsCard({
  polls = [],
  user = null,
  votingPollId = null,
  onVote,
}) {
  return (
    <section
      aria-label="Live fan polls"
      className="rounded-3xl border border-slate-200 bg-white p-5 shadow-soft"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-[#0284C7]" aria-hidden="true" />
          <h2 className="font-display text-sm font-extrabold text-[#0F172A]">
            Live Match Polls
          </h2>
        </div>
        <Badge variant="ocean">{polls.length}</Badge>
      </div>

      {polls.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-200 bg-[#F8FAFC] p-4 text-xs text-[#64748B]">
          No active polls in this room right now. Moderators can launch polls
          during key overs.
        </p>
      ) : (
        <div className="space-y-4">
          {polls.map((poll) => {
            const total = Math.max(0, Number(poll.totalVotes) || 0);
            const isClosed = poll.status !== 'ACTIVE';
            const userVote = poll.userVote || null;
            const canVote =
              Boolean(user) &&
              !isClosed &&
              (!userVote || poll.allowVoteChange !== false);

            return (
              <div
                key={poll.id}
                className="space-y-2.5 rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-bold text-[#0F172A]">
                    {poll.question}
                  </p>
                  <Badge variant={isClosed ? 'neutral' : 'primary'}>
                    {isClosed ? (
                      <span className="inline-flex items-center gap-1">
                        <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                        {poll.status}
                      </span>
                    ) : (
                      'ACTIVE'
                    )}
                  </Badge>
                </div>

                <div className="space-y-1.5">
                  {(poll.options || []).map((opt) => {
                    const count = Number(opt.voteCount) || 0;
                    const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                    const selected = userVote === opt.id;

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={!canVote || votingPollId === poll.id}
                        onClick={() => onVote?.(poll.id, opt.id)}
                        className={`relative w-full overflow-hidden rounded-xl border px-3 py-2 text-left text-xs transition-all ${
                          selected
                            ? 'border-[#16A34A] bg-emerald-50/70 font-bold text-[#0F172A]'
                            : 'border-slate-200 bg-white text-[#334155] hover:border-sky-300 disabled:cursor-default disabled:hover:border-slate-200'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`absolute inset-y-0 left-0 transition-all ${
                            selected ? 'bg-emerald-200/45' : 'bg-sky-100/60'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                        <span className="relative z-10 flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5">
                            {selected && (
                              <CheckCircle2
                                className="h-3.5 w-3.5 text-[#16A34A]"
                                aria-hidden="true"
                              />
                            )}
                            {opt.label}
                          </span>
                          <span className="font-mono text-[11px] tabular-nums text-[#475569]">
                            {pct}% ({count})
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                  <span className="font-mono tabular-nums">
                    {total} {total === 1 ? 'vote' : 'votes'}
                  </span>
                  {!user && !isClosed ? (
                    <span>Sign in to vote</span>
                  ) : userVote && poll.allowVoteChange ? (
                    <span>Click another option to switch vote</span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
