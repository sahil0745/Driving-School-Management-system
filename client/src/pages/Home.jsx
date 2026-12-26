import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useQuery } from '../lib/useQuery.js';
import { fmtDate, fmtDay, fmtWhen, inDays, money, plural, shortMoney } from '../lib/format.js';
import { Button, Empty, Figures, Load, Page, Section, Status, Tabs } from '../components/ui.jsx';
import { DayBoard } from '../components/DayBoard.jsx';
import { LessonDialog, StaffBooking } from '../components/bookings.jsx';
import { AiSource, BarList } from '../components/shared.jsx';
import { BarsPanel } from '../components/charts.jsx';

function TodayBoard({ lessons, reload }) {
  const [by, setBy] = useState('instructor');
  const [open, setOpen] = useState(null);
  return (
    <Section className="mb-5" flush title="On the road today" note={plural(lessons.filter((l) => !/CANCELLED/.test(l.status)).length, 'lesson')} actions={<div className="-mb-3"><Tabs label="Arrange lanes" value={by} onChange={setBy} tabs={[{ id: 'instructor', label: 'By instructor' }, { id: 'vehicle', label: 'By vehicle' }]} /></div>}>
      {lessons.some((l) => !/CANCELLED/.test(l.status)) ? <DayBoard bookings={lessons} by={by} onSelect={setOpen} /> : <Empty title="No lessons today">Bookings for today will appear here as lanes.</Empty>}
      {open && <LessonDialog id={open} onClose={() => setOpen(null)} onChange={reload} />}
    </Section>
  );
}
const Rows = ({ items, empty, render }) => (items.length ? <ul className="divide-y divide-line">{items.map((i) => <li key={i.id ?? i.learnerId ?? i.enrollmentId} className="flex items-center justify-between gap-3 px-5 py-2.5">{render(i)}</li>)}</ul> : <p className="px-5 pb-4 text-muted">{empty}</p>);
const Person = ({ to, name, sub }) => <span className="min-w-0"><Link to={to} className="font-semibold hover:underline">{name}</Link>{sub && <span className="block truncate text-[15px] text-muted">{sub}</span>}</span>;

const FollowUps = ({ rows }) => <Section title="Follow-ups due" flush><Rows items={rows} empty="No follow-ups due." render={(f) => <><Person to={`/enquiries/${f.id}`} name={f.name} sub={`${f.phone}, due ${fmtDate(f.followUpDate)}`} /><Status value={f.status} /></>} /></Section>;
const Tests = ({ rows }) => <Section title="RTO tests coming up" flush><Rows items={rows} empty="No tests booked." render={(t) => <><Person to={`/learners/${t.learnerId}`} name={t.name} sub={fmtWhen(t.appointmentAt)} /><Status value={t.status} /></>} /></Section>;
const Expiring = ({ rows }) => <Section title="Learner Licences to watch" flush><Rows items={rows} empty="Nothing expires in the next 30 days." render={(l) => <><Person to={`/learners/${l.learnerId}`} name={l.name} sub={fmtDate(l.expiryDate)} /><span className={`font-semibold ${l.days <= 7 ? 'text-plate-red' : 'text-caution'}`}>{l.days < 0 ? `Expired ${inDays(l.days)}` : inDays(l.days)}</span></>} /></Section>;
const Owed = ({ rows }) => <Section title="Largest balances owed" flush><Rows items={rows} empty="Everyone has paid in full." render={(o) => <><Person to={`/learners/${o.learnerId}`} name={o.name} sub={o.course} /><b className="font-semibold">{money(o.outstandingPaise)}</b></>} /></Section>;

