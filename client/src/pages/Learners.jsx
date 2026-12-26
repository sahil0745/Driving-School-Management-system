import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BookOpenCheck, CalendarPlus, Ellipsis, FileCheck2, GraduationCap, IdCard, KeyRound, Mail, Minus, Pencil, Phone, Plus, Route, UserCheck, Users, Wallet, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useDebounced, useQuery } from '../lib/useQuery.js';
import { addDays, dateKey, fmtDate, fmtDay, inDays, label, money, plural } from '../lib/format.js';
import { Avatar, Button, Empty, Facts, IconButton, Load, Menu, Meter, Page, Pager, Person, Ring, SearchBox, Section, Status, Table, Tabs, Tag, Toolbar } from '../components/ui.jsx';
import { FormModal, v } from '../components/Form.jsx';
import { useAction, useFeedback } from '../components/feedback.jsx';
import { Documents, LinkDialog } from '../components/shared.jsx';
import { LessonBar, ProgressView } from '../components/progress.jsx';
import { Account } from '../components/account.jsx';
import { LicencePanel, nextTest } from '../components/licence.jsx';
import { LessonDialog, LessonList, SlotDialog } from '../components/bookings.jsx';
import { VehicleArt } from '../components/vehicles.jsx';
import { Flow } from '../components/workflow.jsx';

const personal = [
  { name: 'phone', label: 'Phone', type: 'tel', half: true, rule: v.phone }, { name: 'dateOfBirth', label: 'Date of birth', type: 'date', half: true, rule: v.optDate }, { name: 'gender', label: 'Gender', type: 'select', any: 'Not stated', options: ['FEMALE', 'MALE', 'OTHER'], half: true, rule: v.optPick },
  { name: 'preferredTime', label: 'Preferred time', half: true, rule: v.opt(100) }, { name: 'pickupLocation', label: 'Pickup point', half: true, rule: v.opt(200) }, { name: 'address', label: 'Address', half: true, rule: v.opt(300) }, { name: 'notes', label: 'Office notes', type: 'textarea', hint: 'The learner cannot see these', rule: v.opt(2000) },
  { name: 'prefersWomanInstructor', label: 'Prefers a woman instructor', type: 'checkbox', rule: v.bool }, { name: 'holdsDrivingLicence', label: 'Holds a full driving licence', type: 'checkbox', rule: v.bool }, { name: 'contactConsent', label: 'Agreed to be contacted by phone, message or email', type: 'checkbox', rule: v.bool },
];
const nameField = { name: 'name', label: 'Full name', half: true, rule: v.text(100) };
const live = (e) => ['ACTIVE', 'COMPLETED'].includes(e.status);

export function EnrolDialog({ learner, onClose, onDone }) {
  const courses = useQuery('/courses');
  if (!courses.data) return null;
  const options = courses.data.filter((c) => c.isActive);
  const perLesson = (id) => options.find((c) => c.id === id)?.pricingModel === 'PER_LESSON';
  return <FormModal title={`Enrol ${learner.name}`} submit="Enrol" onClose={onClose} intro="The course fee is added to their account." fields={[{ name: 'courseId', label: 'Course', type: 'select', options: options.map((c) => ({ value: c.id, label: `${c.name}, ${money(c.pricePaise)}${perLesson(c.id) ? ' a lesson' : ''}` })), rule: v.pick }, { name: 'lessons', label: 'How many lessons', type: 'number', min: 1, max: 60, when: (x) => perLesson(x.courseId), rule: v.optPick }]} onSubmit={async (b) => { await api.post('/enrolments', { learnerId: learner.id, courseId: b.courseId, ...(perLesson(b.courseId) && b.lessons && { lessons: Number(b.lessons) }) }); onDone(); }} />;
}

