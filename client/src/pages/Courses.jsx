import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useDebounced, useQuery } from '../lib/useQuery.js';
import { fmtDate, label, money, plural } from '../lib/format.js';
import { Button, Empty, Load, Meter, Page, Pager, Pick, SearchBox, Section, Status, Table, Tag, Toolbar } from '../components/ui.jsx';
import { FormModal, v } from '../components/Form.jsx';
import { useFeedback } from '../components/feedback.jsx';

const editable = [
  { name: 'name', label: 'Name', rule: v.text(100) }, { name: 'description', label: 'Description', type: 'textarea', rule: v.text(1000) },
  { name: 'pricePaise', label: 'Price', type: 'money', half: true, hint: 'Per lesson for pay-per-lesson courses. Existing learners keep their price.', rule: v.rupees(0) }, { name: 'extraLessonPricePaise', label: 'Extra lesson price', type: 'money', half: true, hint: 'Blank uses the school setting', rule: v.rupees(0).or(v.optPick) },
  { name: 'lessonCount', label: 'Lessons included', type: 'number', half: true, rule: v.int(0, 200) }, { name: 'lessonMinutes', label: 'Minutes per lesson', type: 'number', half: true, rule: v.int(10, 240) },
  { name: 'homePickup', label: 'Home pickup', type: 'checkbox', rule: v.bool }, { name: 'includesLicenceService', label: 'Licence and RTO help', type: 'checkbox', rule: v.bool }, { name: 'requiresLicence', label: 'Only for people with a full driving licence', type: 'checkbox', rule: v.bool }, { name: 'isActive', label: 'Open for enrolment', type: 'checkbox', rule: v.bool },
];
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
  return (
    <Page title="Courses" actions={manage && <Button kind="primary" icon={Plus} onClick={() => setEdit({})}>Add course</Button>}>
      <Load query={q}>{(rows) => <div className="grid gap-5 lg:grid-cols-2">{rows.map((c) => (
        <Section key={c.id} title={c.name} note={`${label(c.vehicleType)}, ${plural(c._count.enrollments, 'learner')} now`} actions={manage && <Button small disabled={!skills.data} onClick={() => setEdit(c)}>Edit</Button>}>
          <p className="text-[24px] font-semibold">{money(c.pricePaise)}<span className="text-[17px] font-normal text-muted"> {c.pricingModel === 'PER_LESSON' ? `for each ${c.lessonMinutes}-minute lesson` : `for ${c.lessonCount} lessons of ${c.lessonMinutes} minutes`}</span></p>
          <p className="mt-2">{c.description}</p>
          <ul className="mt-3 flex flex-wrap gap-2">{!c.isActive && <li><Tag tone="bad">Closed to new learners</Tag></li>}{c.homePickup && <li><Tag tone="info">Home pickup</Tag></li>}{c.requiresLicence && <li><Tag tone="warn">Driving licence needed</Tag></li>}{c.modules.filter((m) => m.kind !== 'PRACTICAL').map((m) => <li key={m.id}><Tag>{m.title}{m.sessions > 1 && ` (${m.sessions})`}</Tag></li>)}</ul>
          <p className="mt-3 text-[15px] text-muted">Skills scored: {c.skills.map((s) => s.skill.name).join(', ') || 'none chosen'}</p>
        </Section>
      ))}</div>}</Load>
      {edit && <FormModal title={edit.id ? `Edit ${edit.name}` : 'Add course'} size="lg" onClose={() => setEdit(null)} onSubmit={save}
        defaults={edit.id ? { ...edit, pricePaise: String(edit.pricePaise / 100), extraLessonPricePaise: edit.extraLessonPricePaise === null ? '' : String(edit.extraLessonPricePaise / 100), lessonCount: String(edit.lessonCount), lessonMinutes: String(edit.lessonMinutes), ...Object.fromEntries(edit.skills.map((s) => [`skill_${s.skillId}`, true])) } : { isActive: true, pricingModel: 'PACKAGE', vehicleType: 'CAR' }}
        fields={edit.id ? [...editable, ...(skills.data ?? []).map((s) => ({ name: `skill_${s.id}`, label: `Score skill: ${s.name}`, type: 'checkbox', rule: v.bool }))]
          : [{ name: 'code', label: 'Code', half: true, hint: 'Letters, numbers and underscores. Cannot be changed later.', rule: v.text(40) }, { name: 'vehicleType', label: 'Vehicle', type: 'select', any: null, options: ['CAR', 'SCOOTER'], half: true, rule: v.pick }, { name: 'pricingModel', label: 'Pricing', type: 'select', any: null, options: [{ value: 'PACKAGE', label: 'One price for the course' }, { value: 'PER_LESSON', label: 'Pay per lesson' }], rule: v.pick }, ...editable]} />}
    </Page>
  );
}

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
    <Page title="Enrolments" intro="Enrol someone from their learner page, or by converting an enquiry." actions={<Button to="/learners?filter=no-enrolment">People waiting to enrol</Button>}>
      <Section flush>
        <Toolbar><SearchBox value={search} onChange={reset(setSearch)} placeholder="Learner name, phone or email" /><Pick label="Status" any="Any status" value={status} onChange={reset(setStatus)} options={['ACTIVE', 'COMPLETED', 'UPGRADED', 'CANCELLED']} /><Pick label="Course" any="All courses" value={courseId} onChange={reset(setCourseId)} options={(courses.data ?? []).map((c) => ({ value: c.id, label: c.name }))} /></Toolbar>
        <Load query={q} empty={<Empty title="No enrolments match">Try another filter.</Empty>}>{(rows) => <Table caption="Enrolments" rows={rows} onRow={(r) => navigate(`/learners/${r.learnerId}`)} columns={[
          { head: 'Learner', cell: (r) => <Button kind="quiet" small className="-ml-3" to={`/learners/${r.learnerId}`}>{r.learner.user.name}</Button> }, { head: 'Status', cell: (r) => <Status value={r.status} /> }, { head: 'Course', cell: (r) => r.course.name },
          { head: 'Lessons done', cell: (r) => <div className="min-w-32"><span>{r.balance.completed} of {r.balance.total}</span><Meter value={r.balance.completed} max={r.balance.total} label="Lessons done" /></div> }, { head: 'Started', cell: (r) => fmtDate(r.startedAt) },
          { head: 'Owed', align: 'right', cell: (r) => (r.account.outstandingPaise > 0 ? money(r.account.outstandingPaise) : 'Paid') },
        ]} />}</Load><Pager meta={q.meta} onPage={setPage} />
      </Section>
    </Page>
  );
}
