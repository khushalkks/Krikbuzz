import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CornerUpLeft,
  History,
  Lock,
  MessageSquare,
  Radio,
  Send,
  Shield,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorState } from '../components/common/ErrorState';
import { HeroSkeleton } from '../components/common/LoadingState';
import { FanChatMessageItem } from '../components/fanzone/FanChatMessageItem';
import { FanModerationPanel } from '../components/fanzone/FanModerationPanel';
import { FanPollsCard } from '../components/fanzone/FanPollsCard';
import { useAsyncData } from '../hooks/useAsyncData';
import { useAuth } from '../hooks/useAuth';
import { useLiveSocket } from '../hooks/useLiveSocket';
import {
  addChatReaction,
  createAdminChatPollApi,
  deleteAdminChatMessageApi,
  deleteFanMessage,
  dismissAdminChatReportApi,
  editFanMessage,
  fetchChatModerationQueue,
  fetchFanChatFeed,
  fetchOlderRoomMessages,
  hideAdminChatMessageApi,
  muteAdminChatUserApi,
  postFanMessage,
  removeChatReaction,
  reportChatMessageApi,
  restoreAdminChatMessageApi,
  suspendAdminChatUserApi,
  voteChatPollApi,
} from '../services/communityService';

const MAX_MESSAGE_LENGTH = 500;

const ROOM_TYPE_BADGE = {
  MATCH_ROOM: { label: 'Match Room', variant: 'live' },
  TOURNAMENT_ROOM: { label: 'Tournament', variant: 'ocean' },
  GENERAL_FAN_ZONE: { label: 'General', variant: 'neutral' },
};

function mergeMessagesById(existing, incoming) {
  const map = new Map();
  for (const item of existing) {
    map.set(String(item.id), item);
  }
  for (const item of incoming) {
    const id = String(item.id);
    const prev = map.get(id);
    map.set(id, prev ? { ...prev, ...item } : item);
  }
  return Array.from(map.values());
}

