/** Entry for demo.html — reference wiring of mountFeaturePage (see algorithm.ts). */
import '../../styles/main.css';
import { mountFeaturePage } from '../../ui/feature-page';
import { demoSteps } from './algorithm';

mountFeaturePage({
  id: 'determinant', // borrows a nav slot; demo only
  intro: 'Foundation demo: shared step builders rendered by the shared Step Viewer.',
  tabs: {
    name: 'method',
    label: 'Method',
    default: 'rref',
    items: [
      { value: 'rref', label: 'Row reduction (RREF)' },
      { value: 'cofactor', label: 'Cofactor expansion' },
    ],
  },
  inputs: [{ key: 'A', options: { rows: 3, cols: 3, maxRows: 5, maxCols: 5 } }],
  presets: [
    { id: 'swap', label: 'Needs a row swap', values: { A: [['0', '2', '1'], ['1', '1', '0'], ['2', '0', '3/2']] } },
    { id: 'rank2', label: 'Rank 2', values: { A: [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9']] } },
    { id: 'sparse4', label: '4×4 sparse', values: { A: [['1', '0', '2', '0'], ['0', '3', '0', '1'], ['2', '0', '0', '1'], ['0', '1', '1', '0']] }, options: { method: 'cofactor' } },
  ],
  compute: ({ matrices, options }) => demoSteps(matrices['A']!, options['method'] === 'cofactor' ? 'cofactor' : 'rref'),
});
