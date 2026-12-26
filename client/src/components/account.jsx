import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, FileText, Plus, ReceiptText, Undo2, Wallet } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useDebounced, useQuery } from '../lib/useQuery.js';
import { fmtDate, label, money } from '../lib/format.js';
import { Avatar, Button, Empty, Load, Meter, Modal, Person, SearchBox, Status, Table } from './ui.jsx';
import { FormModal, v } from './Form.jsx';
import { useAction, useFeedback } from './feedback.jsx';

const Lines = ({ rows }) => <ul className="divide-y divide-divider">{rows.map((r) => <li key={r.id} className="flex items-start justify-between gap-4 py-2.5"><span className="min-w-0"><span className="block font-medium">{r.text}</span><span className="block text-[13.5px] text-muted">{r.note}</span></span><b className={`shrink-0 tabular-nums ${r.back ? 'text-ink-2' : ''}`}>{r.back ? '−' : ''}{money(r.paise)}</b></li>)}</ul>;

/** Charges, payments and invoices for one enrolment. Actions appear only for people allowed to use them. */
export function Account({ enrollment: e, onChange }) {
  const { can } = useAuth();
  const { toast } = useFeedback();
  const [mode, setMode] = useState(null);
  const [run, busy] = useAction();
  const a = e.account;
  const total = a.schoolPaise + a.governmentPaise;
  const office = can('payments.record');
  return (
    <div>
      <div className="grid grid-cols-1 gap-x-10 gap-y-5 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:items-end">
        <div><p className="text-[14px] text-muted">{a.outstandingPaise > 0 ? 'Still to pay' : a.outstandingPaise < 0 ? 'Paid in advance' : 'Balance'}</p><p className={`font-display text-[34px] leading-tight font-bold tracking-[-0.03em] tabular-nums ${a.outstandingPaise > 0 ? 'text-warn' : 'text-good'}`}>{a.outstandingPaise === 0 ? 'Paid in full' : money(Math.abs(a.outstandingPaise))}</p></div>
        <div><p className="mb-2 flex justify-between gap-3 text-[14px]"><span><b className="tabular-nums">{money(a.paidPaise)}</b> paid</span><span className="text-muted">of <span className="tabular-nums">{money(total)}</span></span></p><Meter value={a.paidPaise} max={Math.max(total, 1)} tone="good" label="Paid so far" className="h-2.5" /><p className="mt-2 text-[13.5px] text-muted">School fees {money(a.schoolPaise)}{a.governmentPaise > 0 && `, government fees ${money(a.governmentPaise)}`}</p></div>
      </div>
      {office && <div className="mt-5 flex flex-wrap gap-2.5">
        <Button small kind="primary" icon={Wallet} disabled={a.outstandingPaise <= 0} onClick={() => setMode('payments')}>Record payment</Button><Button small icon={Plus} onClick={() => setMode('charges')}>Add charge</Button>
        <Button small icon={FileText} busy={busy} disabled={e.charges.every((c) => c.invoiceId)} onClick={async () => { if (await run(() => api.post(`/finance/accounts/${e.id}/invoices`), (r) => `Invoice ${r.data.number} created`)) onChange(); }}>Create invoice</Button>
        {can('finance.adjust') && <><Button small onClick={() => setMode('adjustments')}>Adjust</Button><Button small icon={Undo2} disabled={a.paidPaise <= 0} onClick={() => setMode('refunds')}>Refund</Button></>}
      </div>}
      <div className="mt-6 grid grid-cols-1 gap-x-10 gap-y-6 border-t border-divider pt-5 md:grid-cols-2">
        <div><h3 className="mb-1 text-[16px]">Charges</h3><Lines rows={e.charges.map((c) => ({ id: c.id, text: c.description, note: `${c.category === 'GOVERNMENT_FEE' ? 'Government fee, ' : ''}${fmtDate(c.createdAt)}`, paise: c.amountPaise }))} /></div>
        <div><h3 className="mb-1 text-[16px]">Payments</h3>{e.payments.length ? <Lines rows={e.payments.map((p) => ({ id: p.id, text: `${p.kind === 'REFUND' ? 'Refund, ' : ''}${label(p.method)}`, note: `${fmtDate(p.paidAt)}${p.reference ? `, ref ${p.reference}` : ''}`, paise: p.amountPaise, back: p.kind === 'REFUND' }))} /> : <p className="py-2.5 text-muted">No payments yet.</p>}</div>
      </div>
      {e.invoices?.length > 0 && <div className="mt-6 border-t border-divider pt-5"><h3 className="mb-2.5 text-[16px]">Invoices</h3><ul className="flex flex-wrap gap-2.5">{e.invoices.map((i) => <li key={i.id}><Link to={`/invoices/${i.id}`} className="flex min-h-14 items-center gap-3 rounded-control border border-line py-2 pr-4 pl-3 transition-colors hover:border-line-strong hover:bg-surface-2"><ReceiptText className="size-5 text-brand-text" aria-hidden /><span className="leading-tight"><b className="block">{i.number}</b><span className="text-[13.5px] text-muted">{fmtDate(i.issuedAt)}, {money(i.totalPaise)}</span></span></Link></li>)}</ul></div>}
      {mode && <MoneyDialog mode={mode} account={a} id={e.id} onClose={() => setMode(null)} onDone={(m) => { setMode(null); toast(m); onChange(); }} />}
    </div>
  );
}

