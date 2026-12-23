import { useState } from 'react';
import {
  Check,
  CornerUpLeft,
  Edit3,
  EyeOff,
  Flag,
  Megaphone,
  Trash2,
  X,
} from 'lucide-react';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';

const REACTION_META = [
  { type: 'LIKE', emoji: '👍', label: 'Like' },
  { type: 'LOVE', emoji: '❤️', label: 'Love' },
  { type: 'LAUGH', emoji: '😂', label: 'Laugh' },
  { type: 'FIRE', emoji: '🔥', label: 'Fire' },
  { type: 'WOW', emoji: '😮', label: 'Wow' },
  { type: 'SAD', emoji: '😢', label: 'Sad' },
];

const REPORT_REASON_OPTIONS = [
  { value: 'SPAM', label: 'Spam or flooding' },
  { value: 'HARASSMENT', label: 'Harassment' },
  { value: 'ABUSIVE_LANGUAGE', label: 'Abusive language' },
  { value: 'HATE_SPEECH', label: 'Hate speech' },
  { value: 'SCAM_OR_PHISHING', label: 'Scam or phishing' },
  { value: 'PERSONAL_INFORMATION', label: 'Personal information' },
  { value: 'OTHER', label: 'Other policy issue' },
];

function renderSafeContentWithMentions(text) {
  const parts = String(text || '').split(/(@[a-zA-Z0-9_.-]{2,32})/g);
  return parts.map((part, idx) => {
    if (part.startsWith('@') && part.length > 2) {
      return (
        <span
          key={idx}
          className="rounded bg-sky-50 px-1 font-semibold text-[#0284C7]"
        >
          {part}
        </span>
      );
    }
    return part;
  });
}

