import { apiRequest, isBackendConfigured } from './apiClient';
import {
  MOCK_AI_SUGGESTIONS,
  MOCK_FAN_CHAT,
  MOCK_LEADERBOARD,
  MOCK_PREDICTION_HIGHLIGHT,
  MOCK_PREDICTION_HISTORY,
  MOCK_USER_PROFILE,
} from './mockData';

function delayWithSignal(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new DOMException('Aborted', 'AbortError'));
      },
      { once: true }
    );
  });
}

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

export async function fetchLeaderboard({ signal } = {}) {
  if (isBackendConfigured()) {
    return apiRequest('/leaderboard', { signal });
  }
  await delayWithSignal(180, signal);
  return structuredClone(MOCK_LEADERBOARD);
}

export async function fetchFanChatFeed({ signal } = {}) {
  if (isBackendConfigured()) {
    return apiRequest('/fan-zone/messages', { signal });
  }
  await delayWithSignal(160, signal);
  return {
    onlineCount: 2418,
    messages: structuredClone(MOCK_FAN_CHAT),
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
  await delayWithSignal(380, signal);
  const lower = prompt.toLowerCase();

  if (lower.includes('cummins') || lower.includes('surya') || lower.includes('matchup')) {
    return {
      answer:
        'Suryakumar Yadav holds a 176.4 strike rate against Pat Cummins in T20s when pace-off deliveries land outside off stump, using the fine leg and backward square pockets effectively. Cummins’ strongest counter is the hard-length fourth-stump channel with deep square protection.',
      confidence: 'High • Telemetry Verified',
    };
  }
  if (lower.includes('over 18') || lower.includes('range')) {
    return {
      answer:
        'Across the last 12 T20Is at Melbourne under evening dew, Over 18 averages 11.4 runs when two set batters are at the crease. Given the 23-off-16 equation, 6–10 and 11+ cover ~79% of projected simulations.',
      confidence: 'Model Projection • 10,000 sims',
    };
  }
  if (lower.includes('dew')) {
    return {
      answer:
        'Evening dew reduces seam grip and skids the ball onto the bat quicker after Over 12. Spinners lose ~18% turn rate, while yorkers become higher-variance for pacers due to wet ball release.',
      confidence: 'Pitch Telemetry Insight',
    };
  }
  return {
    answer:
      'India enter the final 16 balls with a 58% live win probability at the MCG. Retaining both Suryakumar Yadav (68* off 34) and Hardik Pandya (24* off 11) gives them access to both square and straight boundaries against Australia’s death bowling.',
    confidence: 'Broadcast AI Brief',
  };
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
