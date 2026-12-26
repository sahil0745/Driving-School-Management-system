import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const KEY = 'driveflow.theme';
const Ctx = createContext(null);
/** { choice: 'light' | 'dark' | 'system', dark, setTheme } */
export const useTheme = () => useContext(Ctx);

const read = () => { try { const t = localStorage.getItem(KEY); return t === 'light' || t === 'dark' ? t : 'system'; } catch { return 'system'; } };

/** public/theme.js sets the theme before the first paint; this keeps it in step afterwards. */
export function ThemeProvider({ children }) {
  const [choice, setChoice] = useState(read);
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark');
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const next = choice === 'dark' || (choice === 'system' && media.matches);
      document.documentElement.dataset.theme = next ? 'dark' : 'light';
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next ? '#151619' : '#ffffff');
      setDark(next);
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [choice]);
  const setTheme = useCallback((next) => {
    const root = document.documentElement;
    root.classList.add('theme-shift');
    setTimeout(() => root.classList.remove('theme-shift'), 280);
    try { if (next === 'system') localStorage.removeItem(KEY); else localStorage.setItem(KEY, next); } catch { /* the choice lasts for this visit */ }
    setChoice(next);
  }, []);
  const value = useMemo(() => ({ choice, dark, setTheme }), [choice, dark, setTheme]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
