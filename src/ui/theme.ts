/**
 * Theme and motion preferences (DESIGN §1.1, §2.4, §7.5).
 * The no-flash theme bootstrap is an inline script in each HTML <head> (THEME_BOOT below
 * is the same code, kept here for reference/tests).
 */

export const THEME_KEY = 'la-theme';
export const MOTION_KEY = 'la-motion';

export type Theme = 'light' | 'dark';

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable: preference lasts for this page only */
  }
}

export function systemTheme(): Theme {
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function currentTheme(): Theme {
  const t = document.documentElement.dataset['theme'];
  return t === 'dark' || t === 'light' ? t : systemTheme();
}

export function applyStoredTheme(): void {
  const stored = safeGet(THEME_KEY);
  document.documentElement.dataset['theme'] = stored === 'dark' || stored === 'light' ? stored : systemTheme();
}

export function setTheme(theme: Theme): void {
  document.documentElement.dataset['theme'] = theme;
  safeSet(THEME_KEY, theme);
  window.dispatchEvent(new CustomEvent('la:theme', { detail: theme }));
}

export function toggleTheme(): Theme {
  const next: Theme = currentTheme() === 'dark' ? 'light' : 'dark';
  setTheme(next);
  return next;
}

// ---- motion ---------------------------------------------------------------

export function systemPrefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** User toggle stored in localStorage; null = follow the system. */
export function storedReducedMotion(): boolean | null {
  const v = safeGet(MOTION_KEY);
  return v === 'reduced' ? true : v === 'full' ? false : null;
}

export function isReducedMotion(): boolean {
  return storedReducedMotion() ?? systemPrefersReducedMotion();
}

export function setReducedMotion(reduced: boolean): void {
  safeSet(MOTION_KEY, reduced ? 'reduced' : 'full');
  applyMotionAttr();
  window.dispatchEvent(new CustomEvent('la:motion', { detail: reduced }));
}

export function applyMotionAttr(): void {
  const root = document.documentElement;
  if (isReducedMotion()) root.dataset['motion'] = 'reduced';
  else delete root.dataset['motion'];
}
