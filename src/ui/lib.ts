/** `resetAt` from the server is epoch milliseconds. */
export const cairoTime = (epochMs: number) => new Date(epochMs).toLocaleTimeString('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' });
export const clockTime = (ms: number) => new Date(ms).toLocaleTimeString('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' });
export const dayGroup = (ms: number, now = Date.now()): 'today' | 'yesterday' | 'older' => {
  const k = (t: number) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
  if (k(ms) === k(now)) return 'today'; if (k(ms) === k(now - 86400_000)) return 'yesterday'; return 'older';
};
