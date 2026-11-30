/// <reference types="vitest/config" />
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const root = import.meta.dirname;

/** One HTML entry per page. Keep in sync with src/ui/features.ts. */
export const PAGES = {
  index: 'index.html',
  multiply: 'multiply.html',
  determinant: 'determinant.html',
  charpoly: 'charpoly.html',
  jordan: 'jordan.html',
  'gram-schmidt': 'gram-schmidt.html',
} as const;

/**
 * demo.html (Step Viewer reference demo, src/features/_demo) is only built when
 * LA_DEMO=1 — used by the Playwright system tests, never shipped.
 */
const includeDemo = process.env['LA_DEMO'] === '1';
const inputs: Record<string, string> = { ...PAGES, ...(includeDemo ? { demo: 'demo.html' } : {}) };

export default defineConfig({
  // Relative base so the static build works from any sub-path (e.g. GitHub Pages).
  base: './',
  resolve: {
    alias: { '@': resolve(root, 'src') },
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      input: Object.fromEntries(
        Object.entries(inputs).map(([name, file]) => [name, resolve(root, file)]),
      ),
    },
  },
  test: {
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/pages/**'],
    },
  },
});
