import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { api } from '../lib/api.js';
import { useQuery } from '../lib/useQuery.js';
import { fmtDate, fmtDay, fmtWhen } from '../lib/format.js';
import { Button, Empty, Figures, Load, Meter, Page, Section, Status } from '../components/ui.jsx';
import { FormModal } from '../components/Form.jsx';
import { useFeedback } from '../components/feedback.jsx';
import { DayBoard } from '../components/DayBoard.jsx';
import { LessonDialog, LessonList } from '../components/bookings.jsx';
import { leaveFields } from './Instructors.jsx';

export function InstructorHome() {
  const q = useQuery('/dashboard/instructor');
  const [open, setOpen] = useState(null);
  return (
    <Page title="Your day" intro={fmtDay(new Date())} actions={<Button to="/fleet">Report a vehicle problem</Button>}>
      <Load query={q}>{(d) => { const live = d.lessons.filter((l) => !/CANCELLED/.test(l.status)); return <>
        <Figures items={[{ label: 'Lessons today', value: live.length }, { label: 'Done', value: live.filter((l) => l.status === 'COMPLETED').length }, { label: 'Waiting for you', value: d.pendingFeedback.length, note: 'To complete or review', tone: d.pendingFeedback.length ? 'warn' : '' }, { label: 'Your learners', value: d.learnerCount, to: '/my-learners' }]} />
        {live.length > 0 && <Section flush className="mb-5 pt-3 max-md:hidden"><DayBoard bookings={live} by="vehicle" onSelect={setOpen} /></Section>}
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <Section title="Today" flush><LessonList lessons={live} who="learner" onSelect={setOpen} empty={<Empty title="No lessons today" />} /></Section>
          <Section title="Finish these lessons" note="Mark each one complete, then add feedback" flush><LessonList lessons={d.pendingFeedback} who="learner" showDate onSelect={setOpen} empty={<Empty title="All caught up">Every finished lesson has feedback.</Empty>} /></Section>
          <Section title="Coming up" flush className="lg:col-span-2"><LessonList lessons={d.upcoming} who="learner" showDate onSelect={setOpen} empty={<Empty title="Nothing booked yet" />} /></Section>
        </div></>; }}</Load>
      {open && <LessonDialog id={open} onClose={() => setOpen(null)} onChange={q.reload} />}
    </Page>
  );
}
export function MyLearners() {
  const q = useQuery('/instructors/me/learners');
  return (
    <Page title="My learners" intro="Everyone you have taught or are booked to teach, with notes from their last lesson.">
      <Load query={q} empty={<div className="panel"><Empty title="No learners yet">They appear here once a lesson is booked with you.</Empty></div>}>{(rows) => <div className="panel divide-y divide-line">{rows.map((l) => (
        <article key={l.id} className="grid gap-x-6 gap-y-2 px-5 py-4 md:grid-cols-[1.1fr_1fr_2fr]">
          <div><h2 className="text-[18px]"><Link className="text-sign hover:underline" to={`/learners/${l.id}`}>{l.name}</Link></h2><a className="text-[15px] underline" href={`tel:${l.phone}`}>{l.phone}</a></div>
          <div>{l.balance && <><span className="text-[15px] text-muted">{l.course}</span><span className="mb-1 block">{l.balance.completed} of {l.balance.total} lessons</span><Meter value={l.balance.completed} max={l.balance.total} label="Lessons done" /></>}</div>
          <div>{l.lastLesson ? <><p className="text-[15px] text-muted">{fmtDate(l.lastLesson.at)} with {l.lastLesson.by}, rated {l.lastLesson.rating} of 5</p>{l.lastLesson.nextFocus && <p><b className="font-semibold">Next:</b> {l.lastLesson.nextFocus}</p>}{l.lastLesson.handoverNote && <p><b className="font-semibold">Handover:</b> {l.lastLesson.handoverNote}</p>}</> : <p className="text-muted">No feedback recorded yet.</p>}</div>
        </article>))}</div>}</Load>
    </Page>
  );
}
export function Leave() {
  const q = useQuery('/instructors/me/leaves');
  const [asking, setAsking] = useState(false);
  const { toast } = useFeedback();
  return (
    <Page title="Leave" intro="The owner approves each request. You can still be booked until then." actions={<Button kind="primary" icon={Plus} onClick={() => setAsking(true)}>Ask for leave</Button>}>
      <Section flush><Load query={q} empty={<Empty title="No leave requests" />}>{(rows) => <ul className="divide-y divide-line">{rows.map((l) => <li key={l.id} className="flex items-center justify-between gap-3 px-5 py-3"><span>{fmtWhen(l.startAt)} to {fmtWhen(l.endAt)}<span className="block text-[15px] text-muted">{l.reason}</span></span><Status value={l.status} /></li>)}</ul>}</Load></Section>
      {asking && <FormModal title="Ask for leave" submit="Send request" onClose={() => setAsking(false)} fields={leaveFields} onSubmit={async (b) => { await api.post('/instructors/me/leaves', b); setAsking(false); toast('Request sent'); q.reload(); }} />}
    </Page>
  );
}
