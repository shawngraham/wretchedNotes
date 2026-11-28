// In-memory breadcrumb log (last 60 lines) shown on the Library screen. It survives the plugin view
// being closed and reopened (the JS context stays alive), so it can show what happened just before a close.
const lines: string[] = [];
const t0 = Date.now();
const subs = new Set<() => void>();

export function diag(msg: string): void {
  const s = ((Date.now() - t0) / 1000).toFixed(1).padStart(6);
  lines.push(`${s}s ${msg}`);
  if (lines.length > 60) lines.shift();
  for (const f of subs) f();
}

export function diagLines(): string[] {
  return lines.slice();
}

export function onDiag(f: () => void): () => void {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
}
