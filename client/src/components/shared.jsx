import { useRef, useState } from 'react';
import { Copy, Eye, Sparkles, Upload } from 'lucide-react';
import { api } from '../lib/api.js';
import { fmtDate, fmtWhen, inDays, label, plural } from '../lib/format.js';
import { useQuery } from '../lib/useQuery.js';
import { Button, Empty, Load, Meter, Modal, Section, Status, Tag } from './ui.jsx';
import { useAction, useFeedback } from './feedback.jsx';
import { LessonFeedback, LessonList } from './bookings.jsx';

export function CopyButton({ text, children = 'Copy' }) {
  const { toast, fail } = useFeedback();
  return <Button icon={Copy} small onClick={() => navigator.clipboard.writeText(text).then(() => toast('Copied'), () => fail({ message: 'Your browser blocked copying. Select the text and copy it yourself.' }))}>{children}</Button>;
}

/** Shows a one-time link once. Staff pass it on; nothing is sent automatically. */
export function LinkDialog({ title, url, name, days = 7, onClose, children }) {
  return (
    <Modal title={title} onClose={onClose} footer={<Button kind="primary" onClick={onClose}>Done</Button>}>
      {children}
      <p>Give {name} this link to choose a password. It works once, expires in {plural(days, 'day')}, and is not shown again.</p>
      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md bg-ground p-3"><code className="min-w-0 flex-1 text-[14px] break-all">{url}</code><CopyButton text={url}>Copy link</CopyButton></div>
    </Modal>
  );
}

/** Says plainly whether text came from Gemini or from built-in rules. */
export const AiSource = ({ source }) => <p className="flex items-center gap-1.5 text-[14px] text-muted"><Sparkles className="size-4" aria-hidden />{source === 'gemini' ? 'Written by Gemini from recorded data. Check it before relying on it.' : 'Written from recorded data by built-in rules. Gemini was not used.'}</p>;

/** Labelled bars with visible values, so no legend or colour is needed to read them. */
export function BarList({ rows, max, tone = 'bg-[#2563b8]' }) {
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  return <ul className="space-y-3">{rows.map((r) => <li key={r.label}><div className="mb-1 flex justify-between gap-3"><span className="min-w-0">{r.label}{r.note && <span className="text-[15px] text-muted"> {r.note}</span>}</span><b className="font-semibold whitespace-nowrap">{r.text ?? r.value}</b></div><Meter value={r.value} max={top} tone={tone} label={r.label} /></li>)}</ul>;
}

