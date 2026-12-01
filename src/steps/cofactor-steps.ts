/**
 * Shared step builder: Laplace (cofactor) expansion as steps, generic over the entry type.
 * Used by the determinant package (entries in ℚ) and the characteristic-polynomial
 * package (entries in ℚ[λ]); both get identical visuals (DESIGN §3.2, §3.3 step 3).
 *
 * Per expansion node of size ≥ 3:
 *   1. "Expand along row/column k": sign pattern overlay, line highlighted, formula.
 *   2. One step per term: entry = pivot, its row & column struck out, the minor slides
 *      out (minor cells keep their parent keys → FLIP). Zero entries: "skipped".
 *      Minors of size ≥ 3 recurse (their steps get a nested group label).
 *   3. "Add the terms": the running sum and the node's value.
 * 2×2 nodes: one "ad − bc" step. 1×1: one step.
 */
import type { CofactorNode, CofactorTerm, ExpansionLine } from '../core/cofactor';
import { factorTex } from '../latex/tex';
import { cellKey, matrixView } from './build';
import type { MatrixView, Role, Step } from './types';

/** Entry types must format themselves (Fraction and Polynomial both do). */
export interface Formattable {
  toDisplay(): string;
  toTex(): string;
  toSpeech(): string;
  isZero(): boolean;
}

export interface CofactorStepOptions {
  ids: () => string;
  /** Stage key of the root matrix (default "A"). */
  matrixKey?: string;
  /** KaTeX of the quantity being computed at the root (default "\\det A"). */
  detTex?: string;
  /** Plain words of the same, for narration (default "the determinant of A"). */
  detSpeech?: string;
  /** Group label for root-level steps (default "Expand"). */
  group?: string;
  /** Cell size for matrices with wide entries (polynomials). */
  size?: MatrixView['size'];
  /**
   * How the ROOT expansion line was chosen (minors are always chosen automatically):
   * 'auto' (default) narrates "the line with the most zeros"; 'user' narrates
   * "the line you chose". `lineReason` overrides the sentence entirely.
   */
  lineChoice?: 'auto' | 'user';
  /** Custom plain-text reason for the root line, e.g. "Row 2 has the most zeros." */
  lineReason?: string;
  /**
   * Custom cell text for entries, e.g. constant-first polynomials in A − λI:
   * `{ display: (p) => p.toDisplay('λ', { ascending: true }), speech: (p) => p.toSpeech('lambda', { ascending: true }) }`.
   */
  cell?: { display: (x: Formattable) => string; speech?: (x: Formattable) => string };
}

const ORD = (n: number): string => String(n + 1);

function lineName(line: ExpansionLine): string {
  return `${line.kind === 'row' ? 'row' : 'column'} ${ORD(line.index)}`;
}

/** "a_{12}" style subscript for 0-based (i, j). */
function sub(i: number, j: number): string {
  return `${i + 1}${j + 1}`;
}

function termTex<T extends Formattable>(t: CofactorTerm<T>, minorDetTex: string): string {
  const sign = t.sign === 1 ? '+' : '-';
  return `${sign}\\,${factorTex(t.entry.toTex())}\\cdot ${minorDetTex}`;
}

function joinSigned(parts: string[]): string {
  const s = parts.join(' ').trim();
  return s.startsWith('+') ? s.slice(1).trim() : s;
}

