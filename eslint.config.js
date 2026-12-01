import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/', 'coverage/', 'playwright-report/', 'test-results/', 'node_modules/', '.claude/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.node },
      // Pin the root so nested git worktrees (e.g. .claude/worktrees/*) don't confuse the parser.
      parserOptions: { tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': 'error',
      'no-console': ['error', { allow: ['warn', 'error'] }],
      eqeqeq: ['error', 'always'],
    },
  },
  {
    // The math core must stay DOM-free and float-free.
    files: ['src/core/**/*.ts', 'src/latex/**/*.ts', 'src/steps/**/*.ts', 'src/features/*/algorithm*.ts'],
    rules: {
      'no-restricted-globals': ['error', 'document', 'window', 'parseFloat'],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'sqrt', message: 'Use exact arithmetic (core/surd).' },
        { object: 'Number', property: 'parseFloat', message: 'Use Fraction.parse.' },
      ],
    },
  },
);
