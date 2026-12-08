import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { api } from './api';
import { supabase } from './supabase';
import { AuthContext } from './auth';
import type { Session } from './types';

export default function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const clear = useCallback(() => setSession(null), []);

  useEffect(() => {
    let active = true;
    let revision = 0;
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      const current = ++revision;
      // Query outside the Auth callback to avoid holding its session lock.
      queueMicrotask(() => {
        if (!active) return;
        if (!next) { setSession(null); return; }
        void api.currentSession().then(value => {
          if (active && current === revision) setSession(value);
        }).catch(() => {
          if (active && current === revision) setSession(null);
        });
      });
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);

  const authenticate = useCallback(async (
    mode: 'login' | 'register', email: string, password: string, username: string,
  ) => {
    const result = mode === 'register'
      ? await api.register(username, email, password) : await api.login(email, password);
    setSession(result);
    return Boolean(result);
  }, []);
  const signOut = useCallback(async () => {
    await api.logout();
    setSession(null);
  }, []);
  const value = useMemo(() => ({ session, authenticate, signOut, clear }),
    [session, authenticate, signOut, clear]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
