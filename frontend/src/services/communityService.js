import { apiRequest, getAuthToken, isBackendConfigured } from './apiClient';
import {
  MOCK_AI_DEFAULT_RESPONSE,
  MOCK_AI_RESPONSES,
  MOCK_AI_SUGGESTIONS,
  MOCK_FAN_CHAT_BY_ROOM,
  MOCK_FAN_ROOMS,
  MOCK_LEADERBOARD,
  MOCK_PREDICTION_HIGHLIGHT,
  MOCK_PREDICTION_HISTORY,
  MOCK_USER_PROFILE,
} from './mockData';
import { delayWithSignal } from './serviceUtils';

export const BUCKET_LABEL_MAP = {
  '0_5': '0–5 Runs',
  '6_10': '6–10 Runs',
  '11_PLUS': '11+ Runs',
  '0-5': '0–5 Runs',
  '6-10': '6–10 Runs',
  '11+': '11+ Runs',
};

export function formatBucketLabel(bucket) {
  return BUCKET_LABEL_MAP[bucket] || bucket || '—';
}

export function formatHistoryEntry(pred) {
  const round = pred.round || {};
  const match = pred.match || {};
  return {
    id: String(pred._id || pred.id),
    roundId: round._id ? String(round._id) : String(pred.round || ''),
    match: match.shortTitle || match.title || pred.match || 'Live Match',
    over: `Over ${round.overNumber ?? pred.overNumber ?? '—'}`,
    pick: formatBucketLabel(pred.selectedBucket || pred.pick),
    selectedBucket: pred.selectedBucket || null,
    actual:
      round.actualRuns !== null && round.actualRuns !== undefined
        ? `${round.actualRuns} runs (${formatBucketLabel(round.actualBucket)})`
        : pred.status === 'VOID'
          ? 'Voided'
          : 'Pending',
    status: pred.status || 'ACTIVE',
    points:
      pred.status === 'WON'
        ? `+${pred.pointsAwarded} pts`
        : pred.status === 'LOST' || pred.status === 'VOID'
          ? '0 pts'
          : 'Pending',
    pointsAwarded: pred.pointsAwarded ?? 0,
  };
}

export async function fetchActivePredictionRounds(matchId, { signal } = {}) {
  return apiRequest(`/predictions/matches/${encodeURIComponent(matchId)}/active`, {
    signal,
  });
}

export async function fetchPredictionRound(roundId, { signal } = {}) {
  return apiRequest(`/predictions/rounds/${encodeURIComponent(roundId)}`, {
    signal,
  });
}

export async function fetchMyRoundPrediction(roundId, { signal } = {}) {
  if (!getAuthToken()) return null;
  const res = await apiRequest(
    `/predictions/rounds/${encodeURIComponent(roundId)}/my-prediction`,
    { signal }
  );
  return res?.prediction || null;
}

export async function submitPredictionToRound(
  roundId,
  { selectedBucket, isEdit = false },
  { signal } = {}
) {
  return apiRequest(
    `/predictions/rounds/${encodeURIComponent(roundId)}/submit`,
    {
      method: isEdit ? 'PUT' : 'POST',
      body: JSON.stringify({ selectedBucket }),
      signal,
    }
  );
}

export async function fetchMyPredictionHistory({ page = 1, limit = 20, signal } = {}) {
  if (!getAuthToken()) {
    return { predictions: [], pagination: { page: 1, limit, total: 0, totalPages: 1 } };
  }
  return apiRequest(`/predictions/me/history?page=${page}&limit=${limit}`, {
    signal,
  });
}

export async function fetchMyPredictionStats({ signal } = {}) {
  if (!getAuthToken()) {
    return {
      points: 0,
      totalPredictions: 0,
      correctPredictions: 0,
      settledPredictions: 0,
      accuracyPercentage: 0,
      currentStreak: 0,
      longestStreak: 0,
    };
  }
  const data = await apiRequest('/predictions/me/stats', { signal });
  return data?.stats;
}

