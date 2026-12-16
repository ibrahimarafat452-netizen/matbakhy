import { useEffect, useRef, useState } from 'react';
import { prepDone, prepSkipped, runPrep, skipPrep } from '@/lib/prep';
import { SplashScene } from '@/ui/components/splash/SplashScene';

/** First run only: the splash's own picture with one line, while everything the app needs offline downloads in one
 *  continuous pass. main 2026-12-16 (Ibrahim via main): one line, no percentage, no file counter, and no new design -
 *  the same assets as the opening screen. A dropped connection keeps the cursor and offers «حاول تاني» or «ادخل
 *  التطبيق باللي عندي», so nobody is left waiting on a screen with no way out. */
export function PrepGate({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(() => prepDone());
  const [failed, setFailed] = useState(false);
  const started = useRef(false);

  const start = () => {
    setFailed(false);
    void runPrep(() => {}).then((r) => {
      if (r === 'done') setReady(true);
      else setFailed(true);
    });
  };

  useEffect(() => {
    if (ready || started.current) return;
    started.current = true;
    start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // Someone who walked in with a partial download gets the rest quietly on a later open: no screen, no question, and a
  // failure changes nothing (main 2026-12-16, Ibrahim via main).
  useEffect(() => {
    if (!prepSkipped()) return;
    void runPrep(() => {});
  }, []);

  if (ready) return <>{children}</>;
  return (
    <div className="splash fixed inset-0 z-[2147483001] mx-auto flex max-w-[430px] flex-col items-center justify-center overflow-hidden px-6 text-center text-ink" dir="rtl">
      <SplashScene>
        {failed ? (
          <>
            <p className="splash-status relative mt-8 text-center text-[15px] font-bold">النت قطع. كمّل من مكانك لما يرجع.</p>
            <button type="button" onClick={start} className="relative mt-4 min-h-12 rounded-full bg-[#6B3A18] px-7 text-base font-bold text-[#FFF4E0]">حاول تاني</button>
            <button type="button" onClick={() => { skipPrep(); setReady(true); }} className="relative mt-3 min-h-11 text-sm font-bold text-[#6B3A18] underline">ادخل التطبيق باللي عندي</button>
          </>
        ) : (
          <p className="splash-status relative mt-8 text-center text-[15px] font-bold">بنجهّز مطبخ سندس…</p>
        )}
      </SplashScene>
    </div>
  );
}
