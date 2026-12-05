import { useEffect, useMemo, useRef, useState } from 'react';
import { play } from '../components/ux2/sfx';
import { useLocation, useNavigate } from 'react-router-dom';
import { DAFTAR } from '../components/daftar/daftarFlag';
import { readDaftar, setThumb, stampDate, weekDishId, type DaftarEntry } from '../components/daftar/daftarStore';
import { useCover } from '../components/daftar/useCover';
import { S } from '../strings/ar';
import { useStore } from '../app/store';
import { goCook } from '../components/ux2/goCook';
import { libraryRecipeById } from '../components/ux2/pickDish';
import { cacheRecipes, cachedRecipe, type StoredRecipe } from '../../services/storage';
import { UX2, WORLD } from '../components/world/worldFlag';
import '../components/daftar/daftar-scene.css';

const IW = 822, IH = 1461;

function Stamp({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden>
      <circle cx="50" cy="50" r="46" fill="none" stroke="#9A5224" strokeWidth="5" opacity=".85" />
      <circle cx="50" cy="50" r="36" fill="none" stroke="#9A5224" strokeWidth="2" opacity=".7" />
      <text x="50" y="56" textAnchor="middle" fontSize="17" fontWeight="800" fill="#9A5224">{S.daftar.stamp}</text>
    </svg>
  );
}

