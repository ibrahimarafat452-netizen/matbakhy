/** Static line-art layer behind content (SOUL-SPEC): repeat-y, pointer-events none, never above text. `strong` stacks it twice for more depth. */
export function SoulLayer({ src = '/art/bg/soul-layer.svg', strong = true, className = '-inset-x-6 -inset-y-4' }: { src?: string; strong?: boolean; className?: string }) {
  const bg = `absolute ${className} -z-0 bg-repeat-y [background-size:100%_auto]`;
  return (
    <>
      <div aria-hidden className={`pointer-events-none ${bg}`} style={{ backgroundImage: `url(${src})` }} />
      {strong && <div aria-hidden className={`pointer-events-none ${bg}`} style={{ backgroundImage: `url(${src})` }} />}
    </>
  );
}
