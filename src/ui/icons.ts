/** Inline SVG icons (currentColor, aria-hidden). Avoids relying on font glyph coverage. */
const svg = (body: string): string =>
  `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="currentColor">${body}</svg>`;

export const ICONS = {
  first: svg('<rect x="5" y="5" width="2.5" height="14" rx="1"/><path d="M19 5.5v13L9 12z"/>'),
  prev: svg('<path d="M16 5.5v13L6 12z"/>'),
  play: svg('<path d="M8 5v14l11-7z"/>'),
  pause: svg('<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>'),
  next: svg('<path d="M8 5.5v13L18 12z"/>'),
  last: svg('<path d="M5 5.5v13L15 12z"/><rect x="16.5" y="5" width="2.5" height="14" rx="1"/>'),
  replay: svg('<path d="M12 5a7 7 0 1 1-6.6 4.7l1.9.7A5 5 0 1 0 12 7v3L7.5 6 12 2z"/>'),
} as const;