export async function fetchPredictionsOverview({ matchId = null, signal } = {}) {
  if (isBackendConfigured()) {
    const [liveData, allMatchesData] = await Promise.all([
      apiRequest('/matches/live', { signal }).catch(() => ({ matches: [] })),
      apiRequest('/matches?limit=8', { signal }).catch(() => ({ matches: [] })),
    ]);

    const candidateMatches = liveData?.matches?.length
      ? liveData.matches
      : allMatchesData?.matches || [];

    let targetMatchId = matchId;
    let matchMeta =
      candidateMatches.find((m) => String(m._id) === String(matchId)) || null;
    let preloadedActiveData = null;

    if (!targetMatchId && candidateMatches.length > 0) {
      const checks = await Promise.all(
        candidateMatches.slice(0, 6).map(async (m) => {
          const mId = String(m._id);
          const active = await fetchActivePredictionRounds(mId, { signal }).catch(
            () => null
          );
          const rounds = active?.rounds || [];
          const hasOpen = rounds.some((r) => r.status === 'OPEN');
          const hasLocked = rounds.some((r) => r.status === 'LOCKED');
          return { m, mId, active, hasOpen, hasLocked, hasAny: rounds.length > 0 };
        })
      );

      const best =
        checks.find((c) => c.hasOpen) ||
        checks.find((c) => c.hasLocked) ||
        checks.find((c) => c.hasAny) ||
        checks[0];

      if (best) {
        targetMatchId = best.mId;
        matchMeta = best.m;
        preloadedActiveData = best.active;
      }
    }

    if (!targetMatchId) {
      return {
        mode: 'live',
        match: null,
        matches: candidateMatches,
        rounds: [],
        activeRound: null,
        myPrediction: null,
        stats: getAuthToken() ? await fetchMyPredictionStats({ signal }) : null,
        history: getAuthToken()
          ? ((await fetchMyPredictionHistory({ signal })).predictions || []).map(
              formatHistoryEntry
            )
          : [],
      };
    }

    const activeData =
      preloadedActiveData ||
      (await fetchActivePredictionRounds(targetMatchId, { signal }));
    const matchInfo = activeData?.match || matchMeta;
    const rounds = activeData?.rounds || [];
    const primaryRound =
      rounds.find((r) => r.status === 'OPEN') ||
      rounds.find((r) => r.status === 'LOCKED') ||
      rounds[0] ||
      null;

    const isSignedIn = Boolean(getAuthToken());
    const [myPrediction, stats, historyRes] = await Promise.all([
      primaryRound && isSignedIn
        ? fetchMyRoundPrediction(primaryRound.id || primaryRound._id, { signal }).catch(
            () => null
          )
        : Promise.resolve(null),
      isSignedIn ? fetchMyPredictionStats({ signal }).catch(() => null) : Promise.resolve(null),
      isSignedIn
        ? fetchMyPredictionHistory({ signal }).catch(() => ({ predictions: [] }))
        : Promise.resolve({ predictions: [] }),
    ]);

    return {
      mode: 'live',
      match: matchInfo,
      matches: candidateMatches,
      rounds,
      activeRound: primaryRound,
      myPrediction,
      stats: stats || {
        points: 0,
        totalPredictions: 0,
        correctPredictions: 0,
        settledPredictions: 0,
        accuracyPercentage: 0,
        currentStreak: 0,
        longestStreak: 0,
      },
      history: (historyRes?.predictions || []).map(formatHistoryEntry),
    };
  }

  await delayWithSignal(160, signal);
  return {
    mode: 'mock',
    activeRound: structuredClone(MOCK_PREDICTION_HIGHLIGHT),
    history: structuredClone(MOCK_PREDICTION_HISTORY),
    userPoints: MOCK_USER_PROFILE.points,
    streak: MOCK_USER_PROFILE.currentStreak,
    stats: {
      points: MOCK_USER_PROFILE.points,
      totalPredictions: MOCK_USER_PROFILE.totalPredictions || 24,
      correctPredictions: MOCK_USER_PROFILE.correctPredictions || 18,
      settledPredictions: MOCK_USER_PROFILE.totalPredictions || 24,
      accuracyPercentage: 75,
      currentStreak: MOCK_USER_PROFILE.currentStreak,
      longestStreak: MOCK_USER_PROFILE.bestStreak || 7,
    },
  };
}

export async function submitPrediction(
  { roundId, matchTitle, overNumber, pick, selectedBucket, isEdit = false },
  { signal } = {}
) {
  if (isBackendConfigured() && roundId) {
    return submitPredictionToRound(
      roundId,
      { selectedBucket: selectedBucket || pick, isEdit },
      { signal }
    );
  }

  await delayWithSignal(160, signal);
  return {
    id: `pred-live-${Date.now()}`,
    match: matchTitle,
    over: `Over ${overNumber}`,
    pick,
    actual: 'Pending',
    status: 'LOCKED',
    points: 'Pending',
  };
}

