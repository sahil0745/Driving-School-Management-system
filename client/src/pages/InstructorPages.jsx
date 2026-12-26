import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, CalendarOff, Check, ChevronRight, CircleCheck, Clock3, Coffee, MapPin, MessageSquareText, Phone, Play, Plus, TriangleAlert, Users } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useQuery } from '../lib/useQuery.js';
import { fmtDate, fmtDay, fmtLong, fmtRange, fmtTime, fmtWhen, greeting, inDays, dateKey, plural } from '../lib/format.js';
import { Avatar, BoardLoading, Button, Empty, Figures, Load, Meter, More, Page, Plate, SearchBox, Section, Status } from '../components/ui.jsx';
import { FormModal } from '../components/Form.jsx';
import { useAction, useFeedback } from '../components/feedback.jsx';
import { live } from '../components/DayBoard.jsx';
import { LessonDialog } from '../components/bookings.jsx';
import { CarArt } from '../components/vehicles.jsx';
import { leaveFields } from './Instructors.jsx';

const mins = (l) => Math.round((new Date(l.endAt) - new Date(l.startAt)) / 60_000);
const begun = (l) => new Date(l.startAt) <= new Date();
const daysUntil = (v) => Math.round((Date.parse(`${dateKey(v)}T00:00:00Z`) - Date.parse(`${dateKey()}T00:00:00Z`)) / 86_400_000);

/** The one thing this lesson needs next. The server applies the start and finish rules again. */
function useLesson(reload) {
  const [run, busy] = useAction();
  const [open, setOpen] = useState(null);
  const act = async (l, action, done) => { if (await run(() => api.post(`/bookings/${l.id}/${action}`), done)) { reload(); if (action === 'complete') setOpen({ id: l.id, first: 'feedback' }); } };
  const step = (l) => {
    if (l.status === 'IN_PROGRESS') return { text: 'Complete lesson', icon: Check, on: () => act(l, 'complete', 'Lesson completed') };
    if (l.status === 'SCHEDULED' && begun(l)) return { text: 'Start lesson', icon: Play, on: () => act(l, 'start', 'Lesson started') };
    if (l.status === 'COMPLETED' && l.hasFeedback === false) return { text: 'Add feedback', icon: MessageSquareText, on: () => setOpen({ id: l.id, first: 'feedback' }) };
    return null;
  };
  return { step, busy, show: (id) => setOpen({ id }), dialog: open && <LessonDialog key={`${open.id}${open.first ?? ''}`} id={open.id} first={open.first} onClose={() => setOpen(null)} onChange={reload} /> };
}