export function MoneyDialog({ mode, account, id, onClose, onDone, who }) {
  const methods = useQuery(mode === 'payments' || mode === 'refunds' ? '/finance/methods' : null);
  const post = (kind, m) => async (b) => { await api.post(`/finance/accounts/${id}/${kind}`, b); onDone(m); };
  const method = { name: 'method', label: 'Method', type: 'select', half: true, options: methods.data ?? [], rule: v.pick };
  const amount = { name: 'amountPaise', label: 'Amount', type: 'money', half: true, rule: v.rupees(0.01) };
  const reference = { name: 'reference', label: 'Reference', half: true, hint: 'UPI, card or bank reference', rule: v.opt(80) };
  if (mode === 'payments') return <FormModal title={who ? `Payment from ${who}` : 'Record payment'} submit="Record payment" intro={<><b className="text-ink">{money(account.outstandingPaise)}</b> is owed. Payments cannot be edited afterwards.</>} defaults={{ amountPaise: String(account.outstandingPaise / 100) }} onClose={onClose} fields={[amount, method, reference, { name: 'note', label: 'Note', half: true, rule: v.opt(300) }]} onSubmit={post('payments', 'Payment recorded')} />;
  if (mode === 'refunds') return <FormModal title="Refund" submit="Record refund" danger intro={`${money(account.paidPaise)} has been paid. Return the money yourself, then record it here.`} onClose={onClose} fields={[amount, method, reference, { name: 'note', label: 'Reason', rule: v.text(300) }]} onSubmit={post('refunds', 'Refund recorded')} />;
  if (mode === 'charges') return <FormModal title="Add charge" submit="Add charge" onClose={onClose} fields={[{ name: 'category', label: 'Type', type: 'select', options: ['GOVERNMENT_FEE', 'LICENCE_SERVICE', 'OTHER'], half: true, rule: v.pick }, amount, { name: 'description', label: 'Description', rule: v.text(200) }]} onSubmit={post('charges', 'Charge added')} />;
  return <FormModal title="Adjust what is owed" submit="Save adjustment" onClose={onClose} intro="Use this for discounts and corrections. It is kept in the audit log." fields={[{ name: 'direction', label: 'Change', type: 'select', any: null, half: true, options: [{ value: 'less', label: 'Reduce by' }, { value: 'more', label: 'Increase by' }], rule: v.pick }, amount, { name: 'description', label: 'Reason', rule: v.text(200) }]} defaults={{ direction: 'less' }} onSubmit={async ({ direction, amountPaise, description }) => { await api.post(`/finance/accounts/${id}/adjustments`, { description, amountPaise: direction === 'less' ? -amountPaise : amountPaise }); onDone('Adjustment saved'); }} />;
}

/** Choose who is paying, from the accounts that still owe money, then record it. */
export function RecordPayment({ onClose, onDone }) {
  const { toast } = useFeedback();
  const [text, setText] = useState('');
  const [picked, setPicked] = useState(null);
  const q = useQuery('/finance/outstanding');
  const find = useDebounced(text.trim().toLowerCase(), 150);
  if (picked) return <MoneyDialog mode="payments" who={picked.name} account={picked} id={picked.enrollmentId} onClose={onClose} onDone={(m) => { toast(m); onDone?.(); onClose(); }} />;
  const digits = find.replace(/\D/g, '');
  const rows = (q.data ?? []).filter((r) => !find || r.name.toLowerCase().includes(find) || (digits && r.phone.replace(/\D/g, '').includes(digits)));
  return (
    <Modal title="Record a payment" note="Everyone who still owes money" onClose={onClose} size="md">
      <SearchBox value={text} onChange={setText} placeholder="Name or phone" className="w-full" autoFocus />
      <div className="mt-3 min-h-[280px]"><Load query={q} rows={4}>{() => (rows.length ? <ul className="-mx-2">{rows.slice(0, 40).map((r) => <li key={r.enrollmentId}><button type="button" onClick={() => setPicked(r)} className="group flex min-h-14 w-full items-center gap-3 rounded-control px-2 py-2 text-left transition-colors hover:bg-silver"><Avatar name={r.name} /><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{r.name}</span><span className="block truncate text-[13.5px] text-muted">{r.course}, {r.phone}</span></span><b className="tabular-nums">{money(r.outstandingPaise)}</b><ChevronRight className="size-4 text-muted transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden /></button></li>)}</ul> : <Empty tight icon={Wallet} title={q.data.length ? 'Nobody matches' : 'Everyone has paid in full'}>{q.data.length ? 'Only learners who still owe money are listed.' : 'There is nothing to collect right now.'}</Empty>)}</Load></div>
    </Modal>
  );
}

export const PaymentsTable = ({ rows }) => <Table caption="Payments" rows={rows} columns={[
  { head: 'Learner', cell: (p) => <Person name={p.enrollment.learner.user.name} to={`/learners/${p.enrollment.learner.id}`} note={p.enrollment.course.name} size="size-9 text-[13px]" /> },
  { head: 'Date', cell: (p) => fmtDate(p.paidAt) }, { head: 'Method', cell: (p) => <>{label(p.method)}{p.reference && <span className="block text-[13.5px] text-muted">{p.reference}</span>}</> },
  { head: 'Amount', align: 'right', corner: true, cell: (p) => <span className="inline-flex items-center gap-2.5 font-semibold tabular-nums">{p.kind === 'REFUND' && <Status value="REFUND" text="Refund" />}{p.kind === 'REFUND' ? '−' : ''}{money(p.amountPaise)}</span> },
]} />;
