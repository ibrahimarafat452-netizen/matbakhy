import { createContext, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react';
import {
  defaultRequest,
  requestStore,
  usualStore,
  type RequestState,
  type SelectedItem,
} from '@/services/storage';
import { getById } from '@/lib/ingredients/taxonomy';
import type { Ingredient } from '@/lib/ingredients/taxonomy';

type Action =
  | { type: 'toggle'; item: SelectedItem }
  | { type: 'add'; item: SelectedItem }
  | { type: 'remove'; id: string }
  | { type: 'clear' }
  | { type: 'restore' }
  | { type: 'replaceSelected'; items: SelectedItem[] }
  | { type: 'patch'; patch: Partial<Omit<RequestState, 'selected'>> };
interface S {
  req: RequestState;
  previous: SelectedItem[];
}

export const fromCatalog = (i: Ingredient): SelectedItem => ({
  id: i.id,
  nameAr: i.nameAr,
  role: i.role === 'secondary' ? 'secondary' : 'main',
  custom: false,
});

export function reducer(s: S, a: Action): S {
  const sel = s.req.selected;
  const has = (id: string) => sel.some((x) => x.id === id);
  switch (a.type) {
    case 'toggle':
      return {
        ...s,
        req: {
          ...s.req,
          selected: has(a.item.id) ? sel.filter((x) => x.id !== a.item.id) : [...sel, a.item],
        },
      };
    case 'add':
      return has(a.item.id) ? s : { ...s, req: { ...s.req, selected: [...sel, a.item] } };
    case 'remove':
      return { ...s, req: { ...s.req, selected: sel.filter((x) => x.id !== a.id) } };
    case 'clear':
      return sel.length ? { previous: sel, req: { ...s.req, selected: [] } } : s;
    case 'restore':
      return s.previous.length ? { previous: [], req: { ...s.req, selected: s.previous } } : s;
    case 'replaceSelected': {
      const seen = new Set<string>();
      return {
        ...s,
        req: { ...s.req, selected: a.items.filter((x) => !seen.has(x.id) && !!seen.add(x.id)) },
      };
    }
    case 'patch':
      return { ...s, req: { ...s.req, ...a.patch } };
  }
}

interface Ctx {
  req: RequestState;
  canRestore: boolean;
  isSelected: (id: string) => boolean;
  toggle: (i: SelectedItem) => void;
  add: (i: SelectedItem) => void;
  remove: (id: string) => void;
  clear: () => void;
  restore: () => void;
  patch: (p: Partial<Omit<RequestState, 'selected'>>) => void;
  usual: SelectedItem[];
  saveUsual: () => void;
  loadUsual: () => void;
  hasMain: boolean;
}
const C = createContext<Ctx | null>(null);
export const useRequest = () => {
  const c = useContext(C);
  if (!c) throw new Error('RequestProvider missing');
  return c;
};

// Items stored from an older catalog are re-validated against the current taxonomy: a catalog id keeps the catalog role.
const heal = (items: SelectedItem[]): SelectedItem[] =>
  items.map((x) => {
    if (x.custom) return x;
    const c = getById(x.id);
    return c ? fromCatalog(c) : { ...x, custom: true, role: 'main' as const };
  });

export function RequestProvider({ children }: { children: ReactNode }) {
  const [s, dispatch] = useReducer(reducer, undefined, () => {
    const r = requestStore.load();
    return { req: { ...r, selected: heal(r.selected) }, previous: [] } as S;
  });
  const [usualVersion, bump] = useReducer((n: number) => n + 1, 0);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    requestStore.save(s.req);
  }, [s.req]);
  const usual = useMemo(() => usualStore.load(), [usualVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  const value: Ctx = {
    req: s.req,
    canRestore: s.previous.length > 0,
    isSelected: (id) => s.req.selected.some((x) => x.id === id),
    toggle: (item) => dispatch({ type: 'toggle', item }),
    add: (item) => dispatch({ type: 'add', item }),
    remove: (id) => dispatch({ type: 'remove', id }),
    clear: () => dispatch({ type: 'clear' }),
    restore: () => dispatch({ type: 'restore' }),
    patch: (patch) => dispatch({ type: 'patch', patch }),
    usual,
    saveUsual: () => {
      usualStore.save(s.req.selected);
      bump();
    },
    loadUsual: () =>
      dispatch({ type: 'replaceSelected', items: [...s.req.selected, ...heal(usualStore.load())] }),
    hasMain: s.req.selected.some((x) => x.role === 'main'),
  };
  return <C.Provider value={value}>{children}</C.Provider>;
}
export { defaultRequest };