function NextLesson({ lesson: l, name, tools }) {
  if (!l) return <section className="on-graphite graphite rise relative flex min-h-[230px] flex-col justify-center overflow-hidden p-6 sm:p-9"><h1 className="font-sans text-[16px] font-medium tracking-normal text-on-dark">{greeting()}, {name}</h1><p className="mt-2 font-display text-[30px] leading-tight font-bold tracking-[-0.03em]">No lessons booked with you yet</p><p className="mt-2 max-w-[44ch] text-on-dark">New bookings appear here as soon as the office or a learner makes them.</p></section>;
  const step = tools.step(l);
  const days = daysUntil(l.startAt);
  return (
    <section aria-label="Next lesson" className="on-graphite graphite rise relative overflow-hidden p-6 sm:p-8">
      <CarArt className="arrive pointer-events-none absolute right-6 bottom-4 hidden w-[270px] opacity-95 lg:block xl:right-10 xl:w-[330px]" />
      <h1 className="font-sans text-[16px] font-medium tracking-normal text-on-dark">{greeting()}, {name}</h1>
      <p className="mt-3 flex flex-wrap items-center gap-3 text-[15px] text-accent">{l.status === 'IN_PROGRESS' ? 'Lesson in progress' : `Next lesson, ${days ? inDays(days) : begun(l) ? 'ready to start' : 'today'}`}</p>
      <div className="relative mt-2.5 flex items-center gap-4"><Avatar name={l.learner} tone="bg-white/12 text-white" className="size-[60px] text-[20px]" /><div className="min-w-0"><p className="truncate font-display text-[28px] leading-tight font-bold tracking-[-0.03em] sm:text-[34px]">{l.learner}</p><p className="truncate text-on-dark">{l.course}</p></div></div>
      <ul className="relative mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 text-[15.5px]"><li className="flex items-start gap-2 font-semibold"><Clock3 className="mt-0.5 size-[18px] shrink-0 text-on-dark-2" aria-hidden /><span className="flex flex-wrap gap-x-2">{days > 0 && <span>{fmtDay(l.startAt)},</span>}<span>{fmtRange(l.startAt, l.endAt)}</span><span className="font-normal text-on-dark-2">{mins(l)} min</span></span></li><li className="flex items-center gap-2"><MapPin className="size-[18px] text-on-dark-2" aria-hidden />{l.pickupLocation ?? 'At the school'}</li><li><Plate className="text-[14px]">{l.vehicle.registrationNumber}</Plate></li></ul>
      <div className="relative mt-6 flex flex-wrap gap-3 max-sm:[&>*]:flex-1">{step && <Button kind="primary" icon={step.icon} busy={tools.busy} onClick={step.on}>{step.text}</Button>}<Button kind="glass" trail={ChevronRight} onClick={() => tools.show(l.id)}>Lesson details</Button></div>
    </section>
  );
}
const NODE = { COMPLETED: 'border-good bg-good text-surface', IN_PROGRESS: 'border-vermilion bg-brand-soft', NO_SHOW: 'border-bad bg-bad-soft', SCHEDULED: 'border-line-strong bg-surface' };
function DayLine({ lessons, tools }) {
  return (
    <ol className="relative px-5 pb-3 before:absolute before:top-3 before:bottom-8 before:left-[101px] before:w-0.5 before:rounded-full before:bg-divider sm:px-6 sm:before:left-[105px]">{lessons.map((l) => { const step = tools.step(l); return (
      <li key={l.id} className="relative flex gap-[38px] py-1.5"><span className="w-[62px] shrink-0 pt-3.5 leading-tight"><b className="block tabular-nums">{fmtTime(l.startAt)}</b><span className="text-[13px] text-muted">{mins(l)} min</span></span><span aria-hidden className={`absolute top-[21px] left-[73px] grid size-[18px] place-items-center rounded-full border-2 ${NODE[l.status]}`}>{l.status === 'COMPLETED' && <Check className="size-2.5" strokeWidth={4} />}</span>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2.5 rounded-control border border-transparent py-2 pr-1 pl-2 transition-colors hover:border-line hover:bg-surface-2"><button type="button" onClick={() => tools.show(l.id)} className="min-w-0 flex-1 basis-44 text-left"><span className="block truncate text-[16px] font-semibold">{l.learner}</span><span className="block truncate text-[13.5px] text-muted">{l.pickupLocation ? `Pickup: ${l.pickupLocation}` : 'At the school'}</span></button><Plate className="text-[12px]">{l.vehicle.registrationNumber}</Plate>{step ? <Button small kind={l.status === 'COMPLETED' ? 'plain' : 'primary'} icon={step.icon} busy={tools.busy} onClick={step.on}>{step.text}</Button> : <Status value={l.status} />}</div></li>
    ); })}</ol>
  );
}

/** The next lessons, one column for each day. */
function ComingDays({ lessons, onSelect }) {
  const days = [...Map.groupBy(lessons, (l) => dateKey(l.startAt))];
  return (
    <Section title="Coming up" note={lessons.length ? 'Your next lessons, day by day' : null} actions={<More to="/calendar">My calendar</More>} flush className="lg:col-span-12">
      {days.length ? <ul className="-mb-1.5 grid grid-cols-1 gap-px overflow-hidden rounded-b-[15px] border-t border-divider bg-divider sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(236px,1fr))]">{days.map(([day, list]) => (
        <li key={day} className="bg-surface px-5 pt-4 pb-3 sm:px-6 sm:max-lg:last:odd:col-span-2"><h3 className="flex items-baseline justify-between gap-3 text-[15.5px]">{fmtDay(list[0].startAt)}<span className="font-sans text-[13px] font-normal tracking-normal text-muted">{inDays(daysUntil(list[0].startAt))}</span></h3>
          <ul className="mt-2 -mx-2">{list.map((l) => <li key={l.id}><button type="button" onClick={() => onSelect(l.id)} className="group flex min-h-[52px] w-full items-center gap-3 rounded-control px-2 py-1.5 text-left transition-colors hover:bg-surface-2 dark:hover:bg-silver"><b className="w-[70px] shrink-0 text-[14px] tabular-nums">{fmtTime(l.startAt)}</b><span className="min-w-0 flex-1 leading-snug"><span className="block truncate text-[14.5px] font-semibold">{l.learner}</span><span className="block truncate text-[13px] text-muted">{l.pickupLocation ?? 'At the school'}</span></span></button></li>)}</ul></li>
      ))}</ul> : <Empty tight icon={CalendarDays} title="Nothing booked yet">New lessons appear here as soon as they are booked.</Empty>}
    </Section>
  );
}

