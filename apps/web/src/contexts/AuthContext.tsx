import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { UserSummary } from '@nfl-pickem/shared';
import { api } from '@/lib/api';
import { authClient } from '@/lib/authClient';

interface AuthContextType {
  user: UserSummary | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isGoogleEnabled: boolean;
  isDevBypassEnabled: boolean;
  loginWithGoogle: (redirectTo?: string) => Promise<void>;
  devLogin: (email: string, name: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { data: baSession, isPending: baPending } = authClient.useSession();
  const [user, setUser] = useState<UserSummary | null>(null);
  const [meLoaded, setMeLoaded] = useState(false);
  const [isGoogleEnabled, setIsGoogleEnabled] = useState(false);
  const [isDevBypassEnabled, setIsDevBypassEnabled] = useState(false);

  const refreshSession = useCallback(async () => {
    try {
      const res = await api.me();
      setUser(res.user);
    } catch {
      setUser(null);
    } finally {
      setMeLoaded(true);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api
      .authProviders()
      .then((res) => {
        if (!active) return;
        setIsGoogleEnabled(Boolean(res.google));
        setIsDevBypassEnabled(Boolean(res.devBypass));
      })
      .catch(() => {
        // ignore provider discovery failures
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (baPending) return;
    if (baSession?.user) {
      setUser({
        id: baSession.user.id,
        email: baSession.user.email,
        name: baSession.user.name,
        avatar_url: baSession.user.image ?? null,
      });
      setMeLoaded(true);
      return;
    }
    void refreshSession();
  }, [baPending, baSession?.user, refreshSession]);

  const loginWithGoogle = useCallback(async (redirectTo = '/') => {
    const res = await authClient.signIn.social({
      provider: 'google',
      callbackURL: redirectTo,
    });
    if (res.error) {
      throw new Error(res.error.message || 'Falha ao iniciar login com Google');
    }
  }, []);

  const devLogin = useCallback(async (email: string, name: string) => {
    const res = await api.devLogin(email, name);
    setUser(res.user);
    setMeLoaded(true);
  }, []);

  const logout = useCallback(async () => {
    try {
      await authClient.signOut().catch(() => undefined);
      await api.devLogout().catch(() => undefined);
    } finally {
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading: baPending || !meLoaded,
        isGoogleEnabled,
        isDevBypassEnabled,
        loginWithGoogle,
        devLogin,
        logout,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser usado dentro de AuthProvider');
  }
  return ctx;
};
