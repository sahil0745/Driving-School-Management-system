import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { MessageCircle, Plus, Sparkles, Trash2 } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useDebounced, useQuery } from '../lib/useQuery.js';
import { fmtDate, fmtWhen, label, toLocalInput } from '../lib/format.js';
import { Button, Empty, Facts, Load, Modal, Note, Page, Pager, Pick, SearchBox, Section, Status, Table, Toolbar } from '../components/ui.jsx';
import { FieldGrid, FormModal, useFields, v } from '../components/Form.jsx';
import { useAction, useFeedback } from '../components/feedback.jsx';
import { AiSource, CopyButton, LinkDialog } from '../components/shared.jsx';

const STATUSES = ['NEW', 'CONTACTED', 'TRIAL_SCHEDULED', 'TRIAL_COMPLETED', 'INTERESTED', 'CONVERTED', 'LOST'];
const SOURCES = ['PHONE', 'WALK_IN', 'WHATSAPP', 'WEBSITE', 'REFERRAL'];
const yesNo = { yes: true, no: false };
const fromBool = (b) => (b === true ? 'yes' : b === false ? 'no' : '');
const toBody = ({ hasLearnerLicence, ...b }) => ({ ...b, hasLearnerLicence: yesNo[hasLearnerLicence] ?? null });

function useEnquiryFields() {
  const courses = useQuery('/courses');
  const people = useQuery('/enquiries/assignees');
  const fields = [
    { name: 'name', label: 'Name', half: true, rule: v.text(100) }, { name: 'phone', label: 'Phone', type: 'tel', half: true, rule: v.phone },
    { name: 'email', label: 'Email', type: 'email', half: true, rule: v.optEmail }, { name: 'source', label: 'How they contacted us', type: 'select', half: true, options: SOURCES, rule: v.pick },
    { name: 'courseId', label: 'Course', type: 'select', any: 'Not sure yet', half: true, options: (courses.data ?? []).filter((c) => c.isActive).map((c) => ({ value: c.id, label: c.name })), rule: v.optPick },
    { name: 'vehiclePreference', label: 'Vehicle', type: 'select', any: 'Not stated', half: true, options: ['CAR', 'SCOOTER'], rule: v.optPick },
    { name: 'hasLearnerLicence', label: 'Learner Licence', type: 'select', any: 'Not stated', half: true, options: [{ value: 'yes', label: 'Has one' }, { value: 'no', label: 'Does not have one' }], rule: v.optPick },
    { name: 'preferredTime', label: 'Preferred time', half: true, rule: v.opt(100) }, { name: 'pickupLocation', label: 'Pickup point', half: true, rule: v.opt(200) },
    { name: 'followUpDate', label: 'Follow up on', type: 'date', half: true, rule: v.optDate },
    { name: 'assignedToId', label: 'Looked after by', type: 'select', any: 'No one yet', options: (people.data ?? []).map((p) => ({ value: p.id, label: p.name })), rule: v.optPick },
    { name: 'notes', label: 'Notes', type: 'textarea', rule: v.opt(2000) }, { name: 'contactConsent', label: 'They agreed to be contacted by phone, message or email', type: 'checkbox', rule: v.bool },
  ];
  return { fields, ready: Boolean(courses.data && people.data), error: courses.error ?? people.error };
}

