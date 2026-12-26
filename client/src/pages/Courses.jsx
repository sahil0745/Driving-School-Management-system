import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BadgeCheck, ChevronDown, ClipboardList, Clock3, GraduationCap, IdCard, MapPin, Pencil, Plus, UserPlus } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useDebounced, useQuery } from '../lib/useQuery.js';
import { fmtDate, money, plural } from '../lib/format.js';
import { Block, Button, Empty, Load, Meter, Page, Pager, Person, Pick, SearchBox, Section, Status, Table, Tabs, Tag, Toolbar } from '../components/ui.jsx';
import { FormModal, v } from '../components/Form.jsx';
import { useFeedback } from '../components/feedback.jsx';
import { VehicleArt } from '../components/vehicles.jsx';

const editable = [
  { name: 'name', label: 'Name', rule: v.text(100) }, { name: 'description', label: 'Description', type: 'textarea', rule: v.text(1000) },
  { name: 'pricePaise', label: 'Price', type: 'money', half: true, hint: 'Per lesson for pay-per-lesson courses. Existing learners keep their price.', rule: v.rupees(0) }, { name: 'extraLessonPricePaise', label: 'Extra lesson price', type: 'money', half: true, hint: 'Blank uses the school setting', rule: v.rupees(0).or(v.optPick) },
  { name: 'lessonCount', label: 'Lessons included', type: 'number', half: true, rule: v.int(0, 200) }, { name: 'lessonMinutes', label: 'Minutes per lesson', type: 'number', half: true, rule: v.int(10, 240) },
  { name: 'homePickup', label: 'Home pickup', type: 'checkbox', rule: v.bool }, { name: 'includesLicenceService', label: 'Licence and RTO help', type: 'checkbox', rule: v.bool }, { name: 'requiresLicence', label: 'Only for people with a full driving licence', type: 'checkbox', rule: v.bool }, { name: 'isActive', label: 'Open for enrolment', type: 'checkbox', rule: v.bool },
];

/** One course as a wide line in the catalogue: the vehicle, what it includes, and the price. */
function Course({ c, lead, manage, ready, onEdit, i }) {
  const per = c.pricingModel === 'PER_LESSON';
  const extras = c.modules.filter((m) => m.kind !== 'PRACTICAL');
  const has = [c.homePickup && [MapPin, 'Home pickup'], c.includesLicenceService && [IdCard, 'Licence and RTO help'], c.requiresLicence && [BadgeCheck, 'Full licence needed']].filter(Boolean);
  return (
    <li className="rise card overflow-hidden" style={{ '--i': i }}>
      <div className="grid grid-cols-1 md:grid-cols-[232px_minmax(0,1fr)] xl:grid-cols-[264px_minmax(0,1fr)_minmax(0,250px)]">
        <div className={`relative grid place-items-center overflow-hidden px-6 py-5 max-md:h-[136px] ${lead ? 'bg-graphite' : 'bg-surface-2 dark:bg-graphite-2'}`}>
          <svg viewBox="0 0 264 180" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden><path d="M-10 150C70 150 90 92 160 96S250 70 280 20" fill="none" stroke={lead ? 'var(--graphite-line)' : 'var(--silver)'} strokeWidth="26" /><path d="M-10 150C70 150 90 92 160 96S250 70 280 20" fill="none" stroke={lead ? 'var(--accent)' : 'var(--line-strong)'} strokeWidth="1.500" strokeDasharray="8 9" /></svg>
          <VehicleArt type={c.vehicleType} className="relative w-[190px] max-md:w-[168px]" />
          {lead && <span className="absolute top-3.5 left-4 text-[13px] font-medium text-on-dark-2">Most learners now</span>}
        </div>
        <div className="min-w-0 p-5 sm:p-6">
          <h2 className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[21px]">{c.name}{!c.isActive && <Tag tone="bad">Closed to new learners</Tag>}</h2>
          <p className="mt-1.5 max-w-[62ch] text-ink-2">{c.description}</p>
          {has.length > 0 && <ul className="mt-3.5 flex flex-wrap gap-x-5 gap-y-2 text-[14px]">{has.map(([Icon, text]) => <li key={text} className="flex items-center gap-2"><Icon className="size-4 text-muted" aria-hidden />{text}</li>)}</ul>}
          <details className="group/d mt-4"><summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1.5 rounded-md text-[14px] font-semibold text-brand-text max-sm:min-h-11 [&::-webkit-details-marker]:hidden">Sessions and skills<ChevronDown className="size-4 transition-transform duration-200 group-open/d:rotate-180" aria-hidden /></summary>
            <div className="fade grid grid-cols-1 gap-x-8 gap-y-4 pt-2 sm:grid-cols-2"><div><h3 className="font-sans text-[13.5px] font-medium tracking-normal text-muted">Besides driving lessons</h3>{extras.length ? <ul className="mt-1.5 space-y-1">{extras.map((m) => <li key={m.id} className="flex justify-between gap-3"><span>{m.title}</span><span className="text-muted tabular-nums">{plural(m.sessions, 'session')}</span></li>)}</ul> : <p className="mt-1.5">Nothing extra</p>}</div>
              <div><h3 className="font-sans text-[13.5px] font-medium tracking-normal text-muted">Skills the instructor scores</h3><p className="mt-1.5">{c.skills.map((s) => s.skill.name).join(', ') || 'None chosen'}</p></div></div>
          </details>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 border-divider p-5 max-xl:border-t max-xl:py-4 sm:px-6 md:col-span-2 xl:col-span-1 xl:flex-col xl:items-stretch xl:justify-start xl:border-l xl:py-6">
          <div><p className="font-display text-[32px] leading-none font-bold tracking-[-0.03em] tabular-nums">{money(c.pricePaise)}</p><p className="mt-1.5 text-[14px] text-muted">{per ? 'for each lesson' : 'for the whole course'}</p></div>
          <dl className="flex flex-wrap gap-x-7 gap-y-2 text-[14.5px] xl:mt-1 xl:flex-col"><div className="flex items-center gap-2"><dt className="sr-only">Lessons</dt><Clock3 className="size-4 text-muted" aria-hidden /><dd>{per ? `${c.lessonMinutes}-minute lessons` : `${c.lessonCount} lessons of ${c.lessonMinutes} min`}</dd></div><div className="flex items-center gap-2"><dt className="sr-only">Learners</dt><GraduationCap className="size-4 text-muted" aria-hidden /><dd>{plural(c._count.enrollments, 'learner')} now</dd></div></dl>
          {manage && <Button small icon={Pencil} disabled={!ready} onClick={onEdit} aria-label={`Edit course, ${c.name}`} className="xl:mt-auto xl:self-start">Edit course</Button>}
        </div>
      </div>
    </li>
  );
}