export function InstructorHome() {
  const { user } = useAuth();
  const q = useQuery('/dashboard/instructor');
  const tools = useLesson(q.reload);
  return (
    <Page name="Today">
      <Load query={q} skeleton={<BoardLoading />}>{(d) => {
        const today = d.lessons.filter(live);
        const next = today.find((l) => l.status === 'IN_PROGRESS') ?? today.find((l) => l.status === 'SCHEDULED') ?? d.upcoming[0];
        return (
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12 xl:gap-6">
            <div className="lg:col-span-12"><NextLesson lesson={next} name={user.name.split(' ')[0]} tools={tools} /></div>
            <Figures className="rise lg:col-span-12" items={[{ label: 'Lessons today', value: today.length, icon: CalendarDays, to: '/calendar' }, { label: 'Completed', value: today.filter((l) => l.status === 'COMPLETED').length, icon: CircleCheck }, { label: 'Waiting for feedback', value: d.pendingFeedback.length, icon: MessageSquareText, tone: d.pendingFeedback.length ? 'warn' : '' }, { label: 'Your learners', value: d.learnerCount, icon: Users, to: '/my-learners' }]} />
            <div className="flex flex-col lg:col-span-7 lg:h-full [&>section]:flex-1">
              <Section title="Today" note={fmtLong(new Date())} flush actions={<More to="/calendar">My week</More>}>{today.length ? <DayLine lessons={today} tools={tools} /> : <Empty className="min-h-[220px]" icon={Coffee} title="No lessons today">{d.upcoming[0] ? `Your next one is ${fmtWhen(d.upcoming[0].startAt)} with ${d.upcoming[0].learner}.` : 'Enjoy the break.'}</Empty>}</Section>
            </div>
            <div className="grid gap-5 lg:col-span-5 xl:gap-6">
              <Section title="Finish these lessons" note="Mark each one complete, then add feedback" flush>{d.pendingFeedback.length ? <ul className="divide-y divide-divider border-t border-divider">{d.pendingFeedback.map((l) => { const step = tools.step({ hasFeedback: false, ...l }); return <li key={l.id} className="flex flex-wrap items-center gap-3 px-5 py-3 sm:px-6"><button type="button" onClick={() => tools.show(l.id)} className="flex min-w-0 flex-1 basis-40 items-center gap-3 text-left"><Avatar name={l.learner} className="size-9 text-[13px]" /><span className="min-w-0"><b className="block truncate">{l.learner}</b><span className="block truncate text-[13.5px] text-muted">{fmtWhen(l.startAt)}</span></span></button>{step && <Button small kind="primary" busy={tools.busy} onClick={step.on}>{step.text}</Button>}</li>; })}</ul> : <Empty tight icon={CircleCheck} title="All caught up">Every finished lesson has feedback.</Empty>}</Section>
              <ul className="grid grid-cols-2 gap-5 xl:gap-6">{[[CalendarOff, 'Ask for leave', 'The owner approves it', '/leave?new=1'], [TriangleAlert, 'Report a vehicle problem', 'Tell the office right away', '/fleet']].map(([Icon, text, note, to]) => <li key={to}><Link to={to} className="card group flex h-full flex-col p-5 transition-[border-color,box-shadow] duration-200 hover:border-line-strong hover:shadow-raise"><span aria-hidden className="grid size-11 place-items-center rounded-full bg-silver text-ink-2 transition-colors duration-200 group-hover:bg-brand-soft group-hover:text-brand-text"><Icon className="size-5" /></span><b className="mt-4 leading-snug">{text}</b><span className="mt-0.5 text-[13.5px] text-muted">{note}</span></Link></li>)}</ul>
            </div>
            <ComingDays lessons={d.upcoming} onSelect={tools.show} />
          </div>
        );
      }}</Load>
      {tools.dialog}
    </Page>
  );
}

