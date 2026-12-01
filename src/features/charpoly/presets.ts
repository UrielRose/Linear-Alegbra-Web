/**
 * Characteristic-polynomial presets (DESIGN §5.5 names + PRD F3 edge cases and §7 CP
 * reference cases). The first preset loads on page open.
 */
import type { Preset } from '../../ui/feature-page';

export const PRESETS: Preset[] = [
  { id: 'integer-roots-3', label: '3×3 integer roots', values: { A: [['1', '2', '0'], ['2', '1', '0'], ['0', '0', '2']] } },
  { id: 'distinct-2', label: '2×2 distinct', values: { A: [['2', '1'], ['1', '2']] } },
  { id: 'triangular-3', label: '3×3 triangular', values: { A: [['2', '1', '-1'], ['0', '-1', '4'], ['0', '0', '3']] } },
  { id: 'repeated-3', label: '3×3 repeated root', values: { A: [['3', '1', '1'], ['1', '3', '1'], ['1', '1', '3']] } },
  { id: 'rotation', label: 'Rotation (complex roots)', values: { A: [['0', '-1'], ['1', '0']] } },
  { id: 'golden', label: 'Irrational roots (golden ratio)', values: { A: [['1', '1'], ['1', '0']] } },
  { id: 'cubic-irreducible', label: 'No rational roots (degree 3)', values: { A: [['0', '0', '2'], ['1', '0', '0'], ['0', '1', '0']] } },
  { id: 'triangular-4', label: '4×4 triangular', values: { A: [['1', '2', '0', '3'], ['0', '2', '1', '-1'], ['0', '0', '2', '4'], ['0', '0', '0', '-1']] } },
  { id: 'fractions-3', label: '3×3 with fractions', values: { A: [['1/2', '1', '0'], ['0', '3/2', '0'], ['1', '0', '-1']] } },
  {
    id: 'five',
    label: '5×5',
    values: {
      A: [
        ['2', '1', '0', '0', '1'],
        ['1', '2', '0', '0', '0'],
        ['0', '0', '0', '-1', '0'],
        ['0', '0', '1', '0', '0'],
        ['0', '0', '0', '0', '5'],
      ],
    },
  },
  { id: 'zero-3', label: 'Zero matrix', values: { A: [['0', '0', '0'], ['0', '0', '0'], ['0', '0', '0']] } },
  { id: 'one', label: '1×1', values: { A: [['5']] } },
];

/** Random small integers in [−5, 5] with about 25 % zeros (DESIGN §5.5: readable expansions). */
export function randomCharpolyMatrix(rows: number, cols: number, rand: () => number = Math.random): string[][] {
  return Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => (rand() < 0.25 ? '0' : String(Math.floor(rand() * 11) - 5))),
  );
}
