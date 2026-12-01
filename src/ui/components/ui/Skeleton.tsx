export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`relative overflow-hidden bg-cream-300 ${className}`} aria-hidden><div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/60 to-transparent" style={{ animationDirection: 'reverse' }} /></div>;
}
