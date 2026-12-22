import { apiRequest, isBackendConfigured } from './apiClient';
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

export async function fetchPredictionsOverview({ signal } = {}) {
  if (isBackendConfigured()) {
    return apiRequest('/predictions/overview', { signal });
  }
  await delayWithSignal(180, signal);
  return {
    activeRound: structuredClone(MOCK_PREDICTION_HIGHLIGHT),
    history: structuredClone(MOCK_PREDICTION_HISTORY),
    userPoints: MOCK_USER_PROFILE.points,
    streak: MOCK_USER_PROFILE.currentStreak,
  };
}

export async function submitPrediction(
  { matchId, matchTitle, overNumber, pick },
  { signal } = {}
) {
  if (isBackendConfigured()) {
    return apiRequest('/predictions', {
      method: 'POST',
      body: JSON.stringify({ matchId, overNumber, pick }),
      signal,
    });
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

export async function fetchLeaderboard({ signal } = {}) {
  if (isBackendConfigured()) {
    return apiRequest('/leaderboard', { signal });
  }
  await delayWithSignal(180, signal);
  return structuredClone(MOCK_LEADERBOARD);
}

export async function fetchFanChatFeed(
  roomId = 'ind-aus-t20-live',
  { signal } = {}
) {
  if (isBackendConfigured()) {
    return apiRequest(`/fan-zone/${encodeURIComponent(roomId)}/messages`, {
      signal,
    });
  }
  await delayWithSignal(160, signal);
  const room =
    MOCK_FAN_ROOMS.find((r) => r.id === roomId) || MOCK_FAN_ROOMS[0];
  const messages = MOCK_FAN_CHAT_BY_ROOM[room.id] || [];

  return {
    rooms: structuredClone(MOCK_FAN_ROOMS),
    activeRoom: structuredClone(room),
    onlineCount: room.onlineCount,
    messages: structuredClone(messages),
    currentUser: {
      name: MOCK_USER_PROFILE.name,
      team: 'IND',
      badge: 'Verified Fan',
    },
  };
}

export async function postFanMessage(
  { roomId, message, user, team, badge },
  { signal } = {}
) {
  if (isBackendConfigured()) {
    return apiRequest(`/fan-zone/${encodeURIComponent(roomId)}/messages`, {
      method: 'POST',
      body: JSON.stringify({ message }),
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
    message,
    timestamp: now.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    }),
  };
}

export async function fetchAiAssistantInit({ signal } = {}) {
  if (isBackendConfigured()) {
    return apiRequest('/ai/suggestions', { signal });
  }
  await delayWithSignal(150, signal);
  return {
    suggestions: structuredClone(MOCK_AI_SUGGESTIONS),
  };
}

export async function askCricketAi(prompt, { signal } = {}) {
  if (isBackendConfigured()) {
    return apiRequest('/ai/ask', {
      method: 'POST',
      body: JSON.stringify({ prompt }),
      signal,
    });
  }
  await delayWithSignal(350, signal);
  const lower = prompt.toLowerCase();
  const matched = MOCK_AI_RESPONSES.find((entry) =>
    entry.keywords.some((kw) => lower.includes(kw))
  );
  return structuredClone(matched || MOCK_AI_DEFAULT_RESPONSE);
}

export async function fetchUserProfile({ signal } = {}) {
  if (isBackendConfigured()) {
    return apiRequest('/users/me', { signal });
  }
  await delayWithSignal(180, signal);
  return {
    profile: structuredClone(MOCK_USER_PROFILE),
    predictionHistory: structuredClone(MOCK_PREDICTION_HISTORY),
  };
}

export async function updateUserProfile(updates, { signal } = {}) {
  if (isBackendConfigured()) {
    return apiRequest('/users/me', {
      method: 'PATCH',
      body: JSON.stringify(updates),
      signal,
    });
  }
  await delayWithSignal(150, signal);
  return structuredClone({
    ...MOCK_USER_PROFILE,
    ...updates,
  });
}
