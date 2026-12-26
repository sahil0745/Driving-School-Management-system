import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarDays, CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { useQuery } from '../lib/useQuery.js';
import { useMedia, useSwipe } from '../lib/motion.js';
import { addDays, dateKey, fmtDay, fmtLong, plural, weekStart } from '../lib/format.js';
import { Block, Button, Empty, ErrorState, IconButton, Page, Pick, Plate, Segmented } from '../components/ui.jsx';
import { Agenda, DayStrip, LaneBoard, LaneHead, LessonLegend, TimeGrid, WeekMatrix, lanesOf, live, noon } from '../components/DayBoard.jsx';
import { LessonDialog, LessonList, StaffBooking } from '../components/bookings.jsx';

const VIEWS = [{ id: 'day', label: 'Day' }, { id: 'week', label: 'Week' }];
const BY = [{ id: 'instructor', label: 'By instructor' }, { id: 'vehicle', label: 'By vehicle' }];
const MANY = 10; // more columns than this, and the free ones move to a line of their own

const DateBox = ({ value, onChange, className = '' }) => <label className={className}><span className="sr-only">Go to date</span><input type="date" className="field" value={value} onChange={(e) => e.target.value && onChange(e.target.value)} /></label>;

/** Everyone or everything with no lesson that day, so the office sees at once who can take one. */
function FreeToday({ by, names }) {
  if (!names.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-divider px-5 py-3 text-[13.5px] sm:px-6"><h3 className="font-sans text-[13.5px] font-medium tracking-normal text-muted">Free all day</h3>
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-2">{names.map((n) => <li key={n}>{by === 'vehicle' ? <Plate className="text-[11px]">{n}</Plate> : <span className="font-medium">{n}</span>}</li>)}</ul></div>
  );
}

