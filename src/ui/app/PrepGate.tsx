import { useEffect, useRef, useState } from 'react';
import { prepDone, runPrep, skipPrep } from '@/lib/prep';

/** First run only: one continuous download of everything the app needs offline, then the app opens.
 *  main 2026-12-16 (Ibrahim via main): one line, no percentage, no file counter. A dropped connection keeps the cursor
 *  and the screen offers «حاول تاني» or «ادخل التطبيق» - the person is never left hanging. */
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

  if (ready) return <>{children}</>;
  return (
    <div className="fixed inset-0 z-[2147483001] flex flex-col items-center justify-center gap-6 bg-[#F5E3C2] px-6 text-center" dir="rtl">
      <img src="/art/mascot/girl/idle.webp" alt="" className="w-[46vw] max-w-[200px]" draggable={false} />
      <p className="text-lg font-bold text-[#2A1B0E]">{failed ? 'النت قطع. كمّل من مكانك لما يرجع.' : 'بنجهّز مطبخ سندس…'}</p>
      {failed && (
        <div className="flex flex-col gap-3">
          <button type="button" onClick={start} className="min-h-12 rounded-full bg-[#7A3B12] px-6 font-bold text-[#FFF4E0]">حاول تاني</button>
          <button type="button" onClick={() => { skipPrep(); setReady(true); }} className="min-h-11 text-sm font-bold text-[#7A3B12] underline">ادخل التطبيق باللي عندي</button>
        </div>
      )}
    </div>
  );
}