/* ---------- Directory ---------- */
const GROUPS = [['', 'Everyone'], ['active', 'Learning now'], ['no-enrolment', 'Not enrolled'], ['incomplete-documents', 'Papers incomplete']];
function LicenceCell({ facts: f }) {
  if (!f?.hasLicence) return <span className="text-muted">Not yet</span>;
  if (f.isExpired) return <Tag tone="bad">Expired</Tag>;
  if (f.daysToExpiry <= 30) return <Tag tone="warn">Expires {inDays(f.daysToExpiry)}</Tag>;
  return <span className="inline-block"><span className="block">{f.eligibleToday ? 'Can take the test' : 'Issued'}</span>{!f.eligibleToday && f.earliestTestDate && <span className="block text-[13.5px] text-muted">Test from {fmtDay(f.earliestTestDate)}</span>}</span>;
}
export default function Learners() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [link, setLink] = useState(null);
  const filter = params.get('filter') ?? '';
  const q = useQuery('/learners', { page, search: useDebounced(search), filter });
  const totals = GROUPS.map(([f]) => useQuery('/learners', { filter: f, limit: 1 })); // eslint-disable-line react-hooks/rules-of-hooks -- the list never changes
  const navigate = useNavigate();
  const pick = (f) => { setParams(f ? { filter: f } : {}); setPage(1); };
  return (
    <Page title="Learners" intro={totals[0].meta && totals[1].meta ? `${totals[1].meta.total} learning now, ${totals[0].meta.total} on record` : 'Everyone who has learnt with the school'} actions={<Button kind="primary" icon={Plus} onClick={() => setAdding(true)}>Add learner</Button>}>
      <Section flush>
        <Tabs label="Show" className="px-5 sm:px-6" value={filter || 'all'} onChange={(f) => pick(f === 'all' ? '' : f)} tabs={GROUPS.map(([f, text], i) => ({ id: f || 'all', label: text, count: totals[i].meta?.total }))} />
        <Toolbar><SearchBox value={search} onChange={(s) => { setSearch(s); setPage(1); }} placeholder="Name, phone or email" className="min-w-0 flex-1 sm:max-w-md" /></Toolbar>
        <Load query={q} rows={8} empty={<Empty icon={Users} title={search || filter ? 'No learners match' : 'No learners yet'} action={search || filter ? <Button onClick={() => { setSearch(''); pick(''); }}>Show everyone</Button> : <Button kind="primary" icon={Plus} onClick={() => setAdding(true)}>Add learner</Button>}>{search || filter ? 'Try a different search or group.' : 'Add someone here, or convert an enquiry.'}</Empty>}>{(rows) => <Table caption="Learners" rows={rows} onRow={(r) => navigate(`/learners/${r.id}`)} columns={[
          { head: 'Learner', cell: (r) => <span className="flex items-center gap-3"><Person name={r.name} to={`/learners/${r.id}`} note={r.phone} />{!r.isActive && <Tag>Deactivated</Tag>}</span> },
          { head: 'Course', cell: (r) => (r.course ? <span className="inline-block"><span className="block">{r.course}</span>{r.enrolmentStatus === 'COMPLETED' && <span className="block text-[13.5px] text-good">Completed</span>}</span> : <span className="text-muted">Not enrolled</span>) },
          { head: 'Lessons', cell: (r) => (r.balance ? <span className="block w-full max-w-[150px] min-w-[110px]"><span className="mb-1.5 flex justify-between gap-2 text-[13.5px]"><b className="font-semibold tabular-nums">{r.balance.completed} of {r.balance.total}</b>{r.balance.scheduled > 0 && <span className="text-muted">{r.balance.scheduled} booked</span>}</span><Meter value={r.balance.completed} max={r.balance.total} tone={r.balance.completed >= r.balance.total ? 'good' : 'brand'} label={`Lessons completed by ${r.name}`} className="h-1.5" /></span> : <span className="text-muted">None</span>) },
          { head: 'Papers', cell: (r) => (r.documentsMissing ? <Tag tone="warn">{r.documentsMissing} missing</Tag> : <span className="inline-flex items-center gap-1.5"><FileCheck2 className="size-4 text-good" aria-hidden />Received</span>) },
          { head: 'Learner Licence', cell: (r) => <LicenceCell facts={r.licence} /> },
          { head: 'To pay', align: 'right', corner: true, cell: (r) => (r.outstandingPaise > 0 ? <b className="font-semibold tabular-nums">{money(r.outstandingPaise)}</b> : r.course ? <span className="text-muted">Paid</span> : <span className="text-muted in-[[data-stack]]:hidden">Nothing</span>) },
        ]} />}</Load><Pager meta={q.meta} onPage={setPage} />
      </Section>
      {adding && <FormModal title="Add learner" size="lg" submit="Add learner" onClose={() => setAdding(false)} fields={[nameField, { name: 'email', label: 'Email', type: 'email', half: true, rule: v.email }, ...personal]} onSubmit={async (b) => { const { data } = await api.post('/learners', b); setAdding(false); setLink({ ...data, name: b.name }); q.reload(); }} />}
      {link && <LinkDialog title={`${link.name} is added`} name={link.name} url={link.activationUrl} onClose={() => navigate(`/learners/${link.id}`)} />}
    </Page>
  );
}

