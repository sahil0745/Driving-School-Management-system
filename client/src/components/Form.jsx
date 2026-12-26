import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CircleAlert, Eye, EyeOff } from 'lucide-react';
import { fromLocalInput, label } from '../lib/format.js';
import { Button, Modal, Note } from './ui.jsx';

z.config({ jitless: true }); // the site's security policy does not allow generated code

// Inputs hold text; these turn it into what the API expects. The server validates again.
const need = 'This is needed';
export const v = {
  text: (max = 500) => z.string().trim().min(1, need).max(max, `Keep this under ${max} characters`),
  opt: (max = 500) => z.string().trim().max(max, `Keep this under ${max} characters`).transform((s) => s || null),
  email: z.string().trim().min(1, need).pipe(z.email('Enter an email like name@example.com')),
  optEmail: z.string().trim().refine((s) => !s || z.email().safeParse(s).success, 'Enter an email like name@example.com').transform((s) => s || null),
  phone: z.string().trim().regex(/^\+?[0-9][0-9 -]{7,15}$/, 'Enter a phone number, for example 98220 12345'),
  password: z.string().min(8, 'Use at least 8 characters').max(72, 'Use 72 characters or fewer'),
  pick: z.string().min(1, 'Choose one'),
  optPick: z.string().transform((s) => s || null),
  date: z.string().min(1, 'Choose a date'),
  optDate: z.string().transform((s) => s || null),
  datetime: z.string().min(1, 'Choose a date and time').transform(fromLocalInput),
  optDatetime: z.string().transform((s) => (s ? fromLocalInput(s) : null)),
  bool: z.boolean(),
  int: (min, max) => z.string().regex(/^-?\d+$/, 'Enter a whole number').transform(Number).refine((n) => n >= min && n <= max, `Enter a number from ${min} to ${max}`),
  rupees: (min = 0) => z.string().trim().regex(/^\d{1,8}(\.\d{1,2})?$/, 'Enter an amount in rupees').transform((s) => Math.round(Number(s) * 100)).refine((n) => n >= min * 100, min ? 'Enter an amount above zero' : need),
};

export function Field({ field, form }) {
  const id = useId();
  const [seen, setSeen] = useState(false);
  const { name, label: text, type = 'text', options, hint, half, rows = 3, placeholder, autoComplete, any = 'Choose', step, min, max, aside } = field;
  const error = form.formState.errors[name]?.message;
  const common = { id, 'aria-invalid': Boolean(error), 'aria-describedby': error || hint ? `${id}-n` : undefined, placeholder, autoComplete, ...form.register(name) };
  const note = (error || hint) && <p id={`${id}-n`} className={`mt-1.5 flex items-start gap-1.5 text-[13.5px] ${error ? 'font-medium text-bad' : 'text-muted'}`}>{error && <CircleAlert className="mt-[2px] size-4" aria-hidden />}{error ?? hint}</p>;
  if (type === 'checkbox') return <div className="col-span-2"><label htmlFor={id} className="flex min-h-11 items-start gap-3 rounded-control py-2.5 text-[15px]"><input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-(--vermilion)" {...common} /><span>{text}</span></label>{note}</div>;
  return (
    <div className={half ? 'col-span-2 sm:col-span-1' : 'col-span-2'}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3"><label htmlFor={id} className="text-[14px] font-semibold">{text}</label>{aside}</div>
      {type === 'select' ? <select className="field" {...common}>{any !== null && <option value="">{any}</option>}{options.map((o) => (typeof o === 'string' ? <option key={o} value={o}>{label(o)}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}</select>
        : type === 'textarea' ? <textarea rows={rows} className="field" {...common} />
          : type === 'money' ? <div className="relative"><span className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" aria-hidden>₹</span><input inputMode="decimal" className="field pl-8!" {...common} /></div>
            : type === 'password' ? <div className="relative"><input type={seen ? 'text' : 'password'} className="field pr-12!" {...common} /><button type="button" onClick={() => setSeen(!seen)} aria-label={seen ? 'Hide password' : 'Show password'} aria-pressed={seen} className="absolute top-1/2 right-1 grid size-10 -translate-y-1/2 place-items-center rounded-lg text-muted transition-colors hover:text-ink">{seen ? <EyeOff className="size-[19px]" aria-hidden /> : <Eye className="size-[19px]" aria-hidden />}</button></div>
              : <input type={type === 'datetime' ? 'datetime-local' : type} step={step} min={min} max={max} inputMode={type === 'number' ? 'numeric' : undefined} className="field" {...common} />}
      {note}
    </div>
  );
}

/** Form state, field errors from the server, and a busy flag, in one place. */
export function useFields(fields, onSubmit, defaults = {}) {
  const [problem, setProblem] = useState(null);
  const form = useForm({
    resolver: zodResolver(z.object(Object.fromEntries(fields.map((f) => [f.name, f.rule])))),
    defaultValues: Object.fromEntries(fields.map((f) => [f.name, defaults[f.name] ?? (f.type === 'checkbox' ? false : '')])),
  });
  const submit = form.handleSubmit(async (values) => {
    setProblem(null);
    try { await onSubmit(values, form); } catch (e) {
      let placed = false;
      if (Array.isArray(e.details)) for (const d of e.details) if (fields.some((f) => f.name === d.field)) { form.setError(d.field, { message: d.message }); placed = true; }
      if (!placed) setProblem(e.message);
    }
  });
  return { form, submit, problem, busy: form.formState.isSubmitting };
}

export function FieldGrid({ fields, form, className = 'gap-y-5' }) {
  const values = form.watch();
  return <div className={`grid grid-cols-2 gap-x-4 ${className}`}>{fields.filter((f) => !f.when || f.when(values)).map((f) => <Field key={f.name} field={f} form={form} />)}</div>;
}

export function FormModal({ title, note, fields, defaults, onSubmit, onClose, submit: text = 'Save', dismiss = 'Cancel', danger, intro, size }) {
  const { form, submit, problem, busy } = useFields(fields, onSubmit, defaults);
  const id = useId();
  return (
    <Modal title={title} note={note} onClose={onClose} size={size} footer={<><Button onClick={onClose}>{dismiss}</Button><Button kind={danger ? 'danger' : 'primary'} type="submit" form={id} busy={busy}>{text}</Button></>}>
      <form id={id} onSubmit={submit} noValidate>
        {intro && <div className="mb-5 text-[15px] text-ink-2">{intro}</div>}
        {problem && <div role="alert" className="mb-5"><Note tone="bad">{problem}</Note></div>}
        <FieldGrid fields={fields} form={form} />
      </form>
    </Modal>
  );
}
