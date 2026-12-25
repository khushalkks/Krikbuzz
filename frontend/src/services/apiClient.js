const AUTH_TOKEN_KEY = 'krikbuzz_auth_token';

function getApiBaseUrl() {
  return String(import.meta.env.VITE_API_BASE_URL || '').trim();
}

export class ApiError extends Error {
  constructor(message, status = 500, details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

export function isBackendConfigured() {
  return Boolean(getApiBaseUrl());
}

/**
 * Stateless JWT storage in sessionStorage (cleared when browser tab closes).
 * Never store passwords or server secrets in web storage.
 */
export function getAuthToken() {
  try {
    return window.sessionStorage.getItem(AUTH_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setAuthToken(token) {
  try {
    if (token) {
      window.sessionStorage.setItem(AUTH_TOKEN_KEY, token);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function clearAuthToken() {
  try {
    window.sessionStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

/**
 * Standardized HTTP client for the Krikbuzz Live REST backend.
 */
export async function apiRequest(endpoint, options = {}) {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    throw new ApiError('Backend API base URL is not configured.', 503);
  }

  const { headers = {}, signal, ...rest } = options;
  const url = `${baseUrl.replace(/\/$/, '')}${endpoint}`;
  const token = getAuthToken();

  const authHeaders =
    token && !headers.Authorization
      ? { Authorization: `Bearer ${token}` }
      : {};

  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
      ...headers,
    },
    signal,
    ...rest,
  });

  if (!response.ok) {
    let errorPayload = null;
    try {
      errorPayload = await response.json();
    } catch {
      errorPayload = null;
    }

    if (response.status === 401 && token) {
      clearAuthToken();
    }

    throw new ApiError(
      errorPayload?.message || `Request failed with status ${response.status}`,
      response.status,
      errorPayload
    );
  }

  return response.json();
}
