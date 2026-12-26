import { useSyncExternalStore } from 'react';

// The page on screen tells the top bar its name.
let name = null;
const listeners = new Set();
export const setCrumb = (next) => { name = next; listeners.forEach((f) => f()); };
export const useCrumb = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => name);
