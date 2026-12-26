import { lazy, Suspense, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, CalendarPlus, Car, ChartColumn, ChevronRight, CircleCheck, ClipboardList, FileWarning, IdCard, Inbox, IndianRupee, PhoneCall, Search, Sparkles, TrafficCone, UserPlus, Users, Wallet } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { useQuery } from '../lib/useQuery.js';
import { addDays, dateKey, fmtDate, fmtDay, fmtLong, fmtTime, fmtWhen, greeting, hours, inDays, label, minuteLabel, money, monthName, plural, shortMoney, weekdayOf } from '../lib/format.js';
import { Avatar, Block, BoardLoading, Button, Empty, Figure, Load, Meter, More, Page, Person, Plate, Ring, Section, Segmented, Spark, Status, Tabs } from '../components/ui.jsx';
import { Agenda, LaneBoard, learnerName, live } from '../components/DayBoard.jsx';
import { LessonDialog, LessonList, StaffBooking } from '../components/bookings.jsx';
import { AiSource, BarList } from '../components/shared.jsx';
import { RecordPayment } from '../components/account.jsx';
import { FindLearner } from '../components/Shell.jsx';

const BarsPanel = lazy(() => import('../components/charts.jsx').then((m) => ({ default: m.BarsPanel })));
const VIEWS = [{ id: 'instructor', label: 'By instructor' }, { id: 'vehicle', label: 'By vehicle' }];

/** The next three lessons today, in one line. */
function NextUp({ lessons, onSelect }) {
  const now = Date.now();
  const next = lessons.filter((l) => l.status === 'IN_PROGRESS' || (l.status === 'SCHEDULED' && new Date(l.endAt) > now)).slice(0, 3);
  if (!next.length) return <p className="mx-5 mb-4 flex items-center gap-2.5 rounded-control bg-surface-2 px-4 py-3 text-[14.5px] text-ink-2 sm:mx-6 dark:bg-silver/60"><CircleCheck className="size-[18px] text-good" aria-hidden />{lessons.length ? 'No more lessons to come today.' : 'Nothing is booked for today.'}</p>;
  return (
    <ul aria-label="Next lessons" className="mx-5 mb-4 grid grid-cols-1 gap-2.5 sm:mx-6 md:grid-cols-3">{next.map((l, i) => (
      <li key={l.id}><button type="button" onClick={() => onSelect(l.id)} className={`flex w-full items-center gap-3 rounded-control border px-3.5 py-2.5 text-left transition-colors duration-150 ${i === 0 ? 'border-vermilion/35 bg-brand-wash hover:border-vermilion' : 'border-line hover:border-line-strong hover:bg-surface-2'}`}>
        <span className={`w-[70px] shrink-0 font-semibold tabular-nums ${i === 0 ? 'text-brand-text' : ''}`}>{l.status === 'IN_PROGRESS' ? 'Now' : fmtTime(l.startAt)}</span><span className="min-w-0 leading-tight"><span className="block truncate text-[14.5px] font-semibold">{learnerName(l)}</span><span className="block truncate text-[13px] text-muted">with {l.instructor.name}</span></span>
      </button></li>
    ))}</ul>
  );
}

function TodayPanel({ lessons, reload, list, className, style }) {
  const [view, setView] = useState(list ? 'list' : 'instructor');
  const [open, setOpen] = useState(null);
  const shown = lessons.filter(live);
  const gone = lessons.length - shown.length;
  return (
    <Section title="Today’s lessons" note={`${plural(shown.length, 'lesson')}, ${shown.filter((l) => l.status === 'COMPLETED').length} done${gone ? `, ${gone} cancelled` : ''}`} flush className={className} style={style}
      actions={<><div className="max-md:hidden"><Segmented label="Arrange lessons" value={view} onChange={setView} tabs={list ? [{ id: 'list', label: 'List' }, ...VIEWS] : VIEWS} /></div><More to="/calendar">Full calendar</More></>}>
      <NextUp lessons={shown} onSelect={setOpen} />
      {shown.length > 0 && <>
        <div className="px-4 pb-3 md:hidden"><Agenda lessons={shown} onSelect={setOpen} office /></div>
        <div className="border-t border-divider max-md:hidden">{view === 'list' ? <LessonList lessons={shown} who="learner" onSelect={setOpen} note={(b) => `With ${b.instructor.name}`} /> : <div key={view} className="fade pb-3"><LaneBoard bookings={shown} by={view} onSelect={setOpen} /></div>}</div>
      </>}
      {open && <LessonDialog id={open} onClose={() => setOpen(null)} onChange={reload} />}
    </Section>
  );
}

