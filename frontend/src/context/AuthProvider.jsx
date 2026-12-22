import { useCallback, useEffect, useState } from 'react';
import { AuthContext } from '../context/AuthContext';
import {
  clearAuthToken,
  getAuthToken,
  isBackendConfigured,
} from '../services/apiClient';
import {
  fetchCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
} from '../services/authService';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(() =>
    Boolean(isBackendConfigured() && getAuthToken())
  );
  const [authError, setAuthError] = useState(null);

  const refreshUser = useCallback(async ({ signal } = {}) => {
    const token = getAuthToken();
    if (!token || !isBackendConfigured()) {
      setIsLoading(false);
      return null;
    }

    setIsLoading(true);
    setAuthError(null);
    try {
      const currentUser = await fetchCurrentUser({ signal });
      setUser(currentUser);
      return currentUser;
    } catch (err) {
      if (err?.name === 'AbortError') return null;
      clearAuthToken();
      setUser(null);
      setAuthError(
        err instanceof Error ? err.message : 'Session expired. Please sign in.'
      );
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isBackendConfigured() || !getAuthToken()) {
      return undefined;
    }

    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        refreshUser({ signal: controller.signal });
      }
    });

    return () => {
      controller.abort();
    };
  }, [refreshUser]);

  const login = useCallback(async (credentials) => {
    setAuthError(null);
    const result = await loginUser(credentials);
    if (result?.user) {
      setUser(result.user);
    }
    return result;
  }, []);

  const register = useCallback(async (payload) => {
    setAuthError(null);
    const result = await registerUser(payload);
    if (result?.user) {
      setUser(result.user);
    }
    return result;
  }, []);

  const logout = useCallback(async () => {
    await logoutUser();
    setUser(null);
    setAuthError(null);
  }, []);

  const updateUserState = useCallback((partial) => {
    setUser((prev) => (prev ? { ...prev, ...partial } : prev));
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isLoading,
        authError,
        login,
        register,
        logout,
        refreshUser,
        updateUserState,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
