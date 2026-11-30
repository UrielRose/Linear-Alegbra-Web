/**
 * Multiplication presets (DESIGN §5.5 names + PRD §7 reference cases / edge cases).
 * The first preset loads when the page opens.
 */
import type { Preset } from '../../ui/feature-page';

export const PRESETS: Preset[] = [
  {
    id: '2x2',
    label: '2×2 · 2×2',
    values: { A: [['1', '2'], ['3', '4']], B: [['5', '6'], ['7', '8']] },
  },
  {
    id: '2x3-3x2',
    label: '2×3 · 3×2',
    values: { A: [['1', '2', '3'], ['4', '5', '6']], B: [['1', '2'], ['0', '1'], ['2', '-1']] },
  },
  {
    id: 'identity',
    label: 'Identity check',
    values: { A: [['1', '0', '0'], ['0', '1', '0'], ['0', '0', '1']], B: [['2', '-1', '3'], ['0', '4', '1'], ['5', '2', '-2']] },
  },
  {
    id: 'rotation-scale',
    label: 'Rotation · scale',
    values: { A: [['0', '-1'], ['1', '0']], B: [['2', '0'], ['0', '3']] },
  },
  {
    id: 'dot',
    label: 'Row · column (dot product)',
    values: { A: [['1', '-2', '3']], B: [['4'], ['0'], ['-1']] },
  },
  {
    id: 'outer',
    label: 'Column · row (outer product)',
    values: { A: [['1'], ['2'], ['-1']], B: [['3', '0', '1/2']] },
  },
  {
    id: 'fractions',
    label: 'Fractions',
    values: { A: [['1/2', '2/3'], ['3/4', '-1']], B: [['2', '1/3'], ['-3/2', '6/5']] },
  },
  {
    id: 'mismatch-ba',
    label: 'Size mismatch (B·A works)',
    values: { A: [['1', '2', '3'], ['4', '5', '6']], B: [['1', '0'], ['2', '1']] },
  },
  {
    id: 'mismatch',
    label: 'Size mismatch (neither order)',
    values: { A: [['1', '2'], ['3', '4'], ['5', '6']], B: [['1', '0'], ['0', '1'], ['1', '1']] },
  },
];
