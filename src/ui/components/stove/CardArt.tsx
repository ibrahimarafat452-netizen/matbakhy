import { useState } from 'react';

/** The card photo, with one retry and then a neutral panel.
 *  main 2026-12-05: a photo that failed once during the precache fill left a blank cream box for the life of the page -
 *  QA saw the first card empty while the other two loaded, though the file answered 200 and was already in the cache.
 *  One retry after a beat, then a quiet placeholder instead of an empty box. */
export function CardArt({ src }: { src: string }) {
  const [at, setAt] = useState(src);
  const [tryNo, setTryNo] = useState(0);
  const [dead, setDead] = useState(false);
  if (at !== src) { setAt(src); setTryNo(0); setDead(false); }
  if (dead) return <div className="noimg" aria-hidden />;
  return (
    <img
      key={`${src}#${tryNo}`}
      src={src}
      alt=""
      draggable={false}
      onError={() => {
        if (tryNo === 0) window.setTimeout(() => setTryNo(1), 250);
        else setDead(true);
      }}
    />
  );
}