export async function fetchTournamentsList({ signal } = {}) {
  if (!isBackendConfigured()) return [];
  const res = await apiRequest('/tournaments', { signal });
  return res?.tournaments || [];
}

export async function fetchAchievementsCatalogue({ signal } = {}) {
  if (!isBackendConfigured()) return [];
  const res = await apiRequest('/achievements', { signal });
  return res?.achievements || [];
}

export async function fetchMyLeaderboardProfile({ signal } = {}) {
  if (!isBackendConfigured() || !getAuthToken()) return null;
  return apiRequest('/leaderboard/me', { signal });
}

export async function fetchLeaderboard(
  {
    category = 'GLOBAL',
    page = 1,
    limit = 20,
    weekOffset = 0,
    monthOffset = 0,
    tournamentId = null,
    matchId = null,
  } = {},
  { signal } = {}
) {
  if (isBackendConfigured()) {
    const isSignedIn = Boolean(getAuthToken());

    const [tournaments, matchesRes, publicAchievements, myProfile] =
      await Promise.all([
        fetchTournamentsList({ signal }).catch(() => []),
        apiRequest('/matches?limit=12', { signal }).catch(() => ({
          matches: [],
        })),
        fetchAchievementsCatalogue({ signal }).catch(() => []),
        isSignedIn
          ? fetchMyLeaderboardProfile({ signal }).catch(() => null)
          : Promise.resolve(null),
      ]);

    const matches = matchesRes?.matches || [];
    const selectedTournamentId =
      tournamentId || tournaments[0]?._id || null;
    const selectedMatchId = matchId || matches[0]?._id || null;

    let endpoint = `/leaderboard/global?page=${page}&limit=${limit}`;
    if (category === 'WEEKLY') {
      endpoint = `/leaderboard/weekly?page=${page}&limit=${limit}&weekOffset=${weekOffset}`;
    } else if (category === 'MONTHLY') {
      endpoint = `/leaderboard/monthly?page=${page}&limit=${limit}&monthOffset=${monthOffset}`;
    } else if (category === 'TOURNAMENT' && selectedTournamentId) {
      endpoint = `/leaderboard/tournament/${encodeURIComponent(selectedTournamentId)}?page=${page}&limit=${limit}`;
    } else if (category === 'MATCH' && selectedMatchId) {
      endpoint = `/leaderboard/match/${encodeURIComponent(selectedMatchId)}?page=${page}&limit=${limit}`;
    }

    const skipQuery =
      (category === 'TOURNAMENT' && !selectedTournamentId) ||
      (category === 'MATCH' && !selectedMatchId);

    const board = skipQuery
      ? {
          entries: [],
          podium: [],
          myEntry: null,
          pagination: { page: 1, limit, total: 0, totalPages: 1 },
        }
      : await apiRequest(endpoint, { signal });

    const achievements =
      myProfile?.achievements?.achievements ||
      publicAchievements.map((a) => ({
        id: String(a._id),
        code: a.code,
        title: a.title,
        description: a.description,
        category: a.category,
        icon: a.icon,
        rarity: a.rarity,
        conditionConfig: a.conditionConfig,
        unlocked: false,
        unlockedAt: null,
      }));

    return {
      mode: 'live',
      category,
      entries: board.entries || [],
      podium: board.podium || [],
      myEntry: board.myEntry || null,
      pagination: board.pagination || {
        page,
        limit,
        total: (board.entries || []).length,
        totalPages: 1,
      },
      windowStart: board.windowStart || null,
      windowEnd: board.windowEnd || null,
      tournament: board.tournament || null,
      match: board.match || null,
      tournaments,
      matches,
      selectedTournamentId,
      selectedMatchId,
      myProfile: myProfile?.user || null,
      achievements,
      recentPerformance: (myProfile?.recentPerformance || []).map(
        formatHistoryEntry
      ),
    };
  }

  await delayWithSignal(160, signal);
  const mockEntries = structuredClone(MOCK_LEADERBOARD).map((item, idx) => ({
    rank: item.rank ?? idx + 1,
    userId: `mock-u-${idx + 1}`,
    username: (item.handle || '@fan').replace(/^@/, ''),
    displayName: item.name,
    handle: item.handle,
    avatar: '',
    points: item.points,
    accuracyPercentage: item.accuracy,
    correctPredictions: item.correctPredictions || 18,
    settledPredictions: 24,
    currentStreak: item.streak,
    longestStreak: item.streak,
    achievementsCount: 3,
    badge: item.badge,
    team: item.team,
  }));

  return {
    mode: 'mock',
    category,
    entries: mockEntries,
    podium: mockEntries.slice(0, 3),
    myEntry: null,
    pagination: {
      page: 1,
      limit: 20,
      total: mockEntries.length,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: false,
    },
    tournaments: [],
    matches: [],
    selectedTournamentId: null,
    selectedMatchId: null,
    myProfile: null,
    achievements: [],
    recentPerformance: structuredClone(MOCK_PREDICTION_HISTORY),
  };
}

