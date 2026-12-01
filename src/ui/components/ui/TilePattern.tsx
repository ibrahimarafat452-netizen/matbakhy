import { motion } from 'framer-motion';
/** Khayameya-inspired cement-tile pattern. Used only in the Home hero, the splash and the cooking-mode edge. */
export function TilePattern({ id = 'tile', opacity = 0.06, color = '#F8F5EC', size = 96, draw = false, className = '' }: { id?: string; opacity?: number; color?: string; size?: number; draw?: boolean; className?: string }) {
  const h = size / 2;
  const star = `M${h} ${h * 0.18} L${h * 1.18} ${h * 0.82} L${h * 1.82} ${h} L${h * 1.18} ${h * 1.18} L${h} ${h * 1.82} L${h * 0.82} ${h * 1.18} L${h * 0.18} ${h} L${h * 0.82} ${h * 0.82} Z`;
  return (
    <svg className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} aria-hidden="true" focusable="false">
      <defs>
        <pattern id={id} width={size} height={size} patternUnits="userSpaceOnUse">
          <g fill="none" stroke={color} strokeWidth="1.5" opacity={opacity / 0.06 * 0.06 * 1}>
            <path d={star} />
            <circle cx={h} cy={h} r={h * 0.22} />
            <path d={`M0 0 L${h * 0.36} 0 L0 ${h * 0.36} Z M${size} 0 L${size - h * 0.36} 0 L${size} ${h * 0.36} Z M0 ${size} L${h * 0.36} ${size} L0 ${size - h * 0.36} Z M${size} ${size} L${size - h * 0.36} ${size} L${size} ${size - h * 0.36} Z`} />
          </g>
        </pattern>
      </defs>
      {draw ? <motion.rect width="100%" height="100%" fill={`url(#${id})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.9 }} /> : <rect width="100%" height="100%" fill={`url(#${id})`} />}
    </svg>
  );
}