function NewEnquiry({ fields, onClose, onDone }) {
  const [raw, setRaw] = useState('');
  const [found, setFound] = useState(null);
  const [run, reading] = useAction();
  const { toast } = useFeedback();
  const { form, submit, problem, busy } = useFields(fields, async (b) => { const { data } = await api.post('/enquiries', toBody(b)); toast('Enquiry saved'); onDone(data); onClose(); });
  const extract = async () => {
    const res = await run(() => api.post('/enquiries/extract', { notes: raw }));
    if (!res) return;
    const d = res.data;
    for (const [k, x] of Object.entries({ name: d.name, phone: d.phone, email: d.email, courseId: d.courseId, vehiclePreference: d.vehiclePreference, preferredTime: d.preferredTime, pickupLocation: d.pickupLocation, hasLearnerLicence: fromBool(d.hasLearnerLicence) })) if (x) form.setValue(k, x);
    form.setValue('notes', raw);
    setFound(d);
  };
  return (
    <Modal title="New enquiry" size="lg" onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button kind="primary" type="submit" form="new-enquiry" busy={busy}>Save enquiry</Button></>}>
      <div className="mb-5 rounded-lg bg-sign-tint p-4">
        <label><span className="mb-1 block font-medium">Paste the message or your call notes</span><textarea className="field" rows={3} maxLength={2000} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder="Neha Deshmukh wants car lessons in the evening, no learner licence, pickup near Baner, 98220 11223" /></label>
        <div className="mt-2 flex flex-wrap items-center gap-3"><Button icon={Sparkles} disabled={!raw.trim()} busy={reading} onClick={extract}>Fill in the form</Button>{found ? <AiSource source={found.source} /> : <span className="text-[15px] text-muted">You check the details before anything is saved.</span>}</div>
        {found && <div className="mt-3 space-y-1"><p><b className="font-semibold">Suggested next step:</b> {found.suggestedAction}</p>{found.missing.length > 0 && <p><b className="font-semibold">Still to ask:</b> {found.missing.map((m) => ({ name: 'name', phone: 'phone', email: 'email', courseCode: 'course', preferredTime: 'preferred time', hasLearnerLicence: 'Learner Licence', pickupLocation: 'pickup point' })[m]).join(', ')}</p>}</div>}
      </div>
      <form id="new-enquiry" onSubmit={submit} noValidate>{problem && <div role="alert" className="mb-4"><Note tone="bad">{problem}</Note></div>}<FieldGrid fields={fields} form={form} /></form>
    </Modal>
  );
}

export default function Enquiries() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const status = params.get('status') ?? '';
  const [source, setSource] = useState('');
  const q = useQuery('/enquiries', { page, search: useDebounced(search), status: status === 'DUE' ? '' : status, due: status === 'DUE' ? 'true' : '', source });
  const { fields, ready } = useEnquiryFields();
  const navigate = useNavigate();
  const set = (s) => { setParams(s ? { status: s } : {}); setPage(1); };
  return (
    <Page title="Enquiries" actions={<Button kind="primary" icon={Plus} onClick={() => setParams({ ...(status && { status }), new: '1' })}>New enquiry</Button>}>
      <Section flush>
        <Toolbar><SearchBox value={search} onChange={(s) => { setSearch(s); setPage(1); }} placeholder="Name, phone, email or area" /><Pick label="Status" any="Any status" value={status} onChange={set} options={[{ value: 'DUE', label: 'Follow-up due' }, ...STATUSES]} /><Pick label="Source" any="Any source" value={source} onChange={(s) => { setSource(s); setPage(1); }} options={SOURCES} /></Toolbar>
        <Load query={q} empty={<Empty title={search || status || source ? 'No enquiries match' : 'No enquiries yet'}>{search || status || source ? 'Try a different search or filter.' : 'Calls, walk-ins and website messages all go here.'}</Empty>}>{(rows) => (
          <Table caption="Enquiries" rows={rows} onRow={(r) => navigate(`/enquiries/${r.id}`)} columns={[
            { head: 'Name', cell: (r) => <Button kind="quiet" small to={`/enquiries/${r.id}`} className="-ml-3">{r.name}</Button> }, { head: 'Status', cell: (r) => <Status value={r.status} /> }, { head: 'Phone', cell: (r) => r.phone },
            { head: 'Course', cell: (r) => r.course?.name ?? <span className="text-muted">Not sure yet</span> }, { head: 'Source', cell: (r) => label(r.source) },
            { head: 'Follow up', cell: (r) => (r.followUpDate ? fmtDate(r.followUpDate) : <span className="text-muted">None</span>) }, { head: 'Received', cell: (r) => fmtDate(r.createdAt) },
          ]} />
        )}</Load>
        <Pager meta={q.meta} onPage={setPage} />
      </Section>
      {params.get('new') && ready && <NewEnquiry fields={fields} onClose={() => setParams(status ? { status } : {})} onDone={q.reload} />}
    </Page>
  );
}

