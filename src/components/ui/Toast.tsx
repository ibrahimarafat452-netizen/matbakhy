import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
type Kind = 'info' | 'success' | 'error';
interface ToastItem {
  id: number;
  text: string;
  kind: Kind;
}
const Ctx = createContext<(text: string, kind?: Kind) => void>(() => undefined);
export const useToast = () => useContext(Ctx);
const tone: Record<Kind, string> = {
  info: 'bg-primary text-on-primary',
  success: 'bg-success text-white',
  error: 'bg-error text-white',
};
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const n = useRef(0);
  const push = useCallback((text: string, kind: Kind = 'info') => {
    const id = ++n.current;
    setItems((x) => [...x, { id, text, kind }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4000);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex flex-col items-center gap-2 px-4 md:bottom-6"
      >
        {items.map((i) => (
          <div
            key={i.id}
            className={`toast-in pointer-events-auto rounded-md px-4 py-3 text-[0.9375rem] font-semibold shadow-sm ${tone[i.kind]}`}
          >
            {i.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