const DOCS = ['ID_PROOF', 'ADDRESS_PROOF', 'AGE_PROOF', 'PHOTO', 'LEARNER_LICENCE', 'DRIVING_LICENCE', 'OTHER'];
export function Documents({ learnerId, documents, status, review, onChange }) {
  const [type, setType] = useState(status.missing[0] ?? 'ID_PROOF');
  const [reject, setReject] = useState(null);
  const input = useRef(null);
  const [run, busy] = useAction();
  const upload = async (file) => {
    if (!file) return;
    const body = new FormData();
    body.append('type', type); body.append('file', file);
    if (await run(() => api.post(`/learners/${learnerId}/documents`, body), `${label(type)} uploaded`)) onChange();
    input.current.value = '';
  };
  const open = (d) => {
    const tab = window.open('', '_blank'); // opened now, so the pop-up blocker allows it
    run(async () => {
      try {
        const blob = await api.get(`/learners/${learnerId}/documents/${d.id}/file`, { responseType: 'blob' });
        const url = URL.createObjectURL(blob);
        if (tab) tab.location = url; else window.location.assign(url);
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      } catch (e) {
        tab?.close();
        throw e.status === 404 ? new Error('This file is missing from storage. Ask for it to be uploaded again.') : e;
      }
    });
  };
  const decide = async (d, body, done) => { if (await run(() => api.patch(`/learners/${learnerId}/documents/${d.id}`, body), done)) { setReject(null); onChange(); } };
  return (
    <>
      <ul className="mb-4 flex flex-wrap gap-2">{status.items.map((i) => <li key={i.type}><Tag tone={{ VERIFIED: 'good', PENDING: 'warn' }[i.status] ?? 'bad'}>{label(i.type)}: {label(i.status).toLowerCase()}</Tag></li>)}</ul>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label><span className="sr-only">Document type</span><select className="field" value={type} onChange={(e) => setType(e.target.value)}>{DOCS.map((t) => <option key={t} value={t}>{label(t)}</option>)}</select></label>
        <input ref={input} type="file" aria-label="Choose a document" accept="application/pdf,image/png,image/jpeg" className="sr-only" tabIndex={-1} onChange={(e) => upload(e.target.files[0])} />
        <Button icon={Upload} busy={busy} onClick={() => input.current.click()}>Upload</Button><span className="text-[15px] text-muted">PDF, PNG or JPG, up to 5 MB</span>
      </div>
      {documents.length === 0 ? <p className="text-muted">No documents uploaded yet.</p> : (
        <ul className="divide-y divide-line border-t border-line">{documents.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5"><span className="min-w-0 flex-1"><b className="font-semibold">{label(d.type)}</b><span className="block truncate text-[15px] text-muted">{d.fileName}, {fmtDate(d.createdAt)}</span>{d.reviewNote && <span className="block text-[15px]">{d.reviewNote}</span>}</span><Status value={d.status} />
            <Button small icon={Eye} onClick={() => open(d)}>View</Button>{review && d.status === 'PENDING' && <><Button small onClick={() => setReject(d)}>Reject</Button><Button small kind="primary" busy={busy} onClick={() => decide(d, { status: 'VERIFIED' }, 'Document verified')}>Verify</Button></>}</li>
        ))}</ul>
      )}
      {reject && <RejectDialog doc={reject} busy={busy} onClose={() => setReject(null)} onReject={(reviewNote) => decide(reject, { status: 'REJECTED', reviewNote }, 'Document rejected')} />}
    </>
  );
}
function RejectDialog({ doc, busy, onClose, onReject }) {
  const [note, setNote] = useState('');
  return <Modal size="sm" title={`Reject this ${label(doc.type)}?`} onClose={onClose} footer={<><Button onClick={onClose}>Go back</Button><Button kind="danger" disabled={!note.trim()} busy={busy} onClick={() => onReject(note)}>Reject document</Button></>}><label><span className="mb-1 block font-medium">What should the learner fix?</span><textarea className="field" rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="The photo is blurred. Please upload a clearer scan." /></label></Modal>;
}

