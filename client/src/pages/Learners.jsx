import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { KeyRound, Plus, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useDebounced, useQuery } from '../lib/useQuery.js';
import { addDays, dateKey, fmtDate, label, money, plural } from '../lib/format.js';
import { Button, Empty, Facts, IconButton, Load, Page, Pager, Pick, SearchBox, Section, Status, Table, Tabs, Tag, Toolbar } from '../components/ui.jsx';
import { FormModal, v } from '../components/Form.jsx';
import { useAction, useFeedback } from '../components/feedback.jsx';
import { Documents, LinkDialog, ProgressView } from '../components/shared.jsx';
import { Account } from '../components/account.jsx';
import { LicencePanel } from '../components/licence.jsx';
import { LessonDialog, LessonList, SlotDialog } from '../components/bookings.jsx';

const personal = [
  { name: 'phone', label: 'Phone', type: 'tel', half: true, rule: v.phone }, { name: 'dateOfBirth', label: 'Date of birth', type: 'date', half: true, rule: v.optDate }, { name: 'gender', label: 'Gender', type: 'select', any: 'Not stated', options: ['FEMALE', 'MALE', 'OTHER'], half: true, rule: v.optPick },
  { name: 'preferredTime', label: 'Preferred time', half: true, rule: v.opt(100) }, { name: 'pickupLocation', label: 'Pickup point', half: true, rule: v.opt(200) }, { name: 'address', label: 'Address', half: true, rule: v.opt(300) }, { name: 'notes', label: 'Office notes', type: 'textarea', hint: 'The learner cannot see these', rule: v.opt(2000) },
  { name: 'prefersWomanInstructor', label: 'Prefers a woman instructor', type: 'checkbox', rule: v.bool }, { name: 'holdsDrivingLicence', label: 'Holds a full driving licence', type: 'checkbox', rule: v.bool }, { name: 'contactConsent', label: 'Agreed to be contacted by phone, message or email', type: 'checkbox', rule: v.bool },
];
const nameField = { name: 'name', label: 'Full name', half: true, rule: v.text(100) };

export function EnrolDialog({ learner, onClose, onDone }) {
  const courses = useQuery('/courses');
  if (!courses.data) return null;
  const options = courses.data.filter((c) => c.isActive);
  const perLesson = (id) => options.find((c) => c.id === id)?.pricingModel === 'PER_LESSON';
  return <FormModal title={`Enrol ${learner.name}`} submit="Enrol" onClose={onClose} intro="The course fee is added to their account." fields={[{ name: 'courseId', label: 'Course', type: 'select', options: options.map((c) => ({ value: c.id, label: `${c.name}, ${money(c.pricePaise)}${perLesson(c.id) ? ' a lesson' : ''}` })), rule: v.pick }, { name: 'lessons', label: 'How many lessons', type: 'number', min: 1, max: 60, when: (x) => perLesson(x.courseId), rule: v.optPick }]} onSubmit={async (b) => { await api.post('/enrolments', { learnerId: learner.id, courseId: b.courseId, ...(perLesson(b.courseId) && b.lessons && { lessons: Number(b.lessons) }) }); onDone(); }} />;
}

