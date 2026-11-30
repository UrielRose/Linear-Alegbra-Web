// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { decodeMatrix, encodeMatrix, featureLink, readStep, writeQuery, writeStep, readQuery } from './url-state';

describe('url state', () => {
  it('round-trips matrices', () => {
    const m = [['2', '1', '0'], ['1', '3/4', '-5']];
    expect(decodeMatrix(encodeMatrix(m))).toEqual(m);
  });
  it('rejects ragged / empty matrices', () => {
    expect(decodeMatrix('1,2;3')).toBeNull();
    expect(decodeMatrix('')).toBeNull();
    expect(decodeMatrix('1,,2')).toBeNull();
  });
  it('writes query + step hash', () => {
    writeQuery({ A: '1,2;3,4', method: 'row' });
    writeStep(3);
    expect(readQuery().get('A')).toBe('1,2;3,4');
    expect(readQuery().get('method')).toBe('row');
    expect(readStep()).toBe(3);
    expect(window.location.hash).toBe('#step=4');
  });
  it('feature links', () => {
    expect(featureLink('jordan.html', { A: '1,0;0,1' })).toBe('jordan.html?A=1%2C0%3B0%2C1');
  });
});
