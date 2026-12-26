import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

/** Loads an endpoint. Pass null as the url to wait. Previous data stays visible while reloading. */
export function useQuery(url, params) {
  const key = url && JSON.stringify([url, params]);
  const [state, setState] = useState({ data: undefined, meta: undefined, error: null, loading: Boolean(url) });
  const latest = useRef(0);
  const reload = useCallback(async () => {
    if (!key) return;
    const [u, p] = JSON.parse(key);
    const run = ++latest.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const clean = Object.fromEntries(Object.entries(p ?? {}).filter(([, v]) => v !== '' && v !== null && v !== undefined));
      const res = await api.get(u, { params: clean });
      if (run === latest.current) setState({ ...res, error: null, loading: false });
    } catch (error) {
      if (run === latest.current) setState((s) => ({ ...s, error, loading: false }));
    }
  }, [key]);
  useEffect(() => {
    if (!key) setState({ data: undefined, meta: undefined, error: null, loading: false });
    else reload();
    return () => { latest.current++; };
  }, [key, reload]);
  return { ...state, reload };
}

/** Debounces quick typing before it reaches the server. */
export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}
