import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, refreshSession, setSessionEndHandler, setToken } from './api.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined while the session is being restored
  useEffect(() => {
    setSessionEndHandler(() => setUser(null));
    // A server that is still starting up must not look like being signed out.
    let stopped = false;
    const restore = async (left) => {
      try { const u = await refreshSession(); if (!stopped) setUser(u); } catch (e) {
        if (stopped) return;
        if (left && (!e.response || e.response.status >= 500)) setTimeout(() => restore(left - 1), 2_000);
        else setUser(null);
      }
    };
    restore(15);
    return () => { stopped = true; };
  }, []);

  const enter = useCallback(({ data }) => { setToken(data.accessToken); setUser(data.user); return data.user; }, []);
  const value = useMemo(() => ({
    user, setUser,
    // Hides controls people cannot use. The server checks every request again.
    can: (...p) => p.some((x) => user?.permissions.includes(x)),
    login: (body) => api.post('/auth/login', body).then(enter),
    register: (body) => api.post('/auth/register', body).then(enter),
    logout: async () => { await api.post('/auth/logout'); setToken(null); setUser(null); },
  }), [user, enter]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
