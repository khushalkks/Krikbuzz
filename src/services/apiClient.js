const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

export class ApiError extends Error {
  constructor(message, status = 500, details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

export function isBackendConfigured() {
  return Boolean(API_BASE_URL.trim());
}

/**
 * Standardized HTTP client prepared for future Krikbuzz Live REST backend.
 */
export async function apiRequest(endpoint, options = {}) {
  if (!isBackendConfigured()) {
    throw new ApiError('Backend API base URL is not configured.', 503);
  }

  const { headers = {}, signal, ...rest } = options;
  const url = `${API_BASE_URL.replace(/\/$/, '')}${endpoint}`;

  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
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
    throw new ApiError(
      errorPayload?.message || `Request failed with status ${response.status}`,
      response.status,
      errorPayload
    );
  }

  return response.json();
}
