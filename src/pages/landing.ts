/** Landing page (DESIGN §1.2): hero + five feature cards. */
import '../styles/main.css';
import '../styles/landing.css';
import { mountChrome } from '../ui/chrome';
import { h } from '../ui/dom';
import { FEATURES, SITE_NAME, type FeatureId } from '../ui/features';

/** Static role-coloured illustrations (inline SVG; colours come from tokens). */
const ART: Record<FeatureId, string> = {
  multiply: `
    <svg viewBox="0 0 200 120" aria-hidden="true" focusable="false">
      ${grid(20, 50, 3, 3, (i) => (i === 1 ? 'current' : ''))}
      ${grid(110, 8, 3, 3, (_i, j) => (j === 2 ? 'current' : ''))}
      ${grid(110, 50, 3, 3, (i, j) => (i === 1 && j === 2 ? 'result' : 'placeholder'))}
    </svg>`,
  determinant: `
    <svg viewBox="0 0 200 120" aria-hidden="true" focusable="false">
      ${grid(30, 20, 3, 3, (i, j) => (i === 0 && j === 0 ? 'pivot' : i === 0 || j === 0 ? 'eliminated' : ''))}
      <path d="M118 60 h20" class="art-arrow"/>
      ${grid(146, 40, 2, 2, () => 'current')}
    </svg>`,
  charpoly: `
    <svg viewBox="0 0 200 120" aria-hidden="true" focusable="false">
      ${grid(24, 20, 3, 3, (i, j) => (i === j ? 'pivot' : ''))}
      <text x="128" y="50" class="art-text">λ³</text><text x="160" y="50" class="art-text art-text--muted">λ²</text>
      <text x="128" y="84" class="art-text art-text--muted">λ</text><text x="160" y="84" class="art-text">1</text>
    </svg>`,
  jordan: `
    <svg viewBox="0 0 200 120" aria-hidden="true" focusable="false">
      ${grid(60, 14, 3, 3, (i, j) => (i === j ? 'result' : j === i + 1 && i < 1 ? 'pivot' : ''))}
      <rect x="58" y="12" width="64" height="64" rx="6" class="art-block"/>
    </svg>`,
  'gram-schmidt': `
    <svg viewBox="0 0 200 120" aria-hidden="true" focusable="false">
      <line x1="40" y1="100" x2="180" y2="100" class="art-axis"/><line x1="40" y1="100" x2="40" y2="10" class="art-axis"/>
      <line x1="40" y1="100" x2="150" y2="100" class="art-vec art-vec--1"/>
      <line x1="40" y1="100" x2="120" y2="30" class="art-vec art-vec--2 art-vec--dashed"/>
      <line x1="120" y1="30" x2="120" y2="100" class="art-drop"/>
      <rect x="112" y="92" width="8" height="8" class="art-right-angle"/>
      <line x1="40" y1="100" x2="40" y2="30" class="art-vec art-vec--2"/>
    </svg>`,
};

function grid(x: number, y: number, r: number, c: number, role: (i: number, j: number) => string): string {
  const size = 20;
  const gap = 2;
  let out = '';
  for (let i = 0; i < r; i++)
    for (let j = 0; j < c; j++) {
      const cls = role(i, j);
      out += `<rect x="${x + j * (size + gap)}" y="${y + i * (size + gap)}" width="${size}" height="${size}" rx="3" class="art-cell${cls ? ` art-cell--${cls}` : ''}"/>`;
    }
  return out;
}

function heroPreview(): HTMLElement {
  // A 2×2 · 2×2 product in the textbook layout; CSS animates the highlight (3 loops,
  // off under reduced motion — the static frame shows the finished result).
  const cell = (v: string, cls = ''): string => `<span class="hero-preview__cell ${cls}">${v}</span>`;
  const wrap = h('figure', { class: 'hero-preview', 'aria-label': 'Preview: the entries of a matrix product forming one by one' });
  wrap.innerHTML = `
    <div class="hero-preview__grid">
      <div class="hero-preview__m hero-preview__b">${cell('5')}${cell('6', 'hp-col')}${cell('7')}${cell('8', 'hp-col')}</div>
      <div class="hero-preview__m hero-preview__a">${cell('1', 'hp-row')}${cell('2', 'hp-row')}${cell('3')}${cell('4')}</div>
      <div class="hero-preview__m hero-preview__c">${cell('19', 'hp-r1')}${cell('22', 'hp-r2')}${cell('43', 'hp-r3')}${cell('50', 'hp-r4')}</div>
    </div>`;
  const btn = h('button', { class: 'btn btn--ghost btn--sm hero-preview__pause', type: 'button', 'aria-pressed': 'false' }, 'Pause preview');
  btn.addEventListener('click', () => {
    const paused = wrap.classList.toggle('is-paused');
    btn.setAttribute('aria-pressed', String(paused));
    btn.textContent = paused ? 'Play preview' : 'Pause preview';
  });
  wrap.append(btn);
  return wrap;
}

function main(): void {
  document.title = SITE_NAME;
  mountChrome({ current: 'home', mainId: 'main' });
  const app = document.getElementById('app') ?? document.body;
  const cards = FEATURES.map((f) => {
    const art = h('div', { class: 'feature-card__art' });
    art.innerHTML = ART[f.id];
    return h(
      'li',
      {},
      h(
        'a',
        { class: 'feature-card', href: f.href, 'data-feature': f.id },
        art,
        h('span', { class: 'feature-card__body' }, h('span', { class: 'feature-card__title' }, f.title), h('span', { class: 'feature-card__desc' }, f.description), h('span', { class: `chip chip--level` }, f.level)),
      ),
    );
  });
  app.replaceChildren(
    h(
      'main',
      { id: 'main', class: 'landing', tabindex: '-1' },
      h(
        'section',
        { class: 'hero' },
        h('div', { class: 'hero__text' }, h('h1', {}, 'See linear algebra happen, one step at a time.'), h('p', { class: 'hero__sub' }, 'Enter a matrix, press play, and watch each operation unfold with a short explanation.')),
        heroPreview(),
      ),
      h('section', { 'aria-labelledby': 'topics-title' }, h('h2', { id: 'topics-title', class: 'visually-hidden' }, 'Topics'), h('ul', { class: 'feature-grid' }, ...cards)),
    ),
  );
}

main();
