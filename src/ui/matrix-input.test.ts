// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { MatrixInput, parsePastedGrid } from './matrix-input';

function cells(mi: MatrixInput): HTMLInputElement[] {
  return [...mi.el.querySelectorAll<HTMLInputElement>('input.matrix-input__cell')];
}

describe('parsePastedGrid', () => {
  it('accepts whitespace, commas, semicolons and brackets', () => {
    expect(parsePastedGrid('1 2\n3 4')).toEqual([['1', '2'], ['3', '4']]);
    expect(parsePastedGrid('1, 2; 3, 4')).toEqual([['1', '2'], ['3', '4']]);
    expect(parsePastedGrid('[[1,2],[3,4]]')).toEqual([['1', '2'], ['3', '4']]);
    expect(parsePastedGrid('1\t3/4\n-2\t0.5')).toEqual([['1', '3/4'], ['-2', '0.5']]);
  });
});

describe('MatrixInput', () => {
  it('renders labelled cells and reads exact values', () => {
    const mi = new MatrixInput({ name: 'A', rows: 2, cols: 2 });
    document.body.append(mi.el);
    mi.setValues([['1', '2.5'], ['-3/6', '0']]);
    expect(cells(mi)[1]!.getAttribute('aria-label')).toBe('A row 1 column 2');
    const r = mi.read();
    expect(r.ok && r.matrix.map((row) => row.map(String))).toEqual([['1', '5/2'], ['-1/2', '0']]);
  });
  it('flags invalid cells (UX-AC-03)', () => {
    const mi = new MatrixInput({ name: 'A', rows: 1, cols: 3 });
    mi.setValues([['3//4', '', '1/0']]);
    const r = mi.validate();
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors.map((e) => e.col)).toEqual([0, 1, 2]);
    expect(cells(mi).every((c) => c.getAttribute('aria-invalid') === 'true')).toBe(true);
    expect(mi.el.querySelector('.matrix-input__error')!.textContent).toMatch(/Row 1, column 1/);
  });
  it('normalises fractions on blur', () => {
    const mi = new MatrixInput({ name: 'A', rows: 1, cols: 1 });
    const c = cells(mi)[0]!;
    c.value = '6/8';
    c.dispatchEvent(new Event('input'));
    c.dispatchEvent(new Event('blur'));
    expect(c.value).toBe('3/4');
  });
  it('resizes preserving the top-left block, within limits', () => {
    const onResize = vi.fn();
    const mi = new MatrixInput({ name: 'A', rows: 2, cols: 2, maxRows: 3, maxCols: 3, onResize });
    mi.setValues([['1', '2'], ['3', '4']]);
    mi.setSize(3, 1);
    expect(mi.getRaw()).toEqual([['1'], ['3'], ['0']]);
    mi.setSize(9, 9);
    expect([mi.rows, mi.cols]).toEqual([3, 3]);
    expect(onResize).toHaveBeenCalled();
  });
  it('square mode keeps n×n', () => {
    const mi = new MatrixInput({ name: 'A', rows: 3, cols: 3, square: true, minRows: 2, maxRows: 4 });
    mi.setSize(4, 2);
    expect([mi.rows, mi.cols]).toEqual([4, 4]);
    mi.identity();
    expect(mi.getRaw()[2]).toEqual(['0', '0', '1', '0']);
  });
  it('setValues fires onResize when the size changes (computed option defaults)', () => {
    const onResize = vi.fn();
    const mi = new MatrixInput({ name: 'A', rows: 2, cols: 2, onResize });
    mi.setValues([['1', '2'], ['3', '4']]);
    expect(onResize).not.toHaveBeenCalled();
    mi.setValues([['1', '2', '3']]);
    expect(onResize).toHaveBeenCalledWith(1, 3);
  });
  it('shows the limit note at the maximum size', () => {
    const mi = new MatrixInput({ name: 'A', rows: 3, cols: 3, square: true, maxRows: 4, limitNote: 'Up to 4×4.' });
    const note = mi.el.querySelector<HTMLElement>('.matrix-input__limit')!;
    expect(note.hidden).toBe(true);
    mi.setSize(4, 4);
    expect(note.hidden).toBe(false);
    expect(note.textContent).toBe('Up to 4×4.');
  });
  it('setLabels renames the steppers', () => {
    const mi = new MatrixInput({ name: 'V', rows: 3, cols: 2 });
    mi.setLabels({ rows: 'Number of vectors k', cols: 'Dimension n' });
    const groups = mi.el.querySelectorAll('.size-stepper');
    expect(groups[0]!.getAttribute('aria-label')).toBe('Number of vectors k');
    expect(groups[1]!.querySelector('button')!.getAttribute('aria-label')).toBe('Decrease dimension n');
  });
  it('paste fills and grows the grid', () => {
    const mi = new MatrixInput({ name: 'A', rows: 1, cols: 1 });
    mi.pasteGrid([['1', '2'], ['3', '4']]);
    expect(mi.getRaw()).toEqual([['1', '2'], ['3', '4']]);
  });
  it('arrow keys move between cells', () => {
    const mi = new MatrixInput({ name: 'A', rows: 2, cols: 2 });
    document.body.append(mi.el);
    const [a, , c] = cells(mi);
    a!.focus();
    a!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(c);
  });
  it('clear empties every cell', () => {
    const mi = new MatrixInput({ name: 'A', rows: 2, cols: 2 });
    mi.clear();
    expect(mi.getRaw().flat().every((v) => v === '')).toBe(true);
    expect(mi.read().ok).toBe(false);
  });
});
