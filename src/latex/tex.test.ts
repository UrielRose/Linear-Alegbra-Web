import { describe, expect, it } from 'vitest';
import { augmentedTex, factorTex, matrixTex, productSumTex, roleTex, rowOpSpeech, rowOpTex, signedSumTex, vectorTex } from './tex';
import { frac } from '../core/rational';
import * as M from '../core/matrix';
import { Polynomial } from '../core/polynomial';

describe('tex helpers', () => {
  it('matrices and vectors', () => {
    expect(matrixTex(M.matrix([[1, '1/2'], [0, -3]]))).toBe('\\begin{bmatrix} 1 & \\frac{1}{2} \\\\ 0 & -3 \\end{bmatrix}');
    expect(vectorTex([frac(1), frac(2)], 'pmatrix')).toBe('\\begin{pmatrix} 1 \\\\ 2 \\end{pmatrix}');
    expect(augmentedTex(M.matrix([[1, 2, 3]]), 2)).toBe('\\left[\\begin{array}{cc|c} 1 & 2 & 3 \\end{array}\\right]');
  });
  it('row operations', () => {
    expect(rowOpTex({ kind: 'add', target: 1, source: 0, factor: frac(-3) })).toBe('R_{2} \\leftarrow R_{2} - 3R_{1}');
    expect(rowOpTex({ kind: 'add', target: 2, source: 0, factor: frac('1/2') })).toBe('R_{3} \\leftarrow R_{3} + \\tfrac{1}{2}R_{1}');
    expect(rowOpTex({ kind: 'swap', i: 0, j: 2 })).toBe('R_{1} \\leftrightarrow R_{3}');
    expect(rowOpTex({ kind: 'scale', row: 0, factor: frac(-1) })).toBe('R_{1} \\leftarrow -R_{1}');
    expect(rowOpSpeech({ kind: 'add', target: 1, source: 0, factor: frac(-3) })).toBe('Replace row 2 with row 2 minus 3 times row 1.');
  });
  it('parenthesises negative factors and sums', () => {
    expect(factorTex(frac(-1))).toBe('\\left(-1\\right)');
    expect(factorTex(frac(4))).toBe('4');
    expect(factorTex(Polynomial.of([2, -1]))).toBe('\\left(-\\lambda + 2\\right)');
    expect(factorTex('\\frac{1 \\pm \\sqrt{5}}{2}')).toBe('\\frac{1 \\pm \\sqrt{5}}{2}');
  });
  it('product sums (MUL-AC-05 formatting)', () => {
    expect(productSumTex([[frac(2), frac(3)], [frac(-1), frac(4)], [frac(0), frac(5)]])).toBe('2\\cdot 3 + \\left(-1\\right)\\cdot 4 + 0\\cdot 5');
  });
  it('signed sums and role classes', () => {
    expect(signedSumTex(['3', '-2', '\\lambda'])).toBe('3 - 2 + \\lambda');
    expect(roleTex('pivot', 'a_{11}')).toBe('\\htmlClass{tex-pivot}{a_{11}}');
  });
});
