import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useQuery } from '../lib/useQuery.js';
import { fmtWhen, inputToMinute, label, minuteLabel, minuteToInput, money, plural } from '../lib/format.js';
import { Button, Facts, IconButton, Load, Modal, Note, Page, Section, Status, Tag } from '../components/ui.jsx';
import { FormModal, v } from '../components/Form.jsx';
import { useAction, useFeedback } from '../components/feedback.jsx';
import { LinkDialog } from '../components/shared.jsx';
import { LessonDialog, LessonList } from '../components/bookings.jsx';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const teach = [{ name: 'car', label: 'Teaches car', type: 'checkbox', rule: v.bool }, { name: 'scooter', label: 'Teaches scooter', type: 'checkbox', rule: v.bool }];
const fields = [{ name: 'name', label: 'Full name', half: true, rule: v.text(100) }, { name: 'phone', label: 'Phone', type: 'tel', half: true, rule: v.phone }, { name: 'gender', label: 'Gender', type: 'select', options: ['FEMALE', 'MALE', 'OTHER'], half: true, rule: v.pick }, { name: 'licenceNumber', label: 'Driving licence number', half: true, rule: v.text(40) }, { name: 'ratePerLessonPaise', label: 'Pay per lesson', type: 'money', half: true, rule: v.rupees(0) }, ...teach];
const toBody = ({ car, scooter, ...b }) => {
  const teaches = [car && 'CAR', scooter && 'SCOOTER'].filter(Boolean);
  if (!teaches.length) throw new Error('Choose at least one vehicle type they teach.');
  return { ...b, teaches };
};

function Shifts({ person, onClose, onDone }) {
  const [rows, setRows] = useState(person.shifts.map((s) => ({ ...s, key: s.id })));
  const [run, busy] = useAction();
  const edit = (key, change) => setRows(rows.map((r) => (r.key === key ? { ...r, ...change } : r)));
  const save = async () => { if (await run(() => api.put(`/instructors/${person.id}/shifts`, { shifts: rows.map(({ weekday, startMinute, endMinute }) => ({ weekday, startMinute, endMinute })) }), 'Hours saved')) { onDone(); onClose(); } };
  return (
    <Modal title={`Weekly hours for ${person.user.name}`} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button kind="primary" busy={busy} onClick={save}>Save hours</Button></>}>
      <p className="mb-3 text-muted">Lessons already booked stay where they are. Add two rows for a split day.</p>
      <ul className="space-y-3">{[1, 2, 3, 4, 5, 6, 0].map((d) => <li key={d} className="flex items-start gap-3"><b className="w-11 pt-2 font-semibold">{DAYS[d]}</b><div className="flex-1 space-y-2">{rows.filter((r) => r.weekday === d).map((r) => (
        <div key={r.key} className="flex items-center gap-2"><input aria-label={`${DAYS[d]} start`} type="time" className="field" value={minuteToInput(r.startMinute)} onChange={(e) => e.target.value && edit(r.key, { startMinute: inputToMinute(e.target.value) })} />to<input aria-label={`${DAYS[d]} end`} type="time" className="field" value={minuteToInput(r.endMinute)} onChange={(e) => e.target.value && edit(r.key, { endMinute: inputToMinute(e.target.value) })} /><IconButton icon={X} label={`Remove ${DAYS[d]} hours`} onClick={() => setRows(rows.filter((x) => x.key !== r.key))} /></div>))}
        <Button small icon={Plus} onClick={() => setRows([...rows, { key: crypto.randomUUID(), weekday: d, startMinute: 540, endMinute: 1020 }])}>Add hours</Button></div></li>)}</ul>
    </Modal>
  );
}

