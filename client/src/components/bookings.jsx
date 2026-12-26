import { useMemo, useState } from 'react';
import { Check, Play, UserX } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useDebounced, useQuery } from '../lib/useQuery.js';
import { addDays, dateKey, fmtDay, fmtLong, fmtRange, fmtTime, fmtWhen, label, minuteOfDay, plural } from '../lib/format.js';
import { Button, Empty, Facts, Load, Modal, Note, Plate, SearchBox, Status } from './ui.jsx';
import { FormModal, v } from './Form.jsx';
import { useAction, useFeedback } from './feedback.jsx';
import { learnerName } from './DayBoard.jsx';

/** Book or move a lesson. Slots come from the server, which checks every rule again on booking. */
export function SlotDialog({ enrollmentId, booking, title, onClose, onDone }) {
  const [date, setDate] = useState(booking ? dateKey(booking.startAt) : addDays(dateKey(), 1));
  const [instructorId, setInstructorId] = useState('');
  const [picked, setPicked] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const { toast } = useFeedback();
  const policy = useQuery('/bookings/policy');
  const slots = useQuery('/bookings/slots', { enrollmentId, date, excludeId: booking?.id });
  const lastDay = addDays(dateKey(), policy.data?.maxAdvanceDays ?? 30);
  const fresh = slots.data?.date === date && !slots.loading;
  const instructors = useMemo(() => [...new Map((slots.data?.slots ?? []).flatMap((s) => s.instructors).map((i) => [i.id, i])).values()], [slots.data]);
  const visible = (slots.data?.slots ?? []).filter((s) => !instructorId || s.instructors.some((i) => i.id === instructorId));
  const parts = [['Morning', 0, 720], ['Afternoon', 720, 1020], ['Evening', 1020, 1440]].map(([name, a, b]) => [name, visible.filter((s) => { const m = minuteOfDay(s.startAt); return m >= a && m < b; })]).filter(([, l]) => l.length);
  const chosen = picked && visible.find((s) => s.startAt === picked);
  const who = chosen && (chosen.instructors.find((i) => i.id === instructorId) ?? chosen.instructors.find((i) => i.usual) ?? chosen.instructors[0]);
  const go = (d) => { setDate(d); setPicked(null); setError(null); };

  const save = async () => {
    setBusy(true); setError(null);
    try {
      const body = { startAt: chosen.startAt, instructorId: who.id };
      const { data } = booking ? await api.post(`/bookings/${booking.id}/reschedule`, body) : await api.post('/bookings', { enrollmentId, ...body });
      toast(`${booking ? 'Lesson moved to' : 'Lesson booked for'} ${fmtWhen(data.startAt)} with ${data.instructor.name}`);
      onDone(data); onClose();
    } catch (e) { setError(e.message); setPicked(null); slots.reload(); } finally { setBusy(false); }
  };

  return (
    <Modal title={title ?? (booking ? 'Move this lesson' : 'Book a lesson')} onClose={onClose} size="lg" footer={<><p className="mr-auto self-center">{chosen && <><b>{fmtDay(chosen.startAt)}, {fmtRange(chosen.startAt, chosen.endAt)}</b> with {who.name}</>}</p><Button onClick={onClose}>Cancel</Button><Button kind="primary" icon={Check} disabled={!chosen} busy={busy} onClick={save}>{booking ? 'Move lesson' : 'Book lesson'}</Button></>}>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="block"><span className="mb-1 block font-medium">Date</span><input type="date" className="field" value={date} min={dateKey()} max={lastDay} onChange={(e) => e.target.value && go(e.target.value)} /></label>
        <label className="block min-w-48"><span className="mb-1 block font-medium">Instructor</span><select className="field" value={instructorId} onChange={(e) => { setInstructorId(e.target.value); setPicked(null); }}><option value="">Anyone available</option>{instructors.map((i) => <option key={i.id} value={i.id}>{i.name}{i.usual ? ' (your usual)' : ''}</option>)}</select></label>
        <Button disabled={date >= lastDay} onClick={() => go(addDays(date, 1))}>Next day</Button>
      </div>
      {error && <div role="alert" className="mb-4"><Note tone="bad">{error.replace(/[.]?$/, '.')} These are the times still open.</Note></div>}
      {!fresh && !slots.error ? <p role="status" className="py-8 text-center text-muted">Checking instructors and vehicles…</p> : (
        <Load query={slots}>{(d) => (parts.length ? parts.map(([name, list]) => (
          <fieldset key={name} className="mb-4"><legend className="mb-2 font-semibold">{name}</legend>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">{list.map((s) => <button key={s.startAt} type="button" aria-pressed={picked === s.startAt} onClick={() => setPicked(s.startAt)} className={`min-h-11 rounded-md border px-2 font-medium ${picked === s.startAt ? 'border-sign bg-sign text-white' : 'border-[#aeb8c4] hover:border-sign hover:bg-sign-tint'}`}>{fmtTime(s.startAt)}</button>)}</div>
          </fieldset>
        )) : <Empty title={`No free times on ${fmtLong(`${d.date}T12:00:00+05:30`)}`}>Try another day{instructorId ? ' or another instructor' : ''}.</Empty>)}</Load>
      )}
      {slots.data && <p className="text-[15px] text-muted">Each lesson is {slots.data.minutes} minutes{slots.data.pickup ? ', starting at the pickup point' : ', starting at the school'}. {policy.data && `You can move or cancel without losing the lesson until ${policy.data.cancelWindowHours} hours before it starts.`}</p>}
    </Modal>
  );
}

