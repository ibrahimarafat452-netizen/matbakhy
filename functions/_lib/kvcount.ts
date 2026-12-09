// AUDIT-ONLY (local measurement, never deployed): wraps the QUOTA_KV binding so every put/delete is logged.
const g = globalThis as unknown as { __kvw?: { put: number; del: number; keys: string[] } };
g.__kvw = g.__kvw ?? { put: 0, del: 0, keys: [] };
export function kvStats() { return g.__kvw!; }
export function wrapKV(kv: any): any {
  if (!kv || (kv as any).__kvwrapped) return kv;
  const w: any = {};
  w.__kvwrapped = true;
  w.get = (k: string, o?: any) => kv.get(k, o);
  w.getWithMetadata = (k: string, o?: any) => kv.getWithMetadata(k, o);
  w.list = (o?: any) => kv.list(o);
  w.put = async (k: string, v: any, o?: any) => { g.__kvw!.put++; g.__kvw!.keys.push('put ' + k); console.log('KVW put ' + k); return kv.put(k, v, o); };
  w.delete = async (k: string) => { g.__kvw!.del++; g.__kvw!.keys.push('del ' + k); console.log('KVW del ' + k); return kv.delete(k); };
  return w;
}

(globalThis as any).__wrapKV = wrapKV;