export function OwnerHome() {
  const q = useQuery('/dashboard/owner');
  const s = useQuery('/dashboard/owner/summary');
  return (
    <Page title="Today at the school" actions={<><Button to="/finance">Finance</Button><Button to="/reports">Reports</Button></>}>
      <Load query={q} rows={8}>{(d) => {
        const off = d.vehicles.maintenance + d.vehicles.breakdown;
        return (
          <>
            <Figures items={[
              { label: 'Collected today', value: shortMoney(d.finance.dailyPaise), note: `${shortMoney(d.finance.weeklyPaise)} this week`, to: '/finance' },
              { label: 'Collected this month', value: shortMoney(d.finance.monthlyPaise), note: `${shortMoney(d.finance.expensesPaise)} spent` },
              { label: 'Still owed', value: shortMoney(d.finance.outstandingPaise), note: plural(d.finance.outstandingCount, 'account'), tone: d.finance.outstandingPaise ? 'warn' : '', to: '/finance' },
              { label: 'Active enrolments', value: d.activeEnrolments, note: `${d.upcoming} lessons booked`, to: '/enrolments' },
              { label: 'New enquiries', value: d.newEnquiries, note: `${d.conversion.percent}% become learners`, to: '/enquiries?status=NEW' },
              { label: 'Vehicles off the road', value: off, note: `${d.vehicles.active} running`, tone: off ? 'bad' : '', to: '/fleet' },
            ]} />
            <TodayBoard lessons={d.lessons} reload={q.reload} />
            <div className="grid items-start gap-5 lg:grid-cols-2">
              <Section title="The day in brief"><Load query={s} rows={3}>{(a) => <div className="space-y-2.5"><p className="text-[19px] font-semibold">{a.headline}</p><p>{a.summary}</p>{a.actions.length > 0 && <ul className="list-disc space-y-1 pl-5">{a.actions.map((x) => <li key={x}>{x}</li>)}</ul>}<AiSource source={a.source} /></div>}</Load></Section>
              <BarsPanel title="Money in and out" note="Last six months" rows={d.finance.trend.map((t) => ({ ...t, name: new Intl.DateTimeFormat('en-IN', { month: 'short' }).format(new Date(`${t.month}-15`)) }))} xKey="name" format={money} axis={shortMoney} series={[{ key: 'revenuePaise', label: 'Collected' }, { key: 'expensesPaise', label: 'Spent' }]} />
              <Section title="Instructor hours used" note="Teaching time as a share of rostered hours, last 7 days"><BarList max={100} rows={d.utilisation.map((u) => ({ label: u.name, value: u.percent, text: `${u.percent}%`, note: plural(u.lessons, 'lesson') }))} /></Section>
              <div className="grid gap-5"><Owed rows={d.finance.topOutstanding.slice(0, 5)} /><Tests rows={d.upcomingTests.slice(0, 5)} /></div>
              <FollowUps rows={d.followUps.slice(0, 6)} /><Expiring rows={d.expiringLicences.slice(0, 6)} />
            </div>
          </>
        );
      }}</Load>
    </Page>
  );
}

export function StaffHome() {
  const q = useQuery('/dashboard/staff');
  const [booking, setBooking] = useState(false);
  return (
    <Page title="Front desk" intro={fmtDay(new Date())} actions={<><Button to="/enquiries?new=1" icon={Plus}>New enquiry</Button><Button kind="primary" icon={Plus} onClick={() => setBooking(true)}>Book a lesson</Button></>}>
      <Load query={q} rows={8}>{(d) => (
        <>
          <Figures items={[
            { label: 'New enquiries', value: d.newEnquiries, note: `${d.followUps.length} follow-ups due`, to: '/enquiries?status=NEW' },
            { label: 'Lessons today', value: d.todayTotal, note: `${d.today.COMPLETED ?? 0} completed` },
            { label: 'Waiting to enrol', value: d.pendingRegistrations, note: 'Signed up, no course', to: '/learners?filter=no-enrolment' },
            { label: 'Papers incomplete', value: d.incompleteDocuments, note: 'Active learners', tone: d.incompleteDocuments ? 'warn' : '', to: '/learners?filter=incomplete-documents' },
            { label: 'Instructors in', value: `${d.instructors.available} of ${d.instructors.total}`, to: '/instructors' },
            { label: 'Vehicles off the road', value: d.vehicles.maintenance + d.vehicles.breakdown, tone: d.vehicles.breakdown ? 'bad' : '', to: '/fleet' },
          ]} />
          <TodayBoard lessons={d.lessons} reload={q.reload} />
          <div className="grid items-start gap-5 lg:grid-cols-2">
            <FollowUps rows={d.followUps} />
            <Section title="Trial lessons" flush><Rows items={d.trialList} empty="No trials booked." render={(t) => <><Person to={`/enquiries/${t.id}`} name={t.name} sub={t.phone} /><span>{fmtWhen(t.trialAt)}</span></>} /></Section>
            <Expiring rows={d.expiringLicences} /><Tests rows={d.upcomingTests} /><Owed rows={d.outstanding} />
          </div>
        </>
      )}</Load>
      {booking && <StaffBooking onClose={() => setBooking(false)} onDone={q.reload} />}
    </Page>
  );
}