export default function Instructors() {
  const q = useQuery('/instructors');
  const { can } = useAuth();
  const manage = can('instructors.manage');
  const { toast, confirm } = useFeedback();
  const [run, busy] = useAction();
  const [mode, setMode] = useState(null); // { kind, person }
  const [link, setLink] = useState(null);
  const [affected, setAffected] = useState(null);
  const [lesson, setLesson] = useState(null);
  const close = () => setMode(null);
  const after = (m, hit) => { close(); toast(m); q.reload(); if (hit?.length) setAffected(hit); };
  const decide = async (p, l, status) => { const r = await run(() => api.patch(`/instructors/${p.id}/leaves/${l.id}`, { status })); if (r) after(status === 'APPROVED' ? 'Leave approved' : 'Leave refused', r.data.affected); };
  const hours = (p) => { const g = new Map(); for (const s of p.shifts) { const k = `${minuteLabel(s.startMinute)} to ${minuteLabel(s.endMinute)}`; g.set(k, [...(g.get(k) ?? []), DAYS[s.weekday]]); } return [...g].map(([k, d]) => <span key={k} className="block">{d.join(', ')}: {k}</span>); };
  return (
    <Page title="Instructors" actions={manage && <Button kind="primary" icon={Plus} onClick={() => setMode({ kind: 'add' })}>Add instructor</Button>}>
      <Load query={q}>{(rows) => <div className="grid gap-5 lg:grid-cols-2">{rows.map((p) => (
        <Section key={p.id} title={p.user.name} note={`${p.teaches.map(label).join(' and ')}, ${plural(p._count.bookings, 'lesson')} coming up`} actions={!p.user.isActive ? <Tag>Deactivated</Tag> : p.leaves.some((l) => l.status === 'APPROVED' && new Date(l.startAt) <= new Date()) ? <Tag tone="warn">On leave</Tag> : <Tag tone="good">Working</Tag>}>
          <Facts items={[['Phone', <a className="text-sign underline" href={`tel:${p.user.phone}`}>{p.user.phone}</a>], ['Weekly hours', p.shifts.length ? hours(p) : 'None set'], p.ratePerLessonPaise !== undefined && ['Pay per lesson', money(p.ratePerLessonPaise)], ['Licence number', p.licenceNumber]]} />
          {p.leaves.length > 0 && <ul className="mt-3 divide-y divide-line border-t border-line">{p.leaves.map((l) => <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span>{fmtWhen(l.startAt)} to {fmtWhen(l.endAt)}<span className="block text-[15px] text-muted">{l.reason}</span></span>{manage && l.status === 'PENDING' ? <span className="flex gap-2"><Button small busy={busy} onClick={() => decide(p, l, 'REJECTED')}>Refuse</Button><Button small kind="primary" busy={busy} onClick={() => decide(p, l, 'APPROVED')}>Approve</Button></span> : <span className="flex items-center gap-1"><Status value={l.status} />{manage && <IconButton icon={X} label="Remove leave" onClick={async () => { if (await confirm({ title: 'Remove this leave?', body: `${p.user.name} becomes available for bookings again.`, action: 'Remove leave', danger: true }) && await run(() => api.delete(`/instructors/${p.id}/leaves/${l.id}`), 'Leave removed')) q.reload(); }} />}</span>}</li>)}</ul>}
          {manage && <div className="mt-4 flex flex-wrap gap-2"><Button small onClick={() => setMode({ kind: 'edit', person: p })}>Edit</Button><Button small onClick={() => setMode({ kind: 'shifts', person: p })}>Weekly hours</Button><Button small onClick={() => setMode({ kind: 'leave', person: p })}>Add leave</Button></div>}
        </Section>
      ))}</div>}</Load>
      {mode?.kind === 'add' && <FormModal title="Add instructor" size="lg" onClose={close} intro="Set their weekly hours next, so lessons can be booked with them." fields={[fields[0], { name: 'email', label: 'Email', type: 'email', half: true, rule: v.email }, ...fields.slice(1)]} defaults={{ car: true }} onSubmit={async (b) => { const { data } = await api.post('/instructors', toBody(b)); after('Instructor added'); setLink({ url: data.activationUrl, name: b.name }); }} />}
      {mode?.kind === 'edit' && <FormModal title={`Edit ${mode.person.user.name}`} size="lg" onClose={close} fields={fields} defaults={{ ...mode.person, name: mode.person.user.name, phone: mode.person.user.phone, ratePerLessonPaise: String((mode.person.ratePerLessonPaise ?? 0) / 100), car: mode.person.teaches.includes('CAR'), scooter: mode.person.teaches.includes('SCOOTER') }} onSubmit={async (b) => { await api.patch(`/instructors/${mode.person.id}`, toBody(b)); after('Instructor saved'); }} />}
      {mode?.kind === 'leave' && <FormModal title={`Leave for ${mode.person.user.name}`} submit="Add leave" onClose={close} fields={leaveFields} onSubmit={async (b) => { const { data } = await api.post(`/instructors/${mode.person.id}/leaves`, b); after('Leave added', data.affected); }} />}
      {mode?.kind === 'shifts' && <Shifts person={mode.person} onClose={close} onDone={q.reload} />}
      {affected && <Modal title={`${plural(affected.length, 'lesson')} need another instructor`} onClose={() => setAffected(null)} footer={<Button kind="primary" onClick={() => setAffected(null)}>Done</Button>}><Note tone="warn">These lessons fall inside the leave. Open each one to move it or change the instructor.</Note><div className="-mx-5 mt-2"><LessonList lessons={affected} showDate onSelect={setLesson} /></div></Modal>}
      {lesson && <LessonDialog id={lesson} onClose={() => setLesson(null)} onChange={() => { setAffected(affected.filter((a) => a.id !== lesson)); q.reload(); }} />}
      {link && <LinkDialog title={`${link.name} is added`} {...link} onClose={() => setLink(null)} />}
    </Page>
  );
}
export const leaveFields = [{ name: 'startAt', label: 'From', type: 'datetime', half: true, rule: v.datetime }, { name: 'endAt', label: 'To', type: 'datetime', half: true, rule: v.datetime }, { name: 'reason', label: 'Reason', rule: v.text(200) }];
