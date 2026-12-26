import { useState } from 'react';
import { BadgeCheck, CalendarClock, FileCheck2, Hourglass, IdCard, Pencil, Plus, TrafficCone } from 'lucide-react';
import { api } from '../lib/api.js';
import { fmtDate, fmtDay, fmtWhen, inDays, label, plural } from '../lib/format.js';
import { Button, Facts, Status } from './ui.jsx';
import { FormModal, v } from './Form.jsx';
import { useAction, useFeedback } from './feedback.jsx';
import { Flow } from './workflow.jsx';

export const expiryText = (f) => (!f.hasLicence ? 'Not recorded' : `${fmtDate(f.expiryDate)}, ${f.isExpired ? 'expired ' : ''}${inDays(f.daysToExpiry)}`);
export const nextTest = (licence) => licence?.appointments?.find((a) => ['REQUESTED', 'CONFIRMED'].includes(a.status));

/** From papers to a driving licence, read from the recorded licence and its RTO tests. */
export function licencePath(licence, f, docs) {
  const passed = licence?.status === 'PASSED';
  const test = nextTest(licence);
  const last = [...(licence?.appointments ?? [])].filter((a) => a.result).sort((a, b) => b.attemptNumber - a.attemptNumber)[0];
  const failed = !passed && last?.result === 'FAILED';
  return [
    { label: 'Documents', icon: FileCheck2, ...(docs?.complete ? { state: 'done', note: 'All verified' } : docs?.missing?.length ? { state: 'warn', note: `${docs.missing.length} missing` } : { state: 'now', note: 'Being checked' }) },
    { label: 'Learner Licence', icon: IdCard, ...(passed || (f.hasLicence && !f.isExpired && f.daysToExpiry > 30) ? { state: 'done', note: passed ? 'Used for the test' : `Until ${fmtDate(f.expiryDate)}` } : f.hasLicence ? { state: 'warn', note: `${f.isExpired ? 'Expired' : 'Expires'} ${inDays(f.daysToExpiry)}` } : licence?.status === 'APPLIED' ? { state: 'now', note: 'Applied for' } : { state: 'next', note: 'Not recorded' }) },
    { label: 'Allowed to test', icon: Hourglass, ...(passed || f.eligibleToday ? { state: 'done', note: f.earliestTestDate ? `Since ${fmtDate(f.earliestTestDate)}` : null } : f.hasLicence && !f.isExpired ? { state: 'now', note: `From ${fmtDate(f.earliestTestDate)}` } : { state: 'next' }) },
    { label: 'RTO test', icon: TrafficCone, ...(passed ? { state: 'done', note: last ? `Attempt ${last.attemptNumber}` : null } : test ? { state: 'now', note: test.status === 'CONFIRMED' ? fmtDay(test.appointmentAt) : `${fmtDay(test.appointmentAt)}, to be confirmed` } : failed ? { state: 'warn', note: `Attempt ${last.attemptNumber} not passed` } : { state: 'next', note: 'Not booked' }) },
    { label: 'Driving licence', icon: BadgeCheck, state: passed ? 'done' : 'next', note: passed ? 'Test passed' : null },
  ];
}

/** Learner Licence details and RTO tests. `manage` turns on the office actions. */
export function LicencePanel({ learnerId, licence, facts, docs, manage, onChange, path = true }) {
  const [mode, setMode] = useState(null);
  const { toast, confirm } = useFeedback();
  const [run, busy] = useAction();
  const open = nextTest(licence);
  const held = open && new Date(open.appointmentAt) <= new Date();
  const base = `/licences/${learnerId}`;
  const done = (m) => { setMode(null); toast(m); onChange(); };
  return (
    <div className="space-y-6">
      {path && <Flow label="Licence and RTO steps" steps={licencePath(licence, facts, docs)} />}
      <Facts className="grid-cols-2 max-sm:[&>*:first-child]:col-span-2 sm:grid-cols-[repeat(auto-fit,minmax(176px,1fr))]" items={[['Status', licence ? <Status value={licence.status} /> : 'Not started'], ['Licence number', licence?.number], ['Issued', fmtDate(licence?.issueDate)], ['Expires', facts.hasLicence && <span className={facts.daysToExpiry <= 7 && licence.status !== 'PASSED' ? 'text-bad' : ''}>{expiryText(facts)}</span>], ['Earliest test date', facts.hasLicence && fmtDate(facts.earliestTestDate)]]} />
      {manage && <div className="flex flex-wrap gap-2.5"><Button small icon={licence ? Pencil : Plus} onClick={() => setMode('licence')}>{licence ? 'Edit licence' : 'Record licence'}</Button>{!open && licence?.status !== 'PASSED' && <Button small kind="primary" icon={CalendarClock} onClick={() => setMode('test')}>Record RTO test</Button>}</div>}
      {licence?.appointments.length > 0 && <div><h3 className="mb-1 text-[17px]">RTO tests</h3><ul className="divide-y divide-divider">{licence.appointments.map((a) => (
        <li key={a.id} className="py-3.5"><div className="flex flex-wrap items-center justify-between gap-2"><span className="flex items-center gap-3"><span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-silver font-display text-[15px] font-bold text-ink-2">{a.attemptNumber}</span><span><b className="block">{fmtWhen(a.appointmentAt)}</b><span className="block text-[13.5px] text-muted">Attempt {a.attemptNumber}, {a.rtoOffice}{a.confirmationRef ? `, reference ${a.confirmationRef}` : ''}</span></span></span><Status value={a.status === 'COMPLETED' ? a.result : a.status} /></div>
          {(a.status === 'REQUESTED' || a.resultNote || a.recommendedExtraLessons > 0) && <div className="mt-2 space-y-1 pl-[52px] text-[14.5px] text-ink-2">{a.status === 'REQUESTED' && <p>Waiting for the RTO to confirm. The date can still change.</p>}{a.resultNote && <p>{a.resultNote}</p>}{a.recommendedExtraLessons > 0 && <p>{plural(a.recommendedExtraLessons, 'extra lesson')} recommended before the next attempt.</p>}</div>}
          {manage && a.id === open?.id && <div className="mt-3 flex flex-wrap gap-2 pl-[52px] max-sm:pl-0">{a.status === 'REQUESTED' && <Button small onClick={() => setMode('confirm')}>Add RTO confirmation</Button>}{held && <Button small kind="primary" onClick={() => setMode('result')}>Record result</Button>}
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