export function FanZonePage() {
  const { user, isAuthenticated } = useAuth();
  const isModeratorOrAdmin =
    user?.role === 'ADMIN' || user?.role === 'MODERATOR';

  const [selectedRoomId, setSelectedRoomId] = useState(null);
  const [onlineByRoom, setOnlineByRoom] = useState({});
  const [olderByRoom, setOlderByRoom] = useState({});
  const [liveMessagesByRoom, setLiveMessagesByRoom] = useState({});
  const [cursorOverrideByRoom, setCursorOverrideByRoom] = useState({});
  const [pollsOverrideByRoom, setPollsOverrideByRoom] = useState({});
  const [typingUsers, setTypingUsers] = useState([]);
  const [userReactionsMap, setUserReactionsMap] = useState({});
  const [replyingTo, setReplyingTo] = useState(null);
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [votingPollId, setVotingPollId] = useState(null);
  const [actionFeedback, setActionFeedback] = useState(null);
  const [modQueue, setModQueue] = useState({ reports: [], flagged: [], logs: [] });
  const [modLoading, setModLoading] = useState(false);

  const messagesContainerRef = useRef(null);
  const lastTypingSentRef = useRef(0);

  const { data, isLoading, error, refetch } = useAsyncData(
    ({ signal }) => fetchFanChatFeed(selectedRoomId, { signal }),
    [selectedRoomId]
  );

  const baseActiveRoom = data?.activeRoom || null;
  const activeRoomId = baseActiveRoom?.id ? String(baseActiveRoom.id) : null;
  const isApiMode = data?.mode === 'api';
  const currentUserId = user?.id || null;

  const baseRooms = data?.rooms || [];
  const rooms = baseRooms.map((r) => {
    const rId = String(r.id || r._id);
    return onlineByRoom[rId] !== undefined
      ? { ...r, onlineCount: onlineByRoom[rId] }
      : r;
  });
  const activeRoom = baseActiveRoom;
  const onlineCount =
    (activeRoomId && onlineByRoom[activeRoomId] !== undefined
      ? onlineByRoom[activeRoomId]
      : data?.onlineCount ?? activeRoom?.onlineCount) || 0;
  const messages = activeRoomId
    ? mergeMessagesById(
        mergeMessagesById(
          olderByRoom[activeRoomId] || [],
          data?.messages || []
        ),
        liveMessagesByRoom[activeRoomId] || []
      )
    : data?.messages || [];
  const cursorState = activeRoomId ? cursorOverrideByRoom[activeRoomId] : null;
  const nextCursor =
    cursorState !== undefined && cursorState !== null
      ? cursorState.nextCursor
      : data?.nextCursor || null;
  const hasMore =
    cursorState !== undefined && cursorState !== null
      ? cursorState.hasMore
      : Boolean(data?.hasMore);
  const polls =
    (activeRoomId && pollsOverrideByRoom[activeRoomId]) || data?.polls || [];
  const chatStatus = data?.chatStatus || null;

  const loadModerationQueue = useCallback(async () => {
    if (!isModeratorOrAdmin || !isApiMode) return;
    setModLoading(true);
    try {
      const q = await fetchChatModerationQueue();
      setModQueue(q);
    } catch {
      // Ignore transient moderation fetch error
    } finally {
      setModLoading(false);
    }
  }, [isApiMode, isModeratorOrAdmin]);

  useEffect(() => {
    if (!isModeratorOrAdmin || !isApiMode) return undefined;
    let active = true;
    fetchChatModerationQueue()
      .then((q) => {
        if (active) setModQueue(q);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isApiMode, isModeratorOrAdmin]);

  const handleWsEvent = useCallback(
    (event) => {
      if (!event?.type) return;
      const eventRoomId = event.roomId ? String(event.roomId) : null;
      if (eventRoomId && activeRoomId && eventRoomId !== activeRoomId) {
        return;
      }

      const targetRoomId = eventRoomId || activeRoomId;
      const payload = event.payload || {};

      if (
        event.type === 'CHAT_USER_JOINED' ||
        event.type === 'CHAT_USER_LEFT'
      ) {
        const nextCount = Number(payload.onlineCount);
        if (!Number.isNaN(nextCount) && targetRoomId) {
          setOnlineByRoom((prev) => ({ ...prev, [targetRoomId]: nextCount }));
        }
        return;
      }

      if (event.type === 'CHAT_ROOM_UPDATED') {
        if (payload.onlineCount !== undefined && targetRoomId) {
          setOnlineByRoom((prev) => ({
            ...prev,
            [targetRoomId]: Number(payload.onlineCount) || 0,
          }));
        }
        if (
          Array.isArray(payload.recentMessages) &&
          payload.recentMessages.length > 0 &&
          targetRoomId
        ) {
          setLiveMessagesByRoom((prev) => ({
            ...prev,
            [targetRoomId]: mergeMessagesById(
              prev[targetRoomId] || [],
              payload.recentMessages
            ),
          }));
        }
        return;
      }

      if (
        event.type === 'CHAT_MESSAGE_CREATED' ||
        event.type === 'CHAT_ANNOUNCEMENT_CREATED'
      ) {
        if (payload.message && targetRoomId) {
          setLiveMessagesByRoom((prev) => ({
            ...prev,
            [targetRoomId]: mergeMessagesById(prev[targetRoomId] || [], [
              payload.message,
            ]),
          }));
        }
        return;
      }

      if (
        event.type === 'CHAT_MESSAGE_UPDATED' ||
        event.type === 'CHAT_MESSAGE_DELETED' ||
        event.type === 'CHAT_MODERATION_ACTION'
      ) {
        if (payload.message && targetRoomId) {
          setLiveMessagesByRoom((prev) => ({
            ...prev,
            [targetRoomId]: mergeMessagesById(prev[targetRoomId] || [], [
              payload.message,
            ]),
          }));
        }
        if (isModeratorOrAdmin) loadModerationQueue();
        return;
      }

      if (event.type === 'CHAT_MESSAGE_FLAGGED') {
        if (isModeratorOrAdmin) loadModerationQueue();
        return;
      }

      if (event.type === 'CHAT_REACTION_UPDATED' && payload.messageId && targetRoomId) {
        setLiveMessagesByRoom((prev) => {
          const existing = prev[targetRoomId] || [];
          const found = existing.find(
            (m) => String(m.id) === String(payload.messageId)
          );
          if (found) {
            return {
              ...prev,
              [targetRoomId]: existing.map((m) =>
                String(m.id) === String(payload.messageId)
                  ? { ...m, reactionsSummary: payload.reactionsSummary }
                  : m
              ),
            };
          }
          return {
            ...prev,
            [targetRoomId]: [
              ...existing,
              {
                id: String(payload.messageId),
                reactionsSummary: payload.reactionsSummary,
              },
            ],
          };
        });
        return;
      }

      if (event.type === 'CHAT_TYPING_UPDATED') {
        const list = Array.isArray(payload.typingUsers)
          ? payload.typingUsers.filter(
              (t) => !currentUserId || String(t.userId) !== String(currentUserId)
            )
          : [];
        setTypingUsers(list);
        return;
      }

      if (event.type === 'CHAT_POLL_CREATED' && payload.poll && targetRoomId) {
        setPollsOverrideByRoom((prev) => {
          const cur = prev[targetRoomId] || data?.polls || [];
          const exists = cur.some((p) => p.id === payload.poll.id);
          return {
            ...prev,
            [targetRoomId]: exists ? cur : [payload.poll, ...cur],
          };
        });
        return;
      }

      if (
        (event.type === 'CHAT_POLL_VOTE_UPDATED' ||
          event.type === 'CHAT_POLL_UPDATED' ||
          event.type === 'CHAT_POLL_CLOSED') &&
        payload.poll &&
        targetRoomId
      ) {
        setPollsOverrideByRoom((prev) => {
          const cur = prev[targetRoomId] || data?.polls || [];
          const exists = cur.some((p) => p.id === payload.poll.id);
          return {
            ...prev,
            [targetRoomId]: exists
              ? cur.map((p) =>
                  p.id === payload.poll.id
                    ? { ...payload.poll, userVote: p.userVote }
                    : p
                )
              : [payload.poll, ...cur],
          };
        });
        return;
      }

      if (event.type === 'ERROR' && payload.message) {
        setActionFeedback({ type: 'error', text: payload.message });
      }
    },
    [activeRoomId, currentUserId, data?.polls, isModeratorOrAdmin, loadModerationQueue]
  );

  const {
    connectionLabel,
    isConnected,
    sendMessage: sendSocketMessage,
  } = useLiveSocket({
    roomId: isApiMode ? activeRoomId : null,
    useTicket: Boolean(isAuthenticated),
    autoConnect: Boolean(isApiMode && activeRoomId),
    onEvent: handleWsEvent,
  });

  if (isLoading && !data) return <HeroSkeleton />;
  if (error || !data) {
    return (
      <ErrorState
        title="Fan Zone stream unavailable"
        message={error?.message}
        onRetry={refetch}
      />
    );
  }

  const isUserRestricted =
    chatStatus?.chatStatus === 'MUTED' || chatStatus?.chatStatus === 'SUSPENDED';
  const canSendInRoom =
    !activeRoom?.isReadOnly &&
    !isUserRestricted &&
    (!isApiMode || isAuthenticated);

  const pinnedAnnouncements = messages.filter(
    (m) => m.messageType === 'ANNOUNCEMENT' && m.status === 'ACTIVE'
  );

  const handleRoomSelect = (nextId) => {
    setSelectedRoomId(String(nextId));
    setTypingUsers([]);
    setReplyingTo(null);
    setActionFeedback(null);
  };

  const handleDraftChange = (value) => {
    setDraft(value);
    if (!isApiMode || !isAuthenticated || !activeRoomId || !isConnected) return;

    const now = Date.now();
    if (value.trim() && now - lastTypingSentRef.current >= 1600) {
      lastTypingSentRef.current = now;
      sendSocketMessage({ type: 'TYPING_START', roomId: activeRoomId });
    } else if (!value.trim()) {
      sendSocketMessage({ type: 'TYPING_STOP', roomId: activeRoomId });
    }
  };

  const handleSend = async (e) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || isSending || !activeRoomId || !canSendInRoom) return;

    setIsSending(true);
    setActionFeedback(null);
    try {
      if (isConnected) {
        sendSocketMessage({ type: 'TYPING_STOP', roomId: activeRoomId });
      }

      const res = await postFanMessage({
        roomId: activeRoomId,
        content: text,
        message: text,
        parentMessage: replyingTo?.id || null,
        user: user?.name || 'Cricket Fan',
        team: user?.favoriteTeam || 'IND',
        badge: user?.role === 'ADMIN' ? 'Admin' : 'Verified Fan',
      });

      const createdMsg = res?.message || res;
      if (createdMsg) {
        if (res?.moderation?.decision === 'FLAG') {
          setActionFeedback({
            type: 'warning',
            text: 'Your message was queued for moderator review before public display.',
          });
        } else {
          setLiveMessagesByRoom((prev) => ({
            ...prev,
            [activeRoomId]: mergeMessagesById(prev[activeRoomId] || [], [
              createdMsg,
            ]),
          }));
        }
      }

      setDraft('');
      setReplyingTo(null);

      requestAnimationFrame(() => {
        if (messagesContainerRef.current) {
          messagesContainerRef.current.scrollTop =
            messagesContainerRef.current.scrollHeight;
        }
      });
    } catch (err) {
      setActionFeedback({
        type: 'error',
        text: err?.message || 'Unable to send message right now.',
      });
    } finally {
      setIsSending(false);
    }
  };

  const handleLoadOlder = async () => {
    if (!activeRoomId || !nextCursor || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const container = messagesContainerRef.current;
      const prevScrollHeight = container?.scrollHeight || 0;
      const older = await fetchOlderRoomMessages(activeRoomId, {
        cursor: nextCursor,
        limit: 30,
      });
      setOlderByRoom((prev) => ({
        ...prev,
        [activeRoomId]: mergeMessagesById(
          older?.messages || [],
          prev[activeRoomId] || []
        ),
      }));
      setCursorOverrideByRoom((prev) => ({
        ...prev,
        [activeRoomId]: {
          nextCursor: older?.nextCursor || null,
          hasMore: Boolean(older?.hasMore),
        },
      }));

      requestAnimationFrame(() => {
        if (container) {
          const delta = container.scrollHeight - prevScrollHeight;
          container.scrollTop = Math.max(0, delta);
        }
      });
    } catch (err) {
      setActionFeedback({
        type: 'error',
        text: err?.message || 'Failed to load older messages.',
      });
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleEdit = async (messageId, nextContent) => {
    try {
      const res = await editFanMessage(messageId, nextContent);
      if (res?.message && activeRoomId) {
        setLiveMessagesByRoom((prev) => ({
          ...prev,
          [activeRoomId]: mergeMessagesById(prev[activeRoomId] || [], [
            res.message,
          ]),
        }));
      }
    } catch (err) {
      setActionFeedback({
        type: 'error',
        text: err?.message || 'Could not edit message.',
      });
    }
  };

  const handleDelete = async (messageId) => {
    try {
      const res = await deleteFanMessage(messageId);
      if (res?.message && activeRoomId) {
        setLiveMessagesByRoom((prev) => ({
          ...prev,
          [activeRoomId]: mergeMessagesById(prev[activeRoomId] || [], [
            res.message,
          ]),
        }));
      }
    } catch (err) {
      setActionFeedback({
        type: 'error',
        text: err?.message || 'Could not delete message.',
      });
    }
  };

  const handleToggleReaction = async (messageId, reactionType, alreadyReacted) => {
    if (!isApiMode || !isAuthenticated || !activeRoomId) return;
    try {
      const res = alreadyReacted
        ? await removeChatReaction(messageId, reactionType)
        : await addChatReaction(messageId, reactionType);

      if (res?.reactionsSummary) {
        const baseMsg = messages.find((m) => String(m.id) === String(messageId));
        if (baseMsg) {
          setLiveMessagesByRoom((prev) => ({
            ...prev,
            [activeRoomId]: mergeMessagesById(prev[activeRoomId] || [], [
              { ...baseMsg, reactionsSummary: res.reactionsSummary },
            ]),
          }));
        }
      }
      setUserReactionsMap((prev) => {
        const current = new Set(prev[messageId] || []);
        if (alreadyReacted) current.delete(reactionType);
        else current.add(reactionType);
        return { ...prev, [messageId]: Array.from(current) };
      });
    } catch (err) {
      setActionFeedback({
        type: 'error',
        text: err?.message || 'Could not update reaction.',
      });
    }
  };

  const handleReport = async (messageId, { reason, description }) => {
    try {
      await reportChatMessageApi(messageId, { reason, description });
      setActionFeedback({
        type: 'success',
        text: 'Report submitted to moderators. Thank you for keeping chat respectful.',
      });
      if (isModeratorOrAdmin) loadModerationQueue();
    } catch (err) {
      setActionFeedback({
        type: 'error',
        text: err?.message || 'Unable to report message.',
      });
    }
  };

  const handlePollVote = async (pollId, selectedOption) => {
    if (!isAuthenticated || votingPollId || !activeRoomId) return;
    setVotingPollId(pollId);
    try {
      const res = await voteChatPollApi(pollId, selectedOption);
      if (res?.poll) {
        setPollsOverrideByRoom((prev) => {
          const baseList = prev[activeRoomId] || data?.polls || [];
          return {
            ...prev,
            [activeRoomId]: baseList.map((p) =>
              p.id === res.poll.id
                ? { ...res.poll, userVote: res.userVote }
                : p
            ),
          };
        });
      }
    } catch (err) {
      setActionFeedback({
        type: 'error',
        text: err?.message || 'Unable to submit poll vote.',
      });
    } finally {
      setVotingPollId(null);
    }
  };

  const wrapModAction = async (fn, successMsg) => {
    try {
      await fn();
      setActionFeedback({ type: 'success', text: successMsg });
      await loadModerationQueue();
    } catch (err) {
      setActionFeedback({
        type: 'error',
        text: err?.message || 'Moderator action failed.',
      });
    }
  };

  const roomDisplayTitle =
    activeRoom?.name || activeRoom?.label || 'General Cricket Lounge';
  const roomDisplayDesc =
    activeRoom?.description || 'Discuss every moment of the match.';

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-pink-200 bg-gradient-to-r from-pink-50/80 via-white to-sky-50/70 p-6 shadow-soft">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="live" pulse>
              <Radio className="h-3 w-3" aria-hidden="true" />
              Live Fan Zone
            </Badge>
            <Badge variant={isConnected ? 'primary' : 'ocean'}>
              <Wifi className="h-3 w-3" aria-hidden="true" />
              {connectionLabel}
            </Badge>
            {activeRoom?.isReadOnly && (
              <Badge variant="neutral">
                <Lock className="h-3 w-3" aria-hidden="true" />
                Read Only
              </Badge>
            )}
          </div>
          <h1 className="font-display text-2xl font-extrabold text-[#0F172A] sm:text-3xl">
            Cricket{' '}
            <span className="editorial-italic text-3xl text-[#E11D48] sm:text-4xl">
              Fan Zone
            </span>
          </h1>
          <p className="text-sm text-[#475569]">
            {roomDisplayTitle} • {roomDisplayDesc}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isModeratorOrAdmin && (
            <Badge variant="warning">
              <Shield className="h-3 w-3" aria-hidden="true" />
              Moderator View
            </Badge>
          )}
          <div className="inline-flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-bold text-[#16A34A]">
            <Users className="h-4 w-4" aria-hidden="true" />
            <span className="font-mono tabular-nums">
              {onlineCount.toLocaleString()}
            </span>
            <span>fans online</span>
          </div>
        </div>
      </header>

      {/* Main Responsive Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Room Sidebar / Switcher */}
        <aside
          aria-label="Chat rooms"
          className="space-y-3 lg:col-span-3"
        >
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-sm font-extrabold text-[#0F172A]">
                Discussion Rooms
              </h2>
              <Badge variant="neutral">{rooms.length}</Badge>
            </div>
            <div
              role="tablist"
              aria-label="Select Fan Zone room"
              className="flex flex-row gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-x-visible"
            >
              {rooms.map((room) => {
                const rId = String(room.id || room._id);
                const active = rId === activeRoomId;
                const badgeCfg =
                  ROOM_TYPE_BADGE[room.type] || ROOM_TYPE_BADGE.GENERAL_FAN_ZONE;
                return (
                  <button
                    key={rId}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleRoomSelect(rId)}
                    className={`min-w-[200px] shrink-0 rounded-2xl border p-3 text-left transition-all lg:min-w-0 ${
                      active
                        ? 'border-[#E11D48] bg-rose-50/70 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant={badgeCfg.variant} className="text-[10px]">
                        {badgeCfg.label}
                      </Badge>
                      <span className="font-mono text-[11px] font-semibold tabular-nums text-[#64748B]">
                        {room.onlineCount ?? 0} online
                      </span>
                    </div>
                    <p
                      className={`mt-1.5 font-display text-xs font-bold ${
                        active ? 'text-[#E11D48]' : 'text-[#0F172A]'
                      }`}
                    >
                      {room.name || room.label}
                    </p>
                  </button>
                );
              })}
            </div>
          </Card>

          <div className="hidden lg:block">
            <FanPollsCard
              polls={polls}
              user={user}
              votingPollId={votingPollId}
              onVote={handlePollVote}
            />
          </div>
        </aside>

        {/* Center Chat Feed */}
        <section className="space-y-4 lg:col-span-6">
          {isUserRestricted && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-xs text-rose-900"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div>
                <p className="font-bold">
                  {chatStatus.chatStatus === 'SUSPENDED'
                    ? 'Chat privileges suspended'
                    : 'Temporary chat mute active'}
                </p>
                <p className="mt-0.5">
                  {chatStatus.moderationReason || 'Contact a moderator for details.'}
                  {chatStatus.mutedUntil &&
                    ` (Expires ${new Date(chatStatus.mutedUntil).toLocaleString()})`}
                </p>
              </div>
            </div>
          )}

          {actionFeedback && (
            <div
              role="status"
              className={`flex items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-xs font-medium ${
                actionFeedback.type === 'error'
                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                  : actionFeedback.type === 'warning'
                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              <span>{actionFeedback.text}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setActionFeedback(null)}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          <Card className="flex h-[580px] flex-col overflow-hidden">
            {/* Pinned Announcements */}
            {pinnedAnnouncements.length > 0 && (
              <div className="border-b border-sky-200 bg-sky-50/70 px-4 py-2.5 text-xs text-sky-900">
                <span className="font-bold">Pinned:</span>{' '}
                {pinnedAnnouncements[pinnedAnnouncements.length - 1].content}
              </div>
            )}

            {/* Message Feed */}
            <div
              ref={messagesContainerRef}
              className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-5"
            >
              {hasMore && (
                <div className="flex justify-center pb-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={handleLoadOlder}
                    disabled={loadingOlder}
                  >
                    <History className="h-3.5 w-3.5" aria-hidden="true" />
                    {loadingOlder ? 'Loading history...' : 'Load older messages'}
                  </Button>
                </div>
              )}

              {messages.length === 0 ? (
                <EmptyState
                  icon={MessageSquare}
                  title="No messages yet"
                  description="Start the match conversation below."
                />
              ) : (
                messages.map((msg) => (
                  <FanChatMessageItem
                    key={msg.id}
                    msg={msg}
                    currentUser={user}
                    userReactions={userReactionsMap[msg.id] || []}
                    canInteract={Boolean(isApiMode && isAuthenticated)}
                    onReply={(m) => setReplyingTo(m)}
                    onEdit={handleEdit}
                    onDelete={handleDelete}
                    onToggleReaction={handleToggleReaction}
                    onReport={handleReport}
                    onModHide={(id) =>
                      wrapModAction(
                        () => hideAdminChatMessageApi(id),
                        'Message hidden from public view.'
                      )
                    }
                  />
                ))
              )}
            </div>

            {/* Typing Indicator */}
            {typingUsers.length > 0 && (
              <div className="border-t border-slate-100 bg-slate-50/80 px-4 py-1.5 text-xs italic text-[#64748B]">
                {typingUsers.length === 1
                  ? `${typingUsers[0].username} is typing...`
                  : `${typingUsers.length} fans are typing...`}
              </div>
            )}

            {/* Reply Preview Bar */}
            {replyingTo && (
              <div className="flex items-center justify-between gap-2 border-t border-sky-200 bg-sky-50 px-4 py-2 text-xs text-sky-900">
                <div className="flex items-center gap-2 truncate">
                  <CornerUpLeft className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    Replying to{' '}
                    <strong>{replyingTo.sender?.name || 'Fan'}</strong>:{' '}
                    {replyingTo.content}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Cancel reply"
                  onClick={() => setReplyingTo(null)}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* Composer */}
            {isApiMode && !isAuthenticated ? (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-[#F8FAFC] p-4 text-xs text-[#475569]">
                <span>
                  Sign in to post messages, react, and vote in live match polls.
                </span>
                <Link
                  to="/login"
                  className="rounded-xl bg-[#16A34A] px-4 py-2 font-bold text-white transition hover:bg-emerald-700"
                >
                  Sign In to Chat
                </Link>
              </div>
            ) : (
              <form
                onSubmit={handleSend}
                className="space-y-2 border-t border-slate-200 bg-white p-4"
              >
                <div className="flex items-end gap-3">
                  <label htmlFor="fan-chat-input" className="sr-only">
                    Write a message to the Fan Zone
                  </label>
                  <textarea
                    id="fan-chat-input"
                    rows={2}
                    maxLength={MAX_MESSAGE_LENGTH}
                    disabled={!canSendInRoom || isSending}
                    value={draft}
                    onChange={(e) => handleDraftChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    placeholder={
                      activeRoom?.isReadOnly
                        ? 'This room is currently read-only.'
                        : isUserRestricted
                          ? 'Posting is restricted on your account.'
                          : `Share your take in ${roomDisplayTitle}... (Use @username to mention)`
                    }
                    className="flex-1 resize-none rounded-xl border border-slate-200 bg-[#F4F7FB] px-3.5 py-2 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#0284C7] focus:bg-white focus:outline-none disabled:opacity-60"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    disabled={!draft.trim() || !canSendInRoom || isSending}
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>{isSending ? 'Sending...' : 'Send'}</span>
                  </Button>
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                  <span>Enter to send • Shift+Enter for new line</span>
                  <span className="font-mono tabular-nums">
                    {draft.length} / {MAX_MESSAGE_LENGTH}
                  </span>
                </div>
              </form>
            )}
          </Card>
        </section>

        {/* Right Sidebar: Mobile Polls + Moderator Dashboard */}
        <aside className="space-y-4 lg:col-span-3">
          <div className="lg:hidden">
            <FanPollsCard
              polls={polls}
              user={user}
              votingPollId={votingPollId}
              onVote={handlePollVote}
            />
          </div>

          {isModeratorOrAdmin && isApiMode ? (
            <FanModerationPanel
              activeRoomId={activeRoomId}
              queue={modQueue}
              isLoading={modLoading}
              onRefresh={loadModerationQueue}
              onHideMessage={(id, opts) =>
                wrapModAction(
                  () => hideAdminChatMessageApi(id, opts),
                  'Message hidden.'
                )
              }
              onRestoreMessage={(id) =>
                wrapModAction(
                  () => restoreAdminChatMessageApi(id),
                  'Message restored.'
                )
              }
              onDeleteMessage={(id, opts) =>
                wrapModAction(
                  () => deleteAdminChatMessageApi(id, opts),
                  'Message deleted.'
                )
              }
              onDismissReport={(repId) =>
                wrapModAction(
                  () => dismissAdminChatReportApi(repId),
                  'Report dismissed.'
                )
              }
              onMuteUser={(uid) =>
                wrapModAction(
                  () =>
                    muteAdminChatUserApi(uid, {
                      durationMinutes: 30,
                      reason: 'Muted from Fan Zone moderation panel',
                    }),
                  'User muted for 30 minutes.'
                )
              }
              onSuspendUser={(uid) =>
                wrapModAction(
                  () =>
                    suspendAdminChatUserApi(uid, {
                      reason: 'Suspended from Fan Zone moderation panel',
                    }),
                  'User chat privileges suspended.'
                )
              }
              onCreatePoll={(payload) =>
                wrapModAction(
                  async () => {
                    const res = await createAdminChatPollApi(payload);
                    if (res?.poll && activeRoomId) {
                      setPollsOverrideByRoom((prev) => {
                        const baseList = prev[activeRoomId] || data?.polls || [];
                        return {
                          ...prev,
                          [activeRoomId]: [res.poll, ...baseList],
                        };
                      });
                    }
                  },
                  'Live poll launched in room!'
                )
              }
            />
          ) : (
            <Card className="p-5">
              <h2 className="font-display text-sm font-extrabold text-[#0F172A]">
                Matchroom Guidelines
              </h2>
              <ul className="mt-2.5 space-y-2 text-xs text-[#475569]">
                <li>• Keep banter spirited and respectful toward all fans.</li>
                <li>• Avoid personal info, spam links, or flooded messages.</li>
                <li>• Mention fellow supporters with <code className="text-[#0284C7]">@username</code>.</li>
                <li>• Flag abusive posts so moderators can review quickly.</li>
              </ul>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}
