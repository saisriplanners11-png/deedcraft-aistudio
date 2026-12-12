import { useSyncExternalStore } from 'react';

export type UiLanguage = 'en' | 'te';
export const UI_LANGUAGE_KEY = 'deedcraft-ui-language';
const listeners = new Set<() => void>();
let language: UiLanguage = 'en';
try { if (localStorage.getItem(UI_LANGUAGE_KEY) === 'te') language = 'te'; } catch { /* Device storage can be unavailable. */ }

function publish(next: UiLanguage) {
  language = next;
  if (typeof document !== 'undefined') document.documentElement.lang = next;
  listeners.forEach(listener => listener());
}

export function setUiLanguage(next: UiLanguage) {
  try { localStorage.setItem(UI_LANGUAGE_KEY, next); } catch { /* The current tab can still switch. */ }
  publish(next);
}
if (typeof window !== 'undefined') {
  document.documentElement.lang = language;
  window.addEventListener('storage', event => {
    if (event.key === UI_LANGUAGE_KEY) publish(event.newValue === 'te' ? 'te' : 'en');
  });
}
export const getUiLanguage = () => language;
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export function useUiLanguage() { return useSyncExternalStore(subscribe, getUiLanguage, () => 'en' as const); }
