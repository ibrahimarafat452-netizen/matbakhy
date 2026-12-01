// Versioned, validated key-value storage. UI never touches localStorage directly.
// Errors (quota, private mode, corrupt JSON, bad schema) never throw: they fall back to defaults / memory.
import type { ZodType } from 'zod';

export interface Backend {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

const memory = new Map<string, string>();
const memoryBackend: Backend = {
  getItem: (k) => memory.get(k) ?? null,
  setItem: (k, v) => void memory.set(k, v),
  removeItem: (k) => void memory.delete(k),
};
export function defaultBackend(): Backend {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.getItem('__t');
      return localStorage;
    }
  } catch {
    /* blocked */
  }
  return memoryBackend;
}

export interface StoreSpec<T> {
  key: string;
  version: number;
  schema: ZodType<T>;
  defaults: () => T;
  /** migrations[n] upgrades data from version n to n+1 (input is unvalidated) */
  migrations?: Record<number, (old: unknown) => unknown>;
  backend?: Backend;
}

export function createStore<T>(spec: StoreSpec<T>) {
  const be = () => spec.backend ?? defaultBackend();
  return {
    load(): T {
      try {
        const raw = be().getItem(spec.key);
        if (!raw) return spec.defaults();
        const env = JSON.parse(raw) as { v?: unknown; data?: unknown };
        let v = typeof env.v === 'number' ? env.v : 0;
        let data: unknown = env.data;
        if (v > spec.version) return spec.defaults(); // written by a newer app: do not guess
        while (v < spec.version) {
          const m = spec.migrations?.[v];
          if (!m) return spec.defaults();
          data = m(data);
          v++;
        }
        const parsed = spec.schema.safeParse(data);
        return parsed.success ? parsed.data : spec.defaults();
      } catch {
        return spec.defaults();
      }
    },
    save(value: T): boolean {
      try {
        be().setItem(spec.key, JSON.stringify({ v: spec.version, data: value }));
        return true;
      } catch {
        return false;
      }
    },
    clear() {
      try {
        be().removeItem(spec.key);
      } catch {
        /* ignore */
      }
    },
  };
}
