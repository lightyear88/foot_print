import { useSyncExternalStore } from 'react';

// Keep numeric JS durations aligned with the CSS tokens in index.css.
export const MOTION = { hover: 160, transition: 220, overlay: 280, stagger: 40 } as const;
const query = '(prefers-reduced-motion: reduce)';
export const prefersReducedMotion = () => window.matchMedia(query).matches;
const subscribe = (notify: () => void) => {
  const media = window.matchMedia(query);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
};
export function useReducedMotion() {
  return useSyncExternalStore(subscribe, prefersReducedMotion, () => false);
}
