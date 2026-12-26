import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { CircleCheck, TriangleAlert } from 'lucide-react';
import { Button, Modal } from './ui.jsx';

const Ctx = createContext(null);
/** { toast(message), fail(error), confirm({title, body, action, danger}) → Promise<boolean> } */
export const useFeedback = () => useContext(Ctx);

export function Feedback({ children }) {
  const [toasts, setToasts] = useState([]);
  const [question, setQuestion] = useState(null);
  const n = useRef(0);
  const push = useCallback((message, bad) => {
    const id = ++n.current;
    setToasts((t) => [...t.slice(-2), { id, message, bad }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), bad ? 8000 : 4500);
  }, []);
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
        <Modal title={question.title} onClose={() => answer(false)} size="sm" footer={<><Button onClick={() => answer(false)}>{question.cancel ?? 'Go back'}</Button><Button kind={question.danger ? 'danger' : 'primary'} onClick={() => answer(true)}>{question.action}</Button></>}>
          <p>{question.body}</p>
        </Modal>
      )}
      <div aria-live="polite" className="no-print fixed inset-x-4 bottom-4 z-[60] flex flex-col items-end gap-2">
        {toasts.map((t) => (
          <div key={t.id} role={t.bad ? 'alert' : 'status'} className={`flex max-w-md items-start gap-2.5 rounded-md px-4 py-3 text-white shadow-lg ${t.bad ? 'bg-plate-red' : 'bg-asphalt-deep'}`}>
            {t.bad ? <TriangleAlert className="mt-0.5 size-5 shrink-0" /> : <CircleCheck className="mt-0.5 size-5 shrink-0 text-signal" />}<span>{t.message}</span>
          </div>
        ))}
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
