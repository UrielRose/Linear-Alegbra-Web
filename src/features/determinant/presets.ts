/**
 * Determinant presets (DESIGN §5.5 names + PRD §7 reference cases / edge cases).
 * The first preset loads on page open.
 */
import type { Preset } from '../../ui/feature-page';

export const PRESETS: Preset[] = [
  {
    id: 'zero-column',
    label: '3×3 with a zero-friendly column',
    values: { A: [['2', '1', '3'], ['4', '0', '1'], ['-2', '0', '5']] },
  },
  {
    id: 'row-swap',
    label: 'Needs a row swap',
    values: { A: [['0', '2', '1'], ['1', '1', '0'], ['2', '0', '3']] },
  },
  {
    id: 'singular',
    label: 'Singular (det = 0)',
    values: { A: [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9']] },
  },
  {
    id: 'sparse4',
    label: '4×4 sparse',
    values: { A: [['1', '0', '2', '0'], ['0', '3', '0', '1'], ['2', '0', '0', '1'], ['0', '1', '1', '0']] },
  },
  {
    id: 'two-by-two',
    label: '2×2: ad − bc',
    values: { A: [['2', '1'], ['1', '3']] },
  },
  {
    id: 'fractions4',
    label: '4×4 with fractions',
    values: { A: [['1/2', '1', '0', '2'], ['1', '1/3', '1', '0'], ['0', '2', '1/4', '1'], ['3', '0', '1', '-1/2']] },
  },
  {
    id: 'zero-row',
    label: 'Zero row (det = 0)',
    values: { A: [['1', '2', '3'], ['0', '0', '0'], ['4', '5', '6']] },
  },
  {
    id: 'five',
    label: '5×5 integer (row reduction)',
    values: {
      A: [
        ['2', '1', '0', '3', '1'],
        ['1', '0', '2', '1', '4'],
        ['0', '3', '1', '2', '0'],
        ['4', '1', '1', '0', '2'],
        ['1', '2', '3', '1', '1'],
      ],
    },
    options: { method: 'row' },
  },
  {
    id: 'one',
    label: '1×1',
    values: { A: [['-7']] },
  },
];
