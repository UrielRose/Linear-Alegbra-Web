/**
 * Shareable URL state (PRD UX-11, DESIGN §5.6).
 *   query: inputs and options   ?A=2,1,0;1,3/4,5;0,5/2,1&method=row
 *   hash:  current step         #step=4   (1-based)
 * The page itself identifies the feature.
 */

/** "2,1;3/4,-1" ⇄ [["2","1"],["3/4","-1"]] */
export function encodeMatrix(m: readonly (readonly string[])[]): string {
  return m.map((r) => r.map((x) => x.trim()).join(',')).join(';');
}

export function decodeMatrix(s: string | null): string[][] | null {
  if (!s) return null;
  const rows = s.split(';').map((r) => r.split(',').map((x) => x.trim()));
  const cols = rows[0]?.length ?? 0;
  if (rows.length === 0 || cols === 0 || rows.some((r) => r.length !== cols || r.some((x) => x === ''))) return null;
  return rows;
}

export function readQuery(): URLSearchParams {
  return new URLSearchParams(window.location.search);
}

/** Replace the query string (no history entry), keeping the hash. */
export function writeQuery(params: Record<string, string>): void {
  const q = new URLSearchParams(params).toString();
  const url = `${window.location.pathname}${q ? `?${q}` : ''}${window.location.hash}`;
  window.history.replaceState(window.history.state, '', url);
}

/** 0-based step index from the hash, or null. */
export function readStep(): number | null {
  const m = /(?:^#|&)step=(\d+)/.exec(window.location.hash);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 ? n - 1 : null;
}

export function writeStep(index: number): void {
  const url = `${window.location.pathname}${window.location.search}#step=${index + 1}`;
  window.history.replaceState(window.history.state, '', url);
}

/** Build a link to another feature page carrying a matrix (charpoly → Jordan hand-off). */
export function featureLink(href: string, params: Record<string, string>): string {
  const q = new URLSearchParams(params).toString();
  return q ? `${href}?${q}` : href;
}