/* ---------- Owner ---------- */
const TONE = { bad: 'bg-bad-soft text-bad', warn: 'bg-warn-soft text-warn', info: 'bg-steel-soft text-steel' };
/** One line per kind of problem, most urgent first. Kinds with nothing to do are left out. */
function attention(d) {
  const [exp, fu, test, owe] = [d.expiringLicences[0], d.followUps[0], d.upcomingTests[0], d.finance.topOutstanding[0]];
  const off = d.vehicles.maintenance + d.vehicles.breakdown;
  const urgent = d.expiringLicences.filter((l) => l.days <= 7).length;
  return [
    d.expiringLicences.length > 0 && { rank: urgent ? 0 : 2, tone: urgent ? 'bad' : 'warn', icon: IdCard, to: '/licences?view=expiring', title: `${plural(d.expiringLicences.length, 'licence')} to renew`, note: `${exp.name}, ${exp.days < 0 ? `expired ${inDays(exp.days)}` : `expires ${inDays(exp.days)}`}` },
    off > 0 && { rank: d.vehicles.breakdown ? 1 : 3, tone: d.vehicles.breakdown ? 'bad' : 'warn', icon: Car, to: '/fleet?show=off', title: `${plural(off, 'vehicle')} off the road`, note: [d.vehicles.breakdown && `${d.vehicles.breakdown} broken down`, d.vehicles.maintenance && `${d.vehicles.maintenance} in maintenance`].filter(Boolean).join(', ') },
    d.followUps.length > 0 && { rank: 4, tone: 'warn', icon: PhoneCall, to: '/enquiries?status=DUE', title: `${plural(d.followUps.length, 'follow-up')} due`, note: `${fu.name}, due ${fmtDate(fu.followUpDate)}` },
    d.finance.outstandingCount > 0 && { rank: 5, tone: 'warn', icon: Wallet, to: '/finance?tab=outstanding', title: `${money(d.finance.outstandingPaise)} still owed`, note: `Largest: ${owe.name}, ${money(owe.outstandingPaise)}` },
    d.upcomingTests.length > 0 && { rank: 6, tone: 'info', icon: TrafficCone, to: '/licences?view=tests', title: `${plural(d.upcomingTests.length, 'RTO test')} coming up`, note: `Next on ${fmtDay(test.appointmentAt)}` },
  ].filter(Boolean).sort((a, b) => a.rank - b.rank);
}
const Attention = ({ items }) => (items.length ? (
  <ul className="flex h-full flex-col divide-y divide-divider border-t border-divider">{items.map(({ icon: Icon, ...i }) => <li key={i.title} className="flex-1"><Link to={i.to} className="row-link group flex h-full min-h-[62px] items-center gap-3.5 px-5 py-2.5 sm:px-6"><span aria-hidden className={`grid size-10 shrink-0 place-items-center rounded-full ${TONE[i.tone]}`}><Icon className="size-[19px]" /></span><span className="min-w-0 flex-1 leading-snug"><span className="block font-semibold">{i.title}</span><span className="line-clamp-2 text-[13.5px] text-muted">{i.note}</span></span><ChevronRight className="size-4 text-muted transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden /></Link></li>)}</ul>
) : <Empty icon={CircleCheck} title="Nothing needs you right now">Licences, vehicles, follow-ups and balances are all in order.</Empty>);

function MoneyCard({ f, className }) {
  const months = f.trend.map((t) => monthName(t.month));
  return (
    <section aria-label="Money this month" className={`on-graphite graphite flex flex-col justify-between gap-5 p-6 ${className}`}>
      <div><h2 className="flex items-center gap-2 font-sans text-[14.5px] font-medium tracking-normal text-on-dark"><IndianRupee className="size-4 text-accent" aria-hidden />Collected this month</h2><p className="mt-1.5 font-display text-[38px] leading-none font-bold tracking-[-0.035em] tabular-nums">{money(f.monthlyPaise)}</p></div>
      <Spark values={f.trend.map((t) => t.revenuePaise)} labels={months} className="h-11" />
      <dl className="grid grid-cols-2 gap-4 border-t border-white/12 pt-4 text-[13.5px]"><div><dt className="text-on-dark-2">Spent</dt><dd className="mt-0.5 text-[19px] font-semibold tabular-nums">{money(f.expensesPaise)}</dd></div><div><dt className="text-on-dark-2">{f.netPaise < 0 ? 'Short by' : 'Left after costs'}</dt><dd className={`mt-0.5 text-[19px] font-semibold tabular-nums ${f.netPaise < 0 ? 'text-accent' : ''}`}>{money(Math.abs(f.netPaise))}</dd></div></dl>
    </section>
  );
}

/** How busy each instructor was, against the hours they were rostered. */
function Workload({ rows, className }) {
  const today = dateKey();
  const taught = useQuery('/bookings', { from: addDays(today, -7), to: addDays(today, -1), status: 'COMPLETED', limit: 500 });
  const time = useMemo(() => { const m = {}; for (const b of taught.data ?? []) m[b.instructor.id] = (m[b.instructor.id] ?? 0) + (new Date(b.endAt) - new Date(b.startAt)) / 60_000; return m; }, [taught.data]);
  const total = Object.values(time).reduce((a, b) => a + b, 0);
  return (
    <Section title="Instructor workload" note={`Last 7 days${taught.data ? `, ${hours(total)} taught in all` : ''}`} actions={<More to="/instructors">Instructors</More>} className={className}>
      {rows.length ? <><div aria-hidden className="mb-1 grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_64px] gap-5 text-[13px] text-muted max-sm:hidden"><span>Instructor</span><span>Share of rostered hours</span><span className="text-right">Taught</span></div>
        <ul>{rows.map((u) => <li key={u.id} className="grid min-h-[50px] grid-cols-[minmax(0,1fr)_40px_52px] items-center gap-x-3 gap-y-2 border-t border-divider py-2.5 sm:py-2 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_64px] sm:gap-x-5"><Person name={u.name} note={plural(u.lessons, 'lesson')} size="size-9 text-[13px] max-2xs:hidden" /><span className="flex items-center gap-3 max-sm:contents"><Meter value={u.percent} label={`${u.name}, share of rostered hours`} tone="ink" className="h-1.5 max-sm:order-last max-sm:col-span-3" /><b className="w-10 shrink-0 text-right text-[14px] tabular-nums">{u.percent}%</b></span><span className="text-right text-[14.5px] font-semibold tabular-nums">{taught.data ? hours(time[u.id] ?? 0) : <span className="skeleton inline-block h-4 w-10" />}</span></li>)}</ul></> : <Empty tight icon={Users} title="No active instructors" />}
    </Section>
  );
}
function Conversion({ c, sources, className }) {
  const rows = sources.filter((s) => s.total > 0).sort((a, b) => b.total - a.total);
  return (
    <Section title="Enquiries to learners" note="All enquiries so far" actions={<More to="/reports">Reports</More>} className={className}>
      <div className="flex flex-wrap items-center gap-x-7 gap-y-5"><Ring value={c.converted} max={c.total} label="Enquiries that became learners" size={124}><span className="block font-display text-[27px] leading-none font-bold tracking-[-0.03em]">{c.percent}%</span><span className="mt-1 block text-[12.5px] text-muted">{c.converted} of {c.total}</span></Ring>
        <BarList className="min-w-[180px] flex-1 space-y-2.5" rows={rows.map((s) => ({ label: label(s.source), value: s.total ? (s.converted / s.total) * 100 : 0, text: `${s.converted} of ${s.total}` }))} max={100} /></div>
    </Section>
  );
}
function Insights({ query, style, className = '' }) {
  return (
    <section aria-label="The day in brief" className={`on-graphite graphite p-6 sm:p-8 ${className}`} style={style}><Load query={query} skeleton={<div role="status" aria-label="Writing the summary" className="grid gap-4 opacity-20"><div className="skeleton h-7 w-2/3" /><div className="skeleton h-4 w-full" /><div className="skeleton h-4 w-4/5" /></div>}>{(a) => (
      <div className="grid grid-cols-1 gap-x-12 gap-y-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex flex-col"><p className="flex items-center gap-2.5 text-[14.5px] font-medium text-on-dark"><span aria-hidden className="grid size-8 place-items-center rounded-full bg-white/10"><Sparkles className="size-4 text-accent" /></span>The day in brief</p><h2 className="mt-4 text-[24px] sm:text-[27px]">{a.headline}</h2><p className="mt-2.5 max-w-[60ch] text-on-dark">{a.summary}</p><div className="mt-auto pt-6"><AiSource source={a.source} dark /></div></div>
        {a.actions.length > 0 && <div><h3 className="font-sans text-[14.5px] font-medium tracking-normal text-on-dark">Worth doing next</h3><ol className="mt-3">{a.actions.map((x, i) => <li key={x} className="flex items-center gap-4 border-t border-white/12 py-3.5"><span aria-hidden className="w-5 font-display text-[19px] font-bold text-accent">{i + 1}</span><span className="font-medium">{x}</span></li>)}</ol></div>}
      </div>
    )}</Load></section>
  );
}

export function OwnerHome() {
  const { user } = useAuth();
  const q = useQuery('/dashboard/owner');
  const s = useQuery('/dashboard/owner/summary');
  const [booking, setBooking] = useState(false);
  return (
    <Page title={`${greeting()}, ${user.name.split(' ')[0]}`} name="Dashboard" intro="Here’s what’s happening at your school today." actions={<><Button to="/reports" icon={ChartColumn}>View reports</Button><Button to="/finance" icon={Wallet}>Open finance</Button><Button kind="primary" icon={CalendarPlus} onClick={() => setBooking(true)}>Book a lesson</Button></>}>
      <Load query={q} skeleton={<BoardLoading />}>{(d) => (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 xl:gap-6">
          <MoneyCard f={d.finance} className="rise lg:col-span-4" />
          <dl className="card rise grid grid-cols-2 overflow-hidden lg:col-span-8" style={{ '--i': 1 }}>
            {[
              { label: 'Collected today', value: money(d.finance.dailyPaise), note: `${money(d.finance.weeklyPaise)} this week`, icon: IndianRupee, to: '/finance?tab=payments' },
              { label: 'Outstanding payments', value: money(d.finance.outstandingPaise), note: `Across ${plural(d.finance.outstandingCount, 'account')}`, icon: Wallet, to: '/finance?tab=outstanding' },
              { label: 'Active enrolments', value: d.activeEnrolments, note: `${plural(d.upcoming, 'lesson')} booked ahead`, icon: ClipboardList, to: '/enrolments' },
              { label: 'New enquiries', value: d.newEnquiries, note: 'Not contacted yet', icon: Inbox, to: '/enquiries?status=NEW' },
            ].map((x) => <Figure key={x.label} {...x} className="-mb-px -ml-px flex flex-col justify-center border-b border-l border-divider sm:px-7" />)}
          </dl>
          <div className="rise grid lg:col-span-8" style={{ '--i': 2 }}><Suspense fallback={<Block className="h-[400px]" />}><BarsPanel title="Money in and out" note="Last six months" rows={d.finance.trend.map((t) => ({ ...t, month: monthName(t.month) }))} xKey="month" format={money} axis={shortMoney} series={[{ key: 'revenuePaise', label: 'Collected' }, { key: 'expensesPaise', label: 'Spent' }]} /></Suspense></div>
          <Section title="Needs attention" flush className="rise lg:col-span-4" style={{ '--i': 3 }}><Attention items={attention(d)} /></Section>
          <TodayPanel lessons={d.lessons} reload={q.reload} className="rise lg:col-span-12" style={{ '--i': 4 }} />
          <Workload rows={d.utilisation} className="lg:col-span-7" />
          <div className="grid content-start gap-5 lg:col-span-5 xl:gap-6">
            <Conversion c={d.conversion} sources={d.sources} />
            <Section title="RTO tests coming up" flush actions={<More to="/licences?view=tests">All tests</More>}><Rows items={d.upcomingTests.slice(0, 4)} empty="No tests booked." icon={TrafficCone} render={(t) => <><Person to={`/learners/${t.learnerId}`} name={t.name} note={fmtWhen(t.appointmentAt)} size="size-9 text-[13px] max-2xs:hidden" /><Status value={t.status} /></>} />
              {d.firstAttempt.tried > 0 && <p className="border-t border-divider px-5 pt-3 pb-2.5 text-[14px] text-muted sm:px-6"><b className="text-ink">{d.firstAttempt.percent}%</b> pass on the first attempt ({d.firstAttempt.passed} of {d.firstAttempt.tried})</p>}</Section>
          </div>
          <Insights query={s} className="lg:col-span-12" />
        </div>
      )}</Load>
      {booking && <StaffBooking onClose={() => setBooking(false)} onDone={q.reload} />}
    </Page>
  );
}

const Rows = ({ items, empty, icon, render }) => (items.length ? <ul className="divide-y divide-divider border-t border-divider">{items.map((i) => <li key={i.id ?? i.learnerId ?? i.enrollmentId} className="flex min-h-[60px] items-center justify-between gap-3 px-5 py-2 sm:px-6">{render(i)}</li>)}</ul> : <Empty tight icon={icon} title={empty} />);

/* ---------- Office staff ---------- */
function QuickActions({ onBook, onFind, onPay }) {
  const { can } = useAuth();
  const items = [
    { text: 'New enquiry', note: 'Call, visit or message', icon: UserPlus, to: '/enquiries?new=1' }, { text: 'Book a lesson', note: 'Pick a learner and time', icon: CalendarPlus, on: onBook, main: true },
    { text: 'Find a learner', note: 'By name, phone or email', icon: Search, on: onFind }, can('payments.record') && { text: 'Record a payment', note: 'Cash, UPI, card or bank', icon: IndianRupee, on: onPay },
  ].filter(Boolean);
  return (
    <ul className="on-graphite graphite rise mb-5 grid grid-cols-2 overflow-hidden lg:grid-cols-4 xl:mb-6">{items.map(({ icon: Icon, ...i }, n) => {
      const inner = <><span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-full transition-colors duration-200 ${i.main ? 'bg-accent text-carbon' : 'bg-white/10 text-white group-hover:bg-white/18'}`}><Icon className="size-5" /></span><span className="min-w-0 leading-tight"><span className="block font-semibold">{i.text}</span><span className="mt-0.5 block text-[13px] text-on-dark-2 max-sm:hidden">{i.note}</span></span></>;
      const cls = 'group flex size-full min-h-[84px] items-center gap-3.5 px-4 py-4 text-left text-white transition-colors duration-150 hover:bg-white/5 focus-visible:-outline-offset-4 sm:px-5 max-sm:flex-col max-sm:items-start max-sm:gap-2.5';
      return <li key={i.text} className={`border-white/10 ${n % 2 ? 'max-lg:border-l' : ''} ${n > 1 ? 'max-lg:border-t' : ''} ${n ? 'lg:border-l' : ''}`}>{i.to ? <Link to={i.to} className={cls}>{inner}</Link> : <button type="button" onClick={i.on} className={cls}>{inner}</button>}</li>;
    })}</ul>
  );
}
/** Where each instructor stands right now, from shifts, approved leave and today's lessons. */
function teachingToday(people, lessons) {
  const now = Date.now(); const day = weekdayOf();
  return people.filter((i) => i.user.isActive).map((i) => {
    const mine = lessons.filter((l) => l.instructor.id === i.id && live(l));
    const away = i.leaves.find((l) => l.status === 'APPROVED' && new Date(l.startAt) <= now && new Date(l.endAt) > now);
    const shifts = i.shifts.filter((s) => s.weekday === day).sort((a, b) => a.startMinute - b.startMinute);
    const busy = mine.find((l) => l.status === 'IN_PROGRESS' || (l.status === 'SCHEDULED' && new Date(l.startAt) <= now && new Date(l.endAt) > now));
    const base = { id: i.id, name: i.user.name, count: mine.length, shift: shifts.map((s) => `${minuteLabel(s.startMinute)} to ${minuteLabel(s.endMinute)}`).join(', ') };
    if (away) return { ...base, rank: 3, tone: 'warn', state: 'On leave', shift: `Back ${fmtWhen(away.endAt)}` };
    if (!shifts.length) return { ...base, rank: 2, tone: 'idle', state: 'Day off', shift: 'No shift today' };
    return busy ? { ...base, rank: 0, tone: 'info', state: `Teaching until ${fmtTime(busy.endAt)}` } : { ...base, rank: 1, tone: 'good', state: 'On today' };
  }).sort((a, b) => a.rank - b.rank || b.count - a.count);
}
const DOT = { good: 'bg-good', info: 'bg-steel', warn: 'bg-warn', idle: 'bg-line-strong', bad: 'bg-bad' };
function InstructorsToday({ lessons }) {
  const q = useQuery('/instructors');
  return (
    <Section title="Instructors today" flush actions={<More to="/instructors">All instructors</More>}><Load query={q} rows={4}>{(people) => (
      <ul className="divide-y divide-divider border-t border-divider">{teachingToday(people, lessons).slice(0, 10).map((i) => <li key={i.id} className="flex min-h-[58px] items-center gap-3 px-5 py-2 sm:px-6"><span className="relative"><Avatar name={i.name} className="size-9 text-[13px]" /><span aria-hidden className={`absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-surface ${DOT[i.tone]}`} /></span><span className="min-w-0 flex-1 leading-snug"><span className="block truncate font-semibold">{i.name}</span><span className="block truncate text-[13.5px] text-muted">{i.state}, {i.shift.charAt(0).toLowerCase() + i.shift.slice(1)}</span></span><span className="text-[13.5px] whitespace-nowrap text-muted">{plural(i.count, 'lesson')}</span></li>)}</ul>
    )}</Load></Section>
  );
}
function VehiclesToday() {
  const q = useQuery('/vehicles');
  return (
    <Section title="Vehicles" actions={<More to="/fleet">Fleet</More>}><Load query={q} rows={3}>{(all) => {
      const fleet = all.filter((x) => x.status !== 'INACTIVE');
      const by = (s) => fleet.filter((x) => x.status === s);
      const [ready, repair, broken] = [by('ACTIVE'), by('MAINTENANCE'), by('BREAKDOWN')];
      const due = fleet.flatMap((x) => x.deadlines.map((t) => ({ ...t, vehicle: x }))).sort((a, b) => a.days - b.days).slice(0, 9 - Math.min(4, repair.length + broken.length));
      return (
        <>
          <p className="flex items-baseline gap-2"><b className="font-display text-[30px] leading-none font-bold tracking-[-0.03em]">{ready.length}</b><span className="text-ink-2">of {fleet.length} ready to drive</span></p>
          <div aria-hidden className="mt-3.5 flex h-2.5 gap-[3px] overflow-hidden rounded-full">{[[ready, 'bg-good'], [repair, 'bg-warn'], [broken, 'bg-bad']].filter(([l]) => l.length).map(([l, c]) => <span key={c} className={`grow-x h-full rounded-[3px] ${c}`} style={{ flexGrow: l.length }} />)}</div>
          <ul className="mt-4 divide-y divide-divider border-t border-divider">
            {[...broken, ...repair].map((x) => <li key={x.id} className="flex min-h-[52px] items-center justify-between gap-3 py-2"><Link to={`/fleet/${x.id}`} aria-label={`${x.registrationNumber}, ${x.model}`}><Plate className="text-[12.5px]">{x.registrationNumber}</Plate></Link><Status value={x.status} /></li>)}
            {due.map((t) => <li key={t.vehicle.id + t.kind} className="flex min-h-[52px] items-center justify-between gap-3 py-2"><Link to={`/fleet/${t.vehicle.id}`} aria-label={`${t.vehicle.registrationNumber}, ${t.vehicle.model}`}><Plate className="text-[12.5px]">{t.vehicle.registrationNumber}</Plate></Link><span className={`text-right text-[13.5px] ${t.days <= 7 ? 'font-semibold text-bad' : 'text-ink-2'}`}>{DUE[t.kind] ?? label(t.kind)} {inDays(t.days)}</span></li>)}
          </ul>
          {!due.length && !broken.length && !repair.length && <p className="mt-4 text-[14.5px] text-muted">No repairs or renewals are due soon.</p>}
        </>
      );
    }}</Load></Section>
  );
}
const DUE = { nextServiceDate: 'Service', insuranceExpiry: 'Insurance', pollutionExpiry: 'PUC', fitnessExpiry: 'Fitness' };

function Schedule({ d, reload }) {
  const [tab, setTab] = useState('today');
  const [open, setOpen] = useState(null);
  const day = dateKey();
  const ahead = useQuery(tab === 'ahead' ? '/bookings' : null, { from: addDays(day, 1), to: addDays(day, 7), status: 'SCHEDULED', limit: 12 });
  return (
    <div className="flex min-w-0 flex-col lg:col-span-8 [&>section]:flex-1">
      <Tabs className="mb-4" label="Schedule" value={tab} onChange={setTab} tabs={[{ id: 'today', label: 'Today', count: d.lessons.filter(live).length }, { id: 'ahead', label: 'Next 7 days' }, { id: 'trials', label: 'Trial lessons', count: d.trialList.length }]} />
      {tab === 'today' && <TodayPanel list lessons={d.lessons} reload={reload} />}
      {tab === 'ahead' && <Section title="Next 7 days" note="The first 12 lessons" flush className="fade" actions={<More to="/calendar">Full calendar</More>}><Load query={ahead} rows={6}>{(rows) => <div className="border-t border-divider"><LessonList lessons={rows} who="learner" showDate onSelect={setOpen} note={(b) => `With ${b.instructor.name}`} empty="No lessons booked yet" /></div>}</Load></Section>}
      {tab === 'trials' && <Section title="Trial lessons" note="People trying a lesson before they enrol" flush className="fade"><Rows items={d.trialList} icon={CalendarDays} empty="No trial lessons booked" render={(t) => <><Person to={`/enquiries/${t.id}`} name={t.name} note={t.phone} /><b className="text-[14.5px]">{fmtWhen(t.trialAt)}</b></>} /></Section>}
      {open && <LessonDialog id={open} onClose={() => setOpen(null)} onChange={() => { ahead.reload(); reload(); }} />}
    </div>
  );
}
function Tasks({ d }) {
  return (
    <Section title="To do" note="Oldest first" flush className="h-fit lg:col-span-4">
      <h3 className="flex items-center gap-2 border-t border-divider bg-surface-2 px-5 py-2 font-sans text-[13.5px] font-semibold tracking-normal text-ink-2 sm:px-6"><PhoneCall className="size-4" aria-hidden />Follow-ups due<span className="ml-auto">{d.followUps.length}</span></h3>
      {d.followUps.length ? <ul className="divide-y divide-divider">{d.followUps.slice(0, 5).map((f) => <li key={f.id} className="flex min-h-[58px] items-center gap-3 px-5 py-2 sm:px-6"><span className="min-w-0 flex-1 leading-snug"><Link to={`/enquiries/${f.id}`} className="-my-2 block truncate py-2 font-semibold hover:text-brand-text">{f.name}</Link><span className="block truncate text-[13.5px] text-muted">{label(f.status)}, due {fmtDate(f.followUpDate)}</span></span><a href={`tel:${f.phone}`} aria-label={`Call ${f.name}`} title={f.phone} className="grid size-10 place-items-center rounded-full bg-brand-soft text-brand-text transition-colors hover:bg-brand hover:text-on-brand max-lg:size-11"><PhoneCall className="size-[18px]" aria-hidden /></a></li>)}</ul> : <p className="px-5 py-3.5 text-[14.5px] text-muted sm:px-6">Nobody is waiting for a call.</p>}
      {d.followUps.length > 5 && <p className="px-5 pb-2 sm:px-6"><More to="/enquiries?status=DUE">All {d.followUps.length} follow-ups</More></p>}
      <h3 className="flex items-center gap-2 border-t border-divider bg-surface-2 px-5 py-2 font-sans text-[13.5px] font-semibold tracking-normal text-ink-2 sm:px-6"><IdCard className="size-4" aria-hidden />Licences expiring<span className="ml-auto">{d.expiringLicences.length}</span></h3>
      {d.expiringLicences.length ? <ul className="divide-y divide-divider">{d.expiringLicences.slice(0, 5).map((l) => <li key={l.learnerId} className="flex min-h-[52px] items-center justify-between gap-3 px-5 py-2 sm:px-6"><Link to={`/learners/${l.learnerId}`} className="-my-2 min-w-0 truncate py-2 font-semibold hover:text-brand-text">{l.name}</Link><span className={`text-[14px] font-medium whitespace-nowrap ${l.days <= 7 ? 'text-bad' : 'text-warn'}`}>{l.days < 0 ? `Expired ${inDays(l.days)}` : inDays(l.days)}</span></li>)}</ul> : <p className="px-5 py-3.5 text-[14.5px] text-muted sm:px-6">Nothing expires in the next 30 days.</p>}
    </Section>
  );
}

export function StaffHome() {
  const { user } = useAuth();
  const q = useQuery('/dashboard/staff');
  const [mode, setMode] = useState(null);
  return (
    <Page title={`${greeting()}, ${user.name.split(' ')[0]}`} name="Dashboard" intro={fmtLong(new Date())}>
      <QuickActions onBook={() => setMode('book')} onFind={() => setMode('find')} onPay={() => setMode('pay')} />
      <Load query={q} skeleton={<BoardLoading />}>{(d) => (
        <>
          <dl className="card rise mb-5 grid grid-cols-2 overflow-hidden lg:grid-cols-4 xl:mb-6" style={{ '--i': 1 }}>
            {[
              { label: 'Lessons today', value: d.todayTotal, note: `${d.today.COMPLETED ?? 0} completed`, icon: CalendarDays, to: '/calendar' },
              { label: 'New enquiries', value: d.newEnquiries, note: 'Not contacted yet', icon: Inbox, to: '/enquiries?status=NEW' },
              { label: 'Waiting to enrol', value: d.pendingRegistrations, note: 'Signed up, no course', icon: UserPlus, to: '/learners?filter=no-enrolment' },
              { label: 'Missing documents', value: d.incompleteDocuments, note: 'Active learners', icon: FileWarning, tone: d.incompleteDocuments ? 'warn' : '', to: '/learners?filter=incomplete-documents' },
            ].map((x) => <Figure key={x.label} {...x} className="-mb-px -ml-px border-b border-l border-divider sm:px-6" />)}
          </dl>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 xl:gap-6"><Schedule d={d} reload={q.reload} /><Tasks d={d} /></div>
          <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2 xl:mt-6 xl:grid-cols-3 xl:gap-6">
            <InstructorsToday lessons={d.lessons} /><VehiclesToday />
            <div className="grid grid-cols-1 content-start gap-5 md:max-xl:col-span-2 md:max-xl:grid-cols-2 xl:gap-6">
              <Section title="Balances owed" flush actions={<More to="/finance?tab=outstanding">All</More>}><Rows items={d.outstanding.slice(0, 4)} icon={Wallet} empty="Everyone has paid in full" render={(o) => <><Person to={`/learners/${o.learnerId}`} name={o.name} note={o.course} size="size-9 text-[13px]" /><b className="tabular-nums">{money(o.outstandingPaise)}</b></>} /></Section>
              <Section title="RTO tests" flush actions={<More to="/licences?view=tests">All</More>}><Rows items={d.upcomingTests.slice(0, 3)} icon={TrafficCone} empty="No tests booked" render={(t) => <><span className="min-w-0 leading-snug"><Link to={`/learners/${t.learnerId}`} className="-my-2 block truncate py-2 font-semibold hover:text-brand-text">{t.name}</Link><span className="block text-[13.5px] text-muted">{fmtWhen(t.appointmentAt)}</span></span><Status value={t.status} /></>} /></Section>
            </div>
          </div>
        </>
      )}</Load>
      {mode === 'book' && <StaffBooking onClose={() => setMode(null)} onDone={q.reload} />}
      {mode === 'find' && <FindLearner onClose={() => setMode(null)} />}
      {mode === 'pay' && <RecordPayment onClose={() => setMode(null)} onDone={q.reload} />}
    </Page>
  );
}