export default function Courses() {
  const q = useQuery('/courses');
  const skills = useQuery('/courses/skills');
  const { can } = useAuth();
  const { toast } = useFeedback();
  const [edit, setEdit] = useState(null);
  const manage = can('courses.manage');
  const save = async (b) => {
    if (edit.id) {
      const skillIds = skills.data.filter((s) => b[`skill_${s.id}`]).map((s) => s.id);
      await api.patch(`/courses/${edit.id}`, { ...Object.fromEntries(editable.map((f) => [f.name, b[f.name]])), skillIds });
    } else await api.post('/courses', b);
    setEdit(null); toast('Course saved'); q.reload();
  };
  const open = q.data?.filter((c) => c.isActive).length;
  return (
    <Page title="Courses" intro={q.data ? `${plural(open, 'course')} open for enrolment` : 'What the school teaches'} actions={manage && <Button kind="primary" icon={Plus} onClick={() => setEdit({})}>Add course</Button>}>
      <Load query={q} skeleton={<div role="status" aria-label="Loading courses" className="grid gap-5">{[0, 1, 2].map((i) => <Block key={i} className="h-[200px]" />)}</div>} empty={<div className="card"><Empty icon={GraduationCap} title="No courses yet">Add the first course to start enrolling learners.</Empty></div>}>{(rows) => {
        const most = Math.max(...rows.map((c) => c._count.enrollments)); const lead = most > 0 && rows.find((c) => c._count.enrollments === most);
        return <ul className="grid gap-5">{[...rows].sort((a, b) => (b === lead) - (a === lead) || b.isActive - a.isActive).map((c, i) => <Course key={c.id} c={c} i={i} lead={c === lead} manage={manage} ready={Boolean(skills.data)} onEdit={() => setEdit(c)} />)}</ul>;
      }}</Load>
      {edit && <FormModal title={edit.id ? `Edit ${edit.name}` : 'Add course'} size="lg" onClose={() => setEdit(null)} onSubmit={save}
        defaults={edit.id ? { ...edit, pricePaise: String(edit.pricePaise / 100), extraLessonPricePaise: edit.extraLessonPricePaise === null ? '' : String(edit.extraLessonPricePaise / 100), lessonCount: String(edit.lessonCount), lessonMinutes: String(edit.lessonMinutes), ...Object.fromEntries(edit.skills.map((s) => [`skill_${s.skillId}`, true])) } : { isActive: true, pricingModel: 'PACKAGE', vehicleType: 'CAR' }}
        fields={edit.id ? [...editable, ...(skills.data ?? []).map((s) => ({ name: `skill_${s.id}`, label: `Score skill: ${s.name}`, type: 'checkbox', half: true, rule: v.bool }))]
          : [{ name: 'code', label: 'Code', half: true, hint: 'Letters, numbers and underscores. Cannot be changed later.', rule: v.text(40) }, { name: 'vehicleType', label: 'Vehicle', type: 'select', any: null, options: ['CAR', 'SCOOTER'], half: true, rule: v.pick }, { name: 'pricingModel', label: 'Pricing', type: 'select', any: null, options: [{ value: 'PACKAGE', label: 'One price for the course' }, { value: 'PER_LESSON', label: 'Pay per lesson' }], rule: v.pick }, ...editable]} />}
    </Page>
  );
}