/** Staff choose whose lesson to book, then pick a slot. */
export function StaffBooking({ onClose, onDone }) {
  const [search, setSearch] = useState('');
  const [chosen, setChosen] = useState(null);
  const q = useQuery('/enrolments', { status: 'ACTIVE', pageSize: 8, search: useDebounced(search) });
  if (chosen) return <SlotDialog enrollmentId={chosen.id} title={`Book for ${chosen.learner.user.name}`} onClose={onClose} onDone={onDone} />;
  return (
    <Modal title="Whose lesson is it?" onClose={onClose}>
      <SearchBox value={search} onChange={setSearch} placeholder="Name, phone or email" />
      <div className="mt-3"><Load query={q} empty={<Empty title="No active enrolment matches">Check the spelling, or enrol the learner first.</Empty>}>{(rows) => (
        <ul className="divide-y divide-line">{rows.map((e) => <li key={e.id}><button type="button" disabled={!e.balance.bookable} onClick={() => setChosen(e)} className="flex w-full items-center justify-between gap-3 rounded px-2 py-2.5 text-left hover:bg-sign-tint disabled:opacity-60"><span><b className="font-semibold">{e.learner.user.name}</b><span className="block text-[15px] text-muted">{e.course.name}</span></span><span className="text-[15px] text-muted">{e.balance.bookable ? `${plural(e.balance.bookable, 'lesson')} to book` : 'None left to book'}</span></button></li>)}</ul>
      )}</Load></div>
    </Modal>
  );
}

const Score = ({ name, value, onChange }) => (
  <fieldset className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2 last:border-0">
    <legend className="float-left font-medium">{name}</legend>
    <div className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <label key={n} className={`grid size-10 cursor-pointer place-items-center rounded-md border font-semibold has-focus-visible:outline-3 has-focus-visible:outline-signal ${value === n ? 'border-sign bg-sign text-white' : 'border-[#aeb8c4] hover:bg-sign-tint'}`}><input type="radio" name={name} className="sr-only" checked={value === n} onChange={() => onChange(n)} />{n}</label>)}</div>
  </fieldset>
);

