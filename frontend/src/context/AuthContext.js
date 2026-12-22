import { createContext } from 'react';

export const AuthContext = createContext({
  user: null,
  isAuthenticated: false,
  isLoading: false,
  authError: null,
  login: async () => null,
  register: async () => null,
  logout: async () => {},
  refreshUser: async () => null,
  updateUserState: () => {},
});
