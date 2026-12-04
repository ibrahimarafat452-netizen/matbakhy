import type { KV } from '../../functions/_lib/types';

/** In-memory KV with TTL support, for integration tests. */
export const memKv = (): KV => {
  const map = new Map<string, { v: string; exp?: number }>();
  return {
    async get(k: string) {
      const e = map.get(k);
      if (!e) return null;
      if (e.exp && e.exp < Date.now()) {
        map.delete(k);
        return null;
      }
      return e.v;
    },
    async put(k: string, v: string, opts?: { expirationTtl?: number }) {
      map.set(k, { v, ...(opts?.expirationTtl ? { exp: Date.now() + opts.expirationTtl * 1000 } : {}) });
    },
    async delete(k: string) {
      map.delete(k);
    },
  };
};