export function FeedbackDialog({ booking, onClose, onDone }) {
  const old = booking.lesson;
  const courses = useQuery('/courses');
  const skills = courses.data?.find((c) => c.id === booking.course.id)?.skills.map((s) => s.skill) ?? [];
  const [scores, setScores] = useState(() => Object.fromEntries((old?.skills ?? []).map((s) => [s.skillId, s.score])));
  const [rating, setRating] = useState(old?.rating ?? 0);
  const [words, setWords] = useState(() => ({ summary: '', strengths: '', improvements: '', recommendations: '', nextFocus: '', handoverNote: '', ...Object.fromEntries(Object.entries(old ?? {}).filter(([, x]) => typeof x === 'string')) }));
  const [error, setError] = useState(null);
  const [run, busy] = useAction();
  const text = (key, name, hint, rows = 2) => <label className="block"><span className="mb-1 block font-medium">{name}</span><textarea rows={rows} maxLength={600} className="field" value={words[key]} onChange={(e) => setWords({ ...words, [key]: e.target.value })} />{hint && <span className="mt-1 block text-[14px] text-muted">{hint}</span>}</label>;
  const save = async () => {
    if (!words.summary.trim()) return setError('Write a short summary of the lesson.');
    if (!rating) return setError('Give the lesson an overall rating.');
    if (!Object.keys(scores).length) return setError('Score at least one skill you practised.');
    setError(null);
    const { summary, strengths, improvements, recommendations, nextFocus, handoverNote } = words;
    const res = await run(() => api.put(`/bookings/${booking.id}/feedback`, { summary, strengths, improvements, recommendations, nextFocus, handoverNote, rating, skills: Object.entries(scores).map(([skillId, score]) => ({ skillId, score })) }), 'Feedback saved');
    if (res) { onDone(); onClose(); }
  };
  return (
    <Modal title={`Feedback for ${booking.learner.name}`} size="lg" onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button kind="primary" busy={busy} onClick={save}>Save feedback</Button></>}>
      <p className="mb-3 text-muted">{fmtWhen(booking.startAt)}, {booking.course.name}. Scores run from 1 (needs a lot of help) to 5 (confident alone).</p>
      {error && <div role="alert" className="mb-3"><Note tone="bad">{error}</Note></div>}
      <div className="space-y-4">
        {text('summary', 'What you covered', null, 3)}
        <Score name="Overall rating" value={rating} onChange={setRating} />
        <div><h3 className="mb-1 text-[18px]">Skills practised today</h3><Load query={courses}>{() => skills.map((s) => <Score key={s.id} name={s.name} value={scores[s.id]} onChange={(n) => setScores({ ...scores, [s.id]: n })} />)}</Load></div>
        <div className="grid gap-4 sm:grid-cols-2">{text('strengths', 'Went well')}{text('improvements', 'Needs work')}{text('recommendations', 'Practice advice')}{text('nextFocus', 'Focus for next lesson')}</div>
        {text('handoverNote', 'Note for the next instructor', 'Only instructors and the office can see this.')}
      </div>
    </Modal>
  );
}

export function LessonFeedback({ lesson, handover }) {
  return (
    <div className="space-y-2">
      <p>{lesson.summary}</p>
      {[['Went well', lesson.strengths], ['Needs work', lesson.improvements], ['Practice advice', lesson.recommendations], ['Next lesson', lesson.nextFocus], ['For the next instructor', handover]].filter(([, t]) => t).map(([k, t]) => <p key={k}><b className="font-semibold">{k}:</b> {t}</p>)}
    </div>
  );
}

const CHANGE = { CREATED: 'Booked', RESCHEDULED: 'Moved', VEHICLE_REASSIGNED: 'Vehicle changed', INSTRUCTOR_REASSIGNED: 'Instructor changed', STARTED: 'Started', COMPLETED: 'Completed', CANCELLED: 'Cancelled', NO_SHOW: 'Marked as no-show' };