export async function fetchFanChatFeed(
  roomId = null,
  { limit = 30, signal } = {}
) {
  if (isBackendConfigured()) {
    const roomsRes = await apiRequest('/chat/rooms', { signal });
    const rooms = roomsRes?.rooms || [];
    const activeRoom =
      (roomId && rooms.find((r) => String(r.id || r._id) === String(roomId))) ||
      rooms[0] ||
      null;

    if (!activeRoom) {
      return {
        mode: 'api',
        rooms: [],
        activeRoom: null,
        onlineCount: 0,
        messages: [],
        nextCursor: null,
        hasMore: false,
        polls: [],
        chatStatus: null,
      };
    }

    const activeId = String(activeRoom.id || activeRoom._id);
    const [msgRes, pollsRes, myStatusRes] = await Promise.all([
      apiRequest(`/chat/rooms/${encodeURIComponent(activeId)}/messages?limit=${limit}`, {
        signal,
      }),
      apiRequest(`/chat/rooms/${encodeURIComponent(activeId)}/polls`, {
        signal,
      }).catch(() => ({ polls: [] })),
      getAuthToken()
        ? apiRequest('/chat/me/status', { signal }).catch(() => null)
        : Promise.resolve(null),
    ]);

    return {
      mode: 'api',
      rooms,
      activeRoom: {
        ...activeRoom,
        id: activeId,
      },
      onlineCount: activeRoom.onlineCount ?? 0,
      messages: msgRes?.messages || [],
      nextCursor: msgRes?.nextCursor || null,
      hasMore: Boolean(msgRes?.hasMore),
      polls: pollsRes?.polls || [],
      chatStatus: myStatusRes?.status || null,
    };
  }

  await delayWithSignal(160, signal);
  const fallbackId = roomId || MOCK_FAN_ROOMS[0]?.id;
  const room =
    MOCK_FAN_ROOMS.find((r) => r.id === fallbackId) || MOCK_FAN_ROOMS[0];
  const rawMessages = MOCK_FAN_CHAT_BY_ROOM[room.id] || [];
  const normalizedMock = rawMessages.map((m) => ({
    id: m.id,
    roomId: room.id,
    sender: {
      id: m.id,
      name: m.user,
      username: m.user.toLowerCase().replace(/\s+/g, '_'),
      favoriteTeam: m.team || '',
      role: m.badge === 'Moderator' ? 'MODERATOR' : 'USER',
    },
    content: m.message,
    messageType: 'TEXT',
    status: 'ACTIVE',
    reactionsSummary: { LIKE: 0, LOVE: 0, LAUGH: 0, FIRE: 0, SAD: 0, WOW: 0 },
    createdAt: new Date().toISOString(),
    timestampLabel: m.timestamp,
  }));

  return {
    mode: 'mock',
    rooms: structuredClone(MOCK_FAN_ROOMS),
    activeRoom: structuredClone(room),
    onlineCount: room.onlineCount,
    messages: normalizedMock,
    nextCursor: null,
    hasMore: false,
    polls: [],
    chatStatus: null,
  };
}

export async function fetchOlderRoomMessages(
  roomId,
  { cursor, limit = 30, signal } = {}
) {
  const query = new URLSearchParams();
  if (cursor) query.set('cursor', cursor);
  query.set('limit', String(limit));
  return apiRequest(
    `/chat/rooms/${encodeURIComponent(roomId)}/messages?${query.toString()}`,
    { signal }
  );
}