export default function Daftar() {
  const nav = useNavigate();
  const loc = useLocation();
  const slamId = (loc.state as { slam?: string } | null)?.slam;
  const [list, setList] = useState<DaftarEntry[]>(() => readDaftar());
  const st = useStore(); const [view, setView] = useState<DaftarEntry | null>(null); const [again, setAgain] = useState<'' | 'busy' | 'miss'>('');
  const cookAgain = async (e: DaftarEntry) => { if (again === 'busy') return; setAgain('busy'); const r = (await libraryRecipeById(e.id)) ?? cachedRecipe(e.id); if (!r) { setAgain('miss'); play('error'); return; } play('start'); cacheRecipes([r as unknown as StoredRecipe]); st.set({ results: [r as never] }); goCook(nav, r as { id?: string }, st.servings || (r as { servings?: number }).servings || 4); };
  useEffect(() => { if (!view) return; const k = (ev: KeyboardEvent) => { if (ev.key === 'Escape') setView(null); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [view]);
  const { ref, g } = useCover(IW, IH);
  const week = useMemo(() => weekDishId(list), [list]);
  const slam = slamId ? list.find((e) => e.id === slamId) : undefined;
  const [slamming, setSlamming] = useState(!!slam);
  const [page, setPage] = useState(0);
  const tx0 = useRef<number | null>(null);

  useEffect(() => { if (!DAFTAR) nav('/', { replace: true }); }, [nav]);
  useEffect(() => { if (UX2) play('open'); }, []);
  // the big stamp lands, then settles into the card's own permanent stamp
  useEffect(() => { if (!slam) return; const st = setTimeout(() => play('stamp'), 350); const t = setTimeout(() => setSlamming(false), 1700); return () => { clearTimeout(t); clearTimeout(st); }; }, [slam]);
  if (!DAFTAR) return null;

  const top = 0.33 * IH * g.s - g.oy, height = 0.33 * IH * g.s;
  const per = Math.max(2, Math.floor(height / 65) * 2 - 2); const pages = Math.max(1, Math.ceil(list.length / per)); const cur = Math.min(page, pages - 1);
  const turn = (d: 1 | -1) => { const n = cur + d; if (n < 0 || n >= pages) return; play('rustle'); setPage(n); };
  const swipeEnd = (x: number) => { if (tx0.current === null) return; const dx = x - tx0.current; tx0.current = null; if (Math.abs(dx) > 50) turn(dx < 0 ? 1 : -1); };
  const thumb = (id: string, cur: 0 | 1 | -1, v: 1 | -1) => setList(setThumb(id, cur === v ? 0 : v));
  return (
    <div ref={ref} className={`daftar-stage${slamming ? ' slamming' : ''}`} role="region" aria-label={S.daftar.title} onTouchStart={(e) => { tx0.current = e.touches[0]!.clientX; }} onTouchEnd={(e) => swipeEnd(e.changedTouches[0]!.clientX)}>
      <img className="art" src="/art/scene/daftar-2x.webp" alt="" draggable={false} />
      <div className="lightpulse" aria-hidden />
      <button type="button" className="back" aria-label={S.daftar.back} onClick={() => nav('/')}>{S.daftar.back} ↩</button>
      <div className="title">{S.daftar.title}</div>
      {WORLD && <div className="plate" style={UX2 ? { bottom: 8 } : { top: 0.955 * IH * g.s - g.oy }}>{S.app.credit}</div>}

      {UX2 && (
        <div className="book-lines" style={{ top, height, paddingTop: list.slice(cur * per, cur * per + per).length <= 2 ? 24 : 6, columnCount: list.slice(cur * per, cur * per + per).length <= 3 ? 1 : 2 }}>
          {list.length === 0 && <div className="bl-empty">{S.daftar.empty}</div>}
          {list.slice(cur * per, cur * per + per).map((e) => (
            <button key={e.id} type="button" className="bl-row" onClick={() => { play('place'); setAgain(''); setView(e); }} aria-label={e.name}>
              {e.photo ? <img className="ph" src={e.photo} alt="" /> : <svg className="ic" viewBox="0 0 32 32" aria-hidden><ellipse cx="16" cy="13" rx="11" ry="3.2" fill="#E3A33B"/><path d="M5 13h22l-2 12a4 4 0 0 1-4 3.5H11A4 4 0 0 1 7 25z" fill="#B5662A" stroke="#7a3d12" strokeWidth="1.4"/><path d="M12 6c-1.5 1.6 1.5 2.6 0 4M18 5c-1.5 1.6 1.5 2.6 0 4" fill="none" stroke="#9A6B24" strokeWidth="1.4" strokeLinecap="round"/></svg>}<span className="tx"><span className="nm">{e.name}</span><span className="dt">{stampDate(e.lastAt)}</span></span>
            </button>
          ))}
        </div>
      )}
      {UX2 && view && (
        <div className="dv-veil" role="dialog" aria-modal="true" aria-label={view.name} onClick={() => setView(null)}>
          <img className="dv-img" src={view.photo ?? view.img} alt={view.name} draggable={false} />
          <div className="dv-bar" onClick={(ev) => ev.stopPropagation()}>
            <b>{view.name}</b>
            {again === 'miss' && <span className="dv-miss" role="status">مقدرناش نفتح الوصفة دلوقتي.</span>}
            <button type="button" className="dv-again" disabled={again === 'busy'} onClick={() => void cookAgain(view)}>جرّب تاني</button>
            <button type="button" className="dv-close" onClick={() => setView(null)}>اقفل</button>
          </div>
        </div>
      )}
      {UX2 && pages > 1 && (
        <div className="bl-pager" style={{ top: top + height - 12 }}>
          <button type="button" aria-label="الصفحة اللي بعدها" disabled={cur >= pages - 1} onClick={() => turn(1)}>‹</button>
          <span aria-live="polite">صفحة {cur + 1} من {pages}</span>
          <button type="button" aria-label="الصفحة اللي قبلها" disabled={cur <= 0} onClick={() => turn(-1)}>›</button>
        </div>
      )}
      {!UX2 && <div className="entries" style={{ top, height }}>
        {list.length === 0 && <div className="empty">{S.daftar.empty}</div>}
        {list.map((e) => (
          <div key={e.id} className="entry">
            <button type="button" className="open" onClick={() => nav(`/recipe/${e.id}`)} aria-label={e.name}>
              <img src={e.img} alt="" draggable={false} />
              <div><div className="nm">{e.name}</div><div className="dt">{stampDate(e.lastAt)}</div></div>
            </button>
            <Stamp className="stamp" />
            <div className="thumbs">
              <button type="button" aria-label={S.daftar.like} aria-pressed={e.thumb === 1} className={e.thumb === 1 ? 'sel' : ''} onClick={() => thumb(e.id, e.thumb, 1)}>👍</button>
              <button type="button" aria-label={S.daftar.dislike} aria-pressed={e.thumb === -1} className={e.thumb === -1 ? 'sel' : ''} onClick={() => thumb(e.id, e.thumb, -1)}>👎</button>
            </div>
            {week === e.id && <div className="ribbon">{S.daftar.week}</div>}
            {e.count === 1 && <div className="newbadge">{S.daftar.fresh}</div>}
          </div>
        ))}
      </div>}

      {slam && (
        <>
          <svg className="slam" viewBox="0 0 100 100" aria-hidden>
            <circle cx="50" cy="50" r="46" fill="none" stroke="#9A5224" strokeWidth="4" />
            <circle cx="50" cy="50" r="37" fill="none" stroke="#9A5224" strokeWidth="2" />
            <text x="50" y="46" textAnchor="middle" fontSize="15" fontWeight="800" fill="#9A5224">{S.daftar.stamp}</text>
            <text x="50" y="64" textAnchor="middle" fontSize="11" fontWeight="700" fill="#9A5224">{stampDate(slam.lastAt)}</text>
          </svg>
          <div className="inkdot" style={{ left: '44%', top: '44%', width: 8, height: 8 }} />
          <div className="inkdot" style={{ left: '56%', top: '50%', width: 6, height: 6 }} />
          <div className="inkdot" style={{ left: '48%', top: '56%', width: 5, height: 5 }} />
        </>
      )}

      {(slam || list.length === 0) && <div className="hint" aria-live="polite">{slam ? S.daftar.saved : S.daftar.hint}</div>}
      <img className="shamsoon" src={slam ? '/art/mascot/girl/celebrate.webp' : '/art/mascot/girl/wave.webp'} alt="" draggable={false} />
    </div>
  );
}
