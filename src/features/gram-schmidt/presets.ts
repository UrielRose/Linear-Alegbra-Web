/**
 * Gram–Schmidt presets (DESIGN §5.5 names + PRD F5 edge cases / §7 reference cases).
 * Values are n×k grids with the vectors as COLUMNS (the default input layout).
 */
import { Fraction } from '../../core/rational';
import { rank } from '../../core/rref';
import type { Preset } from '../../ui/feature-page';

export const PRESETS: Preset[] = [
  // PRD §7: (1,1,0), (1,0,1), (0,1,1). Loaded on page open.
  { id: '3d', label: '3D basis', values: { A: [['1', '1', '0'], ['1', '0', '1'], ['0', '1', '1']] } },
  // A 2D pair: (3,1), (2,2).
  { id: '2d', label: '2D basis', values: { A: [['3', '2'], ['1', '2']] } },
  // v₃ = v₁ + v₂.
  { id: 'dependent', label: '3D with a dependent vector', values: { A: [['1', '1', '2'], ['0', '1', '1'], ['1', '0', '1']] } },
  // (1,1,0), (1,−1,0), (0,0,2): every projection is 0.
  { id: 'orthogonal', label: 'Already orthogonal', values: { A: [['1', '1', '0'], ['1', '-1', '0'], ['0', '0', '2']] } },
  // (3/5, 4/5), (−4/5, 3/5): normalization shows ‖u‖ = 1.
  { id: 'orthonormal', label: 'Already orthonormal (fractions)', values: { A: [['3/5', '-4/5'], ['4/5', '3/5']] } },
  // k = 3 > n = 2.
  { id: 'wide', label: 'More vectors than dimensions', values: { A: [['1', '3', '-1'], ['2', '1', '1']] } },
  { id: 'zero', label: 'All zero vectors', values: { A: [['0', '0'], ['0', '0'], ['0', '0']] } },
  // n = 4: component view instead of the diagram.
  { id: '4d', label: '4D (component view)', values: { A: [['1', '1', '1'], ['1', '2', '0'], ['1', '3', '0'], ['1', '4', '-1']] } },
  // 5 vectors in ℚ⁵ (largest input).
  {
    id: '5d',
    label: '5 vectors in 5D',
    values: {
      A: [
        ['1', '1', '0', '0', '1'],
        ['1', '0', '1', '0', '0'],
        ['0', '1', '1', '1', '0'],
        ['0', '0', '1', '1', '1'],
        ['1', '0', '0', '1', '1'],
      ],
    },
  },
];

/** Random small integers with full rank (DESIGN §5.5: GS randomize guarantees independence when k ≤ n). */
export function randomIndependent(rows: number, cols: number, rand: () => number = Math.random): string[][] {
  let grid: string[][] = [];
  for (let attempt = 0; attempt < 50; attempt++) {
    grid = Array.from({ length: rows }, () => Array.from({ length: cols }, () => String(Math.floor(rand() * 7) - 3)));
    const m = grid.map((r) => r.map((x) => Fraction.from(x)));
    if (rank(m) === Math.min(rows, cols)) return grid;
  }
  return grid;
}