function formatMessageTime(msg) {
  if (msg.timestampLabel) return msg.timestampLabel;
  if (!msg.createdAt) return '';
  return new Date(msg.createdAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function FanChatMessageItem({
  msg,
  currentUser = null,
  userReactions = [],
  canInteract = false,
  onReply,
  onEdit,
  onDelete,
  onToggleReaction,
  onReport,
  onModHide,
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(msg.content || '');
  const [showReportBox, setShowReportBox] = useState(false);
  const [reportReason, setReportReason] = useState('SPAM');
  const [reportBusy, setReportBusy] = useState(false);

  const sender = msg.sender || {};
  const senderName = sender.name || msg.user || 'Cricket Fan';
  const senderInitials = senderName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const isDeleted = msg.status === 'DELETED';
  const isHidden = msg.status === 'HIDDEN';
  const isAnnouncement = msg.messageType === 'ANNOUNCEMENT';
  const isOwner =
    currentUser?.id && sender.id && String(currentUser.id) === String(sender.id);
  const isMod =
    currentUser?.role === 'ADMIN' || currentUser?.role === 'MODERATOR';

  const handleSaveEdit = async () => {
    const trimmed = editDraft.trim();
    if (!trimmed || trimmed === msg.content) {
      setIsEditing(false);
      return;
    }
    await onEdit?.(msg.id, trimmed);
    setIsEditing(false);
  };

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    setReportBusy(true);
    try {
      await onReport?.(msg.id, { reason: reportReason });
      setShowReportBox(false);
    } finally {
      setReportBusy(false);
    }
  };

  return (
    <article
      aria-label={`Message from ${senderName}`}
      className={`rounded-2xl border p-3.5 transition-colors ${
        isAnnouncement
          ? 'border-sky-200 bg-sky-50/70'
          : isDeleted || isHidden
            ? 'border-slate-200/70 bg-slate-50/80 opacity-80'
            : 'border-slate-200/80 bg-[#F8FAFC]'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-sky-500 font-display text-xs font-extrabold text-white"
          >
            {senderInitials || 'CF'}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-display text-sm font-bold text-[#0F172A]">
              {senderName}
            </span>
            {sender.username && (
              <span className="text-xs text-[#64748B]">@{sender.username}</span>
            )}
            {sender.favoriteTeam && (
              <Badge variant="ocean" className="text-[10px]">
                {sender.favoriteTeam}
              </Badge>
            )}
            {(sender.role === 'ADMIN' || sender.role === 'MODERATOR') && (
              <Badge variant="warning" className="text-[10px]">
                {sender.role === 'ADMIN' ? 'Admin' : 'Mod'}
              </Badge>
            )}
            {isAnnouncement && (
              <Badge variant="primary" className="text-[10px]">
                <Megaphone className="h-2.5 w-2.5" aria-hidden="true" />
                Announcement
              </Badge>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {msg.editedAt && !isDeleted && (
            <span className="text-[10px] font-medium text-[#64748B]">
              (edited)
            </span>
          )}
          <time className="font-mono text-xs tabular-nums text-[#64748B]">
            {formatMessageTime(msg)}
          </time>
        </div>
      </div>

      {msg.parentMessage?.content && (
        <div className="mt-2 rounded-xl border-l-2 border-sky-400 bg-white/80 px-2.5 py-1.5 text-xs text-[#475569]">
          <span className="font-semibold text-[#0F172A]">
            {msg.parentMessage.senderName || 'Reply'}:
          </span>{' '}
          <span>{msg.parentMessage.content}</span>
        </div>
      )}

      {isEditing ? (
        <div className="mt-2 flex items-center gap-2">
          <input
            type="text"
            value={editDraft}
            maxLength={500}
            onChange={(e) => setEditDraft(e.target.value)}
            className="flex-1 rounded-xl border border-sky-300 bg-white px-3 py-1.5 text-sm text-[#0F172A] focus:outline-none"
          />
          <Button type="button" size="sm" variant="primary" onClick={handleSaveEdit}>
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setIsEditing(false);
              setEditDraft(msg.content || '');
            }}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      ) : (
        <p
          className={`mt-2 whitespace-pre-wrap break-words text-sm ${
            isDeleted || isHidden
              ? 'italic text-[#64748B]'
              : 'text-[#1E293B]'
          }`}
        >
          {isDeleted || isHidden
            ? msg.content
            : renderSafeContentWithMentions(msg.content)}
        </p>
      )}

      {!isDeleted && !isHidden && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {REACTION_META.map((item) => {
              const count = Number(msg.reactionsSummary?.[item.type]) || 0;
              const reacted = userReactions.includes(item.type);
              return (
                <button
                  key={item.type}
                  type="button"
                  disabled={!canInteract}
                  aria-label={`${item.label} reaction (${count})`}
                  aria-pressed={reacted}
                  onClick={() => onToggleReaction?.(msg.id, item.type, reacted)}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition-all ${
                    reacted
                      ? 'border-[#0284C7] bg-sky-50 font-bold text-[#0284C7]'
                      : count > 0
                        ? 'border-slate-200 bg-white text-[#334155] hover:border-slate-300'
                        : 'border-transparent bg-transparent text-[#64748B] hover:border-slate-200 hover:bg-white'
                  } disabled:cursor-default`}
                >
                  <span aria-hidden="true">{item.emoji}</span>
                  {count > 0 && (
                    <span className="font-mono text-[10px] tabular-nums">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {canInteract && (
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => onReply?.(msg)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#475569] hover:bg-white hover:text-[#0F172A]"
              >
                <CornerUpLeft className="h-3 w-3" aria-hidden="true" />
                Reply
              </button>

              {isOwner && (
                <button
                  type="button"
                  onClick={() => {
                    setEditDraft(msg.content || '');
                    setIsEditing(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#475569] hover:bg-white hover:text-[#0F172A]"
                >
                  <Edit3 className="h-3 w-3" aria-hidden="true" />
                  Edit
                </button>
              )}

              {(isOwner || isMod) && (
                <button
                  type="button"
                  onClick={() => onDelete?.(msg.id)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  Delete
                </button>
              )}

              {isMod && !isOwner && (
                <button
                  type="button"
                  onClick={() => onModHide?.(msg.id)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-amber-700 hover:bg-amber-50"
                >
                  <EyeOff className="h-3 w-3" aria-hidden="true" />
                  Hide
                </button>
              )}

              {!isOwner && (
                <button
                  type="button"
                  onClick={() => setShowReportBox((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#64748B] hover:bg-white hover:text-rose-600"
                >
                  <Flag className="h-3 w-3" aria-hidden="true" />
                  Report
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {showReportBox && (
        <form
          onSubmit={handleSubmitReport}
          className="mt-2.5 flex flex-wrap items-center gap-2 rounded-xl border border-rose-200 bg-rose-50/70 p-2.5 text-xs"
        >
          <select
            aria-label="Report reason"
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs text-[#0F172A]"
          >
            {REPORT_REASON_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <Button type="submit" size="sm" variant="danger" disabled={reportBusy}>
            {reportBusy ? 'Reporting...' : 'Submit Report'}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setShowReportBox(false)}
          >
            Cancel
          </Button>
        </form>
      )}
    </article>
  );
}
