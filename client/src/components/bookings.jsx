import { useMemo, useState } from 'react';
import { CalendarCheck, CalendarDays, CarFront, Check, ChevronLeft, ChevronRight, Clock3, Flag, MapPin, MessageSquareText, Phone, Play, ShieldCheck, UserRound, UserX } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useDebounced, useQuery } from '../lib/useQuery.js';
import { addDays, dateKey, fmtDay, fmtLong, fmtRange, fmtTime, fmtWhen, label, minuteOfDay, plural } from '../lib/format.js';
import { Avatar, Button, Empty, Facts, IconButton, Load, Modal, Note, Plate, SearchBox, Status, Tag } from './ui.jsx';
import { FormModal, v } from './Form.jsx';
import { useAction, useFeedback } from './feedback.jsx';
import { SuccessTick } from './brand.jsx';
import { DayStrip, learnerName, noon } from './DayBoard.jsx';
import { VehicleArt } from './vehicles.jsx';
import { Flow } from './workflow.jsx';

/* ---------- Guided booking ---------- */
const Step = ({ n, title, done, aside, children }) => (
  <section aria-label={title} className="fade">
    <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2"><span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full text-[13.5px] font-semibold transition-colors duration-200 ${done ? 'bg-good text-surface' : 'bg-ink text-surface'}`}>{done ? <Check key="d" className="pop size-4" strokeWidth={3} /> : n}</span><h3 className="text-[17px]">{title}</h3>{aside && <div className="ml-auto">{aside}</div>}</div>
    <div className="sm:pl-10">{children}</div>
  </section>
);
const chip = (on) => `flex min-h-11 items-center gap-2.5 rounded-full border py-1 pr-4 text-[14.5px] font-medium transition-colors duration-150 ${on ? 'border-brand bg-brand-soft text-brand-text' : 'border-line-strong bg-surface hover:border-muted'}`;