/** One lesson: its facts, history, and the actions this person may take. */
export function LessonDialog({ id, onClose, onChange }) {
  const { user, can } = useAuth();
  const { confirm } = useFeedback();
  const q = useQuery(`/bookings/${id}`);
  const [mode, setMode] = useState(null);
  const [run, busy] = useAction();
  const staff = can('bookings.manage');
  const b = q.data;
  const teaching = b && user.instructorId === b.instructor.id;
  const upcoming = b?.status === 'SCHEDULED';
  const begun = b && new Date(b.startAt) <= new Date();
  const changed = () => { q.reload(); onChange?.(); };
  const act = async (action, done, ask) => {
    if (ask && !(await confirm(ask))) return;
    if (await run(() => api.post(`/bookings/${id}/${action}`), done)) { changed(); if (action === 'complete' && teaching) setMode('feedback'); }
  };
  const lists = useQuery(mode === 'reassign' ? '/vehicles' : null);
  const teachers = useQuery(mode === 'reassign' ? '/instructors' : null);
  const policy = useQuery(mode === 'cancel' ? '/bookings/policy' : null);
  const late = b && policy.data && new Date(b.startAt) - Date.now() < policy.data.cancelWindowHours * 3_600_000;

  if (mode === 'move') return <SlotDialog enrollmentId={b.enrollmentId} booking={b} onClose={() => setMode(null)} onDone={changed} />;
  if (mode === 'feedback') return <FeedbackDialog booking={b} onClose={() => setMode(null)} onDone={changed} />;
  if (mode === 'cancel' && policy.data) {
    return <FormModal title="Cancel this lesson?" danger submit="Cancel lesson" dismiss="Keep lesson" onClose={() => setMode(null)}
      intro={late ? `It starts in under ${policy.data.cancelWindowHours} hours, so it will count as a used lesson${staff ? ' unless the school is cancelling' : ''}.` : 'The lesson goes back into the balance and can be booked again.'}
      fields={[{ name: 'reason', label: 'Reason', rule: v.text(300) }, ...(staff ? [{ name: 'bySchool', label: 'The school is cancelling, so the learner keeps the lesson', type: 'checkbox', rule: v.bool }] : [])]}
      onSubmit={async (values) => { await api.post(`/bookings/${id}/cancel`, values); setMode(null); changed(); }} />;
  }
  if (mode === 'reassign' && lists.data && teachers.data) {
    return <FormModal title="Change vehicle or instructor" submit="Save change" onClose={() => setMode(null)} intro="The time stays the same. A change is refused if it would clash with another lesson."
      defaults={{ vehicleId: b.vehicle.id, instructorId: b.instructor.id }}
      fields={[
        { name: 'vehicleId', label: 'Vehicle', type: 'select', any: null, rule: v.pick, options: lists.data.filter((x) => x.type === b.vehicle.type && (x.status === 'ACTIVE' || x.id === b.vehicle.id)).map((x) => ({ value: x.id, label: `${x.registrationNumber}, ${x.model}${x.status === 'ACTIVE' ? '' : ` (${label(x.status).toLowerCase()})`}` })) },
        { name: 'instructorId', label: 'Instructor', type: 'select', any: null, rule: v.pick, options: teachers.data.filter((x) => x.teaches.includes(b.vehicle.type)).map((x) => ({ value: x.id, label: x.user.name })) },
        { name: 'reason', label: 'Reason', rule: v.opt(300) },
      ]}
      onSubmit={async (x) => { await api.post(`/bookings/${id}/reassign`, { reason: x.reason, ...(x.vehicleId !== b.vehicle.id && { vehicleId: x.vehicleId }), ...(x.instructorId !== b.instructor.id && { instructorId: x.instructorId }) }); setMode(null); changed(); }} />;
  }

  return (
    <Modal title={b ? fmtWhen(b.startAt) : 'Lesson'} onClose={onClose} footer={b && <>
      {upcoming && !begun && (staff || user.learnerId) && <><Button onClick={() => setMode('cancel')}>Cancel lesson</Button><Button onClick={() => setMode('move')}>Move</Button></>}
      {upcoming && !begun && staff && <Button onClick={() => setMode('reassign')}>Change vehicle</Button>}
      {upcoming && begun && (staff || teaching) && <><Button icon={UserX} busy={busy} onClick={() => act('no-show', 'Marked as a no-show', { title: 'Mark as a no-show?', body: 'The lesson will count as used.', action: 'Mark no-show', danger: true })}>No-show</Button><Button icon={Play} busy={busy} onClick={() => act('start', 'Lesson started')}>Start</Button></>}
      {begun && ['SCHEDULED', 'IN_PROGRESS'].includes(b.status) && (staff || teaching) && <Button kind="primary" icon={Check} busy={busy} onClick={() => act('complete', 'Lesson completed')}>Complete lesson</Button>}
      {b.status === 'COMPLETED' && teaching && <Button kind="primary" onClick={() => setMode('feedback')}>{b.lesson ? 'Edit feedback' : 'Add feedback'}</Button>}
    </>}>
      <Load query={q}>{() => (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3"><Status value={b.status} /><Plate>{b.vehicle.registrationNumber}</Plate><span className="text-muted">{b.vehicle.model}</span></div>
          <Facts items={[
            ['Learner', <>{b.learner.name}{b.learner.phone && !user.learnerId && <a className="block font-normal text-sign underline" href={`tel:${b.learner.phone}`}>{b.learner.phone}</a>}</>],
            ['Instructor', <>{b.instructor.name}{b.instructor.phone && <a className="block font-normal text-sign underline" href={`tel:${b.instructor.phone}`}>{b.instructor.phone}</a>}</>],
            ['Time', fmtRange(b.startAt, b.endAt)], ['Course', b.course.name], ['Starts at', b.pickupLocation ? `Pickup: ${b.pickupLocation}` : 'The school'],
            b.cancelReason && ['Why it was cancelled', b.cancelReason],
          ]} />
          {b.lesson && <div><h3 className="mb-1 text-[18px]">Feedback, rated {b.lesson.rating} of 5</h3><LessonFeedback lesson={b.lesson} handover={b.lesson.handoverNote} /></div>}
          {!user.learnerId && b.history?.length > 0 && <div><h3 className="mb-1 text-[18px]">History</h3><ol className="space-y-1 text-[15px]">{b.history.map((h, i) => <li key={i}><b className="font-semibold">{CHANGE[h.change]}</b> by {h.actorName}, {fmtWhen(h.createdAt)}{h.reason && <span className="text-muted">. {h.reason}</span>}</li>)}</ol></div>}
        </div>
      )}</Load>
    </Modal>
  );
}

/** Plain list of lessons, used on phones and personal dashboards. */
export function LessonList({ lessons, onSelect, empty = 'No lessons', showDate, who = 'instructor' }) {
  if (!lessons.length) return typeof empty === 'string' ? <Empty title={empty} /> : empty;
  return (
    <ul className="divide-y divide-line">
      {lessons.map((b) => (
        <li key={b.id}><button type="button" onClick={() => onSelect(b.id)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-left hover:bg-sign-tint">
          <span className="min-w-[92px] font-semibold">{showDate && <span className="block text-[15px] font-medium text-muted">{fmtDay(b.startAt)}</span>}{fmtTime(b.startAt)}</span>
          <span className="min-w-[150px] flex-1"><span className="block font-semibold">{who === 'learner' ? learnerName(b) : `With ${b.instructor.name}`}</span><span className="block truncate text-[15px] text-muted">{b.pickupLocation ? `Pickup: ${b.pickupLocation}` : 'At the school'}</span></span>
          <Plate className="text-[13px]">{b.vehicle.registrationNumber}</Plate>{b.status !== 'SCHEDULED' && <Status value={b.status} />}
        </button></li>
      ))}
    </ul>
  );
}
