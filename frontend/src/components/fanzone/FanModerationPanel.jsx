import { useState } from 'react';
import {
  Ban,
  Check,
  EyeOff,
  Flag,
  Plus,
  RotateCcw,
  ShieldAlert,
  Trash2,
  VolumeX,
} from 'lucide-react';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';

export function FanModerationPanel({
  activeRoomId,
  queue = { reports: [], flagged: [], logs: [] },
  isLoading = false,
  onRefresh,
  onHideMessage,
  onRestoreMessage,
  onDeleteMessage,
  onDismissReport,
  onMuteUser,
  onSuspendUser,
  onCreatePoll,
}) {
  const [tab, setTab] = useState('reports');
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptionsText, setPollOptionsText] = useState('India, Australia');
  const [pollBusy, setPollBusy] = useState(false);

  const handleLaunchPoll = async (e) => {
    e.preventDefault();
    const opts = pollOptionsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 6)
      .map((label) => ({ label }));

    if (!pollQuestion.trim() || opts.length < 2 || !activeRoomId) return;
    setPollBusy(true);
    try {
      await onCreatePoll?.({
        roomId: activeRoomId,
        question: pollQuestion.trim(),
        options: opts,
        durationMinutes: 60,
        allowVoteChange: true,
      });
      setPollQuestion('');
    } finally {
      setPollBusy(false);
    }
  };

  return (
    <section
      aria-label="Moderator dashboard"
      className="space-y-4 rounded-3xl border border-amber-200 bg-amber-50/40 p-5 shadow-soft"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-amber-600" aria-hidden="true" />
          <h2 className="font-display text-sm font-extrabold text-[#0F172A]">
            Moderation Studio
          </h2>
        </div>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={onRefresh}
          disabled={isLoading}
        >
          {isLoading ? 'Syncing...' : 'Refresh Queue'}
        </Button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'reports', label: `Reports (${queue.reports?.length || 0})` },
          { id: 'flagged', label: `Flagged (${queue.flagged?.length || 0})` },
          { id: 'poll', label: 'Create Poll' },
          { id: 'logs', label: `Audit (${queue.logs?.length || 0})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
              tab === item.id
                ? 'border-amber-500 bg-amber-100 text-amber-900'
                : 'border-slate-200 bg-white text-[#475569] hover:border-slate-300'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'reports' && (
        <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
          {(queue.reports || []).length === 0 ? (
            <p className="rounded-xl border border-dashed border-amber-200 bg-white p-3 text-xs text-[#64748B]">
              No pending message reports.
            </p>
          ) : (
            queue.reports.map((rep) => {
              const msgId = rep.message?._id || rep.message?.id || rep.message;
              const targetUserId =
                rep.message?.sender?._id || rep.message?.sender?.id;
              return (
                <div
                  key={rep._id || rep.id}
                  className="space-y-2 rounded-2xl border border-amber-200/80 bg-white p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="warning">
                      <Flag className="h-3 w-3" aria-hidden="true" />
                      {rep.reason}
                    </Badge>
                    <span className="text-[11px] text-[#64748B]">
                      by {rep.reporter?.name || 'Fan'}
                    </span>
                  </div>
                  <p className="rounded-lg bg-slate-50 p-2 text-[#0F172A]">
                    {rep.message?.content || '[Unavailable content]'}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {msgId && (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            onHideMessage?.(msgId, { reportId: rep._id || rep.id })
                          }
                        >
                          <EyeOff className="h-3 w-3" aria-hidden="true" />
                          Hide
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          onClick={() =>
                            onDeleteMessage?.(msgId, { reportId: rep._id || rep.id })
                          }
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          Delete
                        </Button>
                      </>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => onDismissReport?.(rep._id || rep.id)}
                    >
                      <Check className="h-3 w-3" aria-hidden="true" />
                      Dismiss
                    </Button>
                    {targetUserId && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => onMuteUser?.(targetUserId)}
                      >
                        <VolumeX className="h-3 w-3" aria-hidden="true" />
                        Mute 30m
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'flagged' && (
        <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
          {(queue.flagged || []).length === 0 ? (
            <p className="rounded-xl border border-dashed border-amber-200 bg-white p-3 text-xs text-[#64748B]">
              No flagged or hidden messages awaiting action.
            </p>
          ) : (
            queue.flagged.map((msg) => (
              <div
                key={msg.id}
                className="space-y-2 rounded-2xl border border-amber-200/80 bg-white p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#0F172A]">
                    {msg.sender?.name || 'Fan'}
                  </span>
                  <Badge variant="warning">{msg.status}</Badge>
                </div>
                <p className="text-[#334155]">{msg.content}</p>
                {msg.moderationStatus?.reason && (
                  <p className="text-[11px] text-amber-800">
                    Reason: {msg.moderationStatus.reason}
                  </p>
                )}
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => onRestoreMessage?.(msg.id)}
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Restore
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => onHideMessage?.(msg.id)}
                  >
                    <EyeOff className="h-3 w-3" aria-hidden="true" />
                    Hide
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="danger"
                    onClick={() => onDeleteMessage?.(msg.id)}
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    Delete
                  </Button>
                  {msg.sender?.id && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => onSuspendUser?.(msg.sender.id)}
                    >
                      <Ban className="h-3 w-3" aria-hidden="true" />
                      Suspend
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'poll' && (
        <form onSubmit={handleLaunchPoll} className="space-y-2.5 rounded-2xl bg-white p-3.5">
          <div>
            <label
              htmlFor="mod-poll-question"
              className="mb-1 block text-[11px] font-bold text-[#334155]"
            >
              Poll Question
            </label>
            <input
              id="mod-poll-question"
              type="text"
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              placeholder="Who wins the death overs?"
              className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#0284C7] focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="mod-poll-options"
              className="mb-1 block text-[11px] font-bold text-[#334155]"
            >
              Options (comma-separated, 2–6)
            </label>
            <input
              id="mod-poll-options"
              type="text"
              value={pollOptionsText}
              onChange={(e) => setPollOptionsText(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#0284C7] focus:outline-none"
            />
          </div>
          <Button type="submit" size="sm" variant="primary" disabled={pollBusy || !pollQuestion.trim()}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {pollBusy ? 'Launching...' : 'Launch Poll'}
          </Button>
        </form>
      )}

      {tab === 'logs' && (
        <div className="max-h-64 space-y-2 overflow-y-auto pr-1 text-xs">
          {(queue.logs || []).length === 0 ? (
            <p className="rounded-xl bg-white p-3 text-[#64748B]">
              No moderation audit records yet.
            </p>
          ) : (
            queue.logs.slice(0, 20).map((log) => (
              <div
                key={log._id || log.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
              >
                <div>
                  <span className="font-bold text-[#0F172A]">{log.action}</span>
                  <span className="ml-2 text-[#64748B]">{log.reason}</span>
                </div>
                <span className="font-mono text-[10px] text-[#64748B]">
                  {log.createdAt
                    ? new Date(log.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : ''}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}