function PickLearner({ onPick }) {
  const [search, setSearch] = useState('');
  const q = useQuery('/enrolments', { status: 'ACTIVE', pageSize: 6, search: useDebounced(search) });
  return (
    <>
      <SearchBox value={search} onChange={setSearch} placeholder="Name, phone or email" className="w-full" autoFocus />
      <div className="mt-2 min-h-[280px]"><Load query={q} rows={4} empty={<Empty tight icon={UserRound} title="No active enrolment matches">Check the spelling, or enrol the learner first.</Empty>}>{(rows) => (
        <ul className="-mx-2">{rows.map((e) => <li key={e.id}><button type="button" disabled={!e.balance.bookable} onClick={() => onPick(e)} className="group flex min-h-14 w-full items-center gap-3 rounded-control px-2 py-2 text-left transition-colors hover:bg-silver disabled:opacity-55"><Avatar name={e.learner.user.name} /><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{e.learner.user.name}</span><span className="block truncate text-[13.5px] text-muted">{e.course.name}</span></span><span className="text-right text-[13.5px] text-muted">{e.balance.bookable ? `${plural(e.balance.bookable, 'lesson')} to book` : 'None left to book'}</span><ChevronRight className="size-4 text-muted transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden /></button></li>)}</ul>
      )}</Load></div>
    </>
  );
}

/** Book or move a lesson, step by step. Times come from the server, which checks every rule again on booking. */
export function SlotDialog({ enrollmentId: given, booking, title, choose, onClose, onDone }) {
  const [learner, setLearner] = useState(null);
  const enrollmentId = given ?? learner?.id;
  const [date, setDate] = useState(booking ? dateKey(booking.startAt) : addDays(dateKey(), 1));
  const [instructorId, setInstructorId] = useState('');
  const [picked, setPicked] = useState(null);
  const [clash, setClash] = useState(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(null);
  const policy = useQuery('/bookings/policy');
  const slots = useQuery(enrollmentId ? '/bookings/slots' : null, { enrollmentId, date, excludeId: booking?.id });
  const today = dateKey();
  const lastDay = addDays(today, policy.data?.maxAdvanceDays ?? 30);
  const fresh = slots.data?.date === date && !slots.loading; // never offer yesterday's answer for today's question
  const instructors = useMemo(() => [...new Map((slots.data?.slots ?? []).flatMap((s) => s.instructors).map((i) => [i.id, i])).values()], [slots.data]);
  const visible = (slots.data?.slots ?? []).filter((s) => !instructorId || s.instructors.some((i) => i.id === instructorId));
  const parts = [['Morning', 0, 720], ['Afternoon', 720, 1020], ['Evening', 1020, 1440]].map(([name, a, b]) => [name, visible.filter((s) => { const m = minuteOfDay(s.startAt); return m >= a && m < b; })]).filter(([, l]) => l.length);
  const chosen = fresh && picked ? visible.find((s) => s.startAt === picked) : null;
  const who = chosen && (chosen.instructors.find((i) => i.id === instructorId) ?? chosen.instructors.find((i) => i.usual) ?? chosen.instructors[0]);
  const near = clash && fresh ? [...visible].sort((a, b) => Math.abs(new Date(a.startAt) - new Date(clash.at)) - Math.abs(new Date(b.startAt) - new Date(clash.at))).slice(0, 3).sort((a, b) => new Date(a.startAt) - new Date(b.startAt)) : [];
  const go = (d) => { setDate(d); setPicked(null); setClash(null); };
  const strip = date > addDays(today, 3) ? addDays(date, -3) : today;
  const save = async () => {
    setBusy(true); setClash(null);
    try {
      const body = { startAt: chosen.startAt, instructorId: who.id };
      const { data } = booking ? await api.post(`/bookings/${booking.id}/reschedule`, body) : await api.post('/bookings', { enrollmentId, ...body });
      setSaved(data); onDone(data);
    } catch (e) { setClash({ message: e.message, at: chosen.startAt }); setPicked(null); slots.reload(); } finally { setBusy(false); }
  };
  const base = choose ? 1 : 0;

  if (saved) {
    return (
      <Modal title={booking ? 'Lesson moved' : 'Lesson booked'} onClose={onClose} footer={<Button kind="primary" onClick={onClose}>Done</Button>}>
        <div role="status" className="flex flex-col items-center py-5 text-center">
          <SuccessTick className="mb-5 size-20" />
          <p className="font-display text-[24px] leading-tight font-bold tracking-[-0.02em]">{fmtLong(saved.startAt)}</p>
          <p className="mt-1.5 text-[16px]">{fmtRange(saved.startAt, saved.endAt)} with {saved.instructor.name}</p>
          <p className="mt-3 flex items-center gap-1.5 text-[14.5px] text-muted"><MapPin className="size-4" aria-hidden />{saved.pickupLocation ? `Pickup: ${saved.pickupLocation}` : 'Meet at the school'}</p>
          <div className="mt-6 flex items-center gap-4"><VehicleArt type={saved.vehicle.type} className="w-32" /><Plate className="text-[15px]">{saved.vehicle.registrationNumber}</Plate></div>
        </div>
      </Modal>
    );
  }
  const heading = title ?? (booking ? 'Move this lesson' : 'Book a lesson');
  if (choose && !learner) return <Modal title={heading} note="Step 1 of 5" onClose={onClose} size="lg"><Step n={1} title="Whose lesson is it?"><PickLearner onPick={setLearner} /></Step></Modal>;

  return (
    <Modal title={heading} note={booking ? `Now ${fmtWhen(booking.startAt)}` : 'Choose a day, an instructor and a time'} onClose={onClose} size="xl" footer={<><p className="mr-auto self-center text-[14.5px] lg:sr-only" aria-live="polite">{chosen ? <><b>{fmtDay(chosen.startAt)}, {fmtRange(chosen.startAt, chosen.endAt)}</b> with {who.name}</> : <span className="text-muted">No time chosen yet</span>}</p><Button onClick={onClose}>Cancel</Button><Button kind="primary" icon={Check} disabled={!chosen} busy={busy} onClick={save}>{booking ? 'Move lesson' : 'Book lesson'}</Button></>}>
      <div className="grid grid-cols-1 gap-x-8 gap-y-7 lg:grid-cols-[minmax(0,1fr)_292px]">
        <div className="min-w-0 space-y-7">
          {choose && <Step n={1} title="Learner" done aside={<Button small kind="quiet" onClick={() => { setLearner(null); setPicked(null); setInstructorId(''); setClash(null); }}>Change</Button>}><div className="flex items-center gap-3"><Avatar name={learner.learner.user.name} /><span><b className="block">{learner.learner.user.name}</b><span className="text-[13.5px] text-muted">{learner.course.name}, {plural(learner.balance.bookable, 'lesson')} to book</span></span></div></Step>}
          <Step n={base + 1} title="Pick a day" done={fresh && visible.length > 0} aside={<div className="flex items-center gap-1"><IconButton icon={ChevronLeft} label="Previous day" disabled={date <= today} onClick={() => go(addDays(date, -1))} /><IconButton icon={ChevronRight} label="Next day" disabled={date >= lastDay} onClick={() => go(addDays(date, 1))} /><label><span className="sr-only">Choose another date</span><input type="date" className="field w-[150px]!" value={date} min={today} max={lastDay} onChange={(e) => e.target.value && go(e.target.value)} /></label></div>}>
            <DayStrip value={date} start={strip} min={today} max={lastDay} onPick={go} />
          </Step>
          <Step n={base + 2} title="Choose an instructor" done={fresh && visible.length > 0}>
            <div role="group" aria-label="Instructor" className="flex flex-wrap gap-2 max-sm:grid max-sm:grid-cols-2">
              <button type="button" aria-pressed={!instructorId} onClick={() => { setInstructorId(''); setPicked(null); }} className={`${chip(!instructorId)} pl-4`}>Anyone free</button>
              {(fresh ? instructors : []).map((i) => <button key={i.id} type="button" aria-pressed={instructorId === i.id} onClick={() => { setInstructorId(i.id); setPicked(null); }} className={`${chip(instructorId === i.id)} pl-1.5 max-sm:gap-2 max-sm:pr-2`}><Avatar name={i.name} className="size-8 text-[12px]" /><span className="flex min-w-0 gap-x-2 text-left leading-tight max-sm:flex-col">{i.name}{i.usual && <span className="font-normal text-muted">your usual</span>}</span></button>)}
              {!fresh && !slots.error && [0, 1, 2].map((i) => <span key={i} className="skeleton h-11 w-36 rounded-full!" />)}
            </div>
          </Step>
          <Step n={base + 3} title="Choose a time" done={Boolean(chosen)}>
            {clash && <div role="alert" className="mb-4 rounded-control bg-bad-soft p-4 text-[14.5px]"><p className="font-medium text-bad">{clash.message.replace(/[.]?$/, '.')}</p>{near.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-2"><span>Closest free times:</span>{near.map((s) => <Button key={s.startAt} small onClick={() => { setPicked(s.startAt); setClash(null); }}>{fmtTime(s.startAt)}</Button>)}</div>}</div>}
            {!fresh && !slots.error ? <div role="status" aria-label="Checking instructors and vehicles"><p className="mb-3 text-[14.5px] text-muted">Checking instructors and vehicles…</p><div className="grid grid-cols-3 gap-2 sm:grid-cols-5">{Array.from({ length: 10 }, (_, i) => <span key={i} className="skeleton h-11" />)}</div></div> : (
              <Load query={slots}>{() => (parts.length ? <div className="space-y-5">{parts.map(([name, list]) => (
                <fieldset key={name}><legend className="mb-2 text-[14px] font-medium text-ink-2">{name}</legend>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">{list.map((s) => <button key={s.startAt} type="button" aria-pressed={picked === s.startAt} onClick={() => { setPicked(s.startAt); setClash(null); }} className={`min-h-11 rounded-control border px-1.5 text-[14.5px] font-semibold tabular-nums transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97] ${picked === s.startAt ? 'border-brand bg-brand text-on-brand' : 'border-line-strong bg-surface hover:border-vermilion hover:bg-brand-wash'}`}>{fmtTime(s.startAt)}</button>)}</div>
                </fieldset>
              ))}</div> : <Empty tight icon={CalendarDays} title={`No free times on ${fmtLong(noon(date))}`} action={date < lastDay && <Button small trail={ChevronRight} onClick={() => go(addDays(date, 1))}>Try the next day</Button>}>{instructorId ? 'Try another day or another instructor.' : 'Every instructor or vehicle is taken, or the school is closed.'}</Empty>)}</Load>
            )}
          </Step>
        </div>
        <aside aria-label="Review" className="on-graphite graphite h-fit p-6 lg:sticky lg:top-0">
          <p className="flex items-center gap-2.5 text-[15px] font-semibold"><span aria-hidden className={`grid size-7 place-items-center rounded-full text-[13.5px] ${chosen ? 'bg-accent text-carbon' : 'bg-white/12'}`}>{base + 4}</span>Review and confirm</p>
          <p className="mt-5 font-display text-[23px] leading-[1.2] font-bold tracking-[-0.02em]">{chosen ? fmtLong(chosen.startAt) : fmtLong(noon(date))}</p>
          <p className={`mt-1 text-[16px] ${chosen ? 'text-accent' : 'text-on-dark-2'}`}>{chosen ? fmtRange(chosen.startAt, chosen.endAt) : 'Choose a time to continue'}</p>
          <ul className="mt-5 space-y-3 border-t border-white/12 pt-5 text-[14.5px] text-on-dark">
            <li className="flex gap-3"><UserRound className="mt-0.5 size-[18px] text-on-dark-2" aria-hidden />{who ? who.name : 'Instructor chosen with the time'}</li>
            {slots.data && <li className="flex gap-3"><Clock3 className="mt-0.5 size-[18px] text-on-dark-2" aria-hidden />{slots.data.minutes} minutes</li>}
            {slots.data && <li className="flex gap-3"><MapPin className="mt-0.5 size-[18px] text-on-dark-2" aria-hidden />{slots.data.pickup ? 'Starts at the pickup point' : 'Starts at the school'}</li>}
            {policy.data && <li className="flex gap-3"><ShieldCheck className="mt-0.5 size-[18px] text-on-dark-2" aria-hidden /><span>Move or cancel free until {policy.data.cancelWindowHours} hours before. Later than that, the lesson counts as used.</span></li>}
          </ul>
        </aside>
      </div>
    </Modal>
  );
}
/** Staff choose whose lesson to book, then follow the same steps. */
export const StaffBooking = (props) => <SlotDialog choose {...props} />;

/* ---------- Feedback ---------- */
const WORDS = ['', 'Needs a lot of help', 'Needs some help', 'Getting there', 'Good', 'Confident alone'];
/** A 1 to 5 score. The bar fills up to the choice, and the choice is also written in words. */
function Score({ name, value, onChange, big }) {
  return (
    <fieldset className={`grid grid-cols-1 items-center gap-x-5 gap-y-2 sm:grid-cols-[minmax(0,1fr)_auto] ${big ? '' : 'border-b border-divider py-3 last:border-0'}`}>
      <legend className="contents"><span className="min-w-0"><span className={`block font-semibold ${big ? 'text-[15px]' : 'text-[14.5px]'}`}>{name}</span><span className="block text-[13px] text-muted" aria-live="polite">{value ? WORDS[value] : 'Not scored'}</span></span></legend>
      <div className="flex w-full gap-1 sm:w-[250px]">{[1, 2, 3, 4, 5].map((n) => (
        <label key={n} title={WORDS[n]} className={`grid h-11 flex-1 cursor-pointer place-items-center text-[15px] font-semibold transition-colors duration-150 first:rounded-l-[12px] last:rounded-r-[12px] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-vermilion ${value === n ? 'bg-brand text-on-brand' : n < value ? 'bg-brand-soft text-brand-text' : 'bg-silver text-ink-2 hover:bg-line'}`}><input type="radio" name={name} className="sr-only" checked={value === n} onChange={() => onChange(n)} /><span className="sr-only">{WORDS[n]}, </span>{n}</label>
      ))}</div>
    </fieldset>
  );
}
export function FeedbackDialog({ booking, onClose, onDone }) {
  const old = booking.lesson;
  const courses = useQuery('/courses');
  const skills = courses.data?.find((c) => c.id === booking.course.id)?.skills.map((s) => s.skill) ?? [];
  const [scores, setScores] = useState(() => Object.fromEntries((old?.skills ?? []).map((s) => [s.skillId, s.score])));
  const [rating, setRating] = useState(old?.rating ?? 0);
  const [words, setWords] = useState(() => ({ summary: '', strengths: '', improvements: '', recommendations: '', nextFocus: '', handoverNote: '', ...Object.fromEntries(Object.entries(old ?? {}).filter(([, x]) => typeof x === 'string')) }));
  const [error, setError] = useState(null);
  const [run, busy] = useAction();
  const text = (key, name, hint, rows = 2) => <label className="block"><span className="mb-1.5 block text-[14px] font-semibold">{name}</span><textarea rows={rows} maxLength={600} className="field" value={words[key]} onChange={(e) => { setWords({ ...words, [key]: e.target.value }); setError(null); }} />{hint && <span className="mt-1 block text-[13.5px] text-muted">{hint}</span>}</label>;
  const save = async () => {
    if (!words.summary.trim()) return setError('Write a short summary of the lesson.');
    if (!rating) return setError('Give the lesson an overall rating.');
    if (!Object.keys(scores).length) return setError('Score at least one skill you practised.');
    setError(null);
    const { summary, strengths, improvements, recommendations, nextFocus, handoverNote } = words;
    const res = await run(() => api.put(`/bookings/${booking.id}/feedback`, { summary, strengths, improvements, recommendations, nextFocus, handoverNote, rating, skills: Object.entries(scores).map(([skillId, score]) => ({ skillId, score })) }), 'Feedback saved');
    if (res) { onDone(); onClose(); }
    return undefined;
  };
  return (
    <Modal title={`Feedback for ${booking.learner.name}`} note={`${fmtWhen(booking.startAt)}, ${booking.course.name}`} lead={<Avatar name={booking.learner.name} className="size-12 text-[16px]" />} size="lg" onClose={onClose} footer={<>{error && <p role="alert" className="mr-auto self-center text-[14.5px] font-medium text-bad">{error}</p>}<Button onClick={onClose}>Cancel</Button><Button kind="primary" icon={Check} busy={busy} onClick={save}>Save feedback</Button></>}>
      <div className="space-y-6 pt-2">
        {text('summary', 'What you covered', null, 3)}
        <div className="rounded-card bg-surface-2 p-4 sm:px-5 dark:bg-silver/50"><Score big name="Overall rating" value={rating} onChange={(n) => { setRating(n); setError(null); }} /></div>
        <div><h3 className="text-[17px]">Skills practised today</h3><p className="mb-1 text-[14px] text-muted">Score only what you worked on. 1 needs a lot of help, 5 is confident alone.</p><Load query={courses}>{() => skills.map((s) => <Score key={s.id} name={s.name} value={scores[s.id] ?? 0} onChange={(n) => { setScores({ ...scores, [s.id]: n }); setError(null); }} />)}</Load></div>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">{text('strengths', 'Went well')}{text('improvements', 'Needs work')}{text('recommendations', 'Practice advice')}{text('nextFocus', 'Focus for next lesson')}</div>
        {text('handoverNote', 'Note for the next instructor', 'Only instructors and the office can see this.')}
      </div>
    </Modal>
  );
}
export function LessonFeedback({ lesson, handover }) {
  return (
    <div className="space-y-3 text-[15px]">
      <p>{lesson.summary}</p>
      <dl className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">{[['Went well', lesson.strengths], ['Needs work', lesson.improvements], ['Practice advice', lesson.recommendations], ['Next lesson', lesson.nextFocus], ['For the next instructor', handover]].filter(([, t]) => t).map(([k, t]) => <div key={k}><dt className="text-[13.5px] text-muted">{k}</dt><dd className="font-medium">{t}</dd></div>)}</dl>
    </div>
  );
}

/* ---------- One lesson ---------- */
const CHANGE = { CREATED: 'Booked', RESCHEDULED: 'Moved', VEHICLE_REASSIGNED: 'Vehicle changed', INSTRUCTOR_REASSIGNED: 'Instructor changed', STARTED: 'Started', COMPLETED: 'Completed', CANCELLED: 'Cancelled', NO_SHOW: 'Marked as no-show' };
/** The lesson's own path, taken from its status and records. */
function lifecycle(b) {
  const booked = { label: 'Scheduled', icon: CalendarCheck, state: b.status === 'SCHEDULED' ? 'now' : 'done' };
  if (b.status === 'CANCELLED') return [booked, { label: 'Cancelled', state: 'stop', note: 'The lesson went back into the balance' }];
  if (b.status === 'LATE_CANCELLED') return [booked, { label: 'Cancelled late', state: 'stop', note: 'Counts as a used lesson' }];
  if (b.status === 'NO_SHOW') return [booked, { label: 'No-show', state: 'stop', note: 'Counts as a used lesson' }];
  const done = b.status === 'COMPLETED';
  const unseen = done && b.history && !b.history.some((h) => h.change === 'STARTED');
  return [booked,
    { label: 'In progress', icon: CarFront, state: b.status === 'IN_PROGRESS' ? 'now' : unseen ? 'skip' : done ? 'done' : 'next', note: unseen ? 'Start not recorded' : null },
    { label: 'Completed', icon: Flag, state: done ? 'done' : 'next' },
    { label: 'Feedback', icon: MessageSquareText, state: b.lesson ? 'done' : done ? 'now' : 'next', note: done && !b.lesson ? 'Waiting for the instructor' : null }];
}
const Call = ({ phone }) => <a className="link mt-0.5 inline-flex min-h-6 items-center gap-1.5 text-[14px]" href={`tel:${phone}`}><Phone className="size-3.5" aria-hidden />{phone}</a>;

/** One lesson: its path, facts, history, and the actions this person may take. */
export function LessonDialog({ id, onClose, onChange, first = null }) {
  const { user, can } = useAuth();
  const { confirm, toast } = useFeedback();
  const q = useQuery(`/bookings/${id}`);
  const [mode, setMode] = useState(first);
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

  if (mode === 'move' && b) return <SlotDialog enrollmentId={b.enrollmentId} booking={b} onClose={() => setMode(null)} onDone={changed} />;
  if (mode === 'feedback' && b) return <FeedbackDialog booking={b} onClose={() => setMode(null)} onDone={changed} />;
  if (mode === 'cancel' && policy.data) {
    return <FormModal title="Cancel this lesson?" danger submit="Cancel lesson" dismiss="Keep lesson" onClose={() => setMode(null)}
      intro={<Note tone={late ? 'warn' : 'info'}>{late ? `It starts in under ${policy.data.cancelWindowHours} hours, so it will count as a used lesson${staff ? ' unless the school is cancelling' : ''}.` : 'The lesson goes back into the balance and can be booked again.'}</Note>}
      fields={[{ name: 'reason', label: 'Reason', rule: v.text(300) }, ...(staff ? [{ name: 'bySchool', label: 'The school is cancelling, so the learner keeps the lesson', type: 'checkbox', rule: v.bool }] : [])]}
      onSubmit={async (values) => { await api.post(`/bookings/${id}/cancel`, values); setMode(null); changed(); toast('Lesson cancelled'); }} />;
  }
  if (mode === 'reassign' && lists.data && teachers.data) {
    return <FormModal title="Change vehicle or instructor" submit="Save change" onClose={() => setMode(null)} intro="The time stays the same. A change is refused if it would clash with another lesson."
      defaults={{ vehicleId: b.vehicle.id, instructorId: b.instructor.id }}
      fields={[
        { name: 'vehicleId', label: 'Vehicle', type: 'select', any: null, rule: v.pick, options: lists.data.filter((x) => x.type === b.vehicle.type && (x.status === 'ACTIVE' || x.id === b.vehicle.id)).map((x) => ({ value: x.id, label: `${x.registrationNumber}, ${x.model}${x.status === 'ACTIVE' ? '' : ` (${label(x.status).toLowerCase()})`}` })) },
        { name: 'instructorId', label: 'Instructor', type: 'select', any: null, rule: v.pick, options: teachers.data.filter((x) => x.teaches.includes(b.vehicle.type)).map((x) => ({ value: x.id, label: x.user.name })) },
        { name: 'reason', label: 'Reason', rule: v.opt(300) },
      ]}
      onSubmit={async (x) => { await api.post(`/bookings/${id}/reassign`, { reason: x.reason, ...(x.vehicleId !== b.vehicle.id && { vehicleId: x.vehicleId }), ...(x.instructorId !== b.instructor.id && { instructorId: x.instructorId }) }); setMode(null); changed(); toast('Change saved'); }} />;
  }

  const person = b && (user.learnerId ? `Lesson with ${b.instructor.name}` : b.learner.name);
  return (
    <Modal title={person ?? 'Lesson'} note={b && `${fmtLong(b.startAt)}, ${fmtRange(b.startAt, b.endAt)}`} lead={b && <Avatar name={user.learnerId ? b.instructor.name : b.learner.name} className="size-12 text-[16px]" />} size="lg" onClose={onClose} footer={b && ((upcoming && (staff || user.learnerId || (begun && teaching))) || (b.status === 'IN_PROGRESS' && (staff || teaching)) || (b.status === 'COMPLETED' && teaching)) && <>
      {upcoming && !begun && (staff || user.learnerId) && <><Button onClick={() => setMode('cancel')}>Cancel lesson</Button><Button kind={user.learnerId ? 'primary' : 'plain'} icon={CalendarDays} onClick={() => setMode('move')}>Move</Button></>}
      {upcoming && !begun && staff && <Button onClick={() => setMode('reassign')}>Change vehicle or instructor</Button>}
      {upcoming && begun && (staff || teaching) && <><Button icon={UserX} busy={busy} onClick={() => act('no-show', 'Marked as a no-show', { title: 'Mark as a no-show?', body: 'The lesson will count as used.', action: 'Mark no-show', danger: true })}>No-show</Button><Button icon={Play} busy={busy} onClick={() => act('start', 'Lesson started')}>Start</Button></>}
      {begun && ['SCHEDULED', 'IN_PROGRESS'].includes(b.status) && (staff || teaching) && <Button kind="primary" icon={Check} busy={busy} onClick={() => act('complete', 'Lesson completed')}>Complete lesson</Button>}
      {b.status === 'COMPLETED' && teaching && <Button kind="primary" icon={MessageSquareText} onClick={() => setMode('feedback')}>{b.lesson ? 'Edit feedback' : 'Add feedback'}</Button>}
    </>}>
      <Load query={q}>{() => (
        <div className="space-y-6 pt-3">
          <Flow label="Where this lesson is" steps={lifecycle(b)} className={lifecycle(b).length < 4 ? 'max-w-[420px]' : ''} />
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-card bg-surface-2 p-4 dark:bg-silver/50"><VehicleArt type={b.vehicle.type} className="w-28" /><div className="mr-auto"><Plate className="text-[15px]">{b.vehicle.registrationNumber}</Plate><p className="mt-1.5 text-[14px] text-muted">{b.vehicle.model}</p></div><Status value={b.status} /></div>
          <Facts items={[
            ['Learner', <>{b.learner.name}{b.learner.phone && !user.learnerId && <span className="block"><Call phone={b.learner.phone} /></span>}</>],
            ['Instructor', <>{b.instructor.name}{b.instructor.phone && <span className="block"><Call phone={b.instructor.phone} /></span>}</>],
            ['Course', b.course.name], ['Starts at', b.pickupLocation ? `Pickup: ${b.pickupLocation}` : 'The school'],
            b.cancelReason && ['Why it was cancelled', b.cancelReason],
          ]} />
          {b.lesson && <div className="border-t border-divider pt-5"><h3 className="mb-2.5 text-[17px]">Feedback, rated {b.lesson.rating} of 5</h3><LessonFeedback lesson={b.lesson} handover={b.lesson.handoverNote} /></div>}
          {!user.learnerId && b.history?.length > 0 && <div className="border-t border-divider pt-5"><h3 className="mb-3 text-[17px]">History</h3><ol className="relative space-y-3.5 border-l-2 border-divider pl-5 text-[14.5px]">{b.history.map((h, i) => <li key={i} className="relative"><span aria-hidden className="absolute top-1.5 -left-[26px] size-2.5 rounded-full bg-line-strong ring-4 ring-raised" /><b>{CHANGE[h.change]}</b> by {h.actorName}<span className="block text-[13.5px] text-muted">{fmtWhen(h.createdAt)}{h.reason && `. ${h.reason}`}</span></li>)}</ol></div>}
        </div>
      )}</Load>
    </Modal>
  );
}

/** Lessons as rows, for personal pages and side panels. `who` says whose name matters to the reader. */
export function LessonList({ lessons, onSelect, empty = 'No lessons', showDate, who = 'instructor', note }) {
  if (!lessons.length) return typeof empty === 'string' ? <Empty tight icon={CalendarDays} title={empty} /> : empty;
  return (
    <ul className="@container divide-y divide-divider">
      {lessons.map((b) => { const name = who === 'learner' ? learnerName(b) : b.instructor.name; return (
        <li key={b.id}><button type="button" onClick={() => onSelect(b.id)} className="row-link group flex w-full items-center gap-4 px-5 py-3 text-left max-2xs:gap-3 max-2xs:px-4 sm:px-6">
          <span className={`shrink-0 ${showDate ? 'w-[104px] max-2xs:w-[80px]' : 'w-[74px]'}`}>{showDate && <span className="block text-[13.5px] text-muted">{fmtDay(b.startAt)}</span>}<span className="block font-semibold tabular-nums">{fmtTime(b.startAt)}</span></span>
          <span className="flex min-w-0 flex-1 flex-col gap-2 @lg:flex-row @lg:items-center @lg:gap-4"><span className="flex min-w-0 flex-1 items-center gap-3"><Avatar name={name} className="size-9 text-[13px] @max-md:hidden" /><span className="min-w-0"><span className="block truncate font-semibold">{who === 'learner' ? name : `With ${name}`}</span><span className="block truncate text-[13.5px] text-muted">{note ? note(b) : b.pickupLocation ? `Pickup: ${b.pickupLocation}` : 'At the school'}</span></span></span>
          <span className="flex shrink-0 flex-wrap items-center gap-2.5">{b.status !== 'SCHEDULED' ? <Status value={b.status} /> : new Date(b.endAt) < Date.now() && <Tag tone="warn">Not marked yet</Tag>}<Plate className="text-[12px]">{b.vehicle.registrationNumber}</Plate></span></span>
          <ChevronRight className="size-4 text-muted transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden />
        </button></li>
      ); })}
    </ul>
  );
}
