import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { calm } from '../../lib/motion.js';
import { FieldGrid, useFields } from '../Form.jsx';
import { SuccessTick } from '../brand.jsx';
import { Button, Note } from '../ui.jsx';

const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });

/** A plain, single-column form. `onSubmit(values, welcome)`: call `welcome()` once it has worked to show the tick. */
export default function AuthForm({ fields, defaults, submit: text, done: doneText = 'Signed in', onSubmit, children, before }) {
  const [done, setDone] = useState(false);
  // The next page's code loads while the tick is drawn, so the tick costs no time.
  const welcome = async (load) => { setDone(true); await Promise.all([load?.(), pause(calm() ? 0 : 450)]); };
  const { form, submit, problem, busy } = useFields(fields, (values, f) => onSubmit(values, welcome, f), defaults);
  return (
    <form onSubmit={submit} noValidate>
      {problem && <div role="alert" className="mb-5"><Note tone="bad">{problem}</Note></div>}
      <FieldGrid fields={fields} form={form} />
      {before?.(form)}
      <Button kind="primary" type="submit" busy={busy && !done} trail={done ? undefined : ArrowRight} className={`mt-6 min-h-12! w-full text-[16px]! ${done ? 'bg-good! text-surface!' : ''}`}>{done ? <><SuccessTick className="size-7" /><span role="status">{doneText}</span></> : text}</Button>
      {children}
    </form>
  );
}
