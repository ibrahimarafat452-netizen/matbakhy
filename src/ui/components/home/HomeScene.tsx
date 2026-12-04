import { useNavigate } from 'react-router-dom';
import { S } from '../../strings/ar';
import { greeting } from './OpeningScene';
import './opening-scene.css';
import './home-scene.css';

/** Home hero in the fridge-scene direction (designer spec 2026-12-02): the kitchen art with the time greeting,
 *  shamsoon, and the fridge as a tappable hotspot (periodic shine) leading to /fridge. Behind VITE_OPENING_SCENE. */
export function HomeScene() {
  const nav = useNavigate();
  const text = greeting(new Date().getHours());
  return (
    <section className="os-stage" aria-label={text}>
      <img className="os-bg" src="/art/scene/scene-kitchen-noor-2x.webp" alt="" draggable={false} aria-hidden />
      <div className="os-pulse" aria-hidden />
      <button type="button" className="hs-fridge" aria-label={S.fridge.title} onClick={() => nav('/fridge')}>
        <span className="hs-shine" aria-hidden />
      </button>
      <p className="os-bubble">{text}</p>
      <img className="os-shamsoon" src="/art/mascot/girl/wave.webp" alt="" draggable={false} aria-hidden />
    </section>
  );
}