/** Progress for one learner. The same view serves learners, parents, instructors and staff. */
export function ProgressView({ learnerId, onLesson, showSummary = true }) {
  const q = useQuery(`/learners/${learnerId}/progress`);
  const s = useQuery(showSummary ? `/learners/${learnerId}/progress-summary` : null);
  return (
    <Load query={q} rows={6}>{(p) => {
      if (!p.enrollment) return <div className="panel"><Empty title="Not enrolled in a course yet">Progress appears here after the first lesson.</Empty></div>;
      const b = p.enrollment.balance;
      return (
        <div className="grid items-start gap-5 lg:grid-cols-[3fr_2fr]">
          <div className="grid gap-5">
            <Section title={p.enrollment.course.name} actions={<Status value={p.enrollment.status} />}>
              <p className="mb-2 text-[20px] font-semibold">{b.completed} of {b.total} lessons done</p><Meter value={b.completed} max={b.total} label="Lessons completed" />
              <p className="mt-2 text-muted">{plural(b.scheduled, 'lesson')} booked, {b.bookable} still to book{b.missed > 0 && `, ${b.missed} missed`}.{b.attendancePercent !== null && ` Attendance ${b.attendancePercent}%.`}</p>
              {p.enrollment.modules.length > 0 && <ul className="mt-4 grid gap-x-8 gap-y-2 border-t border-line pt-3 sm:grid-cols-2">{p.enrollment.modules.map((m) => <li key={m.id} className="flex justify-between gap-3"><span>{m.title}</span><span className={`whitespace-nowrap ${m.completed >= m.sessions ? 'font-semibold text-go' : 'text-muted'}`}>{m.completed >= m.sessions ? 'Done' : `${m.completed} of ${m.sessions}`}</span></li>)}</ul>}
            </Section>
            {showSummary && <Section title="How it is going"><Load query={s} rows={2}>{(a) => <div className="space-y-2.5"><p>{a.recentProgress}</p>{a.strengths.length > 0 && <p><b className="font-semibold">Going well:</b> {a.strengths.join(', ')}</p>}{a.improvements.length > 0 && <p><b className="font-semibold">To work on:</b> {a.improvements.join(', ')}</p>}<p><b className="font-semibold">Practise next:</b> {a.practiceFocus}</p><AiSource source={a.source} /></div>}</Load></Section>}
            <Section title="Lesson feedback" flush>{p.lessons.length ? <ul className="divide-y divide-line">{p.lessons.map((l) => <li key={l.id}><details className="group px-5 py-3"><summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2"><span><b className="font-semibold">{fmtWhen(l.startAt)}</b> with {l.instructor.name}</span><span className="text-muted">Rated {l.feedback.rating} of 5</span></summary><div className="mt-2"><LessonFeedback lesson={l.feedback} /><p className="mt-2 text-[15px] text-muted">{l.feedback.skills.map((x) => `${x.name} ${x.score}`).join(', ')}</p></div></details></li>)}</ul> : <Empty title="No feedback yet">Instructors add it after each lesson.</Empty>}</Section>
          </div>
          <div className="grid gap-5">
            <Section title={p.readiness.ready ? 'Ready for the driving test' : 'Getting ready for the test'} note={`${p.readiness.met} of ${p.readiness.criteria.length} met. A guide only: the RTO decides the result.`}>
              <ul className="space-y-2.5">{p.readiness.criteria.map((c) => <li key={c.label} className="flex items-start justify-between gap-3"><span>{c.label}<span className="block text-[15px] text-muted">{c.detail}</span></span><Tag tone={c.met ? 'good' : 'idle'}>{c.met ? 'Met' : 'Not yet'}</Tag></li>)}</ul>
            </Section>
            <Section title="Skills" note={p.skillAverage ? `Average ${p.skillAverage} of 5` : 'Scored from 1 to 5 by instructors'}>
              <BarList max={5} rows={p.skills.map((k) => ({ label: k.name, value: k.score ?? 0, text: k.score ? `${k.score} of 5` : 'Not yet', note: k.previous && k.score !== k.previous ? (k.score > k.previous ? `up from ${k.previous}` : `down from ${k.previous}`) : null }))} />
            </Section>
            {p.licence && <Section title="Learner Licence"><p>{p.licence.hasLicence ? <>Expires {fmtDate(p.licence.expiryDate)}, {inDays(p.licence.daysToExpiry)}.</> : 'Details not recorded yet.'}</p>{p.licence.nextAppointment && <p className="mt-1">RTO test {p.licence.nextAppointment.status === 'CONFIRMED' ? 'confirmed' : 'requested'} for {fmtWhen(p.licence.nextAppointment.appointmentAt)}.</p>}</Section>}
            {p.mockAttempts.length > 0 && <Section title="Mock tests"><ul className="space-y-1.5">{p.mockAttempts.slice(0, 6).map((a) => <li key={a.id} className="flex justify-between gap-3"><span>{a.title}<span className="block text-[15px] text-muted">{fmtDate(a.createdAt)}</span></span><span><b className="font-semibold">{a.percent}%</b> {a.passed ? 'passed' : 'not passed'}</span></li>)}</ul></Section>}
            {onLesson !== undefined && <Section title="Coming up" flush>{onLesson ? <LessonList lessons={p.upcoming} showDate onSelect={onLesson} empty="Nothing booked" /> : p.upcoming.length ? <ul className="px-5 pb-3">{p.upcoming.map((u) => <li key={u.id} className="py-1.5">{fmtWhen(u.startAt)} with {u.instructor.name}</li>)}</ul> : <Empty title="Nothing booked" />}</Section>}
          </div>
        </div>
      );
    }}</Load>
  );
}