/* ---------- One enrolment ---------- */
/** Sessions done in one theory or practice module, changed one at a time. */
function Sessions({ m, enrolmentId, onChange }) {
  const [run, busy] = useAction();
  const save = async (n) => { if (await run(() => api.put(`/enrolments/${enrolmentId}/modules/${m.id}`, { completedSessions: n }), 'Saved')) onChange(); };
  const btn = 'grid size-9 place-items-center rounded-lg border border-line-strong text-ink-2 transition-colors hover:border-muted hover:bg-surface-2 hover:text-ink disabled:opacity-35 max-sm:size-11';
  return (
    <li className="flex items-center gap-3 py-2.5"><span className="min-w-0 flex-1"><span className="block font-medium">{m.title}</span><span className="mt-1.5 flex max-w-40 gap-1" aria-hidden>{Array.from({ length: m.sessions }, (_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors duration-200 ${i < m.completed ? 'bg-good' : 'bg-silver'}`} />)}</span></span>
      <span aria-live="polite" className="text-[14px] tabular-nums">{m.completed} of {m.sessions}</span>
      <span className="flex gap-1.5"><button type="button" className={btn} disabled={busy || m.completed <= 0} aria-label={`One session fewer for ${m.title}`} onClick={() => save(m.completed - 1)}><Minus className="size-4" aria-hidden /></button><button type="button" className={btn} disabled={busy || m.completed >= m.sessions} aria-label={`One session more for ${m.title}`} onClick={() => save(m.completed + 1)}><Plus className="size-4" aria-hidden /></button></span></li>
  );
}
function Enrolment({ e, courses, onChange }) {
  const [mode, setMode] = useState(null);
  const { toast } = useFeedback();
  const current = live(e);
  const upgrades = (courses ?? []).filter((c) => c.isActive && c.vehicleType === e.course.vehicleType && c.pricingModel === 'PACKAGE' && c.pricePaise > e.pricePaise);
  const modules = courses?.find((c) => c.id === e.courseId)?.modules.filter((m) => m.kind !== 'PRACTICAL') ?? [];
  const progress = useQuery(current && modules.length ? `/learners/${e.learnerId}/progress` : null);
  const done = (m) => { setMode(null); toast(m); onChange(); };
  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-4 border-b border-divider bg-surface-2 px-5 py-4 sm:px-6 dark:bg-transparent">
        <VehicleArt type={e.course.vehicleType} className="w-28 max-sm:hidden" />
        <div className="min-w-0 flex-1 basis-56"><h2 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[20px]">{e.course.name}<Status value={e.status} /></h2><p className="mt-1 text-[14px] text-muted">Enrolled {fmtDate(e.startedAt)}, {money(e.pricePaise)}{e.course.pricingModel === 'PER_LESSON' ? ' a lesson' : ''}</p></div>
        {current && <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:[&>*]:flex-1"><Button small icon={CalendarPlus} disabled={!e.balance.bookable || e.status !== 'ACTIVE'} onClick={() => setMode('book')}>Book a lesson</Button><Button small onClick={() => setMode('lessons')}>Add lessons</Button>{upgrades.length > 0 && e.course.pricingModel === 'PACKAGE' && <Button small onClick={() => setMode('upgrade')}>Upgrade</Button>}</div>}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x lg:divide-divider">
        <div className="p-5 sm:p-6 lg:col-span-5"><h3 className="mb-3 text-[16px]">Lessons</h3><LessonBar balance={e.balance} />
          {progress.data?.enrollment?.id === e.id && progress.data.enrollment.modules.length > 0 && <><h3 className="mt-6 border-t border-divider pt-5 text-[16px]">Theory and practice</h3><ul className="mt-1 divide-y divide-divider">{progress.data.enrollment.modules.map((m) => <Sessions key={m.id} m={m} enrolmentId={e.id} onChange={progress.reload} />)}</ul></>}</div>
        <div className="border-divider p-5 max-lg:border-t sm:p-6 lg:col-span-7"><Account enrollment={e} onChange={onChange} /></div>
      </div>
      {mode === 'book' && <SlotDialog enrollmentId={e.id} onClose={() => setMode(null)} onDone={onChange} />}
      {mode === 'lessons' && <FormModal title="Add lessons" submit="Add lessons" onClose={() => setMode(null)} intro="Charged at the current price for this course." defaults={{ quantity: '1' }} fields={[{ name: 'quantity', label: 'How many', type: 'number', min: 1, max: 30, rule: v.int(1, 30) }]} onSubmit={async (b) => { await api.post(`/enrolments/${e.id}/lessons`, b); done(`${plural(b.quantity, 'lesson')} added`); }} />}
      {mode === 'upgrade' && <FormModal title="Upgrade course" submit="Upgrade" onClose={() => setMode(null)} intro="They pay only the difference. Completed lessons, payments and bookings carry over." fields={[{ name: 'courseId', label: 'New course', type: 'select', options: upgrades.map((c) => ({ value: c.id, label: `${c.name}, ${money(c.pricePaise - e.pricePaise)} more` })), rule: v.pick }]} onSubmit={async (b) => { await api.post(`/enrolments/${e.id}/upgrade`, b); done('Course upgraded'); }} />}
    </section>
  );
}

/* ---------- Profile ---------- */
/** One figure with its own small gauge. Pressing it opens the tab that explains it. */
function Glance({ onClick, value, max, tone, icon: Icon, title, text, note, alert }) {
  return (
    <button type="button" onClick={onClick} className="group flex min-w-0 items-center gap-3.5 px-4 py-4 text-left transition-colors duration-150 hover:bg-surface-2 sm:px-5">
      <span aria-hidden className="max-xs:hidden"><Ring value={value} max={max} size={52} stroke={11} tone={tone} label=""><Icon className="size-[18px] text-ink-2" /></Ring></span>
      <span className="min-w-0"><span className="block text-[13.5px] text-muted">{title}</span><span className={`block text-[17px] leading-snug font-bold tracking-[-0.01em] ${alert ? 'text-warn' : ''}`}>{text}</span><span className="block text-[13.5px] text-muted">{note}</span></span>
    </button>
  );
}
/** Getting started, from the learner's own records. Hidden once nothing is left to set up. */
function onboarding(l, e, go) {
  const b = e?.balance; const papers = l.documentStatus; const booked = b && b.completed + b.scheduled + b.missed > 0;
  const steps = [
    { label: 'Registration', icon: UserCheck, ok: true, note: 'Account created' },
    { label: 'Enrolment', icon: GraduationCap, ok: Boolean(e), note: e?.course.name ?? 'No course yet', action: <Button small onClick={go.enrol}>Enrol</Button> },
    { label: 'Documents', icon: FileCheck2, ok: papers.complete, note: papers.complete ? 'All received' : papers.missing.length ? `${papers.missing.length} still needed` : 'Being checked', action: <Button small onClick={go.papers}>{papers.missing.length ? 'Add papers' : 'Check papers'}</Button> },
    { label: 'Lesson booking', icon: CalendarPlus, ok: booked, note: booked ? (b.scheduled ? `${b.scheduled} booked` : 'Lessons started') : 'Nothing booked', action: e && <Button small onClick={go.book}>Book</Button> },
    { label: 'Learning progress', icon: Route, ok: b && b.completed >= b.total, note: b ? `${b.completed} of ${b.total} lessons` : null },
  ];
  if (steps.slice(0, 4).every((s) => s.ok)) return null;
  const first = steps.findIndex((s) => !s.ok);
  return steps.map(({ ok, action, ...s }, i) => ({ ...s, state: ok ? 'done' : i === first ? 'now' : i === 2 ? 'warn' : 'next', action: !ok && (i === first || i === 2) ? action : null }));
}

const TABS = [['enrolment', 'Course and fees'], ['lessons', 'Lessons'], ['progress', 'Progress'], ['licence', 'Licence and documents'], ['details', 'Details and family']];
export function LearnerDetail() {
  const { can } = useAuth();
  const { id } = useParams();
  if (!can('learners.manage')) return <Page title="Learner progress" back={{ to: '/my-learners', label: 'My learners' }}><ProgressView learnerId={id} onLesson={null} showSummary={false} /></Page>;
  return <OfficeLearner key={id} id={id} />;
}
function OfficeLearner({ id }) {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(([t]) => t === params.get('tab')) ? params.get('tab') : 'enrolment';
  const setTab = (t) => setParams(t === 'enrolment' ? {} : { tab: t }, { replace: true });
  const q = useQuery(`/learners/${id}`);
  const courses = useQuery('/courses');
  const [lesson, setLesson] = useState(null);
  const [mode, setMode] = useState(null);
  const [link, setLink] = useState(null);
  const { toast, confirm } = useFeedback();
  const [run, busy] = useAction();
  const lessons = useQuery(tab === 'lessons' ? '/bookings' : null, { learnerId: id, from: addDays(dateKey(), -180), to: addDays(dateKey(), 60), order: 'desc' });
  const l = q.data;
  const done = (m) => { setMode(null); toast(m); q.reload(); };
  const e = l?.enrollments.find((x) => x.status === 'ACTIVE') ?? l?.enrollments.find(live);
  const canBook = e?.status === 'ACTIVE' && e.balance.bookable > 0;
  const f = l?.licenceFacts; const test = l && nextTest(l.licence);
  const steps = l && onboarding(l, e, { enrol: () => setMode('enrol'), papers: () => setTab('licence'), book: () => setMode('book') });
  const password = async () => { const r = await run(() => api.post(`/admin/users/${l.user.id}/password-link`)); if (r) setLink({ url: r.data.url, name: l.user.name, days: 1, title: 'New password link' }); };
  const entry = 'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-[14.5px] font-medium text-ink-2 hover:bg-silver hover:text-ink';
  const got = l?.documentStatus.items.filter((d) => ['VERIFIED', 'PENDING'].includes(d.status)).length;
  return (
    <Page title={l?.user.name ?? 'Learner'} back={{ to: '/learners', label: 'Learners' }} lead={l && <Avatar name={l.user.name} className="size-16 text-[20px] max-sm:hidden" />}
      intro={l && <span className="flex flex-wrap items-center gap-x-5 gap-y-1 max-lg:gap-y-0"><a href={`tel:${l.user.phone.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-1.5 hover:text-brand-text max-lg:min-h-10"><Phone className="size-4 text-muted" aria-hidden />{l.user.phone}</a><a href={`mailto:${l.user.email}`} className="inline-flex min-w-0 items-center gap-1.5 break-all hover:text-brand-text max-lg:min-h-10"><Mail className="size-4 shrink-0 text-muted" aria-hidden />{l.user.email}</a>{!l.user.isActive && <Tag>Deactivated</Tag>}</span>}
      actions={l && <>{canBook ? <Button kind="primary" icon={CalendarPlus} onClick={() => setMode('book')}>Book a lesson</Button> : <Button kind="primary" icon={GraduationCap} onClick={() => setMode('enrol')}>Enrol in a course</Button>}
        <div className="max-sm:flex-none!"><Menu className="right-0 w-64" trigger={({ open, toggle }) => <Button icon={Ellipsis} aria-label="More actions" aria-expanded={open} busy={busy} onClick={toggle} className="px-3!" />}>{(close) => <div className="p-1.5">
          <button type="button" className={entry} onClick={() => { close(); setMode('edit'); }}><Pencil className="size-[18px]" aria-hidden />Edit details</button>
          {canBook && <button type="button" className={entry} onClick={() => { close(); setMode('enrol'); }}><GraduationCap className="size-[18px]" aria-hidden />Enrol in another course</button>}
          <button type="button" className={entry} onClick={() => { close(); password(); }}><KeyRound className="size-[18px]" aria-hidden />Make a password link</button>
        </div>}</Menu></div></>}>
      <Load query={q} rows={8}>{() => (
        <>
          <section aria-label="At a glance" className="card mb-5 overflow-hidden">
            <div className="grid grid-cols-2 divide-divider [&>*]:border-divider max-lg:[&>*:nth-child(n+3)]:border-t max-lg:[&>*:nth-child(odd)]:border-r lg:grid-cols-4 lg:divide-x">
              <Glance onClick={() => setTab('lessons')} title="Lessons" icon={BookOpenCheck} value={e?.balance.completed ?? 0} max={e?.balance.total ?? 1} text={e ? `${e.balance.completed} of ${e.balance.total}` : 'Not enrolled'} note={e ? `${e.balance.scheduled} booked, ${e.balance.bookable} to book` : 'Choose a course first'} />
              <Glance onClick={() => setTab('enrolment')} title="Fees" icon={Wallet} tone="var(--good)" value={e?.account.paidPaise ?? 0} max={Math.max(1, e ? e.account.schoolPaise + e.account.governmentPaise : 1)} alert={e?.account.outstandingPaise > 0} text={!e ? 'No fees yet' : e.account.outstandingPaise > 0 ? `${money(e.account.outstandingPaise)} to pay` : 'Paid in full'} note={e ? `${money(e.account.paidPaise)} paid` : 'Added when they enrol'} />
              <Glance onClick={() => setTab('licence')} title="Papers" icon={FileCheck2} tone="var(--steel)" value={got} max={l.documentStatus.items.length} alert={l.documentStatus.missing.length > 0} text={l.documentStatus.complete ? 'All received' : l.documentStatus.missing.length ? `${l.documentStatus.missing.length} missing` : 'Being checked'} note={`${got} of ${l.documentStatus.items.length} uploaded`} />
              <Glance onClick={() => setTab('licence')} title="Learner Licence" icon={IdCard} tone="var(--teal)" value={f.hasLicence && !f.isExpired ? 1 : 0} max={1} alert={f.isExpired || (f.hasLicence && f.daysToExpiry <= 30)} text={l.holdsDrivingLicence ? 'Has a full licence' : !f.hasLicence ? 'Not recorded' : f.isExpired ? 'Expired' : f.eligibleToday ? 'Can take the test' : 'Issued'} note={test ? `RTO test ${fmtDay(test.appointmentAt)}` : f.hasLicence ? `${f.isExpired ? 'Ended' : 'Valid until'} ${fmtDate(f.expiryDate)}` : l.holdsDrivingLicence ? 'No RTO test needed' : 'Add it once issued'} />
            </div>
            {steps && <div className="border-t border-divider px-5 pt-5 pb-5 sm:px-6"><Flow label="Getting started" steps={steps} /></div>}
          </section>
          <Tabs label="Learner record" value={tab} onChange={setTab} tabs={TABS.map(([t, text]) => ({ id: t, label: text }))} />
          <div key={tab} className="fade">
            {tab === 'enrolment' && <div className="grid gap-5">{l.enrollments.length ? l.enrollments.map((x) => <Enrolment key={x.id} e={x} courses={courses.data} onChange={q.reload} />) : <div className="card"><Empty icon={GraduationCap} title="Not enrolled yet" action={<Button kind="primary" onClick={() => setMode('enrol')}>Enrol in a course</Button>}>Choose a course to start booking lessons.</Empty></div>}</div>}
            {tab === 'lessons' && <Section title="Lessons" note="The last six months and everything booked" flush actions={canBook && <Button small icon={CalendarPlus} onClick={() => setMode('book')}>Book a lesson</Button>}><Load query={lessons}>{(rows) => <LessonList lessons={rows} showDate onSelect={setLesson} empty="No lessons booked yet" />}</Load></Section>}
            {tab === 'progress' && <ProgressView learnerId={id} onLesson={setLesson} docs={l.documentStatus} holder={l.holdsDrivingLicence} />}
            {tab === 'licence' && <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12"><Section title="Learner Licence and RTO" className="lg:col-span-7"><LicencePanel learnerId={id} licence={l.licence} facts={f} docs={l.documentStatus} manage onChange={q.reload} /></Section><Section title="Documents" note="Private. Only the office and the learner can open these" className="lg:col-span-5"><Documents learnerId={id} documents={l.documents} status={l.documentStatus} review onChange={q.reload} /></Section></div>}
            {tab === 'details' && <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
              <Section title="Details" className="lg:col-span-7" actions={<Button small icon={Pencil} onClick={() => setMode('edit')}>Edit</Button>}><Facts className="grid-cols-2 sm:grid-cols-3" items={[['Date of birth', fmtDate(l.dateOfBirth)], ['Gender', label(l.gender)], ['Pickup point', l.pickupLocation], ['Preferred time', l.preferredTime], ['Address', l.address], ['Woman instructor preferred', l.prefersWomanInstructor ? 'Yes' : 'No'], ['Full driving licence', l.holdsDrivingLicence ? 'Yes' : 'No'], ['Agreed to be contacted', l.contactConsent ? 'Yes' : 'No']]} />{l.notes && <div className="mt-5 border-t border-divider pt-4"><p className="text-[13.5px] text-muted">Office notes, not shown to the learner</p><p className="mt-1 whitespace-pre-line">{l.notes}</p></div>}</Section>
              <Section title="Parents and guardians" note="They see progress only, never documents or payments" className="lg:col-span-5" actions={<Button small icon={Plus} onClick={() => setMode('parent')}>Link a parent</Button>}>{l.parents.length ? <ul className="divide-y divide-divider">{l.parents.map((p) => <li key={p.parentId} className="flex items-center justify-between gap-3 py-2.5"><Person name={p.parent.user.name} note={`${p.relationship}, ${p.parent.user.phone}`} /><IconButton icon={X} label={`Unlink ${p.parent.user.name}`} onClick={async () => { if (await confirm({ title: `Unlink ${p.parent.user.name}?`, body: `They will no longer see ${l.user.name}'s progress.`, action: 'Unlink', danger: true }) && await run(() => api.delete(`/learners/${id}/parents/${p.parentId}`), 'Parent unlinked')) q.reload(); }} /></li>)}</ul> : <Empty tight icon={Users} title="No one linked">A parent gets their own sign-in and sees lessons, skills and feedback.</Empty>}</Section>
            </div>}
          </div>
        </>
      )}</Load>
      {lesson && <LessonDialog id={lesson} onClose={() => setLesson(null)} onChange={() => { lessons.reload(); q.reload(); }} />}
      {mode === 'book' && e && <SlotDialog enrollmentId={e.id} onClose={() => setMode(null)} onDone={() => { q.reload(); lessons.reload(); }} />}
      {mode === 'enrol' && <EnrolDialog learner={{ id, name: l.user.name }} onClose={() => setMode(null)} onDone={() => done('Learner enrolled')} />}
      {mode === 'edit' && <FormModal title="Edit details" size="lg" onClose={() => setMode(null)} fields={[nameField, ...personal]} defaults={{ ...Object.fromEntries(Object.entries(l).map(([k, x]) => [k, x ?? undefined])), name: l.user.name, phone: l.user.phone, dateOfBirth: l.dateOfBirth?.slice(0, 10) }} onSubmit={async (b) => { await api.patch(`/learners/${id}`, b); done('Details saved'); }} />}
      {mode === 'parent' && <FormModal title="Link a parent or guardian" submit="Link" onClose={() => setMode(null)} defaults={{ relationship: 'Guardian' }} fields={[{ ...nameField }, { name: 'relationship', label: 'Relationship', half: true, rule: v.text(40) }, { name: 'email', label: 'Email', type: 'email', half: true, rule: v.email }, { name: 'phone', label: 'Phone', type: 'tel', half: true, rule: v.phone }]} onSubmit={async (b) => { const { data } = await api.post(`/learners/${id}/parents`, b); done('Parent linked'); if (data.activationUrl) setLink({ url: data.activationUrl, name: b.name, days: 7, title: `${b.name} can now sign in` }); }} />}
      {link && <LinkDialog {...link} onClose={() => setLink(null)} />}
    </Page>
  );
}
