/** Page backdrop below the hero: the designer's kitchen line-art (herbs, pots, spoons, spices) echoed very faintly over cream,
    fixed to the 430px column. Static and decorative: no animation here, so nothing competes with the sections. */
export function LiveBackdrop() {
  return (
    <div aria-hidden className="m-backdrop-in pointer-events-none fixed inset-x-0 top-0 bottom-0 -z-10 mx-auto max-w-[430px] overflow-hidden">
      <img src="/art/bg/cream-echo.svg" alt="" width={390} height={900} className="absolute inset-0 h-full w-full object-cover" draggable={false} />
      <div className="absolute inset-0" style={{ background: 'rgb(var(--cream) / 0.965)' }} />
    </div>
  );
}
