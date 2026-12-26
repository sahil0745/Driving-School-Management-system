import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CircleHelp, TriangleAlert } from 'lucide-react';
import { SuccessTick } from './brand.jsx';
import { Button, Modal } from './ui.jsx';

const Ctx = createContext(null);
/** { toast(message), fail(error), confirm({title, body, action, danger}) → Promise<boolean> } */
export const useFeedback = () => useContext(Ctx);

export function Feedback({ children }) {
  const [toasts, setToasts] = useState([]);
  const [question, setQuestion] = useState(null);
  const n = useRef(0);
  const box = useRef(null);
  const push = useCallback((message, bad) => {
    const id = ++n.current;
    setToasts((t) => [...t.slice(-2), { id, message, bad }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), bad ? 8000 : 4500);
  }, []);
  // Messages sit in the browser's top layer, so an open dialog never hides them.
  const last = toasts.at(-1)?.id;
  useEffect(() => {
    const el = box.current;
    if (!el?.showPopover) return;
    const up = el.matches(':popover-open');
    if (!last) { if (up) el.hidePopover(); return; }
    if (up && document.querySelector('dialog[open]')) el.hidePopover();
    if (!el.matches(':popover-open')) el.showPopover();
  }, [last]);
  const value = useMemo(() => ({
    toast: (m) => push(m),
    fail: (e) => push(e?.message ?? 'Something went wrong. Try again.', true),
    confirm: (q) => new Promise((resolve) => setQuestion({ ...q, resolve })),
  }), [push]);
  const answer = (v) => { question.resolve(v); setQuestion(null); };

  return (
    <Ctx.Provider value={value}>
      {children}
      {question && (
        <Modal title={question.title} onClose={() => answer(false)} size="sm" lead={<span className={`grid size-11 shrink-0 place-items-center rounded-full ${question.danger ? 'bg-bad-soft text-bad' : 'bg-brand-soft text-brand-text'}`}>{question.danger ? <TriangleAlert className="size-5" aria-hidden /> : <CircleHelp className="size-5" aria-hidden />}</span>}
          footer={<><Button onClick={() => answer(false)}>{question.cancel ?? 'Go back'}</Button><Button kind={question.danger ? 'danger' : 'primary'} onClick={() => answer(true)}>{question.action}</Button></>}>
          <p className="text-[15px] text-ink-2">{question.body}</p>
        </Modal>
      )}
      <div ref={box} popover="manual" aria-live="polite" className="no-print pointer-events-none fixed inset-auto right-4 bottom-4 left-4 m-0 w-auto overflow-visible border-0 bg-transparent p-0 text-ink max-lg:bottom-[calc(76px+env(safe-area-inset-bottom))]">
        <div className="flex flex-col items-end gap-2.5 max-sm:items-stretch">
          {toasts.map((t) => (
            <div key={t.id} role={t.bad ? 'alert' : 'status'} style={{ animation: 'toast-in 260ms var(--ease) both' }} className={`flex max-w-md items-center gap-3 rounded-[14px] border bg-raised py-3 pr-5 pl-3.5 text-[14.5px] font-medium shadow-pop ${t.bad ? 'border-bad/40' : 'border-line'}`}>
              {t.bad ? <span className="grid size-8 shrink-0 place-items-center rounded-full bg-bad-soft text-bad"><TriangleAlert className="size-[18px]" aria-hidden /></span> : <SuccessTick className="size-8" />}<span>{t.message}</span>
            </div>
          ))}
        </div>
      </div>
    </Ctx.Provider>
  );
}

/** Runs a server action with a busy flag, a success toast and an error toast. */
export function useAction() {
  const { toast, fail } = useFeedback();
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (fn, done) => {
    setBusy(true);
    try {
      const result = await fn();
      if (done) toast(typeof done === 'function' ? done(result) : done);
      return result;
    } catch (e) { fail(e); return undefined; } finally { setBusy(false); }
  }, [toast, fail]);
  return [run, busy];
}
