import { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useQuery } from '../lib/useQuery.js';
import { addDays, dateKey, fmtDate, fmtLong, fmtRange, inDays, money, plural } from '../lib/format.js';
import { Button, Empty, Figures, Load, Note, Page, Plate, Section, Tabs } from '../components/ui.jsx';
import { FormModal, v } from '../components/Form.jsx';
import { useFeedback } from '../components/feedback.jsx';
import { LessonDialog, LessonList, SlotDialog } from '../components/bookings.jsx';
import { Documents, ProgressView } from '../components/shared.jsx';
import { Account } from '../components/account.jsx';
import { LicencePanel } from '../components/licence.jsx';

const active = (l) => l?.enrollments.find((e) => e.status === 'ACTIVE');
const useMe = () => { const { user } = useAuth(); return useQuery(`/learners/${user.learnerId}`); };

function NotEnrolled() {
  const courses = useQuery('/courses');
  return <Section title="Choose a course with the office" note="Your account is ready. The office will enrol you once you have picked a course, and then you can book lessons here."><Load query={courses}>{(rows) => <ul className="divide-y divide-line">{rows.map((c) => <li key={c.id} className="flex justify-between gap-4 py-2.5"><span><b className="font-semibold">{c.name}</b><span className="block text-muted">{c.description}</span></span><b className="font-semibold whitespace-nowrap">{money(c.pricePaise)}{c.pricingModel === 'PER_LESSON' && ' a lesson'}</b></li>)}</ul>}</Load></Section>;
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
    <Page title={`Hello, ${user.name.split(' ')[0]}`} actions={e?.balance.bookable > 0 && <Button kind="primary" icon={CalendarDays} onClick={() => setBooking(true)}>Book a lesson</Button>}>
      <Load query={q} rows={6}>{(l) => {
        if (!l.enrollments.length) return <NotEnrolled />;
        const owed = l.enrollments.reduce((t, x) => t + x.account.outstandingPaise, 0);
        const next = p.data?.upcoming[0];
        const f = l.licenceFacts;
        const b = (e ?? l.enrollments[0]).balance;
        return <>
          <div className="gantry mb-5 rounded-xl p-7 sm:p-9">{next ? <button type="button" onClick={() => setOpen(next.id)} className="flex w-full flex-wrap items-end justify-between gap-5 text-left"><span><span className="block text-[17px] text-white/85">Your next lesson</span><span className="block text-[30px] leading-tight font-bold sm:text-[38px]" style={{ fontStretch: '90%' }}>{fmtLong(next.startAt)}</span><span className="mt-1 block text-[19px]">{fmtRange(next.startAt, next.endAt)} with {next.instructor.name}</span><span className="block text-white/85">{next.pickupLocation ? `Pickup: ${next.pickupLocation}` : 'Meet at the school'}</span></span><Plate className="text-[24px]">{next.vehicle.registrationNumber}</Plate></button> : <div className="flex flex-wrap items-center justify-between gap-4"><p className="text-[26px] font-bold">{b.bookable ? 'No lesson booked yet' : 'All your lessons are used'}</p>{b.bookable > 0 ? <Button onClick={() => setBooking(true)}>Book a lesson</Button> : <span>Ask the office about extra lessons.</span>}</div>}</div>
          {f.hasLicence && l.licence.status !== 'PASSED' && f.daysToExpiry <= 30 && <div className="mb-5"><Note tone={f.daysToExpiry <= 7 ? 'bad' : 'warn'}>Your Learner Licence {f.isExpired ? 'expired' : 'expires'} on {fmtDate(f.expiryDate)}, {inDays(f.daysToExpiry)}. Talk to the office about your test date.</Note></div>}
          <Figures items={[{ label: 'Lessons done', value: `${b.completed} of ${b.total}`, to: '/my-progress' }, { label: 'Still to book', value: b.bookable, note: `${plural(b.scheduled, 'lesson')} booked`, to: '/my-lessons' }, { label: 'Test readiness', value: p.data ? `${p.data.readiness.met} of ${p.data.readiness.criteria.length}` : '', note: 'Steps met', to: '/my-progress' }, { label: 'To pay', value: money(owed), tone: owed > 0 ? 'warn' : '', to: '/my-payments' }, { label: 'Papers', value: l.documentStatus.missing.length ? `${l.documentStatus.missing.length} missing` : l.documentStatus.complete ? 'Verified' : 'Being checked', tone: l.documentStatus.missing.length ? 'warn' : '', to: '/my-licence' }]} />
          <div className="grid items-start gap-5 lg:grid-cols-2">
            <Section title="Coming up" flush>{p.data && <LessonList lessons={p.data.upcoming} showDate onSelect={setOpen} empty="Nothing booked" />}</Section>
            <Section title="Latest feedback">{p.data?.lessons[0] ? <><p className="mb-1 text-[15px] text-muted">{fmtDate(p.data.lessons[0].startAt)}, rated {p.data.lessons[0].feedback.rating} of 5</p><p>{p.data.lessons[0].feedback.summary}</p>{p.data.lessons[0].feedback.nextFocus && <p className="mt-2"><b className="font-semibold">Next lesson:</b> {p.data.lessons[0].feedback.nextFocus}</p>}</> : <p className="text-muted">Your instructor adds feedback after each lesson.</p>}</Section>
          </div></>;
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
    <Page title="My lessons" intro={e && `${plural(e.balance.bookable, 'lesson')} left to book in ${e.course.name}.`} actions={<Button kind="primary" icon={CalendarDays} disabled={!e?.balance.bookable} onClick={() => setBooking(true)}>Book a lesson</Button>}>
      <Tabs label="Lessons" value={tab} onChange={setTab} tabs={[{ id: 'ahead', label: 'Coming up' }, { id: 'past', label: 'Past' }]} />
      <Section flush><Load query={b}>{(rows) => <LessonList lessons={rows} showDate onSelect={setOpen} empty={ahead ? <Empty title="No lessons booked" action={e?.balance.bookable > 0 && <Button kind="primary" onClick={() => setBooking(true)}>Book a lesson</Button>} /> : 'No past lessons'} />}</Load></Section>
      {booking && <SlotDialog enrollmentId={e.id} onClose={() => setBooking(false)} onDone={reload} />}
      {open && <LessonDialog id={open} onClose={() => setOpen(null)} onChange={reload} />}
    </Page>
  );
}
export function MyProgress() {
  const { user } = useAuth();
  return <Page title="Progress"><ProgressView learnerId={user.learnerId} /></Page>;
}
export function MyLicence() {
  const q = useMe();
  const { toast } = useFeedback();
  const [edit, setEdit] = useState(false);
  return (
    <Page title="Licence & documents" actions={<Button disabled={!q.data} onClick={() => setEdit(true)}>Edit my details</Button>}>
      <Load query={q}>{(l) => <div className="grid items-start gap-5 lg:grid-cols-2"><Section title="Learner Licence and RTO" note="The office keeps this up to date"><LicencePanel learnerId={l.id} licence={l.licence} facts={l.licenceFacts} onChange={q.reload} /></Section><Section title="Documents" note="Only you and the school office can open these"><Documents learnerId={l.id} documents={l.documents} status={l.documentStatus} onChange={q.reload} /></Section></div>}</Load>
      {edit && <FormModal title="Edit my details" onClose={() => setEdit(false)} defaults={{ ...Object.fromEntries(['address', 'pickupLocation', 'preferredTime'].map((k) => [k, q.data[k] ?? ''])), phone: q.data.user.phone, prefersWomanInstructor: q.data.prefersWomanInstructor, contactConsent: q.data.contactConsent }} fields={[{ name: 'phone', label: 'Phone', type: 'tel', half: true, rule: v.phone }, { name: 'preferredTime', label: 'Preferred lesson time', half: true, rule: v.opt(100) }, { name: 'pickupLocation', label: 'Pickup point', rule: v.opt(200) }, { name: 'address', label: 'Address', type: 'textarea', rule: v.opt(300) }, { name: 'prefersWomanInstructor', label: 'I prefer a woman instructor', type: 'checkbox', rule: v.bool }, { name: 'contactConsent', label: 'Send me lesson reminders and updates by email or WhatsApp', type: 'checkbox', rule: v.bool }]} onSubmit={async (b) => { await api.patch(`/learners/${q.data.id}`, b); setEdit(false); toast('Details saved'); q.reload(); }} />}
    </Page>
  );
}
export function MyPayments() {
  const q = useMe();
  return <Page title="Payments" intro="Pay at the office or by the methods they give you. The office records each payment here."><Load query={q}>{(l) => (l.enrollments.length ? <div className="grid gap-5">{l.enrollments.map((e) => <Section key={e.id} title={e.course.name}><Account enrollment={e} onChange={q.reload} /></Section>)}</div> : <div className="panel"><Empty title="Nothing to pay yet">Charges appear here once you are enrolled.</Empty></div>)}</Load></Page>;
}
export function ParentHome() {
  const q = useQuery('/learners/linked');
  const [chosen, setChosen] = useState(null);
  const id = chosen ?? q.data?.[0]?.id;
  return (
    <Page title={q.data?.length === 1 ? `${q.data[0].user.name}’s progress` : 'Progress'}>
      <Load query={q} empty={<div className="panel"><Empty title="No learner is linked to you">Ask the school office to link your account.</Empty></div>}>{(rows) => <>{rows.length > 1 && <Tabs label="Learner" value={id} onChange={setChosen} tabs={rows.map((r) => ({ id: r.id, label: r.user.name }))} />}<ProgressView key={id} learnerId={id} onLesson={null} /></>}</Load>
    </Page>
  );
}