export default function Calendar() {
  const { can } = useAuth();
  const office = can('bookings.manage');
  const wide = useMedia('(min-width: 1024px)');
  const [params, setParams] = useSearchParams();
  const today = dateKey();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(params.get('date') ?? '') ? params.get('date') : today;
  const view = params.get('view') ?? (office ? 'day' : 'week');
  const by = params.get('by') === 'vehicle' ? 'vehicle' : 'instructor';
  const instructorId = office ? params.get('instructor') ?? '' : '';
  const set = (patch) => setParams((old) => { const next = new URLSearchParams(old); for (const [k, x] of Object.entries(patch)) if (x) next.set(k, x); else next.delete(k); return next; }, { replace: true });
  const go = (d) => set({ date: d === today ? '' : d });
  const swipe = useSwipe((n) => go(addDays(date, n)));
  const [open, setOpen] = useState(null);
  const [booking, setBooking] = useState(false);

  const monday = weekStart(date);
  const week = wide && view === 'week';
  const [from, to] = week ? [monday, addDays(monday, 6)] : [date, date];
  const q = useQuery('/bookings', { from, to, instructorId, limit: 500 });
  const dots = useQuery(wide ? null : '/bookings', { from: monday, to: addDays(monday, 6), instructorId, limit: 500 });
  const policy = useQuery('/bookings/policy');
  const instructors = useQuery(office ? '/instructors' : null);
  const vehicles = useQuery(office && by === 'vehicle' ? '/vehicles' : null);

  // Only show lessons that answer the dates on screen, never the previous day while the next one loads.
  const rows = (q.fresh ? q.data : []).filter(live);
  const names = instructorId ? [] : by === 'vehicle' ? (vehicles.data ?? []).filter((x) => x.status !== 'INACTIVE').map((x) => x.registrationNumber) : (instructors.data ?? []).filter((i) => i.user.isActive).map((i) => i.user.name);
  const lanes = lanesOf(by, names, rows);
  const busy = lanes.filter((l) => l.items.length);
  const shown = lanes.length > MANY ? busy : lanes;
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const step = week ? 7 : 1;
  const hours = { open: policy.data?.openMinute, close: policy.data?.closeMinute };
  const book = office && <Button kind="primary" icon={CalendarPlus} onClick={() => setBooking(true)}>Book a lesson</Button>;
  const filter = office && <Pick label="Instructor" any="All instructors" value={instructorId} onChange={(x) => set({ instructor: x })} options={(instructors.data ?? []).map((i) => ({ value: i.id, label: i.user.name }))} />;
  const none = <Empty icon={CalendarDays} title={week ? 'No lessons this week' : `No lessons on ${fmtLong(noon(date))}`} action={office && <Button icon={CalendarPlus} onClick={() => setBooking(true)}>Book a lesson</Button>}>{office ? 'Every instructor and vehicle is free.' : 'New bookings appear here on their own.'}</Empty>;
  const failed = q.error && !q.fresh;

  const board = () => {
    if (failed) return <ErrorState error={q.error} onRetry={q.reload} />;
    if (!q.fresh || (office && !instructors.data && !instructors.error) || (office && by === 'vehicle' && !vehicles.data && !vehicles.error)) return <div className="grid h-[calc(100dvh-318px)] min-h-[430px] grid-cols-6 gap-3 p-6" role="status" aria-label="Loading lessons">{Array.from({ length: 6 }, (_, i) => <Block key={i} className={i % 2 ? 'h-4/5' : 'h-full'} />)}</div>;
    if (!rows.length) return none;
    if (week && (!office || instructorId)) return <TimeGrid {...hours} min={122} onSelect={setOpen} columns={days.map((d) => { const items = rows.filter((b) => dateKey(b.startAt) === d); return { id: d, label: fmtLong(noon(d)), today: d === today, items, head: <button type="button" onClick={() => set({ date: d === today ? '' : d, view: 'day' })} aria-label={`Open ${fmtLong(noon(d))}`} className="-mx-1 rounded-lg px-1.5 py-0.5 text-left leading-tight hover:bg-silver"><b className={`block text-[14px] font-semibold ${d === today ? 'text-brand-text' : ''}`}>{fmtDay(noon(d))}</b><span className="text-[12.5px] text-muted">{items.length ? plural(items.length, 'lesson') : 'Free'}</span></button> }; })} />;
    if (week) return <WeekMatrix rows={lanes} days={days} by={by} onSelect={setOpen} onDay={(d) => set({ date: d === today ? '' : d, view: 'day' })} />;
    if (!office || (instructorId && by === 'instructor')) return <div className="min-h-[320px] border-t border-divider"><LessonList lessons={rows} who="learner" onSelect={setOpen} /></div>;
    if (by === 'vehicle') return <LaneBoard {...hours} tall by="vehicle" bookings={rows} date={date} lanes={shown.map((l) => l.name)} onSelect={setOpen} />;
    return <TimeGrid {...hours} min={96} onSelect={setOpen} columns={shown.map(({ name, items }) => ({ id: name, label: name, today: date === today, items, head: <LaneHead name={name} count={items.length} /> }))} />;
  };

  return (
    <Page title={office ? 'Booking calendar' : 'My lessons'} intro={q.fresh ? `${plural(rows.length, 'lesson')} ${week ? 'this week' : date === today ? 'today' : `on ${fmtDay(noon(date))}`}` : 'Loading lessons'} actions={office && <>{wide && filter}{book}</>}>
      {wide ? (
        <section aria-label="Schedule" className="card overflow-hidden">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 border-b border-line px-5 py-3">
            <div className="-ml-2 flex"><IconButton icon={ChevronLeft} label={week ? 'Previous week' : 'Previous day'} onClick={() => go(addDays(date, -step))} /><IconButton icon={ChevronRight} label={week ? 'Next week' : 'Next day'} onClick={() => go(addDays(date, step))} /></div>
            <h2 aria-live="polite" className="text-[20px]">{week ? `${fmtDay(noon(monday))} to ${fmtDay(noon(days[6]))}` : fmtLong(noon(date))}</h2>
            <Button small disabled={week ? days.includes(today) : date === today} onClick={() => go(today)}>Today</Button>
            <div className="ml-auto flex flex-wrap items-center gap-2.5"><DateBox value={date} onChange={go} className="w-[150px]" />{office && !(week && instructorId) && <Segmented label="Group lessons" value={by} onChange={(x) => set({ by: x === 'vehicle' ? x : '' })} tabs={BY} />}<Segmented label="View" value={view} onChange={(x) => set({ view: x })} tabs={VIEWS} /></div>
          </div>
          {board()}
          {q.fresh && rows.length > 0 && !week && office && !instructorId && lanes.length > MANY && <FreeToday by={by} names={lanes.filter((l) => !l.items.length).map((l) => l.name)} />}
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-divider px-5 py-3 sm:px-6"><LessonLegend now={date === today && !week} /><p className="text-[13.5px] text-muted">Cancelled lessons are left out</p></div>
        </section>
      ) : (
        <>
          <div className="mb-4 flex items-center gap-2"><h2 aria-live="polite" className="mr-auto text-[18px]">{date === today ? `Today, ${fmtDay(noon(date)).replace(/^\w+,?\s/, '')}` : fmtDay(noon(date))}</h2>{date !== today && <Button small onClick={() => go(today)}>Today</Button>}<DateBox value={date} onChange={go} className="w-[146px]" /></div>
          <DayStrip value={date} start={monday} onPick={go} counts={(d) => (dots.fresh ? dots.data : []).filter((b) => live(b) && dateKey(b.startAt) === d).length} />
          {filter && <div className="mt-3">{filter}</div>}
          <div key={date} className="fade mt-4 min-h-[300px]" {...swipe}>{failed ? <div className="card"><ErrorState error={q.error} onRetry={q.reload} /></div> : !q.fresh ? <div className="space-y-2.5" role="status" aria-label="Loading lessons">{[0, 1, 2].map((i) => <Block key={i} className="h-[118px]" />)}</div> : rows.length ? <Agenda lessons={rows} office={office} onSelect={setOpen} /> : <div className="card">{none}</div>}</div>
          <p className="mt-4 text-center text-[13.5px] text-muted">Swipe left or right to change the day. Cancelled lessons are left out.</p>
        </>
      )}
      {open && <LessonDialog id={open} onClose={() => setOpen(null)} onChange={() => { q.reload(); dots.reload(); }} />}
      {booking && <StaffBooking onClose={() => setBooking(false)} onDone={(b) => { go(dateKey(b.startAt)); q.reload(); dots.reload(); }} />}
    </Page>
  );
}