export function cofactorExpansionSteps<T extends Formattable>(root: CofactorNode<T>, opts: CofactorStepOptions): Step[] {
  const steps: Step[] = [];
  const rootKey = opts.matrixKey ?? 'A';
  const size = opts.size;

  const view = (key: string, node: CofactorNode<T>, label: string, roles?: (i: number, j: number) => Role[] | undefined, keyFn?: (i: number, j: number) => string): MatrixView =>
    matrixView(key, opts.cell ? node.matrix.map((r) => r.map((x) => ({ toDisplay: () => opts.cell!.display(x), toSpeech: () => opts.cell!.speech?.(x) ?? x.toSpeech() }))) : node.matrix, {
      label,
      ariaName: `Matrix ${key}`,
      decoration: 'det-bars',
      ...(roles ? { roles } : {}),
      ...(keyFn ? { key: keyFn } : {}),
      ...(size ? { size } : {}),
    });

  const reasonFor = (line: ExpansionLine, isRoot: boolean): string => {
    if (isRoot && opts.lineReason) return opts.lineReason;
    const what = line.kind === 'row' ? 'This row' : 'This column';
    if (isRoot && opts.lineChoice === 'user') {
      const zeros = root.terms.filter((t) => t.skipped).length;
      return `${what} is the one you chose${zeros > 0 ? `; each of its ${zeros} zero ${zeros === 1 ? 'entry removes' : 'entries remove'} a whole term` : ''}.`;
    }
    return `${what} has the most zeros, and each zero entry removes a whole term.`;
  };

  const walk = (node: CofactorNode<T>, key: string, label: string, detTex: string, detSpeech: string, group: string, isRoot = false): void => {
    const push = (s: Omit<Step, 'id' | 'group'>): void => {
      steps.push({ id: opts.ids(), group, ...s });
    };
    if (node.method === '1x1') {
      const a = node.matrix[0]![0]!;
      push({
        title: '1×1 determinant',
        narration: `The determinant of a 1 by 1 matrix is its only entry, ${a.toSpeech()}.`,
        explanationTex: `${detTex} = ${a.toTex()}`,
        matrices: [view(key, node, label, () => ['result'])],
      });
      return;
    }
    if (node.method === '2x2') {
      const [[a, b], [c, d]] = node.matrix as [[T, T], [T, T]];
      push({
        title: '2×2 determinant: ad − bc',
        narration: `For a 2 by 2 matrix, multiply the main diagonal and subtract the product of the other diagonal: ${a.toSpeech()} times ${d.toSpeech()} minus ${b.toSpeech()} times ${c.toSpeech()} equals ${node.det.toSpeech()}.`,
        explanation: 'Multiply the [[result:main diagonal]], then subtract the product of the [[pivot:other diagonal]].',
        explanationTex: `${detTex} = ${factorTex(a.toTex())}\\cdot ${factorTex(d.toTex())} - ${factorTex(b.toTex())}\\cdot ${factorTex(c.toTex())} = ${node.det.toTex()}`,
        matrices: [view(key, node, label, (i, j) => (i === j ? ['result'] : ['pivot']))],
        result: { label: 'Value', tex: `${detTex} = ${node.det.toTex()}` },
      });
      return;
    }
    const line = node.line!;
    const onLine = (i: number, j: number): boolean => (line.kind === 'row' ? i === line.index : j === line.index);
    const formula = joinSigned(node.terms.map((t) => termTex(t, `M_{${sub(t.i, t.j)}}`)));
    push({
      title: `Expand along ${lineName(line)}`,
      narration: `Expand ${detSpeech} along ${lineName(line)}. ${reasonFor(line, isRoot)} Signs follow the checkerboard pattern plus, minus, plus.`,
      explanation: `Expand along ${lineName(line)}. ${reasonFor(line, isRoot)} Each entry is multiplied by its sign (checkerboard pattern) and its minor.`,
      explanationTex: `${detTex} = ${formula}`,
      matrices: [view(key, node, label, (i, j) => (onLine(i, j) ? ['current'] : undefined))],
      annotations: [{ kind: 'sign-pattern', matrixKey: key }, { kind: 'band', matrixKey: key, axis: line.kind, index: line.index }],
    });

    const done: string[] = [];
    for (const t of node.terms) {
      const minorKey = `${key}/${sub(t.i, t.j)}`;
      const minorDetTex = `\\det M_{${sub(t.i, t.j)}}`;
      const parentRoles = (i: number, j: number): Role[] | undefined => (i === t.i && j === t.j ? ['pivot'] : i === t.i || j === t.j ? ['eliminated'] : undefined);
      const signWord = t.sign === 1 ? 'plus' : 'minus';
      if (t.skipped) {
        done.push(`+\\,0`);
        push({
          title: `Term ${sub(t.i, t.j)}: zero, skipped`,
          narration: `The entry in row ${ORD(t.i)}, column ${ORD(t.j)} is 0, so this whole term is 0 and its minor is never computed.`,
          explanation: 'This [[pivot:entry]] is 0, so the term is 0 · M = 0. Skipped: this is why expanding along zeros saves work.',
          explanationTex: `${t.sign === 1 ? '+' : '-'}\\,0\\cdot M_{${sub(t.i, t.j)}} = 0`,
          matrices: [view(key, node, label, parentRoles)],
          result: { label: 'So far', tex: `${detTex} = ${joinSigned([...done])} + \\cdots` },
        });
        continue;
      }
      // Minor cells keep the parent's keys so they slide out of the parent (FLIP);
      // the parent's copies get a suffixed key and stay in place.
      const minorView = view(minorKey, t.minorNode!, `M_{${sub(t.i, t.j)}}`, undefined, (r, c) => cellKey(key, r < t.i ? r : r + 1, c < t.j ? c : c + 1));
      const parentView = view(key, node, label, parentRoles, (i, j) => (i === t.i || j === t.j ? cellKey(key, i, j) : `${cellKey(key, i, j)}@p`));
      push({
        title: `Term ${sub(t.i, t.j)}: minor M${sub(t.i, t.j)}`,
        narration: `Take the entry ${t.entry.toSpeech()} in row ${ORD(t.i)}, column ${ORD(t.j)} with sign ${signWord}. Delete its row and column; what remains is the minor M ${ORD(t.i)} ${ORD(t.j)}.`,
        explanation: `Take the [[pivot:entry]] in row ${ORD(t.i)}, column ${ORD(t.j)} with sign ${t.sign === 1 ? '+' : '−'}. Strike out its row and column; the rest is the minor.`,
        explanationTex: `(-1)^{${t.i + 1}+${t.j + 1}}\\, ${factorTex(t.entry.toTex())}\\cdot ${minorDetTex}`,
        matrices: [parentView, { key: `${key}-arrow-${sub(t.i, t.j)}`, text: '→' }, minorView],
        annotations: [{ kind: 'chip', tex: t.sign === 1 ? '+' : '-', tone: t.sign === 1 ? 'result' : 'pivot', label: 'Sign' }],
        compound: true,
      });
      // Recurse into the minor (nested group label for big minors, PRD F1 step 4).
      const childGroup = t.minorNode!.size >= 3 ? `${group} › M${sub(t.i, t.j)}` : group;
      walk(t.minorNode!, minorKey, `M_{${sub(t.i, t.j)}}`, minorDetTex, `the minor M ${ORD(t.i)} ${ORD(t.j)}`, childGroup);
      done.push(`${t.sign === 1 ? '+' : '-'}\\,${factorTex(t.entry.toTex())}\\cdot ${factorTex(t.minorNode!.det.toTex())}`);
      push({
        title: `Term ${sub(t.i, t.j)} value`,
        narration: `This term is ${signWord} ${t.entry.toSpeech()} times ${t.minorNode!.det.toSpeech()}, which is ${t.value.toSpeech()}.`,
        explanationTex: `${t.sign === 1 ? '+' : '-'}\\,${factorTex(t.entry.toTex())}\\cdot ${factorTex(t.minorNode!.det.toTex())} = ${t.value.toTex()}`,
        matrices: [view(key, node, label, (i, j) => (i === t.i && j === t.j ? ['result'] : undefined))],
        result: { label: 'So far', tex: `${detTex} = ${joinSigned([...done])}${done.length < node.terms.length ? ' + \\cdots' : ''}` },
      });
    }
    push({
      title: 'Add the terms',
      narration: `Adding all the terms gives ${detSpeech} equals ${node.det.toSpeech()}.`,
      explanationTex: `${detTex} = ${joinSigned(node.terms.map((t) => (t.skipped ? '+\\,0' : `${t.value.isZero() ? '+' : t.value.toTex().startsWith('-') ? '' : '+'}${t.value.toTex()}`)))} = ${node.det.toTex()}`,
      // Highlight the expansion line whose terms are being added (DET-AC-09: every step highlights).
      matrices: [view(key, node, label, (i, j) => (onLine(i, j) ? ['result'] : undefined))],
      annotations: [{ kind: 'band', matrixKey: key, axis: line.kind, index: line.index }],
      result: { label: 'Value', tex: `${detTex} = ${node.det.toTex()}` },
    });
  };

  walk(root, rootKey, rootKey, opts.detTex ?? '\\det A', opts.detSpeech ?? 'the determinant of A', opts.group ?? 'Expand', true);
  return steps;
}
