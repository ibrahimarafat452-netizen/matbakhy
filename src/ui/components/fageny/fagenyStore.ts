/** «فاجئني» 50/50 merge state (owner 2026-12-02): real library dish or a shamshon invention, never two
 *  inventions in a row (main amendment). Client-side only. */
const KEY = 'matbakhy:fageny:v1';
type Kind = 'library' | 'fantasy';

const read = (): { last?: Kind } => {
  try { const p = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { last?: unknown }; return { last: p.last === 'fantasy' || p.last === 'library' ? p.last : undefined }; } catch { return {}; }
};

/** deterministic coin flip with the no-two-inventions rule applied */
export function pickKind(rand: number): Kind {
  if (read().last === 'fantasy') return 'library';
  return rand < 0.5 ? 'fantasy' : 'library';
}

export function markKind(kind: Kind): void {
  try { localStorage.setItem(KEY, JSON.stringify({ last: kind })); } catch { /* full/blocked */ }
}