const KINDS = [['ACTIVE', 'Learning now'], ['COMPLETED', 'Completed'], ['UPGRADED', 'Upgraded'], ['CANCELLED', 'Cancelled'], ['', 'All']];
export function Enrolments() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ACTIVE');
  const [courseId, setCourseId] = useState('');
  const q = useQuery('/enrolments', { page, search: useDebounced(search), status, courseId });
  const courses = useQuery('/courses');
  const navigate = useNavigate();
  const reset = (fn) => (x) => { fn(x); setPage(1); };
  return (
    <Page title="Enrolments" intro="Enrol someone from their own page, or by converting an enquiry." actions={<Button icon={UserPlus} to="/learners?filter=no-enrolment">People waiting to enrol</Button>}>
      <Section flush>
        <Tabs label="Status" className="px-5 sm:px-6" value={status || 'all'} onChange={reset((s) => setStatus(s === 'all' ? '' : s))} tabs={KINDS.map(([id, text]) => ({ id: id || 'all', label: text, count: id === status && !search && !courseId ? q.meta?.total : undefined }))} />
        <Toolbar><SearchBox value={search} onChange={reset(setSearch)} placeholder="Learner name, phone or email" className="min-w-0 flex-1 basis-64 lg:max-w-md" /><Pick label="Course" any="All courses" value={courseId} onChange={reset(setCourseId)} options={(courses.data ?? []).map((c) => ({ value: c.id, label: c.name }))} className="max-sm:w-full" /></Toolbar>
        <Load query={q} rows={8} empty={<Empty icon={ClipboardList} title="No enrolments match">Try another status, course or name.</Empty>}>{(rows) => <Table caption="Enrolments" rows={rows} onRow={(r) => navigate(`/learners/${r.learnerId}`)} columns={[
          { head: 'Learner', cell: (r) => <Person name={r.learner.user.name} to={`/learners/${r.learnerId}`} note={r.learner.user.phone} /> },
          { head: 'Course', cell: (r) => <span className="flex items-center gap-3"><span aria-hidden className="grid h-9 w-14 place-items-center rounded-lg bg-surface-2 max-xl:hidden dark:bg-graphite-2"><VehicleArt type={r.course.vehicleType} className="w-12" /></span><span><span className="block">{r.course.name}</span><span className="block text-[13.5px] text-muted">Since {fmtDate(r.startedAt)}</span></span></span> },
          { head: 'Lessons', cell: (r) => <span className="block w-full max-w-[190px] min-w-[120px]"><span className="mb-1.5 flex justify-between gap-2 text-[13.5px]"><b className="font-semibold tabular-nums">{r.balance.completed} of {r.balance.total}</b><span className="text-muted">{r.balance.scheduled > 0 ? `${r.balance.scheduled} booked` : `${r.balance.percent}%`}</span></span><Meter value={r.balance.completed} max={r.balance.total} tone={r.balance.completed >= r.balance.total ? 'good' : 'brand'} label={`Lessons completed by ${r.learner.user.name}`} className="h-1.5" /></span> },
          ...(status ? [] : [{ head: 'Status', cell: (r) => <Status value={r.status} /> }]),
          { head: 'Paid', align: 'right', cell: (r) => <span className="tabular-nums">{money(r.account.paidPaise)}</span> },
          { head: 'To pay', align: 'right', corner: true, cell: (r) => (r.account.outstandingPaise > 0 ? <b className="font-semibold tabular-nums">{money(r.account.outstandingPaise)}</b> : <span className="text-muted">Nothing</span>) },
        ]} />}</Load><Pager meta={q.meta} onPage={setPage} />
      </Section>
    </Page>
  );
}
