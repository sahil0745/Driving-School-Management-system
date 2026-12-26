import { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { useQuery } from '../lib/useQuery.js';
import { addDays, dateKey, fmtDate, fmtDay, fmtLong, fmtTime, plural, weekStart } from '../lib/format.js';
import { Button, Empty, IconButton, Load, Page, Pick, Section, Tabs } from '../components/ui.jsx';
import { DayBoard, learnerName } from '../components/DayBoard.jsx';
import { LessonDialog, LessonList, StaffBooking } from '../components/bookings.jsx';

const noon = (k) => `${k}T12:00:00+05:30`;
const live = (b) => !/CANCELLED/.test(b.status);
export default function Calendar() {
  const { can, user } = useAuth();
  const office = can('bookings.manage');
  const [view, setView] = useState(office ? 'day' : 'week');
  const [date, setDate] = useState(dateKey());
  const [by, setBy] = useState('instructor');
  const [instructorId, setInstructorId] = useState('');
  const [open, setOpen] = useState(null);
  const [booking, setBooking] = useState(false);
  const from = view === 'day' ? date : weekStart(date);
  const to = view === 'day' ? date : addDays(from, 6);
  const q = useQuery('/bookings', { from, to, instructorId, limit: 500 });
  const policy = useQuery('/bookings/policy');
  const instructors = useQuery(office ? '/instructors' : null);
  const vehicles = useQuery(office ? '/vehicles' : null);
  const step = view === 'day' ? 1 : 7;
  const rows = (q.data ?? []).filter(live);
  const lanes = instructorId ? [] : by === 'vehicle' ? vehicles.data?.filter((x) => x.status !== 'INACTIVE').map((x) => x.registrationNumber) : instructors.data?.filter((i) => i.user.isActive).map((i) => i.user.name);
  return (
    <Page title={office ? 'Booking calendar' : 'My lessons'} actions={office && <Button kind="primary" icon={Plus} onClick={() => setBooking(true)}>Book a lesson</Button>}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex items-center"><IconButton icon={ChevronLeft} label={view === 'day' ? 'Previous day' : 'Previous week'} onClick={() => setDate(addDays(date, -step))} /><IconButton icon={ChevronRight} label={view === 'day' ? 'Next day' : 'Next week'} onClick={() => setDate(addDays(date, step))} /></div>
        <h2 className="mr-auto text-[21px]">{view === 'day' ? fmtLong(noon(date)) : `${fmtDay(noon(from))} to ${fmtDay(noon(to))}`}</h2>
        <Button disabled={date === dateKey()} onClick={() => setDate(dateKey())}>Today</Button>
        <label><span className="sr-only">Go to date</span><input type="date" className="field" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
        {office && <Pick label="Instructor" any="All instructors" value={instructorId} onChange={setInstructorId} options={(instructors.data ?? []).map((i) => ({ value: i.id, label: i.user.name }))} />}
      </div>
      <div className="flex flex-wrap justify-between gap-x-6"><Tabs label="View" value={view} onChange={setView} tabs={[{ id: 'day', label: 'Day' }, { id: 'week', label: 'Week' }]} />{view === 'day' && office && <Tabs label="Arrange lanes" value={by} onChange={setBy} tabs={[{ id: 'instructor', label: 'By instructor' }, { id: 'vehicle', label: 'By vehicle' }]} />}</div>
      <Load query={q} rows={8}>{() => (view === 'day' ? (
        <Section flush className="pt-3" >{office ? (lanes?.length || rows.length ? <DayBoard bookings={rows} date={date} by={by} lanes={lanes} open={policy.data?.openMinute} close={policy.data?.closeMinute} onSelect={setOpen} /> : <Empty title="No lessons on this day" />) : <LessonList lessons={rows} who="learner" onSelect={setOpen} empty="No lessons on this day" />}</Section>
      ) : (
        <div className="panel grid overflow-hidden md:grid-cols-7">{Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => {
          const list = rows.filter((b) => dateKey(b.startAt) === d);
          return <section key={d} aria-label={fmtLong(noon(d))} className="min-w-0 border-line max-md:border-b md:border-r md:last:border-r-0"><h3 className={`border-b border-line px-2.5 py-2 text-[16px] ${d === dateKey() ? 'bg-signal' : 'bg-ground'}`}><button type="button" className="font-semibold hover:underline" onClick={() => { setDate(d); setView('day'); }}>{fmtDay(noon(d))}</button>{list.length > 0 && <span className="font-normal"> ({list.length})</span>}</h3>
            {list.length ? <ul className="max-h-[560px] overflow-y-auto p-1.5">{list.map((b) => <li key={b.id}><button type="button" onClick={() => setOpen(b.id)} className="w-full rounded px-1.5 py-1 text-left hover:bg-sign-tint"><span className="block text-[14px] text-muted">{fmtTime(b.startAt)}</span><span className="block truncate font-medium">{learnerName(b)}</span>{office && <span className="block truncate text-[14px] text-muted">{b.instructor.name}</span>}</button></li>)}</ul> : <p className="px-3 py-3 text-[15px] text-muted">No lessons</p>}</section>;
        })}</div>
      ))}</Load>
      {q.data && <p className="mt-3 text-[15px] text-muted">{plural(rows.length, 'lesson')} shown{view === 'week' ? ` for the week of ${fmtDate(noon(from))}` : ''}. Cancelled lessons are left out.{user.instructorId && ' Open a lesson to start it, complete it or add feedback.'}</p>}
      {open && <LessonDialog id={open} onClose={() => setOpen(null)} onChange={q.reload} />}
      {booking && <StaffBooking onClose={() => setBooking(false)} onDone={(b) => { setDate(dateKey(b.startAt)); q.reload(); }} />}
    </Page>
  );
}