export function MyLearners() {
  const q = useQuery('/instructors/me/learners');
  const [text, setText] = useState('');
  const find = text.trim().toLowerCase();
  return (
    <Page title="My learners" intro="Everyone you have taught or are booked to teach, with notes from their last lesson." actions={q.data?.length > 6 && <SearchBox value={text} onChange={setText} placeholder="Find by name" className="w-full sm:w-72" />}>
      <Load query={q} skeleton={<BoardLoading />} empty={<div className="card"><Empty icon={Users} title="No learners yet">They appear here once a lesson is booked with you.</Empty></div>}>{(all) => { const rows = all.filter((l) => l.name.toLowerCase().includes(find)); return rows.length ? <ul className="grid grid-cols-1 gap-5 lg:grid-cols-2 xl:gap-6">{rows.map((l, i) => (
        <li key={l.id} className="card rise flex flex-col p-5 sm:p-6" style={{ '--i': Math.min(i, 6) }}>
          <div className="flex items-center gap-4"><Avatar name={l.name} className="size-12 text-[16px]" /><div className="min-w-0 flex-1"><h2 className="truncate text-[18px]"><Link className="hover:text-brand-text" to={`/learners/${l.id}`}>{l.name}</Link></h2><p className="truncate text-[14px] text-muted">{l.course ?? 'No active course'}</p></div><a href={`tel:${l.phone}`} aria-label={`Call ${l.name}`} title={l.phone} className="grid size-11 place-items-center rounded-full bg-brand-soft text-brand-text transition-colors hover:bg-brand hover:text-on-brand"><Phone className="size-[18px]" aria-hidden /></a></div>
          {l.balance && <div className="mt-5"><p className="mb-2 flex justify-between text-[14px]"><span><b>{l.balance.completed}</b> of {plural(l.balance.total, 'lesson')} done</span><span className="text-muted">{l.balance.scheduled} booked</span></p><Meter value={l.balance.completed} max={l.balance.total} label={`${l.name}, lessons done`} /></div>}
          <div className="mt-5 flex-1 border-t border-divider pt-4 text-[14.5px]">{l.lastLesson ? <><p className="text-[13.5px] text-muted">Last lesson {fmtDate(l.lastLesson.at)} with {l.lastLesson.by}, rated {l.lastLesson.rating} of 5</p>{l.lastLesson.nextFocus && <p className="mt-2"><span className="text-muted">Work on next: </span><b>{l.lastLesson.nextFocus}</b></p>}{l.lastLesson.handoverNote && <p className="mt-2 rounded-control bg-warn-soft px-3.5 py-2.5"><b>Handover note:</b> {l.lastLesson.handoverNote}</p>}</> : <p className="text-muted">No feedback recorded yet.</p>}</div>
          <p className="mt-4"><More to={`/learners/${l.id}`}>Progress and skills</More></p>
        </li>
      ))}</ul> : <div className="card"><Empty icon={Users} title="No learner matches">Check the spelling.</Empty></div>; }}</Load>
    </Page>
  );
}
export function Leave() {
  const q = useQuery('/instructors/me/leaves');
  const [asking, setAsking] = useState(() => new URLSearchParams(window.location.search).has('new'));
  const { toast } = useFeedback();
  return (
    <Page title="Leave" intro="The owner approves each request. You can still be booked until then." actions={<Button kind="primary" icon={Plus} onClick={() => setAsking(true)}>Ask for leave</Button>}>
      <Section flush className="pt-1.5"><Load query={q} empty={<Empty icon={CalendarOff} title="No leave requests" action={<Button onClick={() => setAsking(true)}>Ask for leave</Button>}>When you need time off, ask here. You will see the answer in this list.</Empty>}>{(rows) => <ul className="divide-y divide-divider">{rows.map((l) => <li key={l.id} className="flex flex-wrap items-center gap-4 px-5 py-4 sm:px-6"><span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-silver text-ink-2"><CalendarOff className="size-5" /></span><span className="min-w-0 flex-1 basis-56"><b className="block">{fmtWhen(l.startAt)} to {fmtWhen(l.endAt)}</b><span className="block text-[14px] text-muted">{l.reason}</span></span><Status value={l.status} /></li>)}</ul>}</Load></Section>
      {asking && <FormModal title="Ask for leave" submit="Send request" onClose={() => setAsking(false)} fields={leaveFields} onSubmit={async (b) => { await api.post('/instructors/me/leaves', b); setAsking(false); toast('Request sent'); q.reload(); }} />}
    </Page>
  );
}
