/** Ibrahim 2026-12-07 (via main): a failed human check may be retried once. After the second failure in the same browser
 *  session the app stops asking for a check at all and says so plainly - «مش قادر أتأكد منك دلوقتي» with «جرّب تاني بعد
 *  شوية» and a way into the dish search. The count lives in sessionStorage, so it survives a reload inside the tab and
 *  clears when the session ends. Never a bypass: nothing here skips a check, it only stops re-asking for one. */
const KEY = 'loqma.challenge.fails';
const read = (): number => {
  try { return Number(sessionStorage.getItem(KEY) ?? 0) || 0; } catch { return 0; }
};
/** How many times the check failed in this session. */
export const challengeFails = (): number => read();
/** Two failures in one session: the app stops asking for a check until the session ends. */
export const challengeBlocked = (): boolean => read() >= 2;
/** Count one failed check and return the new total. */
export const noteChallengeFail = (): number => {
  const n = read() + 1;
  try { sessionStorage.setItem(KEY, String(n)); } catch { /* private mode: the count lives in memory only this visit */ }
  return n;
};
