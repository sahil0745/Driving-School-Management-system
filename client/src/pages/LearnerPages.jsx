import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, CalendarPlus, ChevronRight, FileWarning, IdCard, ListChecks, MapPin, MessageSquareText, Pencil, UserRound, Wallet } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useQuery } from '../lib/useQuery.js';
import { addDays, dateKey, fmtDate, fmtDay, fmtLong, fmtRange, greeting, inDays, label, money, plural } from '../lib/format.js';
import { Avatar, Block, BoardLoading, Button, Empty, Load, Loading, Meter, More, Page, Plate, Section, Status, Tabs } from '../components/ui.jsx';
import { FormModal, v } from '../components/Form.jsx';
import { useFeedback } from '../components/feedback.jsx';
import { LessonDialog, LessonFeedback, LessonList, SlotDialog } from '../components/bookings.jsx';
import { Documents } from '../components/shared.jsx';
import { Attempts, FeedbackTimeline, JourneyPanel, LessonBar, LessonRing, LicenceLine, PracticePanel, ProgressView, ReadinessDial, ReadinessPanel, SkillsPanel, UpcomingRead } from '../components/progress.jsx';
import { Account } from '../components/account.jsx';
import { LicencePanel } from '../components/licence.jsx';
import { CarPhoto, VehicleArt } from '../components/vehicles.jsx';

const active = (l) => l?.enrollments.find((e) => e.status === 'ACTIVE');
const useMe = () => { const { user } = useAuth(); return useQuery(`/learners/${user.learnerId}`); };

/** The road behind the car. It is drawn once, when the page opens. */
const WAY = 'M430 400C520 330 520 236 640 196S820 150 880 96 980 20 1090 6';
const Route = ({ className = '' }) => (
  <svg viewBox="0 0 1040 370" className={`absolute inset-x-0 bottom-0 h-[232px] w-full sm:h-[310px] lg:inset-0 lg:h-full ${className}`} preserveAspectRatio="xMaxYMid slice" aria-hidden>
    <path d={WAY} fill="none" stroke="#fff" strokeOpacity=".055" strokeWidth="74" />
    <path d={WAY} fill="none" stroke="var(--accent)" strokeWidth="3.500" strokeLinecap="round" pathLength="1" className="draw" style={{ '--t': '1100ms', '--d': 150 }} />
  </svg>
);
function NextLesson({ user, next, balance, ready, onBook, onOpen }) {
  const can = balance?.bookable > 0;
  return (
    <section aria-label="Your next lesson" className="on-graphite graphite rise relative overflow-hidden">
      <Route />
      <div className="relative grid grid-cols-1 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]">
        <div className="relative z-10 p-6 sm:p-9">
          <h1 className="font-sans text-[16px] font-medium tracking-normal text-on-dark">{greeting()}, {user.name.split(' ')[0]}</h1>
          {!ready ? <div className="mt-4 space-y-3 opacity-20"><div className="skeleton h-9 w-72 max-w-full" /><div className="skeleton h-5 w-56" /></div> : next ? <>
            <p className="mt-3 text-[15px] text-accent">Your next lesson</p>
            <p className="mt-0.5 font-display text-[32px] leading-[1.12] font-bold tracking-[-0.03em] text-balance sm:text-[42px]">{fmtLong(next.startAt)}</p>
            <p className="mt-2 text-[18px]">{fmtRange(next.startAt, next.endAt)}</p>
            <ul className="mt-5 flex flex-wrap gap-x-7 gap-y-2.5 text-[15px] text-on-dark"><li className="flex items-center gap-2"><UserRound className="size-[18px] text-on-dark-2" aria-hidden />{next.instructor.name}</li><li className="flex items-center gap-2"><MapPin className="size-[18px] text-on-dark-2" aria-hidden />{next.pickupLocation ? `Pickup: ${next.pickupLocation}` : 'Meet at the school'}</li></ul>
            <div className="mt-7 flex flex-wrap gap-3">{can && <Button kind="primary" icon={CalendarPlus} onClick={onBook}>Book another lesson</Button>}<Button kind="glass" trail={ChevronRight} onClick={() => onOpen(next.id)}>View this lesson</Button></div>
          </> : <>
            <p className="mt-3 max-w-[16ch] font-display text-[32px] leading-[1.12] font-bold tracking-[-0.03em] sm:text-[42px]">{can ? 'Ready for your next lesson?' : 'All your lessons are used'}</p>
            <p className="mt-2.5 max-w-[42ch] text-[16px] text-on-dark">{can ? `You have ${plural(balance.bookable, 'lesson')} left to book. Pick a day and a time that suits you.` : 'Ask the office about extra lessons before your test.'}</p>
            <div className="mt-7">{can ? <Button kind="primary" icon={CalendarPlus} onClick={onBook}>Book a lesson</Button> : <Button kind="glass" to="/my-progress" trail={ChevronRight}>See your progress</Button>}</div>
          </>}
        </div>
        <div className="relative min-h-[214px] max-lg:-mt-4 sm:min-h-[290px]"><CarPhoto eager sizes="(min-width: 1024px) 560px, 92vw" className="arrive absolute right-[1%] bottom-[14%] w-[98%] max-w-[600px] lg:w-[108%]" />{next && <p className="absolute right-5 bottom-4 left-5 flex items-center justify-end gap-3 text-[13px] leading-tight text-on-dark-2 sm:right-7 sm:bottom-6"><span className="max-2xs:max-w-[72px]">Picture for illustration</span><Plate className="text-[15px] sm:text-[16px]">{next.vehicle.registrationNumber}</Plate></p>}</div>
      </div>
    </section>
  );
}

