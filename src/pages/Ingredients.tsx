import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Search, ChevronUp, ChevronDown } from 'lucide-react';
import { t } from '@/lib/strings';
import { Button, Chip, Sheet, useToast } from '@/components/ui';
import { useRequest, fromCatalog } from '@/features/recipe-generation/requestStore';
import {
  CATEGORIES,
  matchCatalog,
  resolveInput,
  searchCatalog,
  type Category,
} from '@/lib/ingredients/taxonomy';

export default function Ingredients() {
  const r = useRequest();
  const toast = useToast();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [cat, setCat] = useState<Category | 'all'>('all');
  const [pending, setPending] = useState<{ id: string; nameAr: string } | null>(null);
  const results = useMemo(() => searchCatalog(q, cat === 'all' ? undefined : cat), [q, cat]);
  const trimmed = q.trim();
  const exact = trimmed ? matchCatalog(trimmed) : undefined;
  const canAddCustom = trimmed.length > 0 && !exact;

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    if (!trimmed) return;
    const res = resolveInput(trimmed);
    if (res.kind === 'invalid') return toast(t.sel.invalid, 'error');
    if (res.kind === 'catalog') {
      if (r.isSelected(res.ingredient.id)) toast(t.sel.duplicate);
      else r.add(fromCatalog(res.ingredient));
      return setQ('');
    }
    if (r.isSelected(res.id)) {
      toast(t.sel.duplicate);
      return setQ('');
    }
    setPending({ id: res.id, nameAr: res.nameAr });
  };
  const finish = (role: 'main' | 'secondary') => {
    if (pending) r.add({ id: pending.id, nameAr: pending.nameAr, role, custom: true });
    setPending(null);
    setQ('');
  };

  return (
    <div className="flex flex-col gap-4 pb-4 pt-2">
      <h1 className="text-2xl font-bold text-primary">{t.nav.ingredients}</h1>
      <form onSubmit={submit} role="search" className="flex gap-2">
        <label className="relative flex-1">
          <span className="sr-only">{t.sel.search}</span>
          <Search
            aria-hidden
            size={18}
            className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-text-soft"
          />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t.sel.searchHint}
            maxLength={40}
            autoComplete="off"
            className="min-h-11 w-full rounded-md border border-border-strong bg-surface ps-10 pe-3 text-base"
          />
        </label>
      </form>
      <div role="group" aria-label={t.sel.search} className="flex gap-2 overflow-x-auto pb-1">
        <Chip selected={cat === 'all'} onClick={() => setCat('all')}>
          {t.sel.all}
        </Chip>
        {CATEGORIES.map((c) => (
          <Chip key={c} selected={cat === c} onClick={() => setCat(c)}>
            {t.sel.cat[c]}
          </Chip>
        ))}
      </div>

      <ul className="flex flex-wrap gap-2" data-testid="catalog">
        {results.map((i) => (
          <li key={i.id}>
            <Chip selected={r.isSelected(i.id)} onClick={() => r.toggle(fromCatalog(i))}>
              {i.nameAr}
            </Chip>
          </li>
        ))}
      </ul>
      {results.length === 0 && <p className="text-text-soft">{t.sel.noResults}</p>}
      {canAddCustom && (
        <Button
          variant="secondary"
          className="w-fit"
          onClick={() => submit({ preventDefault: () => undefined } as FormEvent)}
        >
          {t.sel.addCustom(trimmed)}
        </Button>
      )}
      <section
        aria-label={t.sel.trayTitle(r.req.selected.length)}
        className="sticky bottom-[4.5rem] z-20 flex flex-col gap-2 rounded-lg border border-border-strong bg-surface p-3 md:bottom-4"
        data-testid="tray"
      >
        {(() => {
          const n = r.req.selected.length;
          const expanded = open || n === 0;
          return (
            <>
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold" aria-live="polite">
                  {t.sel.trayTitle(n)}
                </p>
                <div className="flex items-center gap-1">
                  {r.canRestore && n === 0 && (
                    <Button variant="ghost" className="min-h-11 px-3" onClick={r.restore}>
                      {t.sel.restore}
                    </Button>
                  )}
                  {n > 0 && (
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setOpen(!open)}
                      className="inline-flex min-h-11 items-center gap-1 rounded-md px-3 font-semibold text-primary hover:bg-herb-tint"
                    >
                      {open ? t.sel.collapse : t.sel.expand}
                      {open ? <ChevronDown aria-hidden size={16} /> : <ChevronUp aria-hidden size={16} />}
                    </button>
                  )}
                  <Button className="min-h-11 px-5" onClick={() => nav('/')}>
                    {t.common.done}
                  </Button>
                </div>
              </div>
              {n > 0 && (
                <ul className={expanded ? 'flex max-h-24 flex-wrap gap-2 overflow-y-auto' : 'flex gap-2 overflow-x-auto pb-1'}>
                  {r.req.selected.map((i) => (
                    <li key={i.id} className="shrink-0">
                      <button
                        type="button"
                        aria-label={t.sel.remove(i.nameAr)}
                        onClick={() => r.remove(i.id)}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border-strong bg-herb-tint px-3 text-[0.9375rem] font-semibold text-herb-ink hover:bg-border"
                      >
                        {i.nameAr}
                        {i.role === 'secondary' && (
                          <span className="text-text-soft">({t.sel.secondaryTag})</span>
                        )}
                        <X aria-hidden size={14} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {expanded && (
                <div className="flex flex-wrap gap-2">
                  {n > 0 && (
                    <Button variant="ghost" className="px-3" onClick={r.clear}>
                      {t.sel.clear}
                    </Button>
                  )}
                  {r.canRestore && n > 0 && (
                    <Button variant="ghost" className="px-3" onClick={r.restore}>
                      {t.sel.restore}
                    </Button>
                  )}
                  {r.usual.length > 0 && (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        r.loadUsual();
                        toast(t.sel.loadedUsual, 'success');
                      }}
                    >
                      {t.sel.loadUsual}
                    </Button>
                  )}
                  {n > 0 && (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        r.saveUsual();
                        toast(t.sel.savedUsual, 'success');
                      }}
                    >
                      {t.sel.saveUsual}
                    </Button>
                  )}
                </div>
              )}
            </>
          );
        })()}
      </section>

      <Sheet open={!!pending} title={t.sel.askRoleTitle} onClose={() => finish('main')}>
        <p className="mb-4 text-text-soft">{t.sel.askRoleHint}</p>
        <p className="mb-4 font-bold">{pending?.nameAr}</p>
        <div className="flex gap-2">
          <Button className="flex-1" onClick={() => finish('main')}>
            {t.sel.main}
          </Button>
          <Button variant="secondary" className="flex-1" onClick={() => finish('secondary')}>
            {t.sel.secondary}
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
