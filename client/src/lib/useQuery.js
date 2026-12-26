import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

/** Loads an endpoint. Pass null as the url to wait. Previous data stays visible while reloading; `fresh` says whether it answers the current question. */
export function useQuery(url, params) {
  const key = url && JSON.stringify([url, params]);
  const [state, setState] = useState({ data: undefined, meta: undefined, error: null, loading: Boolean(url) });
  const latest = useRef(0);
  const reload = useCallback(async () => {
    if (!key) return undefined;
    const [u, p] = JSON.parse(key);
    const run = ++latest.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const clean = Object.fromEntries(Object.entries(p ?? {}).filter(([, v]) => v !== '' && v !== null && v !== undefined));
      const res = await api.get(u, { params: clean });
      if (run === latest.current) setState({ ...res, key, error: null, loading: false });
      return res;
    } catch (error) {
      if (run === latest.current) setState((s) => ({ ...s, error, loading: false }));
      return undefined;
    }
  }, [key]);
  useEffect(() => {
    if (!key) setState({ data: undefined, meta: undefined, error: null, loading: false });
    else reload();
    return () => { latest.current++; };
  }, [key, reload]);
  return { ...state, fresh: Boolean(key) && state.key === key, reload };
}

/** Debounces quick typing before it reaches the server. */
export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}
