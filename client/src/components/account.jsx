import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useQuery } from '../lib/useQuery.js';
import { fmtDate, label, money } from '../lib/format.js';
import { Button, Status, Table } from './ui.jsx';
import { FormModal, v } from './Form.jsx';
import { useAction, useFeedback } from './feedback.jsx';

/** Charges, payments and invoices for one enrolment. Actions appear only for people allowed to use them. */
export function Account({ enrollment: e, onChange }) {
  const { can } = useAuth();
  const { toast } = useFeedback();
  const [mode, setMode] = useState(null);
  const [run, busy] = useAction();
  const a = e.account;
  const office = can('payments.record');
  return (
    <div>
      <dl className="mb-4 flex flex-wrap gap-x-8 gap-y-2">{[['School fees', a.schoolPaise], a.governmentPaise > 0 && ['Government fees', a.governmentPaise], ['Paid', a.paidPaise], ['Still owed', a.outstandingPaise]].filter(Boolean).map(([k, x]) => <div key={k}><dt className="text-[15px] text-muted">{k}</dt><dd className={`text-[20px] font-semibold ${k === 'Still owed' && x > 0 ? 'text-caution' : ''}`}>{money(x)}</dd></div>)}</dl>
      {office && <div className="mb-4 flex flex-wrap gap-2">
        <Button small kind="primary" disabled={a.outstandingPaise <= 0} onClick={() => setMode('payments')}>Record payment</Button><Button small onClick={() => setMode('charges')}>Add charge</Button>
        <Button small busy={busy} disabled={e.charges.every((c) => c.invoiceId)} onClick={async () => { if (await run(() => api.post(`/finance/accounts/${e.id}/invoices`), (r) => `Invoice ${r.data.number} created`)) onChange(); }}>Create invoice</Button>
        {can('finance.adjust') && <><Button small onClick={() => setMode('adjustments')}>Adjust</Button><Button small disabled={a.paidPaise <= 0} onClick={() => setMode('refunds')}>Refund</Button></>}
      </div>}
      <div className="grid gap-5 lg:grid-cols-2">
        <div><h3 className="mb-1 text-[17px]">Charges</h3><ul className="divide-y divide-line">{e.charges.map((c) => <li key={c.id} className="flex justify-between gap-3 py-2"><span>{c.description}<span className="block text-[15px] text-muted">{c.category === 'GOVERNMENT_FEE' ? 'Government fee, ' : ''}{fmtDate(c.createdAt)}</span></span><span>{money(c.amountPaise)}</span></li>)}</ul></div>
        <div><h3 className="mb-1 text-[17px]">Payments</h3>{e.payments.length ? <ul className="divide-y divide-line">{e.payments.map((p) => <li key={p.id} className="flex justify-between gap-3 py-2"><span>{p.kind === 'REFUND' ? 'Refund, ' : ''}{label(p.method)}<span className="block text-[15px] text-muted">{fmtDate(p.paidAt)}{p.reference && `, ref ${p.reference}`}</span></span><span>{p.kind === 'REFUND' ? '−' : ''}{money(p.amountPaise)}</span></li>)}</ul> : <p className="text-muted">No payments yet.</p>}
          {e.invoices?.length > 0 && <><h3 className="mt-4 mb-1 text-[17px]">Invoices</h3><ul>{e.invoices.map((i) => <li key={i.id} className="py-1"><Link className="font-semibold text-sign underline" to={`/invoices/${i.id}`}>{i.number}</Link> {fmtDate(i.issuedAt)}, {money(i.totalPaise)}</li>)}</ul></>}</div>
      </div>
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
  if (mode === 'payments') return <FormModal title={who ? `Payment from ${who}` : 'Record payment'} submit="Record payment" intro={`${money(account.outstandingPaise)} is owed. Payments cannot be edited afterwards.`} defaults={{ amountPaise: String(account.outstandingPaise / 100) }} onClose={onClose} fields={[amount, method, reference, { name: 'note', label: 'Note', half: true, rule: v.opt(300) }]} onSubmit={post('payments', 'Payment recorded')} />;
  if (mode === 'refunds') return <FormModal title="Refund" submit="Record refund" danger intro={`${money(account.paidPaise)} has been paid. Return the money yourself, then record it here.`} onClose={onClose} fields={[amount, method, reference, { name: 'note', label: 'Reason', rule: v.text(300) }]} onSubmit={post('refunds', 'Refund recorded')} />;
  if (mode === 'charges') return <FormModal title="Add charge" submit="Add charge" onClose={onClose} fields={[{ name: 'category', label: 'Type', type: 'select', options: ['GOVERNMENT_FEE', 'LICENCE_SERVICE', 'OTHER'], half: true, rule: v.pick }, amount, { name: 'description', label: 'Description', rule: v.text(200) }]} onSubmit={post('charges', 'Charge added')} />;
  return <FormModal title="Adjust what is owed" submit="Save adjustment" onClose={onClose} intro="Use this for discounts and corrections. It is kept in the audit log." fields={[{ name: 'direction', label: 'Change', type: 'select', any: null, half: true, options: [{ value: 'less', label: 'Reduce by' }, { value: 'more', label: 'Increase by' }], rule: v.pick }, amount, { name: 'description', label: 'Reason', rule: v.text(200) }]} defaults={{ direction: 'less' }} onSubmit={async ({ direction, amountPaise, description }) => { await api.post(`/finance/accounts/${id}/adjustments`, { description, amountPaise: direction === 'less' ? -amountPaise : amountPaise }); onDone('Adjustment saved'); }} />;
}

export const PaymentsTable = ({ rows, person = true }) => <Table caption="Payments" rows={rows} columns={[
  person && { head: 'Learner', cell: (p) => <Link className="font-semibold hover:underline" to={`/learners/${p.enrollment.learner.id}`}>{p.enrollment.learner.user.name}</Link> },
  { head: 'Course', cell: (p) => p.enrollment.course.name }, { head: 'Date', cell: (p) => fmtDate(p.paidAt) }, { head: 'Method', cell: (p) => <>{label(p.method)}{p.reference && <span className="block text-[14px] text-muted">{p.reference}</span>}</> },
  { head: 'Amount', align: 'right', cell: (p) => <span className="font-semibold">{p.kind === 'REFUND' && <Status value="REFUND" text="Refund" />} {p.kind === 'REFUND' ? '−' : ''}{money(p.amountPaise)}</span> },
].filter(Boolean)} />;
