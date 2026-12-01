/**
 * Jordan presets (DESIGN §5.5 names + PRD F4 edge cases). The first one loads on page open.
 */
import type { Preset } from '../../ui/feature-page';

export const PRESETS: Preset[] = [
  { id: 'diag2', label: 'Diagonalizable 2×2', values: { A: [['4', '1'], ['2', '3']] } },
  { id: 'diag3', label: 'Diagonalizable 3×3', values: { A: [['1', '2', '0'], ['0', '3', '0'], ['2', '-4', '2']] } },
  { id: 'repeated', label: 'Repeated λ, still diagonalizable', values: { A: [['4', '0', '1'], ['2', '3', '2'], ['1', '0', '4']] } },
  { id: 'block2', label: 'Jordan block 2×2 (defective)', values: { A: [['3', '1'], ['-1', '1']] } },
  { id: 'block2plus1', label: '3×3 with one 2-block', values: { A: [['1', '1', '0'], ['-1', '3', '0'], ['1', '-1', '3']] } },
  { id: 'block3', label: '3×3 single Jordan block', values: { A: [['0', '1', '0'], ['-1', '1', '1'], ['-1', '0', '2']] } },
  {
    id: 'two-blocks',
    label: '4×4 two 2-blocks (same λ)',
    values: { A: [['1', '1', '0', '0'], ['0', '1', '0', '0'], ['0', '1', '1', '0'], ['1', '1', '-1', '1']] },
  },
  { id: 'rotation', label: 'Rotation (complex λ)', values: { A: [['0', '-1'], ['1', '0']] } },
];