export default function Learners() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [link, setLink] = useState(null);
  const filter = params.get('filter') ?? '';
  const q = useQuery('/learners', { page, search: useDebounced(search), filter });
  const navigate = useNavigate();
  return (
    <Page title="Learners" actions={<Button kind="primary" icon={Plus} onClick={() => setAdding(true)}>Add learner</Button>}>
      <Section flush>
        <Toolbar><SearchBox value={search} onChange={(s) => { setSearch(s); setPage(1); }} placeholder="Name, phone or email" /><Pick label="Show" any="Everyone" value={filter} onChange={(f) => { setParams(f ? { filter: f } : {}); setPage(1); }} options={[{ value: 'active', label: 'Learning now' }, { value: 'no-enrolment', label: 'Not enrolled' }, { value: 'incomplete-documents', label: 'Papers incomplete' }]} /></Toolbar>
        <Load query={q} empty={<Empty title="No learners match">Try a different search, or add a learner.</Empty>}>{(rows) => <Table caption="Learners" rows={rows} onRow={(r) => navigate(`/learners/${r.id}`)} columns={[
          { head: 'Name', cell: (r) => <><Button kind="quiet" small to={`/learners/${r.id}`} className="-ml-3">{r.name}</Button>{!r.isActive && <Tag>Deactivated</Tag>}</> }, { head: 'Phone', cell: (r) => r.phone }, { head: 'Course', cell: (r) => r.course ?? <span className="text-muted">Not enrolled</span> },
          { head: 'Lessons', cell: (r) => (r.balance ? `${r.balance.completed} of ${r.balance.total}` : '') }, { head: 'Papers', cell: (r) => (r.documentsMissing ? <Tag tone="warn">{r.documentsMissing} missing</Tag> : 'Received') }, { head: 'Owed', align: 'right', cell: (r) => (r.outstandingPaise > 0 ? <b className="font-semibold">{money(r.outstandingPaise)}</b> : 'Paid') },
        ]} />}</Load><Pager meta={q.meta} onPage={setPage} />
      </Section>
      {adding && <FormModal title="Add learner" size="lg" submit="Add learner" onClose={() => setAdding(false)} fields={[nameField, { name: 'email', label: 'Email', type: 'email', half: true, rule: v.email }, ...personal]} onSubmit={async (b) => { const { data } = await api.post('/learners', b); setAdding(false); setLink({ ...data, name: b.name }); q.reload(); }} />}
      {link && <LinkDialog title={`${link.name} is added`} name={link.name} url={link.activationUrl} onClose={() => navigate(`/learners/${link.id}`)} />}
    </Page>
  );
}

function Enrolment({ e, courses, onChange }) {
  const [mode, setMode] = useState(null);
  const { toast } = useFeedback();
  const [run] = useAction();
  const current = ['ACTIVE', 'COMPLETED'].includes(e.status);
  const upgrades = (courses ?? []).filter((c) => c.isActive && c.vehicleType === e.course.vehicleType && c.pricingModel === 'PACKAGE' && c.pricePaise > e.pricePaise);
  const modules = courses?.find((c) => c.id === e.courseId)?.modules.filter((m) => m.kind !== 'PRACTICAL') ?? [];
  const progress = useQuery(current && modules.length ? `/learners/${e.learnerId}/progress` : null);
  const done = (m) => { setMode(null); toast(m); onChange(); };
  return (
    <Section title={e.course.name} note={`Enrolled ${fmtDate(e.startedAt)}, ${money(e.pricePaise)}`} actions={<Status value={e.status} />}>
      <p className="mb-3">{e.balance.completed} of {e.balance.total} lessons done, {e.balance.scheduled} booked, {e.balance.bookable} to book.</p>
      {current && <div className="mb-4 flex flex-wrap gap-2"><Button small kind="primary" disabled={!e.balance.bookable || e.status !== 'ACTIVE'} onClick={() => setMode('book')}>Book a lesson</Button><Button small onClick={() => setMode('lessons')}>Add lessons</Button>{upgrades.length > 0 && e.course.pricingModel === 'PACKAGE' && <Button small onClick={() => setMode('upgrade')}>Upgrade</Button>}</div>}
      {progress.data?.enrollment?.id === e.id && <ul className="mb-4 grid gap-2 sm:grid-cols-2">{progress.data.enrollment.modules.map((m) => <li key={m.id} className="flex items-center justify-between gap-2"><span>{m.title}</span><select aria-label={`${m.title}, sessions done`} className="field w-auto!" value={m.completed} onChange={async (ev) => { if (await run(() => api.put(`/enrolments/${e.id}/modules/${m.id}`, { completedSessions: Number(ev.target.value) }), 'Saved')) progress.reload(); }}>{Array.from({ length: m.sessions + 1 }, (_, i) => <option key={i} value={i}>{i} of {m.sessions}</option>)}</select></li>)}</ul>}
      <div className="border-t border-line pt-4"><Account enrollment={e} onChange={onChange} /></div>
      {mode === 'book' && <SlotDialog enrollmentId={e.id} onClose={() => setMode(null)} onDone={onChange} />}
      {mode === 'lessons' && <FormModal title="Add lessons" submit="Add lessons" onClose={() => setMode(null)} intro="Charged at the current price for this course." defaults={{ quantity: '1' }} fields={[{ name: 'quantity', label: 'How many', type: 'number', min: 1, max: 30, rule: v.int(1, 30) }]} onSubmit={async (b) => { await api.post(`/enrolments/${e.id}/lessons`, b); done(`${plural(b.quantity, 'lesson')} added`); }} />}
      {mode === 'upgrade' && <FormModal title="Upgrade course" submit="Upgrade" onClose={() => setMode(null)} intro="They pay only the difference. Completed lessons, payments and bookings carry over." fields={[{ name: 'courseId', label: 'New course', type: 'select', options: upgrades.map((c) => ({ value: c.id, label: `${c.name}, ${money(c.pricePaise - e.pricePaise)} more` })), rule: v.pick }]} onSubmit={async (b) => { await api.post(`/enrolments/${e.id}/upgrade`, b); done('Course upgraded'); }} />}
    </Section>
  );
}

