import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let settled = null;
/** App calls this once, so a transition knows when the next page is on screen. */
export function useRouteSettled() {
  const { pathname } = useLocation();
  useLayoutEffect(() => { settled?.(); settled = null; }, [pathname]);
}

/** Navigates inside a browser view transition: elements with the same view-transition-name travel between the two pages. */
export function useGlide() {
  const navigate = useNavigate();
  return useCallback((to, options) => {
    if (!document.startViewTransition || calm()) { navigate(to, options); return; }
    const t = document.startViewTransition(() => new Promise((resolve) => { settled = resolve; setTimeout(resolve, 700); navigate(to, options); }));
    for (const p of [t.ready, t.finished, t.updateCallbackDone]) p.catch(() => {}); // a skipped transition is not an error
  }, [navigate]);
}

/** Becomes true the first time the element is on screen, and stays true. */
export function useSeen() {
  const ref = useRef(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (seen || !el) return undefined;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setSeen(true); }, { rootMargin: '0px 0px -8% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  return [ref, seen];
}

/** Current width of an element, in whole pixels. */
export function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => setWidth(Math.round(el.getBoundingClientRect().width));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

/** Where the selected item sits, so one indicator can slide between items. Mark the item with data-on="true". */
export function useIndicator(...watch) {
  const ref = useRef(null);
  const [at, setAt] = useState(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => { const on = el.querySelector('[data-on="true"]'); setAt(on ? { x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth, h: on.offsetHeight } : null); };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, watch);
  return [ref, at];
}

/** True while the viewport matches a media query. */
export function useMedia(query) {
  const [on, setOn] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const change = () => setOn(m.matches);
    change();
    m.addEventListener('change', change);
    return () => m.removeEventListener('change', change);
  }, [query]);
  return on;
}

/** Sideways swipes on touch screens: calls back with 1 (next) or -1 (previous). Up and down scrolling is left alone. */
export function useSwipe(onSwipe) {
  const start = useRef(null);
  return {
    onTouchStart: (e) => { const t = e.touches[0]; start.current = e.touches.length === 1 ? [t.clientX, t.clientY] : null; },
    onTouchEnd: (e) => {
      if (!start.current) return;
      const [x, y] = start.current; start.current = null;
      const dx = e.changedTouches[0].clientX - x;
      if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(e.changedTouches[0].clientY - y) * 1.8) onSwipe(dx < 0 ? 1 : -1);
    },
  };
}