export async function postFanMessage(
  { roomId, content, message, parentMessage = null, messageType = 'TEXT', user, team, badge },
  { signal } = {}
) {
  const textContent = (content ?? message ?? '').trim();
  if (isBackendConfigured() && roomId) {
    return apiRequest(`/chat/rooms/${encodeURIComponent(roomId)}/messages`, {
      method: 'POST',
      body: JSON.stringify({
        content: textContent,
        parentMessage,
        messageType,
      }),
      signal,
    });
  }

  await delayWithSignal(120, signal);
  const now = new Date();
  return {
    id: `msg-${Date.now()}`,
    user,
    team,
    badge,
    message: textContent,
    timestamp: now.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    }),
  };
}

export async function editFanMessage(messageId, content, { signal } = {}) {
  return apiRequest(`/chat/messages/${encodeURIComponent(messageId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ content }),
    signal,
  });
}

export async function deleteFanMessage(messageId, { signal } = {}) {
  return apiRequest(`/chat/messages/${encodeURIComponent(messageId)}`, {
    method: 'DELETE',
    signal,
  });
}

export async function addChatReaction(messageId, reactionType, { signal } = {}) {
  return apiRequest(`/chat/messages/${encodeURIComponent(messageId)}/reactions`, {
    method: 'POST',
    body: JSON.stringify({ reactionType }),
    signal,
  });
}

export async function removeChatReaction(messageId, reactionType, { signal } = {}) {
  return apiRequest(
    `/chat/messages/${encodeURIComponent(messageId)}/reactions/${encodeURIComponent(reactionType)}`,
    {
      method: 'DELETE',
      signal,
    }
  );
}

export async function reportChatMessageApi(
  messageId,
  { reason, description = '' },
  { signal } = {}
) {
  return apiRequest(`/chat/messages/${encodeURIComponent(messageId)}/report`, {
    method: 'POST',
    body: JSON.stringify({ reason, description }),
    signal,
  });
}

export async function voteChatPollApi(pollId, selectedOption, { signal } = {}) {
  return apiRequest(`/chat/polls/${encodeURIComponent(pollId)}/vote`, {
    method: 'POST',
    body: JSON.stringify({ selectedOption }),
    signal,
  });
}

export async function fetchChatModerationQueue({ signal } = {}) {
  const [reportsRes, flaggedRes, logsRes] = await Promise.all([
    apiRequest('/admin/chat/reports', { signal }),
    apiRequest('/admin/chat/flagged', { signal }),
    apiRequest('/admin/chat/audit-logs', { signal }).catch(() => ({ logs: [] })),
  ]);
  return {
    reports: reportsRes?.reports || [],
    flagged: flaggedRes?.messages || [],
    logs: logsRes?.logs || [],
  };
}

export async function createAdminChatPollApi(payload, { signal } = {}) {
  return apiRequest('/admin/chat/polls', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export async function hideAdminChatMessageApi(
  messageId,
  { reason = 'Hidden by moderator', reportId } = {},
  { signal } = {}
) {
  return apiRequest(`/admin/chat/messages/${encodeURIComponent(messageId)}/hide`, {
    method: 'POST',
    body: JSON.stringify({ reason, ...(reportId ? { reportId } : {}) }),
    signal,
  });
}

export async function restoreAdminChatMessageApi(
  messageId,
  { reason = 'Restored by moderator' } = {},
  { signal } = {}
) {
  return apiRequest(
    `/admin/chat/messages/${encodeURIComponent(messageId)}/restore`,
    {
      method: 'POST',
      body: JSON.stringify({ reason }),
      signal,
    }
  );
}

export async function deleteAdminChatMessageApi(
  messageId,
  { reason = 'Deleted by moderator', reportId } = {},
  { signal } = {}
) {
  return apiRequest(`/admin/chat/messages/${encodeURIComponent(messageId)}`, {
    method: 'DELETE',
    body: JSON.stringify({ reason, ...(reportId ? { reportId } : {}) }),
    signal,
  });
}

export async function dismissAdminChatReportApi(
  reportId,
  { reason = 'Dismissed by moderator' } = {},
  { signal } = {}
) {
  return apiRequest(`/admin/chat/reports/${encodeURIComponent(reportId)}/dismiss`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
    signal,
  });
}

export async function muteAdminChatUserApi(
  userId,
  { durationMinutes = 30, reason = 'Muted by moderator' } = {},
  { signal } = {}
) {
  return apiRequest(`/admin/chat/users/${encodeURIComponent(userId)}/mute`, {
    method: 'POST',
    body: JSON.stringify({ durationMinutes, reason }),
    signal,
  });
}

export async function unmuteAdminChatUserApi(
  userId,
  { reason = 'Unmuted by moderator' } = {},
  { signal } = {}
) {
  return apiRequest(`/admin/chat/users/${encodeURIComponent(userId)}/unmute`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
    signal,
  });
}

export async function suspendAdminChatUserApi(
  userId,
  { reason = 'Suspended by moderator' } = {},
  { signal } = {}
) {
  return apiRequest(`/admin/chat/users/${encodeURIComponent(userId)}/suspend`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
    signal,
  });
}

export const DEFAULT_AI_SUGGESTIONS = [
  'Summarize this match.',
  'Analyze the current innings.',
  'Who is performing best?',
  'Explain the last over.',
  'Identify the turning point.',
  'Compare both teams.',
];

export async function fetchAiAssistantInit({ matchId = null, signal } = {}) {
  if (isBackendConfigured()) {
    const [matchesRes, healthRes] = await Promise.all([
      apiRequest('/matches?limit=12', { signal }),
      apiRequest('/ai/health', { signal }).catch(() => null),
    ]);
    const matches = matchesRes?.matches || [];
    const activeMatch =
      (matchId && matches.find((m) => String(m._id || m.id) === String(matchId))) ||
      matches.find((m) => m.status === 'LIVE') ||
      matches[0] ||
      null;

    const selectedMatchId = activeMatch ? String(activeMatch._id || activeMatch.id) : null;
    let conversations = [];
    if (selectedMatchId && getAuthToken()) {
      const convRes = await apiRequest(
        `/ai/matches/${encodeURIComponent(selectedMatchId)}/conversations`,
        { signal }
      ).catch(() => ({ conversations: [] }));
      conversations = convRes?.conversations || [];
    }

    return {
      mode: 'api',
      suggestions: DEFAULT_AI_SUGGESTIONS,
      matches,
      selectedMatchId,
      aiHealth: healthRes,
      conversations,
    };
  }

  await delayWithSignal(140, signal);
  return {
    mode: 'mock',
    suggestions: structuredClone(MOCK_AI_SUGGESTIONS),
    matches: [],
    selectedMatchId: null,
    aiHealth: null,
    conversations: [],
  };
}

export async function askCricketAi(prompt, { signal } = {}) {
  await delayWithSignal(320, signal);
  const lower = prompt.toLowerCase();
  const matched = MOCK_AI_RESPONSES.find((entry) =>
    entry.keywords.some((kw) => lower.includes(kw))
  );
  return structuredClone(matched || MOCK_AI_DEFAULT_RESPONSE);
}

export async function askMatchAiQuestion(
  { matchId, question, conversationId = null },
  { signal } = {}
) {
  if (isBackendConfigured() && matchId) {
    return apiRequest(`/ai/matches/${encodeURIComponent(matchId)}/ask`, {
      method: 'POST',
      body: JSON.stringify({
        question,
        ...(conversationId ? { conversationId } : {}),
      }),
      signal,
    });
  }

  const mock = await askCricketAi(question, { signal });
  return {
    answer: {
      content: mock.answer,
      provider: 'mock-studio',
      model: 'offline-demo',
      status: 'COMPLETED',
      isFallback: false,
      sourceReferences: [],
    },
    conversation: null,
    authoritativeScore: null,
  };
}

export async function fetchMatchConversations(matchId, { signal } = {}) {
  if (!isBackendConfigured() || !getAuthToken() || !matchId) return [];
  const res = await apiRequest(
    `/ai/matches/${encodeURIComponent(matchId)}/conversations`,
    { signal }
  );
  return res?.conversations || [];
}

export async function fetchConversationById(conversationId, { signal } = {}) {
  const res = await apiRequest(
    `/ai/conversations/${encodeURIComponent(conversationId)}`,
    { signal }
  );
  return res?.conversation || null;
}

export async function deleteMatchConversation(conversationId, { signal } = {}) {
  return apiRequest(`/ai/conversations/${encodeURIComponent(conversationId)}`, {
    method: 'DELETE',
    signal,
  });
}

export async function fetchMatchAiCommentary(
  matchId,
  { style = null, limit = 20, signal } = {}
) {
  const params = new URLSearchParams();
  if (style) params.set('style', style);
  params.set('limit', String(limit));
  return apiRequest(
    `/ai/matches/${encodeURIComponent(matchId)}/commentary?${params.toString()}`,
    { signal }
  );
}

export async function generateMatchAiCommentary(
  matchId,
  { ballId = null, style = 'PROFESSIONAL', forceRegenerate = false } = {},
  { signal } = {}
) {
  return apiRequest(`/ai/matches/${encodeURIComponent(matchId)}/commentary/generate`, {
    method: 'POST',
    body: JSON.stringify({
      ...(ballId ? { ballId } : {}),
      style,
      forceRegenerate,
    }),
    signal,
  });
}

export async function fetchMatchAiSummary(
  matchId,
  { summaryType = 'CURRENT', signal } = {}
) {
  return apiRequest(
    `/ai/matches/${encodeURIComponent(matchId)}/summary?summaryType=${encodeURIComponent(summaryType)}`,
    { signal }
  );
}

export async function generateMatchAiSummary(
  matchId,
  { summaryType = 'CURRENT', forceRegenerate = false } = {},
  { signal } = {}
) {
  return apiRequest(`/ai/matches/${encodeURIComponent(matchId)}/summary/generate`, {
    method: 'POST',
    body: JSON.stringify({ summaryType, forceRegenerate }),
    signal,
  });
}

export async function fetchMatchAiAnalysis(matchId, { signal } = {}) {
  return apiRequest(`/ai/matches/${encodeURIComponent(matchId)}/analysis`, {
    signal,
  });
}

export async function fetchMatchAiInsights(matchId, { signal } = {}) {
  return apiRequest(`/ai/matches/${encodeURIComponent(matchId)}/insights`, {
    signal,
  });
}

export async function fetchUserProfile({ signal } = {}) {
  if (isBackendConfigured() && getAuthToken()) {
    const [data, stats, historyRes, myBoard] = await Promise.all([
      apiRequest('/users/me', { signal }),
      fetchMyPredictionStats({ signal }).catch(() => null),
      fetchMyPredictionHistory({ limit: 15, signal }).catch(() => ({
        predictions: [],
      })),
      fetchMyLeaderboardProfile({ signal }).catch(() => null),
    ]);
    const user = data?.user || {};
    const unlockedList = myBoard?.achievements?.achievements || [];
    return {
      profile: {
        ...MOCK_USER_PROFILE,
        ...user,
        globalRank: myBoard?.user?.globalRank ?? MOCK_USER_PROFILE.globalRank,
        currentStreak:
          stats?.currentStreak ??
          user.currentPredictionStreak ??
          user.predictionStreak ??
          0,
        longestStreak:
          stats?.longestStreak ?? user.longestPredictionStreak ?? 0,
        accuracy:
          stats && stats.settledPredictions > 0
            ? `${stats.accuracyPercentage}%`
            : user.settledPredictions > 0
              ? `${user.accuracyPercentage}%`
              : '0%',
        achievements: unlockedList.map((ach) => ({
          id: ach.id || ach.code,
          title: ach.title,
          description: ach.description,
          tone: ach.unlocked ? 'emerald' : 'sky',
          unlocked: Boolean(ach.unlocked),
          progress: ach.unlocked ? 100 : 0,
        })),
        joinedDate: user.createdAt
          ? new Date(user.createdAt).toLocaleDateString([], {
              month: 'long',
              year: 'numeric',
            })
          : MOCK_USER_PROFILE.joinedDate,
      },
      predictionHistory: (historyRes?.predictions || []).map(formatHistoryEntry),
    };
  }
  await delayWithSignal(160, signal);
  return {
    profile: structuredClone(MOCK_USER_PROFILE),
    predictionHistory: structuredClone(MOCK_PREDICTION_HISTORY),
  };
}

export async function updateUserProfile(updates, { signal } = {}) {
  const safeUpdates = {};
  for (const field of ['name', 'username', 'avatar', 'favoriteTeam']) {
    if (updates[field] !== undefined) {
      safeUpdates[field] = updates[field];
    }
  }

  if (isBackendConfigured() && getAuthToken()) {
    const data = await apiRequest('/users/me', {
      method: 'PATCH',
      body: JSON.stringify(safeUpdates),
      signal,
    });
    return data?.user;
  }

  await delayWithSignal(140, signal);
  return structuredClone({
    ...MOCK_USER_PROFILE,
    ...safeUpdates,
  });
}
