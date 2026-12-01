// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mountFeaturePage, type FeaturePageConfig } from './feature-page';
import { matrixView } from '../steps/build';

function config(overrides: Partial<FeaturePageConfig> = {}): FeaturePageConfig {
  return {
    id: 'multiply',
    intro: 'Test page.',
    inputs: [{ key: 'A', options: { rows: 2, cols: 2, maxRows: 5, maxCols: 5 } }],
    presets: [
      { id: 'small', label: 'Small', values: { A: [['1', '2'], ['3', '4']] } },
      { id: 'big', label: 'Big', values: { A: [['1', '2', '3', '4'], ['1', '2', '3', '4']] } },
      { id: 'forced', label: 'Forced off', values: { A: [['1']] }, options: { detail: 'false' } },
    ],
    options: [
      { name: 'detail', label: 'Show each product', type: 'checkbox', default: (s) => String(s['A']!.rows <= 3 && s['A']!.cols <= 3) },
      { name: 'line', label: 'Line', type: 'select', default: 'auto', choices: [{ value: 'auto', label: 'Auto' }, { value: 'r1', label: 'R1' }] },
    ],
    compute: ({ matrices }) => ({ ok: true, steps: [{ id: 's', title: 'T', narration: 'N', matrices: [matrixView('A', matrices['A']!)] }] }),
    ...overrides,
  };
}

describe('mountFeaturePage options', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    window.history.replaceState(null, '', '/multiply.html');
  });

  it('computed defaults follow input size until set explicitly', () => {
    const page = mountFeaturePage(config());
    expect(page.options['detail']).toBe('true'); // first preset 2×2
    page.loadPreset('big');
    expect(page.options['detail']).toBe('false'); // 2×4
    page.inputs['A']!.setSize(2, 2);
    expect(page.options['detail']).toBe('true');
    page.setOption('detail', 'false'); // explicit: stops following
    page.inputs['A']!.setSize(3, 3);
    expect(page.options['detail']).toBe('false');
    page.loadPreset('small'); // preset without the option → automatic again
    expect(page.options['detail']).toBe('true');
    page.loadPreset('forced');
    expect(page.options['detail']).toBe('false');
  });

  it('URL options win over computed defaults', () => {
    window.history.replaceState(null, '', '/multiply.html?A=1,2;3,4&detail=false');
    const page = mountFeaturePage(config());
    expect(page.options['detail']).toBe('false');
    expect((document.querySelector('input[type="checkbox"]') as HTMLInputElement).checked).toBe(false);
  });

  it('onOptionChange fires for changes only, and setOptionChoices replaces choices', () => {
    const onOptionChange = vi.fn();
    const page = mountFeaturePage(config({ onOptionChange }));
    onOptionChange.mockClear();
    page.setOption('line', 'r1');
    expect(onOptionChange).toHaveBeenCalledWith('line', 'r1', page);
    onOptionChange.mockClear();
    page.setOption('line', 'r1');
    expect(onOptionChange).not.toHaveBeenCalled();
    page.setOptionChoices('line', [{ value: 'auto', label: 'Auto' }, { value: 'c1', label: 'C1' }]);
    expect(page.options['line']).toBe('auto');
    expect(onOptionChange).toHaveBeenCalledWith('line', 'auto', page);
    expect([...document.querySelectorAll('select option')].map((o) => (o as HTMLOptionElement).value)).toContain('c1');
  });
});
