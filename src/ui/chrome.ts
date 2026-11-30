/**
 * Global chrome (DESIGN §1.1): skip link, sticky header with nav + theme toggle,
 * footer with shortcut hint, and the keyboard-shortcuts dialog.
 */
import { h } from './dom';
import { FEATURES, SITE_NAME, SOURCE_URL, type FeatureId } from './features';
import { applyMotionAttr, applyStoredTheme, currentTheme, toggleTheme } from './theme';

const SUN = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';

export interface ChromeOptions {
  current?: FeatureId | 'home';
  /** id of the main region for the skip link. */
  mainId?: string;
  skipLabel?: string;
}

export const SHORTCUTS: readonly [string, string][] = [
  ['→ / L', 'Next step'],
  ['← / H', 'Previous step'],
  ['Space / K', 'Play / pause'],
  ['Home / End', 'First / last step'],
  ['Shift + → / ←', 'Next / previous group'],
  ['+ / −', 'Speed up / down'],
  ['M', 'Toggle reduce motion'],
  ['?', 'Show this dialog'],
  ['Esc', 'Close dialog / pause'],
];

export function mountChrome(options: ChromeOptions = {}): { header: HTMLElement; footer: HTMLElement; dialog: HTMLDialogElement } {
  applyStoredTheme();
  applyMotionAttr();
  const body = document.body;
  const mainId = options.mainId ?? 'main';

  const skip = h('a', { class: 'skip-link', href: `#${mainId}` }, options.skipLabel ?? 'Skip to content');

  const navList = h('ul', { class: 'site-nav__list', id: 'site-nav-list' });
  for (const f of FEATURES) {
    const a = h('a', { class: 'site-nav__link', href: f.href }, f.navLabel);
    if (options.current === f.id) a.setAttribute('aria-current', 'page');
    navList.append(h('li', {}, a));
  }
  const navToggle = h('button', { class: 'btn btn--ghost site-nav__toggle', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'site-nav-list' }, 'Topics');
  navToggle.addEventListener('click', () => {
    const open = navToggle.getAttribute('aria-expanded') !== 'true';
    navToggle.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('is-open', open);
  });
  const nav = h('nav', { class: 'site-nav', 'aria-label': 'Topics' }, navToggle, navList);

  const themeBtn = h('button', { class: 'btn btn--ghost btn--icon theme-toggle', type: 'button' });
  const syncThemeBtn = (): void => {
    const dark = currentTheme() === 'dark';
    themeBtn.innerHTML = dark ? SUN : MOON;
    themeBtn.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
  };
  themeBtn.addEventListener('click', () => {
    toggleTheme();
    syncThemeBtn();
  });
  syncThemeBtn();

  const header = h(
    'header',
    { class: 'site-header' },
    h('div', { class: 'site-header__inner' }, h('a', { class: 'site-header__brand', href: './' }, SITE_NAME), nav, themeBtn),
  );

  const dialog = buildShortcutsDialog();
  const helpBtn = h('button', { class: 'link-button', type: 'button' }, 'Press ? for shortcuts');
  helpBtn.addEventListener('click', () => openShortcuts(dialog, helpBtn));
  const footer = h(
    'footer',
    { class: 'site-footer' },
    h('div', { class: 'site-footer__inner' }, helpBtn, h('span', { 'aria-hidden': 'true' }, ' · '), h('a', { href: SOURCE_URL }, 'Source')),
  );

  body.prepend(skip, header);
  body.append(footer, dialog);

  document.addEventListener('keydown', (e) => {
    if (e.key === '?' && !isTyping(e.target)) {
      e.preventDefault();
      openShortcuts(dialog, document.activeElement instanceof HTMLElement ? document.activeElement : null);
    }
  });
  return { header, footer, dialog };
}

function isTyping(t: EventTarget | null): boolean {
  return t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
}

function buildShortcutsDialog(): HTMLDialogElement {
  const rows = SHORTCUTS.map(([k, v]) => h('tr', {}, h('th', { scope: 'row' }, h('kbd', {}, k)), h('td', {}, v)));
  const close = h('button', { class: 'btn btn--secondary', type: 'button' }, 'Close');
  const dialog = h(
    'dialog',
    { class: 'shortcuts-dialog', 'aria-labelledby': 'shortcuts-title' },
    h('h2', { id: 'shortcuts-title' }, 'Keyboard shortcuts'),
    h('table', { class: 'shortcuts-dialog__table' }, h('tbody', {}, ...rows)),
    h('div', { class: 'shortcuts-dialog__actions' }, close),
  );
  close.addEventListener('click', () => dialog.close());
  return dialog;
}

function openShortcuts(dialog: HTMLDialogElement, opener: HTMLElement | null): void {
  if (dialog.open) return;
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
  dialog.addEventListener('close', () => opener?.focus(), { once: true });
}