/** Lessons, readiness and money, each shown in the way that suits it. */
function Overview({ e, progress, owed, paid }) {
  const b = e.balance;
  return (
    <section aria-label="Your course at a glance" className="card rise grid grid-cols-1 gap-y-7 p-5 sm:p-7 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1.4fr)_minmax(0,0.9fr)] lg:divide-x lg:divide-divider" style={{ '--i': 1 }}>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-6 gap-y-4 lg:pr-7"><div className="sm:row-span-2"><LessonRing balance={b} size={120} /></div><div className="sm:self-end"><h2 className="text-[19px]">{e.course.name}</h2><p className="mt-0.5 text-[14.5px] text-muted">{plural(b.remaining, 'lesson')} remaining</p></div><LessonBar balance={b} className="max-sm:col-span-2 sm:self-start" /></div>
      <div className="flex items-center gap-6 lg:px-7">{progress ? <><ReadinessDial readiness={progress.readiness} size={116} /><div className="min-w-0"><h2 className="text-[17px]">Test readiness</h2><p className="mt-1 text-[14px] text-muted">{progress.readiness.ready ? 'Every step is met. Talk to the office about your RTO test.' : `Next: ${progress.readiness.criteria.find((c) => !c.met).label.replace(/^./, (c) => c.toLowerCase())}`}</p><p className="mt-1"><More to="/my-progress">See the steps</More></p></div></> : <Block className="h-28 w-full" />}</div>
      <div className="self-center lg:pl-7"><h2 className="flex items-center justify-between gap-3 text-[17px]">Fees<More to="/my-payments">Details</More></h2><p className={`mt-1.5 font-display text-[28px] leading-tight font-bold tracking-[-0.03em] tabular-nums ${owed > 0 ? '' : 'text-good'}`}>{owed > 0 ? money(owed) : 'Paid in full'}</p>{owed > 0 && <p className="text-[14px] text-muted">left to pay</p>}<Meter value={paid} max={Math.max(paid + Math.max(owed, 0), 1)} tone="good" label="Paid so far" className="mt-3 h-2" /><p className="mt-2 text-[13.5px] text-muted">{money(paid)} paid</p></div>
    </section>
  );
}
/** Only things the learner can act on, each with where to do it. Nothing to do shows nothing. */
function ToSort({ l }) {
  const f = l.licenceFacts;
  const soon = f.hasLicence && l.licence.status !== 'PASSED' && f.daysToExpiry <= 30;
  const missing = l.documentStatus.missing;
  const rows = [
    soon && { icon: IdCard, tone: f.daysToExpiry <= 7 ? 'bg-bad-soft text-bad' : 'bg-warn-soft text-warn', title: `Learner Licence ${f.isExpired ? 'expired' : 'expires'} ${inDays(f.daysToExpiry)}`, note: 'Talk to the office about your test date.' },
    missing.length > 0 && { icon: FileWarning, tone: 'bg-warn-soft text-warn', title: `${plural(missing.length, 'document')} to upload`, note: missing.map(label).join(', ') },
  ].filter(Boolean);
  if (!rows.length) return null;
  return <section aria-label="To sort out" className="card rise overflow-hidden"><ul className="divide-divider max-md:divide-y md:flex md:divide-x">{rows.map(({ icon: Icon, ...r }) => <li key={r.title} className="flex-1"><Link to="/my-licence" className="row-link group flex h-full min-h-[72px] items-center gap-3.5 px-5 py-3 sm:px-7"><span aria-hidden className={`grid size-10 shrink-0 place-items-center rounded-full ${r.tone}`}><Icon className="size-[19px]" /></span><span className="min-w-0 flex-1 leading-snug"><b className="block">{r.title}</b><span className="block text-[13.5px] text-muted">{r.note}</span></span><ChevronRight className="size-4 text-muted transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden /></Link></li>)}</ul></section>;
}

function NotEnrolled({ user }) {
  const courses = useQuery('/courses');
  return (
    <div className="grid gap-5 xl:gap-6">
      <section className="on-graphite graphite rise relative overflow-hidden p-6 sm:p-9 lg:min-h-[250px]"><Route className="max-lg:[mask-image:linear-gradient(to_bottom,#000_35%,transparent_66%)]" /><div className="absolute inset-y-0 right-0 hidden w-1/2 lg:block"><CarPhoto eager className="arrive absolute right-0 bottom-[8%] w-full" /></div><div className="relative max-w-[460px]"><h1 className="font-sans text-[16px] font-medium tracking-normal text-on-dark">{greeting()}, {user.name.split(' ')[0]}</h1><p className="mt-3 font-display text-[32px] leading-[1.12] font-bold tracking-[-0.03em] sm:text-[38px]">Your account is ready</p><p className="mt-2.5 text-[16px] text-on-dark">Pick a course below and tell the office. Once they enrol you, you can book lessons here.</p></div></section>
      <Section title="Courses to choose from" note="The office can help you decide" flush><Load query={courses}>{(rows) => <ul className="grid grid-cols-1 border-t border-divider md:grid-cols-2">{rows.map((c) => <li key={c.id} className="-mb-px flex items-center gap-5 border-b border-divider px-5 py-5 sm:px-6 md:odd:border-r"><VehicleArt type={c.vehicleType} className="w-28 max-sm:w-24" /><div className="min-w-0 flex-1"><h3 className="text-[17px]">{c.name}</h3><p className="mt-0.5 text-[14px] text-muted">{c.description}</p><p className="mt-2 font-semibold tabular-nums">{money(c.pricePaise)}{c.pricingModel === 'PER_LESSON' && <span className="font-normal text-muted"> a lesson</span>}</p></div></li>)}</ul>}</Load></Section>
    </div>
  );
}

export function LearnerHome() {
  const { user } = useAuth();
  const q = useMe();
  const p = useQuery(`/learners/${user.learnerId}/progress`);
  const [booking, setBooking] = useState(false);
  const [open, setOpen] = useState(null);
  const reload = () => { q.reload(); p.reload(); };
  const e = active(q.data);
  return (
    <Page name="Home">
      <Load query={q} skeleton={<div className="grid gap-5"><Block className="h-[330px]" /><Block className="h-[190px]" /><Block className="h-[300px]" /></div>}>{(l) => {
        if (!l.enrollments.length) return <NotEnrolled user={user} />;
        const now = e ?? l.enrollments[0];
        const owed = l.enrollments.reduce((t, x) => t + x.account.outstandingPaise, 0);
        const paid = l.enrollments.reduce((t, x) => t + x.account.paidPaise, 0);
        const d = p.data;
        const last = d?.lessons[0];
        return (
          <div className="grid gap-5 xl:gap-6">
            <NextLesson user={user} next={d?.upcoming[0]} balance={now.balance} ready={Boolean(d || p.error)} onBook={() => setBooking(true)} onOpen={setOpen} />
            <Overview e={now} progress={d} owed={owed} paid={paid} />
            <ToSort l={l} />
            <Load query={p} skeleton={<Block className="h-[290px]" />}>{(x) => <JourneyPanel progress={x} docs={l.documentStatus} holder={l.holdsDrivingLicence} title={l.holdsDrivingLicence ? 'Your road back to confident driving' : 'Your road to a licence'} className="rise" />}</Load>
            {d && <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12 xl:gap-6">
              <div className="grid gap-5 lg:col-span-7 xl:gap-6">
                <SkillsPanel progress={d} />
                <Section title="Latest feedback" actions={last && <More to="/my-progress">All feedback</More>}>{last ? <><div className="mb-3.5 flex items-center gap-3"><Avatar name={last.instructor.name} /><p className="leading-snug"><b className="block">{last.instructor.name}</b><span className="text-[13.5px] text-muted">{fmtDay(last.startAt)}, rated {last.feedback.rating} of 5</span></p></div><LessonFeedback lesson={last.feedback} /></> : <Empty tight icon={MessageSquareText} title="No feedback yet">Your instructor adds it after each lesson.</Empty>}</Section>
              </div>
              <div className="grid gap-5 max-lg:order-first lg:col-span-5 xl:gap-6">
                <Section title="Coming up" flush actions={<More to="/my-lessons">All lessons</More>}><div className="border-t border-divider"><LessonList lessons={d.upcoming.slice(0, 4)} showDate onSelect={setOpen} empty={<Empty tight icon={CalendarDays} title="Nothing booked yet" action={now.balance.bookable > 0 && <Button small kind="primary" onClick={() => setBooking(true)}>Book a lesson</Button>} />} /></div></Section>
                <PracticePanel learnerId={user.learnerId} />
                <Section title="Mock tests" actions={<More to="/mock-tests">Practise</More>}>{d.mockAttempts.length ? <Attempts attempts={d.mockAttempts} max={3} /> : <Empty tight icon={ListChecks} title="Try a practice test" action={<Button small to="/mock-tests">Choose a test</Button>}>Short theory tests, with an explanation for every answer.</Empty>}</Section>
              </div>
            </div>}
          </div>
        );
      }}</Load>
      {booking && e && <SlotDialog enrollmentId={e.id} onClose={() => setBooking(false)} onDone={reload} />}
      {open && <LessonDialog id={open} onClose={() => setOpen(null)} onChange={reload} />}
    </Page>
  );
}

export function MyLessons() {
  const q = useMe();
  const [tab, setTab] = useState('ahead');
  const today = dateKey();
  const ahead = tab === 'ahead';
  const b = useQuery('/bookings', ahead ? { from: today, to: addDays(today, 180), status: 'SCHEDULED,IN_PROGRESS' } : { from: addDays(today, -365), to: today, order: 'desc', status: 'COMPLETED,NO_SHOW,CANCELLED,LATE_CANCELLED' });
  const [booking, setBooking] = useState(false);
  const [open, setOpen] = useState(null);
  const e = active(q.data);
  const reload = () => { b.reload(); q.reload(); };
  return (
    <Page title="My lessons" intro={e && `${plural(e.balance.bookable, 'lesson')} left to book in ${e.course.name}.`} actions={<Button kind="primary" icon={CalendarPlus} disabled={!e?.balance.bookable} onClick={() => setBooking(true)}>Book a lesson</Button>}>
      {e && <div className="card rise mb-6 px-5 py-5 sm:px-6"><LessonBar balance={e.balance} /></div>}
      <Tabs label="Lessons" value={tab} onChange={setTab} tabs={[{ id: 'ahead', label: 'Coming up' }, { id: 'past', label: 'Past' }]} />
      <Section flush className="pt-1.5"><Load query={b}>{(rows) => <LessonList lessons={rows} showDate onSelect={setOpen} empty={ahead ? <Empty icon={CalendarDays} title="No lessons booked" action={e?.balance.bookable > 0 && <Button kind="primary" onClick={() => setBooking(true)}>Book a lesson</Button>}>{e?.balance.bookable > 0 ? 'Choose a day, an instructor and a time that suit you.' : 'Ask the office about more lessons.'}</Empty> : <Empty icon={CalendarDays} title="No past lessons">Finished and cancelled lessons are kept here.</Empty>} />}</Load></Section>
      {booking && <SlotDialog enrollmentId={e.id} onClose={() => setBooking(false)} onDone={reload} />}
      {open && <LessonDialog id={open} onClose={() => setOpen(null)} onChange={reload} />}
    </Page>
  );
}
export function MyProgress() {
  const { user } = useAuth();
  const q = useMe();
  return <Page title="Progress" intro="Your lessons, skills and feedback, as your instructors recorded them.">{q.data || q.error ? <ProgressView learnerId={user.learnerId} docs={q.data?.documentStatus} holder={q.data?.holdsDrivingLicence} journey={q.data?.holdsDrivingLicence ? 'Your road back to confident driving' : 'Your road to a licence'} /> : <BoardLoading />}</Page>;
}
export function MyLicence() {
  const q = useMe();
  const { toast } = useFeedback();
  const [edit, setEdit] = useState(false);
  return (
    <Page title="Licence & documents" intro="The office keeps your licence details up to date. You add your documents." actions={<Button icon={Pencil} disabled={!q.data} onClick={() => setEdit(true)}>Edit my details</Button>}>
      <Load query={q} skeleton={<BoardLoading />}>{(l) => <div className="grid grid-cols-1 gap-5 xl:gap-6"><Section title="Learner Licence and RTO"><LicencePanel learnerId={l.id} licence={l.licence} facts={l.licenceFacts} docs={l.documentStatus} onChange={q.reload} path={!l.holdsDrivingLicence} /></Section><Section title="Documents" note="Only you and the school office can open these"><Documents learnerId={l.id} documents={l.documents} status={l.documentStatus} onChange={q.reload} /></Section></div>}</Load>
      {edit && <FormModal title="Edit my details" onClose={() => setEdit(false)} defaults={{ ...Object.fromEntries(['address', 'pickupLocation', 'preferredTime'].map((k) => [k, q.data[k] ?? ''])), phone: q.data.user.phone, prefersWomanInstructor: q.data.prefersWomanInstructor, contactConsent: q.data.contactConsent }} fields={[{ name: 'phone', label: 'Phone', type: 'tel', half: true, rule: v.phone }, { name: 'preferredTime', label: 'Preferred lesson time', half: true, rule: v.opt(100) }, { name: 'pickupLocation', label: 'Pickup point', rule: v.opt(200) }, { name: 'address', label: 'Address', type: 'textarea', rule: v.opt(300) }, { name: 'prefersWomanInstructor', label: 'I prefer a woman instructor', type: 'checkbox', rule: v.bool }, { name: 'contactConsent', label: 'Send me lesson reminders and updates by email or WhatsApp', type: 'checkbox', rule: v.bool }]} onSubmit={async (b) => { await api.patch(`/learners/${q.data.id}`, b); setEdit(false); toast('Details saved'); q.reload(); }} />}
    </Page>
  );
}
export function MyPayments() {
  const q = useMe();
  return <Page title="Payments" intro="Pay at the office or by the methods they give you. The office records each payment here."><Load query={q} skeleton={<Block className="h-[420px]" />}>{(l) => (l.enrollments.length ? <div className="grid gap-5 xl:gap-6">{l.enrollments.map((e) => <Section key={e.id} title={e.course.name} note={`Started ${fmtDate(e.startedAt)}`} actions={<Status value={e.status} />}><Account enrollment={e} onChange={q.reload} /></Section>)}</div> : <div className="card"><Empty icon={Wallet} title="Nothing to pay yet">Charges appear here once you are enrolled.</Empty></div>)}</Load></Page>;
}

/* ---------- Parent ---------- */
/** A calm summary first, then the detail. Everything here comes from the progress record the parent may read. */
function Child({ id }) {
  const q = useQuery(`/learners/${id}/progress`);
  return (
    <Load query={q} skeleton={<BoardLoading />}>{(p) => {
      const first = p.name.split(' ')[0];
      const next = p.upcoming[0];
      if (!p.enrollment) return <div className="card"><Empty icon={UserRound} title={`${first} is not enrolled in a course yet`}>Progress appears here after the first lesson.</Empty></div>;
      const b = p.enrollment.balance;
      return (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12 xl:gap-6">
          <section aria-label="Learning progress" className="card rise flex h-full items-center p-5 sm:p-8 lg:col-span-7"><div className="flex w-full flex-wrap items-center gap-x-9 gap-y-6"><LessonRing balance={b} size={156} /><div className="min-w-[230px] flex-1"><h2 className="text-[24px]">{b.completed === 0 ? `${first} is about to start` : b.completed >= b.total ? `${first} has finished every lesson` : `${first} has completed ${plural(b.completed, 'lesson')}`}</h2><p className="mt-1 text-ink-2">{p.enrollment.course.name}{b.attendancePercent !== null && `, ${b.attendancePercent}% attendance`}</p><LessonBar balance={b} className="mt-5" /></div></div></section>
          <section aria-label="Next lesson" className="on-graphite graphite rise relative flex h-full min-h-[230px] flex-col overflow-hidden p-6 sm:p-7 lg:col-span-5" style={{ '--i': 1 }}>
            <p className="text-[15px] text-accent">Next lesson</p>
            {next ? <><p className="mt-1 font-display text-[27px] leading-tight font-bold tracking-[-0.02em] text-balance">{fmtLong(next.startAt)}</p><p className="mt-1 text-[16.5px]">{fmtRange(next.startAt, next.endAt)}</p><p className="mt-2 text-on-dark">With {next.instructor.name}</p></> : <><p className="mt-1 font-display text-[25px] leading-tight font-bold tracking-[-0.02em]">Nothing booked yet</p><p className="mt-1.5 max-w-[30ch] text-on-dark">{first} can book lessons from their own account, or the office can help.</p></>}
            {p.enrollment.course.vehicleType === 'SCOOTER' ? <VehicleArt type="SCOOTER" className="arrive mt-auto ml-auto w-52 pt-3" /> : <CarPhoto eager sizes="260px" className="arrive mt-auto -mr-2 ml-auto w-[250px] pt-1" />}
          </section>
          <JourneyPanel progress={p} title={`${first}’s road to a licence`} className="lg:col-span-12" />
          <div className="grid gap-5 lg:col-span-7 xl:gap-6"><SkillsPanel progress={p} /><Section title="Feedback from instructors" note={p.lessons.length ? 'Newest first' : null}><FeedbackTimeline lessons={p.lessons} /></Section></div>
          <div className="grid gap-5 lg:col-span-5 xl:gap-6"><ReadinessPanel readiness={p.readiness} /><PracticePanel learnerId={id} title={`How ${first} is doing`} /><Section title="Lessons coming up" flush><UpcomingRead lessons={p.upcoming} /></Section>{p.licence && <Section title="Learner Licence"><LicenceLine licence={p.licence} /></Section>}{p.mockAttempts.length > 0 && <Section title="Practice theory tests"><Attempts attempts={p.mockAttempts} /></Section>}</div>
        </div>
      );
    }}</Load>
  );
}
export function ParentHome() {
  const { user } = useAuth();
  const q = useQuery('/learners/linked');
  const [chosen, setChosen] = useState(null);
  const id = chosen ?? q.data?.[0]?.id;
  const child = q.data?.find((r) => r.id === id);
  return (
    <Page title={child ? child.user.name : `${greeting()}, ${user.name.split(' ')[0]}`} name="Progress" lead={child && <Avatar key={id} name={child.user.name} tone="bg-ink text-canvas" className="size-14 text-[19px]" />} intro={child ? `${greeting()}, ${user.name.split(' ')[0]}. Here is how the learning is going.` : null}>
      <Load query={q} skeleton={<Loading rows={5} />} empty={<div className="card"><Empty icon={UserRound} title="No learner is linked to you">Ask the school office to link your account. They will need the learner’s name.</Empty></div>}>{(rows) => <>{rows.length > 1 && <Tabs label="Learner" value={id} onChange={setChosen} tabs={rows.map((r) => ({ id: r.id, label: r.user.name }))} />}<Child key={id} id={id} /></>}</Load>
    </Page>
  );
}
