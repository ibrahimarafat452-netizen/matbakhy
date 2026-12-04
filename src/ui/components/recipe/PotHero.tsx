/** Drawn hero used when the dish has no exactly matching photo (RECIPE-SPEC: no guessed photos). Designer's art from recipe2.html. */
import { UX2 } from '../world/worldFlag';
import { PotLoader } from '../ux2/PotLoader';

export function PotHero() {
  if (UX2) {
    // UX2: the hero lives in the kitchen world: the scene art as a soft backdrop and the copper pot on a wooden plank
    return (
      <div className="absolute inset-0 overflow-hidden" aria-hidden>
        <img src="/art/scene/kitchen-noor-2x.webp" alt="" draggable={false} className="absolute inset-[-4%] h-[108%] w-[108%] object-cover" style={{ objectPosition: '62% 62%', filter: 'blur(5px) saturate(1.1)' }} />
        <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at 50% 55%, rgba(255,226,170,.28), rgba(60,28,6,.34) 100%)' }} />
        <div className="absolute inset-0 flex items-center justify-center pb-10"><div className="heroplank"><PotLoader /></div></div>
      </div>
    );
  }
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-b from-[#136840] via-olive to-[#0A4427]" aria-hidden>
      <svg width="210" height="190" viewBox="0 0 210 190" fill="none">
        <path d="M78 34 q-8 -14 4 -22 M105 30 q-8 -14 4 -22 M132 34 q-8 -14 4 -22" stroke="#FFB627" strokeWidth="4" strokeLinecap="round" opacity=".85" />
        <ellipse cx="105" cy="70" rx="52" ry="10" fill="#0A4427" />
        <path d="M53 70 h104 v14 a52 30 0 0 1 -104 0 z" fill="#FFF4E0" />
        <path d="M53 70 h104" stroke="#E8D9BC" strokeWidth="3" />
        <path d="M60 84 q45 18 90 0" stroke="#FFB627" strokeWidth="4" fill="none" strokeLinecap="round" />
        <rect x="96" y="52" width="18" height="10" rx="5" fill="#E8452C" />
        <path d="M43 74 h14 M153 74 h14" stroke="#FFF4E0" strokeWidth="6" strokeLinecap="round" />
        <circle cx="40" cy="128" r="3" fill="#FFB627" /><circle cx="172" cy="120" r="3" fill="#FFB627" /><circle cx="185" cy="60" r="2.4" fill="#E8452C" /><circle cx="26" cy="66" r="2.4" fill="#E8452C" />
      </svg>
    </div>
  );
}