export function EnquiryDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { can } = useAuth();
  const { confirm, toast } = useFeedback();
  const q = useQuery(`/enquiries/${id}`);
  const courses = useQuery('/courses');
  const { fields, ready } = useEnquiryFields();
  const [mode, setMode] = useState(null);
  const [draft, setDraft] = useState(null);
  const [link, setLink] = useState(null);
  const [run, busy] = useAction();
  const e = q.data;
  const closed = e && ['CONVERTED', 'LOST'].includes(e.status);
  const done = (m) => { setMode(null); q.reload(); toast(m); };
  const remove = async () => { if (await confirm({ title: 'Delete this enquiry?', body: `${e.name}'s enquiry and its follow-up notes will be removed for good.`, action: 'Delete enquiry', danger: true }) && await run(() => api.delete(`/enquiries/${id}`), 'Enquiry deleted')) navigate('/enquiries'); };
  const options = (courses.data ?? []).filter((c) => c.isActive);
  return (
    <Page title={e?.name ?? 'Enquiry'} back={{ to: '/enquiries', label: 'Enquiries' }} intro={e && <span className="flex flex-wrap items-center gap-3"><Status value={e.status} />{label(e.source)}, received {fmtWhen(e.createdAt)}</span>}
      actions={e && (e.status === 'CONVERTED' ? <Button kind="primary" to={`/learners/${e.learner?.id}`}>Open learner</Button> : <>{can('settings.manage') && <Button icon={Trash2} busy={busy} onClick={remove}>Delete</Button>}<Button disabled={!ready} onClick={() => setMode('edit')}>Edit</Button><Button onClick={() => setMode('status')}>Change status</Button><Button kind="primary" disabled={!options.length} onClick={() => setMode('convert')}>Convert to learner</Button></>)}>
      <Load query={q}>{() => (
        <div className="grid items-start gap-5 lg:grid-cols-[3fr_2fr]">
          <div className="grid gap-5">
            <Section title="Details"><Facts items={[
              ['Phone', <a className="text-sign underline" href={`tel:${e.phone}`}>{e.phone}</a>], ['Email', e.email], ['Course', e.course?.name], ['Vehicle', label(e.vehiclePreference)], ['Learner Licence', { true: 'Has one', false: 'Does not have one' }[e.hasLearnerLicence]],
              ['Preferred time', e.preferredTime], ['Pickup point', e.pickupLocation], ['Follow up on', fmtDate(e.followUpDate)], ['Looked after by', e.assignedTo?.name], ['Trial lesson', fmtWhen(e.trialAt)], ['Agreed to be contacted', e.contactConsent ? 'Yes' : 'No'],
            ]} />{e.notes && <p className="mt-4 border-t border-line pt-3 whitespace-pre-line">{e.notes}</p>}</Section>
            {!closed && <Section title="Message to send" note="A draft for you to check and send yourself" actions={<Button small icon={Sparkles} busy={busy} onClick={async () => { const r = await run(() => api.post(`/enquiries/${id}/draft-message`, {})); if (r) setDraft(r.data); }}>{draft ? 'Draft again' : 'Draft a message'}</Button>}>
              {draft ? <div className="space-y-3">
                {[['whatsapp', 'WhatsApp'], ['sms', 'SMS']].map(([k, n]) => <label key={k} className="block"><span className="mb-1 block font-medium">{n}</span><textarea className="field" rows={k === 'sms' ? 2 : 4} value={draft[k]} onChange={(ev) => setDraft({ ...draft, [k]: ev.target.value })} /></label>)}
                <div className="flex flex-wrap items-center gap-2"><CopyButton text={draft.whatsapp}>Copy WhatsApp text</CopyButton><CopyButton text={draft.sms}>Copy SMS</CopyButton>
                  {draft.contactConsent && <a className="inline-flex min-h-9 items-center gap-2 rounded-md border border-[#aeb8c4] px-3 text-[15px] font-semibold hover:bg-ground" target="_blank" rel="noreferrer" href={`https://wa.me/${e.phone.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}?text=${encodeURIComponent(draft.whatsapp)}`}><MessageCircle className="size-[18px]" aria-hidden />Open in WhatsApp</a>}</div>
                {!draft.contactConsent && <Note tone="warn">They have not agreed to be messaged. Ask first, then record it under Edit.</Note>}<AiSource source={draft.source} />
              </div> : <p className="text-muted">Nothing is sent from here.</p>}
            </Section>}
          </div>
          <Section title="Follow-ups" actions={!closed && <Button small icon={Plus} onClick={() => setMode('follow')}>Add follow-up</Button>}>
            <ol className="space-y-3 border-l-2 border-line pl-4">{e.followUps.map((f) => <li key={f.id}><p>{f.note}</p><p className="text-[15px] text-muted">{f.channel !== 'STATUS' && `${label(f.channel)}, `}{f.actorName}, {fmtWhen(f.createdAt)}</p></li>)}</ol>
          </Section>
        </div>
      )}</Load>
      {mode === 'edit' && <FormModal title="Edit enquiry" size="lg" fields={fields} defaults={{ ...Object.fromEntries(Object.entries(e).map(([k, x]) => [k, x ?? undefined])), hasLearnerLicence: fromBool(e.hasLearnerLicence), followUpDate: e.followUpDate?.slice(0, 10) }} onClose={() => setMode(null)} onSubmit={async (b) => { await api.patch(`/enquiries/${id}`, toBody(b)); done('Enquiry saved'); }} />}
      {mode === 'status' && <FormModal title="Change status" defaults={{ status: e.status, trialAt: toLocalInput(e.trialAt) }} onClose={() => setMode(null)} fields={[{ name: 'status', label: 'Status', type: 'select', any: null, options: STATUSES.filter((s) => s !== 'CONVERTED'), rule: v.pick }, { name: 'trialAt', label: 'Trial lesson date and time', type: 'datetime', rule: v.optDatetime, when: (x) => x.status === 'TRIAL_SCHEDULED' }]} onSubmit={async (b) => { await api.patch(`/enquiries/${id}`, { status: b.status, ...(b.status === 'TRIAL_SCHEDULED' && { trialAt: b.trialAt }) }); done('Status changed'); }} />}
      {mode === 'follow' && <FormModal title="Add follow-up" submit="Save follow-up" onClose={() => setMode(null)} fields={[{ name: 'channel', label: 'How', type: 'select', options: ['CALL', 'WHATSAPP', 'SMS', 'EMAIL', 'IN_PERSON'], half: true, rule: v.pick }, { name: 'nextFollowUpDate', label: 'Next follow-up', type: 'date', half: true, rule: v.optDate }, { name: 'note', label: 'What was said', type: 'textarea', rule: v.text(1000) }]} onSubmit={async (b) => { await api.post(`/enquiries/${id}/follow-ups`, b); done('Follow-up saved'); }} />}
      {mode === 'convert' && <FormModal title={`Enrol ${e.name}`} submit="Create learner and enrol" onClose={() => setMode(null)} intro="This creates their account, enrolment and course fee together. The enquiry is kept." defaults={{ email: e.email ?? '', courseId: e.course?.id }}
        fields={[
          { name: 'email', label: 'Email for signing in', type: 'email', rule: v.email },
          { name: 'courseId', label: 'Course', type: 'select', options: options.map((c) => ({ value: c.id, label: c.name })), rule: v.pick },
          { name: 'lessons', label: 'How many lessons', type: 'number', min: 1, max: 60, when: (x) => options.find((c) => c.id === x.courseId)?.pricingModel === 'PER_LESSON', rule: v.optPick },
          { name: 'holdsDrivingLicence', label: 'I have seen their full driving licence', type: 'checkbox', when: (x) => options.find((c) => c.id === x.courseId)?.requiresLicence, rule: v.bool },
          { name: 'prefersWomanInstructor', label: 'Prefers a woman instructor', type: 'checkbox', rule: v.bool },
        ]}
        onSubmit={async (b) => {
          const course = options.find((c) => c.id === b.courseId);
          const { data } = await api.post(`/enquiries/${id}/convert`, { email: b.email, enrolment: { courseId: b.courseId, ...(course.pricingModel === 'PER_LESSON' && b.lessons && { lessons: Number(b.lessons) }) }, learner: { prefersWomanInstructor: b.prefersWomanInstructor, holdsDrivingLicence: b.holdsDrivingLicence } });
          setLink({ ...data, course: course.name }); done('Learner enrolled');
        }} />}
      {link && <LinkDialog title={`${e.name} is enrolled`} name={e.name} url={link.activationUrl} onClose={() => navigate(`/learners/${link.learnerId}`)}><p className="mb-2">Enrolled in {link.course}.</p></LinkDialog>}
    </Page>
  );
}
