import React, { createContext, useCallback, useContext, useState } from 'react';
import { api } from '../api/client';
import { getStoredToken, getStoredUser, saveStoredSession } from '../api/httpAdapter';
import { AuthUser, LoginInput, RegisterInput } from '../types';

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isDemoMode: boolean;
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function loadInitialUser(): AuthUser | null {
  const token = getStoredToken();
  const user = getStoredUser();
  if (!token || !user) {
    // Clear any legacy single-user token without user metadata
    if (token || user) {
      saveStoredSession(null);
    }
    return null;
  }
  return user;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(loadInitialUser);

  const login = useCallback(async (input: LoginInput) => {
    const session = await api.login(input);
    setUser(session.user);
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    const session = await api.register(input);
    setUser(session.user);
  }, []);

  const logout = useCallback(() => {
    saveStoredSession(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isDemoMode: api.isDemoMode,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
