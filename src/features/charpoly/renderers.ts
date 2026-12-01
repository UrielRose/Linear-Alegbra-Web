/**
 * Custom stage renderers for the characteristic-polynomial page.
 *
 * `poly-table` (DESIGN §3.3 "term collector"): one row per top-level term of the
 * expansion, one column per power of λ. Like powers share a column *and* a colour, so
 * colour is never the only cue. The sum row holds the collected coefficients.
 * All text comes from exact TeX built by the algorithm; nothing is computed here.
 */
import { h } from '../../ui/dom';
import { texElement } from '../../ui/katex';
import type { CustomRenderer } from '../../ui/step-viewer';
import type { PolyTableData } from './algorithm';

function degreeHeader(k: number): string {
  return k === 0 ? '1' : k === 1 ? '\\lambda' : `\\lambda^{${k}}`;
}

export const renderPolyTable: CustomRenderer = (container, raw) => {
  const data = raw as PolyTableData;
  const table = h('table', { class: 'poly-table' });
  table.append(h('caption', { class: 'visually-hidden' }, data.caption));
  const headRow = h('tr', {}, h('th', { scope: 'col', class: 'poly-table__corner' }, h('span', { class: 'visually-hidden' }, 'Term')));
  for (const k of data.degrees) {
    headRow.append(h('th', { scope: 'col', class: `poly-table__head poly-table__col--deg-${k}` }, texElement(degreeHeader(k))));
  }
  table.append(h('thead', {}, headRow));
  const body = h('tbody');
  for (const row of data.rows) {
    const tr = h('tr', { class: `poly-table__row poly-table__row--${row.state}` });
    if (row.state === 'current') tr.setAttribute('aria-current', 'true');
    tr.append(h('th', { scope: 'row', class: 'poly-table__label' }, texElement(row.label)));
    row.cells.forEach((cell, c) => {
      const k = data.degrees[c]!;
      const td = h('td', { class: `poly-table__cell poly-table__col--deg-${k}` });
      if (cell) td.append(texElement(cell));
      else if (row.state === 'pending') td.append(h('span', { class: 'poly-table__empty', 'aria-hidden': 'true' }, '·'), h('span', { class: 'visually-hidden' }, 'not yet expanded'));
      tr.append(td);
    });
    body.append(tr);
  }
  table.append(body);
  if (data.sum) {
    const tr = h('tr', { class: 'poly-table__sum' }, h('th', { scope: 'row', class: 'poly-table__label' }, texElement('p(\\lambda)')));
    data.sum.forEach((cell, c) => {
      tr.append(h('td', { class: `poly-table__cell poly-table__col--deg-${data.degrees[c]!}` }, texElement(cell)));
    });
    table.append(h('tfoot', {}, tr));
  }
  container.append(h('div', { class: 'poly-table-wrap' }, table));
};

export const renderers: Record<string, CustomRenderer> = {
  'poly-table': renderPolyTable,
};
