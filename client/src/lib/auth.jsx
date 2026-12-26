import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, refreshSession, setSessionEndHandler, setToken } from './api.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

// Which home page to start downloading first next time. Only a hint for speed: the server decides what anyone may open.
const HOME = 'driveflow.home';
export const lastHome = () => { try { return localStorage.getItem(HOME); } catch { return null; } };
const remember = (role) => { try { if (role) localStorage.setItem(HOME, role); else localStorage.removeItem(HOME); } catch { /* storage can be switched off */ } };

/** `prepare` fetches the code of the page an account opens on. It runs before the app is shown. */
export function AuthProvider({ children, prepare = async () => {} }) {
  const [user, setUser] = useState(undefined); // undefined while the session is being restored
  const [ended, setEnded] = useState(null); // 'expired' when the server ended the session, 'left' after signing out
  const entered = useRef(false); // someone signed in while the old session was still being checked
  useEffect(() => {
    setSessionEndHandler(() => { remember(null); setEnded('expired'); setUser(null); });
    // A server that is still starting up must not look like being signed out.
    let stopped = false;
    const restore = async (left) => {
      try { const u = await refreshSession(); remember(u.role); await prepare(u); if (!stopped && !entered.current) setUser(u); } catch (e) {
        if (stopped || entered.current) return;
        if (left && (!e.response || e.response.status >= 500)) setTimeout(() => restore(left - 1), 2_000);
        else setUser(null);
      }
    };
    restore(15);
    // Back can bring a whole page out of the browser's memory, still showing whoever was signed in then. Ask the server again first.
    const back = (e) => { if (e.persisted) { entered.current = false; setToken(null); setUser(undefined); restore(15); } };
    window.addEventListener('pageshow', back);
    return () => { stopped = true; window.removeEventListener('pageshow', back); };
  }, [prepare]);

  /** `welcome` runs between a successful answer and opening the app, for the short confirmation on the form. */
  const enter = useCallback(async ({ data }, welcome) => { entered.current = true; await Promise.all([welcome?.(data.user), prepare(data.user)]); setToken(data.accessToken); setEnded(null); setUser(data.user); remember(data.user.role); return data.user; }, [prepare]);
  const value = useMemo(() => ({
    user, setUser, ended,
    // Hides controls people cannot use. The server checks every request again.
    can: (...p) => p.some((x) => user?.permissions.includes(x)),
    login: (body, welcome) => api.post('/auth/login', body).then((r) => enter(r, welcome)),
    register: (body, welcome) => api.post('/auth/register', body).then((r) => enter(r, welcome)),
    logout: async () => { await api.post('/auth/logout'); remember(null); setToken(null); setEnded('left'); setUser(null); },
  }), [user, ended, enter]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
