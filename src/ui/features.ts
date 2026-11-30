/** Feature catalogue: drives the nav, the landing grid and "Next topic" links. */

export type FeatureId = 'multiply' | 'determinant' | 'charpoly' | 'jordan' | 'gram-schmidt';

export interface FeatureInfo {
  id: FeatureId;
  title: string;
  /** Short nav label. */
  navLabel: string;
  href: string;
  description: string;
  level: 'Basics' | 'Core' | 'Advanced';
}

/** Order = landing/nav order (DESIGN §1): simple → advanced. */
export const FEATURES: readonly FeatureInfo[] = [
  { id: 'multiply', title: 'Matrix multiplication', navLabel: 'Multiplication', href: 'multiply.html', description: 'Watch each entry form as a row meets a column.', level: 'Basics' },
  { id: 'determinant', title: 'Determinant', navLabel: 'Determinant', href: 'determinant.html', description: 'Expand by cofactors or reduce to triangular form.', level: 'Basics' },
  { id: 'charpoly', title: 'Characteristic polynomial', navLabel: 'Char. polynomial', href: 'charpoly.html', description: 'Build det(A − λI) and collect the polynomial term by term.', level: 'Core' },
  { id: 'jordan', title: 'Diagonalization & Jordan form', navLabel: 'Jordan form', href: 'jordan.html', description: 'Eigenvalues → eigenvectors → P, J, P⁻¹, verified.', level: 'Advanced' },
  { id: 'gram-schmidt', title: 'Orthonormal basis', navLabel: 'Gram–Schmidt', href: 'gram-schmidt.html', description: 'Gram–Schmidt with a live 2D/3D vector picture.', level: 'Core' },
];

export const SITE_NAME = 'Linear Algebra Visualized';

/** Footer "Source" link. Set to the GitHub repository URL once it exists. */
export const SOURCE_URL = 'https://github.com/';

export function getFeature(id: FeatureId): FeatureInfo {
  const f = FEATURES.find((x) => x.id === id);
  if (!f) throw new Error(`Unknown feature ${id}`);
  return f;
}

export function nextFeature(id: FeatureId): FeatureInfo | null {
  const i = FEATURES.findIndex((x) => x.id === id);
  return FEATURES[i + 1] ?? null;
}
