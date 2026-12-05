import { useEffect, useMemo, useState } from 'react';
import { S } from '../../strings/ar';
import { markRatingShown, saveRatingAnswer, saveDishRating } from './ratingStore';
import './rating.css';

type Phase = 'ask' | 'high' | 'low' | 'sent';
const STAR_PATH = 'M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z';
/** Three stars, and 3 is the happy path (owner via main 2026-12-04). Exported so the scale is testable. */
export const STAR_CHOICES = [1, 2, 3] as const;
export const isHappy = (n: number): boolean => n >= 3;
const POSE = { wave: '/art/mascot/girl/wave.webp', cheer: '/art/mascot/girl/thumbsup.webp', oops: '/art/mascot/girl/sad.webp' } as const;

/** App-rating screen after a finished dish (designer spec 2026-12-02: app experience, not the dish).
 *  Three stars (owner via main 2026-12-04): 3 = high (cheer + sparks, done) | 1-2 = low (oops + note -> POST /api/note).
 *  The store still accepts the 1-5 answers recorded before this, so old notes stay readable. */
export function RatingScreen({ onClose, dishId, dishName }: { onClose: () => void; dishId?: string; dishName?: string }) {
  const [phase, setPhase] = useState<Phase>('ask');
  const [stars, setStars] = useState(0);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState(false);
  useEffect(() => { markRatingShown(); }, []);
  // deterministic scatter (spec: sparks with staggered delays <=1.2s) - index-hashed, not Math.random,
  // so render stays pure per react-hooks/purity
  const sparks = useMemo(() => phase !== 'high' ? [] : Array.from({ length: 10 }, (_, i) => ({
    left: 20 + ((i * 137 + 31) % 300), top: 10 + ((i * 89 + 17) % 120),
    size: 4 + ((i * 53 + 7) % 5), delay: ((i * 67 + 13) % 120) / 100,
  })), [phase]);

  const rate = (n: number) => {
    setStars(n); saveRatingAnswer(n); if (dishId) saveDishRating(dishId, n); setSendError(false);
    setPhase(isHappy(n) ? 'high' : 'low');
    if ('vibrate' in navigator) navigator.vibrate(10);
  };
  const send = async () => {
    setSending(true); setSendError(false);
    try {
      const r = await fetch('/api/note', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ stars, text: text.trim(), ...(dishId ? { dishId, dishName: dishName?.slice(0, 60) } : {}) }) });
      if (!r.ok) throw new Error(String(r.status));
      setPhase('sent');
    } catch { setSendError(true); } finally { setSending(false); }
  };

  const pose = phase === 'high' ? POSE.cheer : phase === 'ask' ? POSE.wave : POSE.oops;
  return (
    <div className="rating-stage" role="dialog" aria-modal="true" aria-label={S.rating.title}>
      <img className="rating-bg" src="/art/scene/scene-kitchen-noor-2x.webp" alt="" />
      <div className="rating-dim" />
      <div className="rating-lightpulse" />
      <div className="rating-card">
        <img className="rating-shamsoon" src={pose} alt="" />
        {phase === 'high' && sparks.map((s, i) => (
          <span key={i} className="rating-spark" style={{ left: s.left, top: s.top, width: s.size, height: s.size, animationDelay: `${s.delay}s` }} />
        ))}
        {phase === 'sent' ? (
          <>
            <h1>{S.rating.sentTitle}</h1>
            <p className="rating-thanks">{S.rating.sentText}</p>
            <button type="button" className="rating-btn rating-btn-p" onClick={onClose}>{S.rating.ok}</button>
          </>
        ) : (
          <>
            <h1>{phase === 'ask' ? (dishName ? S.rating.dishTitle(dishName) : S.rating.title) : phase === 'high' ? S.rating.highTitle : S.rating.lowTitle}</h1>
            <p className="rating-sub">{phase === 'ask' ? (dishName ? S.rating.dishSub : S.rating.sub) : phase === 'low' ? (dishName ? S.rating.dishLowSub : S.rating.lowSub) : ''}</p>
            <div className="rating-stars" role="group" aria-label={S.rating.starsLabel}>
              {STAR_CHOICES.map((n) => (
                <button key={n} type="button" aria-label={S.rating.star(n)} aria-pressed={n <= stars}
                  className={`rating-star${n <= stars ? ' on' : ''}`} style={{ animationDelay: `${0.06 * n}s` }} onClick={() => rate(n)}>
                  <svg viewBox="0 0 24 24" aria-hidden><path className="fill stroke" d={STAR_PATH} stroke="#B4781F" strokeWidth="1.2" strokeLinejoin="round" /></svg>
                </button>
              ))}
            </div>
            {/* Owner 2026-12-05 (via main): the rating opens by itself on the finish screen, so it must not be a toll gate.
                «بعدين» closes it onto the celebration and the photo button; the stars stay the first thing he sees. */}
            {phase === 'ask' && (
              <button type="button" className="rating-btn rating-btn-g" onClick={onClose}>{S.rating.skip}</button>
            )}
            {phase === 'high' && (
              <>
                <p className="rating-thanks">{S.rating.highThanks}</p>
                <button type="button" className="rating-btn rating-btn-p" onClick={onClose}>{S.rating.ok}</button>
              </>
            )}
            {phase === 'low' && (
              <>
                <textarea className="rating-feedback" placeholder={S.rating.placeholder} value={text}
                  maxLength={280} onChange={(e) => setText(e.target.value)} aria-label={S.rating.placeholder} />
                {sendError && <p className="rating-error" role="alert">{S.rating.sendError}</p>}
                <button type="button" className="rating-btn rating-btn-p" disabled={sending || !text.trim()} onClick={send}>{S.rating.send}</button>
                <button type="button" className="rating-btn rating-btn-g" onClick={onClose}>{S.rating.later}</button>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
