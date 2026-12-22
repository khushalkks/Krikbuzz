import {
  apiRequest,
  clearAuthToken,
  isBackendConfigured,
  setAuthToken,
} from './apiClient';
import { MOCK_USER_PROFILE } from './mockData';
import { delayWithSignal } from './serviceUtils';

export async function loginUser({ email, password }, { signal } = {}) {
  if (isBackendConfigured()) {
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      signal,
    });
    if (data?.token) {
      setAuthToken(data.token);
    }
    return data;
  }

  await delayWithSignal(200, signal);
  return {
    status: 'validated',
    email,
    user: {
      ...MOCK_USER_PROFILE,
      email,
      role: 'USER',
    },
    message:
      'Credentials validated locally. Connect VITE_API_BASE_URL to complete backend authentication.',
  };
}

export async function registerUser(
  { name, email, password, username, favoriteTeam },
  { signal } = {}
) {
  if (isBackendConfigured()) {
    const data = await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name,
        email,
        password,
        ...(username ? { username } : {}),
        ...(favoriteTeam ? { favoriteTeam } : {}),
      }),
      signal,
    });
    if (data?.token) {
      setAuthToken(data.token);
    }
    return data;
  }

  await delayWithSignal(200, signal);
  return {
    status: 'validated',
    name,
    email,
    user: {
      ...MOCK_USER_PROFILE,
      name,
      email,
      role: 'USER',
    },
    message:
      'Registration details validated locally. Connect VITE_API_BASE_URL to create a persisted account.',
  };
}

export async function fetchCurrentUser({ signal } = {}) {
  if (isBackendConfigured()) {
    const data = await apiRequest('/auth/me', { signal });
    return data?.user || null;
  }

  await delayWithSignal(120, signal);
  return null;
}

export async function logoutUser({ signal } = {}) {
  try {
    if (isBackendConfigured()) {
      await apiRequest('/auth/logout', {
        method: 'POST',
        signal,
      });
    }
  } finally {
    clearAuthToken();
  }
}
