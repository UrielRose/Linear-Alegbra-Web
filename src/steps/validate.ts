/**
 * Structural checks for step lists. Used by every feature's unit tests (and by QA) to
 * enforce PRD UX-AC-05 (non-empty title/explanation/math), UX-AC-10 (no decimals) and
 * the viewer's key contract (DESIGN §2.1).
 */
import { isOperator, type Step } from './types';

/** A decimal number like "0.75" or "1.5" (but not "R_1.", version-like text is not expected). */
const DECIMAL_RE = /(^|[^\w.])\d*\.\d+(?![\w])/;

export interface StepIssue {
  stepId: string;
  message: string;
}

export interface ValidateOptions {
  /** Require explanationTex on every step (PRD UX-AC-05). Default true. */
  requireTex?: boolean;
}

export function findDecimal(text: string): string | null {
  const m = DECIMAL_RE.exec(text);
  return m ? m[0].trim() : null;
}

export function validateSteps(steps: readonly Step[], options: ValidateOptions = {}): StepIssue[] {
  const requireTex = options.requireTex ?? true;
  const issues: StepIssue[] = [];
  const ids = new Set<string>();
  if (steps.length === 0) issues.push({ stepId: '-', message: 'Step list is empty' });
  for (const s of steps) {
    const add = (message: string): void => {
      issues.push({ stepId: s.id, message });
    };
    if (ids.has(s.id)) add('Duplicate step id');
    ids.add(s.id);
    if (!s.title.trim()) add('Empty title');
    if (s.title.length > 64) add(`Title longer than 64 chars: "${s.title}"`);
    if (!s.narration.trim()) add('Empty narration');
    if (/[\\$^_{}]/.test(s.narration)) add('Narration contains TeX/symbol characters');
    if (requireTex && !s.explanationTex?.trim()) add('Missing explanationTex');
    const texts = [s.title, s.narration, s.explanation ?? '', s.explanationTex ?? '', s.result?.tex ?? ''];
    const matrixKeys = new Set<string>();
    const cellKeys = new Set<string>();
    for (const item of s.matrices) {
      if (matrixKeys.has(item.key)) add(`Duplicate stage key "${item.key}"`);
      matrixKeys.add(item.key);
      if (isOperator(item)) continue;
      if (item.label) texts.push(item.label);
      for (const row of item.cells)
        for (const c of row) {
          if (cellKeys.has(c.key)) add(`Duplicate cell key "${c.key}"`);
          cellKeys.add(c.key);
          texts.push(c.value);
        }
    }
    for (const a of s.annotations ?? []) if ('tex' in a) texts.push(a.tex);
    for (const t of texts) {
      const d = findDecimal(t);
      if (d) add(`Decimal "${d}" rendered in "${t}"`);
    }
  }
  return issues;
}
