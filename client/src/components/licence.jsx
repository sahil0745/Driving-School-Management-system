import { useState } from 'react';
import { api } from '../lib/api.js';
import { fmtDate, fmtWhen, inDays, label } from '../lib/format.js';
import { Button, Facts, Status } from './ui.jsx';
import { FormModal, v } from './Form.jsx';
import { useAction, useFeedback } from './feedback.jsx';

export const expiryText = (f) => (!f.hasLicence ? 'Not recorded' : `${fmtDate(f.expiryDate)}, ${f.isExpired ? 'expired ' : ''}${inDays(f.daysToExpiry)}`);

/** Learner Licence details and RTO tests. `manage` turns on the office actions. */
export function LicencePanel({ learnerId, licence, facts, manage, onChange }) {
  const [mode, setMode] = useState(null);
  const { toast, confirm } = useFeedback();
  const [run, busy] = useAction();
  const open = licence?.appointments.find((a) => ['REQUESTED', 'CONFIRMED'].includes(a.status));
  const held = open && new Date(open.appointmentAt) <= new Date();
  const base = `/licences/${learnerId}`;
  const done = (m) => { setMode(null); toast(m); onChange(); };
  return (
    <div className="space-y-4">
      <Facts items={[['Status', licence ? <Status value={licence.status} /> : 'Not started'], ['Number', licence?.number], ['Issued', fmtDate(licence?.issueDate)], ['Expires', facts.hasLicence && <span className={facts.daysToExpiry <= 7 ? 'text-plate-red' : ''}>{expiryText(facts)}</span>], ['Earliest test date', facts.hasLicence && fmtDate(facts.earliestTestDate)]]} />
      {manage && <div className="flex flex-wrap gap-2"><Button small onClick={() => setMode('licence')}>{licence ? 'Edit licence' : 'Record licence'}</Button>{!open && licence?.status !== 'PASSED' && <Button small kind="primary" onClick={() => setMode('test')}>Record RTO test</Button>}</div>}
      {licence?.appointments.length > 0 && <div><h3 className="mb-1 text-[17px]">RTO tests</h3><ul className="divide-y divide-line">{licence.appointments.map((a) => (
        <li key={a.id} className="py-2.5"><div className="flex flex-wrap items-center justify-between gap-2"><span><b className="font-semibold">Attempt {a.attemptNumber}</b>, {fmtWhen(a.appointmentAt)}<span className="block text-[15px] text-muted">{a.rtoOffice}{a.confirmationRef ? `, reference ${a.confirmationRef}` : ''}</span></span><Status value={a.status === 'COMPLETED' ? a.result : a.status} /></div>
          {a.status === 'REQUESTED' && <p className="mt-1 text-[15px]">Waiting for the RTO to confirm. The date can still change.</p>}{a.resultNote && <p className="mt-1">{a.resultNote}</p>}{a.recommendedExtraLessons > 0 && <p className="mt-1">{a.recommendedExtraLessons} extra lessons recommended before the next attempt.</p>}
          {manage && a.id === open?.id && <div className="mt-2 flex flex-wrap gap-2">{a.status === 'REQUESTED' && <Button small onClick={() => setMode('confirm')}>Add RTO confirmation</Button>}{held && <Button small kind="primary" onClick={() => setMode('result')}>Record result</Button>}
            <Button small busy={busy} onClick={async () => { if (await confirm({ title: 'Cancel this test?', body: 'This only updates DriveFlow. Cancel with the RTO separately.', action: 'Cancel test', cancel: 'Keep it', danger: true }) && await run(() => api.post(`${base}/appointments/${a.id}/cancel`), 'Test cancelled')) onChange(); }}>Cancel test</Button></div>}
        </li>))}</ul></div>}
      {mode === 'licence' && <FormModal title="Learner Licence" onClose={() => setMode(null)} defaults={{ status: ['DOCUMENTS_PENDING', 'APPLIED', 'ISSUED'].includes(licence?.status) ? licence.status : licence ? 'ISSUED' : 'APPLIED', number: licence?.number ?? '', issueDate: licence?.issueDate?.slice(0, 10), expiryDate: licence?.expiryDate?.slice(0, 10) }}
        fields={[{ name: 'status', label: 'Status', type: 'select', any: null, options: ['DOCUMENTS_PENDING', 'APPLIED', 'ISSUED'], half: true, rule: v.pick }, { name: 'number', label: 'Licence number', half: true, rule: v.opt(40) }, { name: 'issueDate', label: 'Issue date', type: 'date', half: true, rule: v.optDate }, { name: 'expiryDate', label: 'Expiry date', type: 'date', half: true, hint: 'Left blank, it is worked out from the issue date', rule: v.optDate }]}
        onSubmit={async (b) => { await api.put(base, b); done('Licence saved'); }} />}
      {mode === 'test' && <FormModal title="Record RTO test" submit="Save test" onClose={() => setMode(null)} intro="Book with the RTO first. Without a confirmation reference the test is shown as requested, not confirmed." fields={[{ name: 'appointmentAt', label: 'Date and time', type: 'datetime', half: true, rule: v.datetime }, { name: 'rtoOffice', label: 'RTO office', half: true, rule: v.text(100) }, { name: 'confirmationRef', label: 'RTO confirmation reference', rule: v.opt(80) }]} defaults={{ rtoOffice: 'Pune RTO (MH 12)' }} onSubmit={async (b) => { await api.post(`${base}/appointments`, b); done('RTO test saved'); }} />}
      {mode === 'confirm' && <FormModal title="RTO confirmation" onClose={() => setMode(null)} fields={[{ name: 'confirmationRef', label: 'Reference from the RTO', rule: v.text(80) }]} onSubmit={async (b) => { await api.post(`${base}/appointments/${open.id}/confirm`, b); done('Test confirmed'); }} />}
      {mode === 'result' && <FormModal title="Test result" submit="Save result" onClose={() => setMode(null)} defaults={{ recommendedExtraLessons: '0' }} fields={[{ name: 'result', label: 'Result', type: 'select', options: ['PASSED', 'FAILED'], half: true, rule: v.pick }, { name: 'recommendedExtraLessons', label: 'Extra lessons to recommend', type: 'number', half: true, when: (x) => x.result === 'FAILED', rule: v.int(0, 30) }, { name: 'resultNote', label: 'Notes', type: 'textarea', rule: v.opt(500) }]} onSubmit={async (b) => { await api.post(`${base}/appointments/${open.id}/result`, b); done(`Result saved: ${label(b.result).toLowerCase()}`); }} />}
    </div>
  );
}
