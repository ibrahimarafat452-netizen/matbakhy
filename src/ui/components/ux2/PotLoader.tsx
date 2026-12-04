import './ux2.css';

/** Kitchen loading animation (UX2): a pot on a flame with steam and a gently shaking lid. Pure SVG + CSS, no assets, honors reduced motion. */
export function PotLoader() {
  return (
    <svg className="potload" viewBox="0 0 160 150" width="170" height="160" aria-hidden>
      <g className="steam">
        <path className="s1" d="M62 52c-8-10 8-14 0-26" />
        <path className="s2" d="M80 50c-8-10 8-14 0-28" />
        <path className="s3" d="M98 52c-8-10 8-14 0-26" />
      </g>
      <g className="lid"><ellipse cx="80" cy="66" rx="40" ry="7" fill="#C98A3E" /><circle cx="80" cy="57" r="5" fill="#7a3d12" /></g>
      <path d="M36 68h88v36a16 16 0 0 1-16 16H52a16 16 0 0 1-16-16z" fill="#B5662A" />
      <rect x="24" y="76" width="14" height="6" rx="3" fill="#7a3d12" /><rect x="122" y="76" width="14" height="6" rx="3" fill="#7a3d12" />
      <path d="M36 82h88" stroke="#E3B96B" strokeWidth="3" opacity=".7" />
      <g className="flame"><path className="f1" d="M56 140c-6-8 2-12 0-20 8 4 12 12 6 20z" fill="#F5A623" /><path className="f2" d="M80 142c-7-9 3-14 0-24 9 5 14 14 7 24z" fill="#F7C948" /><path className="f1" d="M104 140c-6-8 2-12 0-20 8 4 12 12 6 20z" fill="#F5A623" /></g>
    </svg>
  );
}