export function LearnerDetail() {
  const { can } = useAuth();
  const { id } = useParams();
  const [lesson, setLesson] = useState(null);
  if (!can('learners.manage')) return <Page title="Learner progress" back={{ to: '/my-learners', label: 'My learners' }}><ProgressView learnerId={id} onLesson={null} showSummary={false} /></Page>;
  return <OfficeLearner id={id} lesson={lesson} setLesson={setLesson} />;
}
function OfficeLearner({ id, lesson, setLesson }) {
  const q = useQuery(`/learners/${id}`);
  const courses = useQuery('/courses');
  const [tab, setTab] = useState('enrolment');
  const [mode, setMode] = useState(null);
  const [link, setLink] = useState(null);
  const { toast, confirm } = useFeedback();
  const [run, busy] = useAction();
  const lessons = useQuery(tab === 'lessons' ? '/bookings' : null, { learnerId: id, from: addDays(dateKey(), -180), to: addDays(dateKey(), 60), order: 'desc' });
  const l = q.data;
  const done = (m) => { setMode(null); toast(m); q.reload(); };
  return (
    <Page title={l?.user.name ?? 'Learner'} back={{ to: '/learners', label: 'Learners' }} intro={l && <>{l.user.phone}, {l.user.email}</>} actions={l && <><Button icon={KeyRound} busy={busy} onClick={async () => { const r = await run(() => api.post(`/admin/users/${l.user.id}/password-link`)); if (r) setLink({ url: r.data.url, name: l.user.name, days: 1, title: 'New password link' }); }}>Password link</Button><Button onClick={() => setMode('edit')}>Edit details</Button><Button kind="primary" onClick={() => setMode('enrol')}>Enrol in a course</Button></>}>
      <Load query={q} rows={8}>{() => (
        <>
          <Tabs label="Learner record" value={tab} onChange={setTab} tabs={[{ id: 'enrolment', label: 'Course and fees' }, { id: 'lessons', label: 'Lessons' }, { id: 'progress', label: 'Progress' }, { id: 'licence', label: 'Licence and documents' }, { id: 'details', label: 'Details and family' }]} />
          {tab === 'enrolment' && <div className="grid gap-5">{l.enrollments.length ? l.enrollments.map((e) => <Enrolment key={e.id} e={e} courses={courses.data} onChange={q.reload} />) : <div className="panel"><Empty title="Not enrolled yet" action={<Button kind="primary" onClick={() => setMode('enrol')}>Enrol in a course</Button>}>Choose a course to start booking lessons.</Empty></div>}</div>}
          {tab === 'lessons' && <Section title="Lessons" flush><Load query={lessons}>{(rows) => <LessonList lessons={rows} showDate onSelect={setLesson} empty="No lessons booked yet" />}</Load></Section>}
          {tab === 'progress' && <ProgressView learnerId={id} />}
          {tab === 'licence' && <div className="grid items-start gap-5 lg:grid-cols-2"><Section title="Learner Licence and RTO"><LicencePanel learnerId={id} licence={l.licence} facts={l.licenceFacts} manage onChange={q.reload} /></Section><Section title="Documents"><Documents learnerId={id} documents={l.documents} status={l.documentStatus} review onChange={q.reload} /></Section></div>}
          {tab === 'details' && <div className="grid items-start gap-5 lg:grid-cols-2">
            <Section title="Details"><Facts items={[['Date of birth', fmtDate(l.dateOfBirth)], ['Gender', label(l.gender)], ['Address', l.address], ['Pickup point', l.pickupLocation], ['Preferred time', l.preferredTime], ['Woman instructor preferred', l.prefersWomanInstructor ? 'Yes' : 'No'], ['Full driving licence', l.holdsDrivingLicence ? 'Yes' : 'No'], ['Agreed to be contacted', l.contactConsent ? 'Yes' : 'No']]} />{l.notes && <p className="mt-4 border-t border-line pt-3 whitespace-pre-line">{l.notes}</p>}</Section>
            <Section title="Parents and guardians" note="They can see progress only, never documents or payments" actions={<Button small icon={Plus} onClick={() => setMode('parent')}>Link a parent</Button>}>{l.parents.length ? <ul className="divide-y divide-line">{l.parents.map((p) => <li key={p.parentId} className="flex items-center justify-between gap-3 py-2"><span><b className="font-semibold">{p.parent.user.name}</b><span className="block text-[15px] text-muted">{p.relationship}, {p.parent.user.phone}</span></span><IconButton icon={X} label={`Unlink ${p.parent.user.name}`} onClick={async () => { if (await confirm({ title: `Unlink ${p.parent.user.name}?`, body: `They will no longer see ${l.user.name}'s progress.`, action: 'Unlink', danger: true }) && await run(() => api.delete(`/learners/${id}/parents/${p.parentId}`), 'Parent unlinked')) q.reload(); }} /></li>)}</ul> : <p className="text-muted">No one linked.</p>}</Section>
          </div>}
        </>
      )}</Load>
      {lesson && <LessonDialog id={lesson} onClose={() => setLesson(null)} onChange={() => { lessons.reload(); q.reload(); }} />}
      {mode === 'enrol' && <EnrolDialog learner={{ id, name: l.user.name }} onClose={() => setMode(null)} onDone={() => done('Learner enrolled')} />}
      {mode === 'edit' && <FormModal title="Edit details" size="lg" onClose={() => setMode(null)} fields={[nameField, ...personal]} defaults={{ ...Object.fromEntries(Object.entries(l).map(([k, x]) => [k, x ?? undefined])), name: l.user.name, phone: l.user.phone, dateOfBirth: l.dateOfBirth?.slice(0, 10) }} onSubmit={async (b) => { await api.patch(`/learners/${id}`, b); done('Details saved'); }} />}
      {mode === 'parent' && <FormModal title="Link a parent or guardian" submit="Link" onClose={() => setMode(null)} defaults={{ relationship: 'Guardian' }} fields={[{ ...nameField }, { name: 'relationship', label: 'Relationship', half: true, rule: v.text(40) }, { name: 'email', label: 'Email', type: 'email', half: true, rule: v.email }, { name: 'phone', label: 'Phone', type: 'tel', half: true, rule: v.phone }]} onSubmit={async (b) => { const { data } = await api.post(`/learners/${id}/parents`, b); done('Parent linked'); if (data.activationUrl) setLink({ url: data.activationUrl, name: b.name, days: 7, title: `${b.name} can now sign in` }); }} />}
      {link && <LinkDialog {...link} onClose={() => setLink(null)} />}
    </Page>
  );
}
