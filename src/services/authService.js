import { apiRequest, isBackendConfigured } from './apiClient';
import { delayWithSignal } from './serviceUtils';

/**
 * Prepared authentication service functions for backend integration.
 */
export async function loginUser({ email, password }, { signal } = {}) {
  if (isBackendConfigured()) {
    return apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      signal,
    });
  }

  await delayWithSignal(250, signal);
  return {
    status: 'validated',
    email,
    message:
      'Credentials validated locally. Connect VITE_API_BASE_URL to complete backend authentication.',
  };
}

export async function registerUser(
  { name, email, password },
  { signal } = {}
) {
  if (isBackendConfigured()) {
    return apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
      signal,
    });
  }

  await delayWithSignal(250, signal);
  return {
    status: 'validated',
    name,
    email,
    message:
      'Registration details validated locally. Connect VITE_API_BASE_URL to create a persisted account.',
  };
}
