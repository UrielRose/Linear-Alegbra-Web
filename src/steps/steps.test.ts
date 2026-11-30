import { describe, expect, it } from 'vitest';
import { cellKey, matrixView, op, placeholderView, stepIds, vectorView, withRoles } from './build';
import { findDecimal, validateSteps } from './validate';
import type { Step } from './types';
import * as M from '../core/matrix';
import { Surd } from '../core/surd';

describe('step builders', () => {
  it('builds keyed matrix views with display values', () => {
    const v = matrixView('A', M.matrix([[1, '-1/2']]), { label: 'A', roles: (_i, j) => (j === 1 ? ['pivot'] : undefined) });
    expect(v.cells[0]![0]!.key).toBe(cellKey('A', 0, 0));
    expect(v.cells[0]![1]).toMatchObject({ key: 'A:0:1', value: '−1/2', roles: ['pivot'], speech: 'minus 1 over 2' });
  });
  it('supports custom keys (FLIP into minors), surds, placeholders', () => {
    const minor = matrixView('M', [['4', '5']], { key: (i, j) => `A:${i + 1}:${j + 1}` });
    expect(minor.cells[0]![1]!.key).toBe('A:1:2');
    expect(vectorView('e', [Surd.sqrt(2)]).cells[0]![0]!.value).toBe('√2');
    expect(placeholderView('C', 1, 2).cells[0]![1]).toMatchObject({ value: '?', roles: ['placeholder'] });
  });
  it('withRoles merges without duplicates', () => {
    const v = withRoles(matrixView('A', [['1']], { roles: () => ['current'] }), () => ['current', 'operand']);
    expect(v.cells[0]![0]!.roles).toEqual(['current', 'operand']);
  });
  it('stepIds are deterministic', () => {
    const next = stepIds('det');
    expect([next(), next()]).toEqual(['det-1', 'det-2']);
  });
});

describe('validateSteps', () => {
  const good: Step = {
    id: 's1',
    title: 'Start',
    narration: 'Here is A.',
    explanationTex: 'A',
    matrices: [matrixView('A', [['1', '3/4']]), op('eq', '=')],
  };
  it('accepts a well-formed step list', () => {
    expect(validateSteps([good])).toEqual([]);
  });
  it('flags empties, duplicates, decimals and TeX in narration', () => {
    const bad: Step[] = [
      { ...good, title: '', narration: 'det is \\frac12' },
      { ...good, id: 's1', explanationTex: '0.75', matrices: [matrixView('A', [['0.5', '1']]), matrixView('A', [['1']])] },
    ];
    const msgs = validateSteps(bad).map((i) => i.message);
    expect(msgs).toContain('Empty title');
    expect(msgs).toContain('Narration contains TeX/symbol characters');
    expect(msgs).toContain('Duplicate step id');
    expect(msgs.some((m) => m.startsWith('Decimal "0.75"'))).toBe(true);
    expect(msgs.some((m) => m.startsWith('Decimal "0.5"'))).toBe(true);
    expect(msgs).toContain('Duplicate stage key "A"');
  });
  it('findDecimal', () => {
    expect(findDecimal('x = 1.5')).toBe('1.5');
    expect(findDecimal('3/4 and R_{1}.')).toBeNull();
    expect(findDecimal('\\frac{1}{2}')).toBeNull();
  });
});
