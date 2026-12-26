import { useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight, BellRing, CalendarClock, Check, ChevronRight, CircleHelp, Ellipsis, Flag, Globe, GraduationCap, Inbox, Mail, MapPin, MessageCircle, MessageSquare, Pencil, Phone, PhoneCall, Plus, Share2, Sparkles, Store, ThumbsUp, Trash2, Users } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useDebounced, useQuery } from '../lib/useQuery.js';
import { dateKey, fmtDate, fmtDay, fmtWhen, inDays, label, plural, toLocalInput } from '../lib/format.js';
import { Avatar, Button, Empty, Facts, Load, Menu, Modal, Note, Page, Pager, Person, Pick, SearchBox, Section, Status, Table, Tag, Toolbar } from '../components/ui.jsx';
import { FieldGrid, FormModal, useFields, v } from '../components/Form.jsx';
import { useAction, useFeedback } from '../components/feedback.jsx';
import { AiSource, CopyButton, LinkDialog } from '../components/shared.jsx';
import { SuccessTick } from '../components/brand.jsx';
import { Flow } from '../components/workflow.jsx';

const STAGES = ['NEW', 'CONTACTED', 'TRIAL_SCHEDULED', 'TRIAL_COMPLETED', 'INTERESTED', 'CONVERTED'];
const STATUSES = [...STAGES, 'LOST'];
const SOURCES = ['PHONE', 'WALK_IN', 'WHATSAPP', 'WEBSITE', 'REFERRAL'];
const STAGE_ICON = { NEW: Inbox, CONTACTED: PhoneCall, TRIAL_SCHEDULED: CalendarClock, TRIAL_COMPLETED: Flag, INTERESTED: ThumbsUp, CONVERTED: GraduationCap };
const VIA = { CALL: Phone, PHONE: Phone, WHATSAPP: MessageCircle, SMS: MessageSquare, EMAIL: Mail, IN_PERSON: Users, WALK_IN: Store, WEBSITE: Globe, REFERRAL: Share2, STATUS: ArrowRight };
const yesNo = { yes: true, no: false };
const fromBool = (b) => (b === true ? 'yes' : b === false ? 'no' : '');
const toBody = ({ hasLearnerLicence, ...b }) => ({ ...b, hasLearnerLicence: yesNo[hasLearnerLicence] ?? null });
const daysTo = (date) => Math.round((Date.parse(date.slice(0, 10)) - Date.parse(dateKey())) / 86_400_000);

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

/* ---------- New enquiry, with help reading a pasted message ---------- */
const ASK = { name: 'Name', phone: 'Phone', email: 'Email', courseCode: 'Course', preferredTime: 'Preferred time', hasLearnerLicence: 'Learner Licence', pickupLocation: 'Pickup point' };
function NewEnquiry({ fields, onClose, onDone }) {
  const [raw, setRaw] = useState('');
  const [found, setFound] = useState(null);
  const [run, reading] = useAction();
  const { can } = useAuth();
  const { toast } = useFeedback();
  const { form, submit, problem, busy } = useFields(fields, async (b) => { const { data } = await api.post('/enquiries', toBody(b)); toast('Enquiry saved'); onDone(data); onClose(); });
  const extract = async () => {
    const res = await run(() => api.post('/enquiries/extract', { notes: raw }));
    if (!res) return;
    const d = res.data;
    const filled = Object.entries({ name: d.name, phone: d.phone, email: d.email, courseId: d.courseId, vehiclePreference: d.vehiclePreference, preferredTime: d.preferredTime, pickupLocation: d.pickupLocation, hasLearnerLicence: fromBool(d.hasLearnerLicence) }).filter(([, x]) => x);
    for (const [k, x] of filled) form.setValue(k, x);
    form.setValue('notes', raw);
    setFound({ ...d, filled: filled.map(([k]) => fields.find((f) => f.name === k).label) });
  };
  const helper = can('ai.use');
  return (
    <Modal title="New enquiry" note="From a call, a visit or a message" size={helper ? 'xl' : 'lg'} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button kind="primary" type="submit" form="new-enquiry" busy={busy}>Save enquiry</Button></>}>
      <div className={helper ? 'grid items-start gap-6 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-8' : ''}>
        {helper && <section aria-label="Read a message" className="graphite on-graphite p-5 lg:sticky lg:top-0">
          <h3 className="flex items-center gap-2.5 text-[17px]"><Sparkles className="size-5 text-accent" aria-hidden />Let us read it for you</h3>
          <label className="mt-3 block"><span className="text-[14px] text-on-dark-2">Paste the message or your call notes</span><textarea className="mt-2 w-full rounded-control border border-white/20 bg-white/8 px-3.5 py-2.5 text-[15px] text-white placeholder:text-white/55 focus:border-accent focus:outline-none" rows={5} maxLength={2000} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder="Neha Deshmukh wants car lessons in the evening, no learner licence, pickup near Baner, 98220 11223" /></label>
          <Button kind="glass" className="mt-3 w-full" disabled={!raw.trim()} busy={reading} onClick={extract}>{found ? 'Read it again' : 'Fill in the form'}</Button>
          <div aria-live="polite">{found ? (
            <div className="fade mt-4 space-y-3 border-t border-white/15 pt-4 text-[14px]">
              {found.filled.length > 0 && <div><p className="text-on-dark-2">Filled in for you to check</p><ul className="mt-1.5 flex flex-wrap gap-x-3.5 gap-y-1">{found.filled.map((n) => <li key={n} className="flex items-center gap-1.5"><Check className="size-4 text-good-on-dark" strokeWidth={2.6} aria-hidden />{n}</li>)}</ul></div>}
              {found.missing.length > 0 && <div><p className="text-on-dark-2">Still to ask</p><ul className="mt-1.5 flex flex-wrap gap-x-3.5 gap-y-1">{found.missing.map((m) => <li key={m} className="flex items-center gap-1.5"><CircleHelp className="size-4 text-warn-on-dark" aria-hidden />{ASK[m] ?? label(m)}</li>)}</ul></div>}
              <div><p className="text-on-dark-2">Suggested next step</p><p className="mt-1 text-[15px] font-medium">{found.suggestedAction}</p></div>
              <AiSource source={found.source} dark />
            </div>
          ) : <p className="mt-3 text-[13.5px] text-on-dark-2">Nothing is saved until you check the form and press Save.</p>}</div>
        </section>}
        <form id="new-enquiry" onSubmit={submit} noValidate>{problem && <div role="alert" className="mb-4"><Note tone="bad">{problem}</Note></div>}<FieldGrid fields={fields} form={form} /></form>
      </div>
    </Modal>
  );
}

/* ---------- The pipeline: every stage with its count, and the filter for the list ---------- */
function Pipeline({ counts, value, onPick }) {
  const all = counts && Object.values(counts).reduce((n, x) => n + x, 0);
  const top = Math.max(1, ...STAGES.map((s) => counts?.[s] ?? 0));
  const cell = (id, text, n, bar) => {
    const on = value === id;
    return (
      <button key={id || 'all'} type="button" aria-pressed={on} onClick={() => onPick(on ? '' : id)} className={`group relative min-w-0 border-divider px-3 pt-3.5 pb-4 text-left transition-colors duration-150 not-last:border-r max-lg:nth-4:border-r-0 max-lg:nth-[n+5]:border-t sm:px-4 lg:pr-3 ${on ? 'bg-brand-wash' : 'hover:bg-surface-2'}`}>
        <span className={`block text-[24px] leading-none font-bold tracking-[-0.03em] tabular-nums sm:text-[28px] ${on ? 'text-brand-text' : ''}`}>{n ?? <span className="skeleton inline-block h-6 w-9 align-top" />}</span>
        <span className={`mt-1.5 block min-h-[34px] text-[13px] leading-[1.3] font-medium lg:min-h-0 lg:truncate lg:text-[13.5px] ${on ? 'text-brand-text' : 'text-ink-2'}`}>{text}</span>
        <span aria-hidden className={`mt-2 block h-1 overflow-hidden rounded-full bg-silver ${id ? '' : 'invisible'}`}>{bar !== undefined && <span className={`grow-x block h-full rounded-full ${id === 'CONVERTED' ? 'bg-good' : id === 'LOST' ? 'bg-muted' : 'bg-vermilion'}`} style={{ width: `${bar}%` }} />}</span>
        {STAGES.indexOf(id) >= 0 && id !== 'CONVERTED' && <ChevronRight aria-hidden className="absolute top-[19px] right-1.5 hidden size-4 text-line-strong xl:block" />}
      </button>
    );
  };
  return (
    <div role="group" aria-label="Filter by stage" className="card mb-5 grid grid-cols-4 overflow-hidden lg:grid-cols-8">
      {cell('', 'All enquiries', all)}
      {STAGES.map((s) => cell(s, label(s), counts && (counts[s] ?? 0), counts && ((counts[s] ?? 0) / top) * 100))}
      {cell('LOST', 'Lost', counts && (counts.LOST ?? 0), counts && ((counts.LOST ?? 0) / top) * 100)}
    </div>
  );
}

const Track = ({ status }) => { const at = STAGES.indexOf(status); return <span aria-hidden className="mt-1.5 flex gap-1">{STAGES.map((s, i) => <span key={s} className={`h-1 w-3.5 rounded-full ${i <= at ? (status === 'CONVERTED' ? 'bg-good' : 'bg-vermilion') : 'bg-silver'}`} />)}</span>; };
function Due({ date }) {
  if (!date) return <span className="text-muted">None set</span>;
  const n = daysTo(date);
  return <span className="inline-block"><span className="block font-medium whitespace-nowrap">{fmtDay(date)}</span><span className={`text-[13.5px] ${n < 0 ? 'font-medium text-bad' : n === 0 ? 'font-medium text-warn' : 'text-muted'}`}>{n < 0 ? plural(-n, 'day') + ' late' : inDays(n).replace(/^./, (c) => c.toUpperCase())}</span></span>;
}

export default function Enquiries() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const status = params.get('status') ?? '';
  const [source, setSource] = useState('');
  const q = useQuery('/enquiries', { page, search: useDebounced(search), status: status === 'DUE' ? '' : status, due: status === 'DUE' ? 'true' : '', source });
  const counts = useQuery(can('reports.view') ? '/dashboard/reports' : null);
  const due = useQuery('/enquiries', { due: 'true', limit: 1 });
  const { fields, ready, error } = useEnquiryFields();
  const navigate = useNavigate();
  const set = (s) => { setParams(s ? { status: s } : {}); setPage(1); };
  const by = counts.data?.enquiryByStatus;
  const open = by && STAGES.slice(0, 5).reduce((n, s) => n + (by[s] ?? 0), 0);
  const filtered = search || status || source;
  return (
    <Page title="Enquiries" intro={by ? `${open} open, ${by.CONVERTED ?? 0} became learners` : 'Everyone who has asked about lessons'} actions={<Button kind="primary" icon={Plus} onClick={() => setParams({ ...(status && { status }), new: '1' })}>New enquiry</Button>}>
      <Pipeline counts={by} value={status} onPick={set} />
      <Section flush>
        <Toolbar>
          <SearchBox value={search} onChange={(s) => { setSearch(s); setPage(1); }} placeholder="Name, phone, email or area" className="min-w-0 flex-1 basis-64 lg:max-w-sm" />
          <Pick label="How they contacted us" any="Any source" value={source} onChange={(s) => { setSource(s); setPage(1); }} options={SOURCES} className="max-sm:flex-1" />
          <button type="button" aria-pressed={status === 'DUE'} onClick={() => set(status === 'DUE' ? '' : 'DUE')} className={`inline-flex min-h-[46px] items-center gap-2 rounded-control border px-4 text-[14.5px] font-semibold transition-colors duration-150 whitespace-nowrap max-sm:flex-1 max-sm:justify-center max-sm:px-3 lg:ml-auto ${status === 'DUE' ? 'border-vermilion bg-brand-soft text-brand-text' : 'border-line-strong hover:border-muted hover:bg-surface-2'}`}><BellRing className="size-[18px] max-sm:hidden" aria-hidden />Follow-up due{due.meta && <span className={`grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-[13px] ${status === 'DUE' ? 'bg-brand text-on-brand' : 'bg-silver'}`}>{due.meta.total}</span>}</button>
        </Toolbar>
        <Load query={q} rows={8} empty={<Empty icon={Inbox} title={filtered ? 'No enquiries match' : 'No enquiries yet'} action={filtered ? <Button onClick={() => { setSearch(''); setSource(''); set(''); }}>Clear filters</Button> : <Button kind="primary" icon={Plus} onClick={() => setParams({ new: '1' })}>New enquiry</Button>}>{filtered ? 'Try a different search or stage.' : 'Calls, walk-ins and website messages all go here.'}</Empty>}>{(rows) => (
          <Table caption="Enquiries" rows={rows} onRow={(r) => navigate(`/enquiries/${r.id}`)} columns={[
            { head: 'Person', cell: (r) => <Person name={r.name} to={`/enquiries/${r.id}`} note={r.phone} /> },
            { head: 'Stage', cell: (r) => <span className="inline-block"><span className={`font-medium ${r.status === 'LOST' ? 'text-muted' : ''}`}>{label(r.status)}</span>{r.status !== 'LOST' && <Track status={r.status} />}</span> },
            { head: 'Wants', cell: (r) => <span className="inline-block"><span className="block">{r.course?.name ?? <span className="text-muted">Not sure yet</span>}</span>{r.preferredTime && <span className="block text-[13.5px] text-muted">{r.preferredTime}</span>}</span> },
            { head: 'Area', cell: (r) => r.pickupLocation ?? <span className="text-muted">Not given</span> },
            { head: 'Follow up', cell: (r) => (['CONVERTED', 'LOST'].includes(r.status) ? <span className="text-muted">Closed</span> : <Due date={r.followUpDate} />) },
            { head: 'Received', corner: true, cell: (r) => { const Icon = VIA[r.source] ?? Inbox; return <span className="inline-block"><span className="block whitespace-nowrap">{fmtDay(r.createdAt)}</span><span className="flex items-center gap-1.5 text-[13.5px] text-muted in-[[data-stack]]:justify-end"><Icon className="size-3.5" aria-hidden />{label(r.source)}</span></span>; } },
          ]} />
        )}</Load>
        <Pager meta={q.meta} onPage={setPage} />
      </Section>
      {params.get('new') && error && !ready && <Modal title="New enquiry" size="sm" onClose={() => set(status)}><Note tone="bad">{error.message}</Note></Modal>}
      {params.get('new') && ready && <NewEnquiry fields={fields} onClose={() => setParams(status ? { status } : {})} onDone={() => { q.reload(); counts.reload(); due.reload(); }} />}
    </Page>
  );
}

/* ---------- One enquiry ---------- */
/** Its path through the stages, using only what was recorded. A stage it passed without a record says so. */
function pathOf(e, act) {
  const when = {};
  for (const f of e.followUps) if (f.toStatus) when[f.toStatus] ??= f.createdAt; // newest first, so this keeps the latest move
  const lost = e.status === 'LOST'; const here = STAGES.indexOf(e.status);
  const steps = STAGES.flatMap((s, i) => {
    const now = s === e.status;
    const state = now ? (s === 'CONVERTED' ? 'done' : 'now') : lost ? (when[s] ? 'done' : null) : i > here ? 'next' : when[s] ? 'done' : 'skip';
    if (!state) return [];
    const at = s === 'NEW' ? e.createdAt : s === 'CONVERTED' ? e.convertedAt ?? when[s] : when[s];
    return [{ label: label(s), icon: STAGE_ICON[s], state, note: s === 'TRIAL_SCHEDULED' && e.trialAt && state !== 'next' ? fmtWhen(e.trialAt) : state === 'skip' ? 'No record' : state === 'next' ? null : at ? fmtDay(at) : null, action: now ? act : null }];
  });
  return lost ? [...steps, { label: 'Lost', state: 'stop', note: when.LOST ? fmtDay(when.LOST) : null }] : steps;
}

const HOW = ['CALL', 'WHATSAPP', 'SMS', 'EMAIL', 'IN_PERSON'];
/** Writing down a conversation is the job staff do most here, so the form is always open. */
function AddNote({ id, boxRef, onDone }) {
  const { toast } = useFeedback();
  const fields = [{ name: 'channel', rule: v.pick }, { name: 'note', label: 'What was said', type: 'textarea', rows: 2, rule: v.text(1000) }, { name: 'nextFollowUpDate', label: 'Next follow-up', type: 'date', rule: v.optDate }];
  const { form, submit, problem, busy } = useFields(fields, async (b, f) => { await api.post(`/enquiries/${id}/follow-ups`, b); f.reset({ channel: 'CALL', note: '', nextFollowUpDate: '' }); toast('Follow-up saved'); onDone(); }, { channel: 'CALL' });
  const how = form.watch('channel');
  const { ref: noteRef, ...note } = form.register('note'); const bad = form.formState.errors.note?.message;
  return (
    <form onSubmit={submit} noValidate className="mb-6 rounded-[14px] border border-line bg-surface-2 p-4 dark:bg-transparent">
      <fieldset><legend className="sr-only">How you spoke</legend><div className="flex flex-wrap gap-2">{HOW.map((c) => { const Icon = VIA[c]; return <label key={c} className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-[14px] font-medium transition-colors duration-150 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-vermilion max-sm:min-h-11 ${how === c ? 'border-vermilion bg-brand-soft text-brand-text' : 'border-line-strong bg-surface text-ink-2 hover:border-muted'}`}><input type="radio" value={c} className="sr-only" {...form.register('channel')} /><Icon className="size-4" aria-hidden />{label(c)}</label>; })}</div></fieldset>
      <label className="mt-3 block"><span className="mb-1.5 block text-[14px] font-semibold">What was said</span><textarea rows={2} className="field" aria-invalid={Boolean(bad)} aria-describedby={bad ? 'note-bad' : undefined} {...note} ref={(el) => { noteRef(el); boxRef.current = el; }} /></label>
      {bad && <p id="note-bad" className="mt-1.5 text-[13.5px] font-medium text-bad">{bad}</p>}
      {problem && <div role="alert" className="mt-3"><Note tone="bad">{problem}</Note></div>}
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3"><label className="max-sm:w-full"><span className="mb-1.5 block text-[14px] font-semibold">Next follow-up</span><input type="date" className="field sm:w-[180px]" min={dateKey()} {...form.register('nextFollowUpDate')} /></label><Button type="submit" kind="dark" busy={busy} className="min-h-[46px] max-sm:w-full">Save follow-up</Button></div>
    </form>
  );
}
function Timeline({ rows }) {
  return (
    <ol className="relative space-y-5">{rows.map((f, i) => { const Icon = f.toStatus === 'NEW' && !f.fromStatus ? Inbox : VIA[f.channel] ?? Inbox; const moved = f.channel === 'STATUS'; return (
      <li key={f.id} className="relative flex gap-3.5">
        {i < rows.length - 1 && <span aria-hidden className="absolute top-10 -bottom-4 left-[17px] w-px bg-line" />}
        <span aria-hidden className={`relative z-10 grid size-9 shrink-0 place-items-center rounded-full ${moved ? 'border border-line bg-surface text-muted' : 'bg-steel-soft text-steel'}`}><Icon className="size-4" /></span>
        <div className="min-w-0 pt-1"><p className={moved ? 'text-ink-2' : 'font-medium'}>{f.note}</p><p className="mt-0.5 text-[13.5px] text-muted">{!moved && `${label(f.channel)}, `}{f.actorName}, {fmtWhen(f.createdAt)}</p></div>
      </li>
    ); })}</ol>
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
  const note = useRef(null);
  const [run, busy] = useAction();
  const e = q.data;
  const closed = e && ['CONVERTED', 'LOST'].includes(e.status);
  const done = (m) => { setMode(null); q.reload(); toast(m); };
  const remove = async () => { if (await confirm({ title: 'Delete this enquiry?', body: `${e.name}'s enquiry and its follow-up notes will be removed for good.`, action: 'Delete enquiry', danger: true }) && await run(() => api.delete(`/enquiries/${id}`), 'Enquiry deleted')) navigate('/enquiries'); };
  const move = async (status) => { if (await run(() => api.patch(`/enquiries/${id}`, { status }), `Moved to ${label(status).toLowerCase()}`)) q.reload(); };
  const options = (courses.data ?? []).filter((c) => c.isActive);
  const next = e && {
    NEW: ['Write down a call', () => { note.current?.scrollIntoView({ block: 'center' }); note.current?.focus(); }], CONTACTED: ['Book a trial', () => setMode('trial')], TRIAL_SCHEDULED: ['Trial is done', () => move('TRIAL_COMPLETED')],
    TRIAL_COMPLETED: ['They are interested', () => move('INTERESTED')], INTERESTED: ['Enrol them', () => setMode('convert')],
  }[e.status];
  const entry = 'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-[14.5px] font-medium';
  return (
    <Page title={e?.name ?? 'Enquiry'} back={{ to: '/enquiries', label: 'Enquiries' }} lead={e && <Avatar name={e.name} className="size-14 text-[18px] max-sm:hidden" />} intro={e && <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5"><Status value={e.status} /><span>{label(e.source)}, received {fmtWhen(e.createdAt)}</span></span>}
      actions={e && (e.status === 'CONVERTED' ? e.learner && <Button kind="primary" to={`/learners/${e.learner.id}`} trail={ArrowRight}>Open learner</Button> : <>
        <Button kind="primary" icon={GraduationCap} disabled={!options.length} onClick={() => setMode('convert')}>Convert to learner</Button>
        <div className="max-sm:flex-none!"><Menu className="right-0 w-60" trigger={({ open, toggle }) => <Button icon={Ellipsis} aria-label="More actions" aria-expanded={open} onClick={toggle} className="px-3!" />}>{(close) => <div className="p-1.5">
          <button type="button" disabled={!ready} className={`${entry} text-ink-2 hover:bg-silver hover:text-ink disabled:opacity-50`} onClick={() => { close(); setMode('edit'); }}><Pencil className="size-[18px]" aria-hidden />Edit details</button>
          <button type="button" className={`${entry} text-ink-2 hover:bg-silver hover:text-ink`} onClick={() => { close(); setMode('status'); }}><ArrowRight className="size-[18px]" aria-hidden />Change stage</button>
          {can('settings.manage') && <button type="button" className={`${entry} text-bad hover:bg-bad-soft`} onClick={() => { close(); remove(); }}><Trash2 className="size-[18px]" aria-hidden />Delete enquiry</button>}
        </div>}</Menu></div></>)}>
      <Load query={q} rows={8}>{() => (<>
        <Section className="mb-5"><Flow label="Enquiry progress" steps={pathOf(e, next && <Button small busy={busy} onClick={next[1]}>{next[0]}</Button>)} /></Section>
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          <div className="grid gap-5 max-lg:contents lg:col-span-7">
          <Section title="Conversation" className="max-lg:order-2">
            {!closed && <AddNote id={id} boxRef={note} onDone={q.reload} />}
            <Timeline rows={e.followUps} />
          </Section>
            {!closed && can('ai.use') && <Section title="Message to send" className="max-lg:order-4" actions={<Button small icon={Sparkles} busy={busy} onClick={async () => { const r = await run(() => api.post(`/enquiries/${id}/draft-message`, {})); if (r) setDraft(r.data); }}>{draft ? 'Write it again' : 'Write a draft'}</Button>}>
              {draft ? <div className="fade space-y-4">
                {[['whatsapp', 'WhatsApp'], ['sms', 'SMS']].map(([k, n]) => <label key={k} className="block"><span className="mb-1.5 flex items-center justify-between text-[14px] font-semibold">{n}</span><textarea className="field" rows={k === 'sms' ? 2 : 4} value={draft[k]} onChange={(ev) => setDraft({ ...draft, [k]: ev.target.value })} /></label>)}
                <div className="flex flex-wrap items-center gap-2"><CopyButton text={draft.whatsapp}>Copy WhatsApp text</CopyButton><CopyButton text={draft.sms}>Copy SMS</CopyButton>
                  {draft.contactConsent && <a className="inline-flex min-h-10 items-center gap-2 rounded-control border border-line-strong px-3.5 text-[14px] font-semibold transition-colors hover:border-muted hover:bg-surface-2 max-sm:min-h-11" target="_blank" rel="noreferrer" href={`https://wa.me/${e.phone.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}?text=${encodeURIComponent(draft.whatsapp)}`}><MessageCircle className="size-[18px]" aria-hidden />Open in WhatsApp</a>}</div>
                {!draft.contactConsent && <Note tone="warn">They have not agreed to be messaged. Ask first, then record it under Edit details.</Note>}<AiSource source={draft.source} />
              </div> : <p className="text-[14.5px] text-muted">You get a WhatsApp and an SMS draft to check. Nothing is sent from here.</p>}
            </Section>}
          </div>
          <div className="grid gap-5 max-lg:contents lg:col-span-5">
            <section aria-label="Contact" className="graphite on-graphite p-5 max-lg:order-1 sm:p-6">
              <div className="flex items-start justify-between gap-3"><h2 className="text-[18px]">Contact</h2><span className={`text-[13.5px] ${e.contactConsent ? 'text-good-on-dark' : 'text-warn-on-dark'}`}>{e.contactConsent ? 'Agreed to be contacted' : 'Has not agreed to messages'}</span></div>
              <p className="mt-3 font-display text-[26px] leading-tight font-bold tracking-[-0.02em] tabular-nums">{e.phone}</p>
              <p className="mt-1 text-[14.5px] break-words text-on-dark-2">{e.email ?? 'No email given'}</p>
              {e.pickupLocation && <p className="mt-1 flex items-center gap-1.5 text-[14.5px] text-on-dark-2"><MapPin className="size-4" aria-hidden />{e.pickupLocation}</p>}
              <div className="mt-4 flex flex-wrap gap-2.5"><a href={`tel:${e.phone.replace(/[^\d+]/g, '')}`} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-control bg-brand px-4 text-[15px] font-semibold text-on-brand transition-colors hover:bg-brand-hover"><Phone className="size-[18px]" aria-hidden />Call</a>{e.email && <a href={`mailto:${e.email}`} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-control border border-white/20 bg-white/10 px-4 text-[15px] font-semibold transition-colors hover:bg-white/16"><Mail className="size-[18px]" aria-hidden />Email</a>}</div>
              {!closed && <p className="mt-4 border-t border-white/12 pt-3.5 text-[14.5px]">{e.followUpDate ? <><span className="text-on-dark-2">Follow up on </span>{fmtDay(e.followUpDate)}, <span className={daysTo(e.followUpDate) < 0 ? 'font-medium text-bad-on-dark' : ''}>{daysTo(e.followUpDate) < 0 ? `${plural(-daysTo(e.followUpDate), 'day')} late` : inDays(daysTo(e.followUpDate))}</span></> : <span className="text-on-dark-2">No follow-up date set</span>}</p>}
            </section>
            {e.trialAt && <Section title="Trial lesson" className="max-lg:order-3" actions={e.status === 'TRIAL_SCHEDULED' && <Button small onClick={() => setMode('trial')}>Change time</Button>}><p className="flex items-center gap-3 font-medium"><span aria-hidden className="grid size-10 place-items-center rounded-full bg-steel-soft text-steel"><CalendarClock className="size-5" /></span>{fmtWhen(e.trialAt)}{new Date(e.trialAt) < new Date() && e.status === 'TRIAL_SCHEDULED' && <Tag tone="warn">Time has passed</Tag>}</p></Section>}
            <Section title="What they want" className="max-lg:order-3">
              <Facts items={[['Course', e.course?.name], ['Vehicle', label(e.vehiclePreference)], ['Learner Licence', { true: 'Has one', false: 'Does not have one' }[e.hasLearnerLicence]], ['Preferred time', e.preferredTime], ['Looked after by', e.assignedTo?.name], e.convertedAt && ['Enrolled on', fmtDate(e.convertedAt)]]} />
              {e.notes && <p className="mt-4 border-t border-divider pt-4 whitespace-pre-line text-ink-2">{e.notes}</p>}
            </Section>
          </div>
        </div>
      </>)}</Load>
      {mode === 'edit' && <FormModal title="Edit enquiry" size="lg" fields={fields} defaults={{ ...Object.fromEntries(Object.entries(e).map(([k, x]) => [k, x ?? undefined])), hasLearnerLicence: fromBool(e.hasLearnerLicence), followUpDate: e.followUpDate?.slice(0, 10) }} onClose={() => setMode(null)} onSubmit={async (b) => { await api.patch(`/enquiries/${id}`, toBody(b)); done('Enquiry saved'); }} />}
      {mode === 'trial' && <FormModal title={e.trialAt ? 'Change the trial time' : 'Book a trial lesson'} submit="Save trial" onClose={() => setMode(null)} defaults={{ trialAt: toLocalInput(e.trialAt) }} fields={[{ name: 'trialAt', label: 'Date and time', type: 'datetime', rule: v.datetime }]} onSubmit={async (b) => { await api.patch(`/enquiries/${id}`, { status: 'TRIAL_SCHEDULED', trialAt: b.trialAt }); done('Trial lesson saved'); }} />}
      {mode === 'status' && <FormModal title="Change stage" defaults={{ status: e.status, trialAt: toLocalInput(e.trialAt) }} onClose={() => setMode(null)} fields={[{ name: 'status', label: 'Stage', type: 'select', any: null, options: STATUSES.filter((s) => s !== 'CONVERTED'), hint: 'To enrol them, use Convert to learner instead.', rule: v.pick }, { name: 'trialAt', label: 'Trial lesson date and time', type: 'datetime', rule: v.optDatetime, when: (x) => x.status === 'TRIAL_SCHEDULED' }]} onSubmit={async (b) => { await api.patch(`/enquiries/${id}`, { status: b.status, ...(b.status === 'TRIAL_SCHEDULED' && { trialAt: b.trialAt }) }); done('Stage changed'); }} />}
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
          setMode(null); setLink({ ...data, course: course.name }); q.reload();
        }} />}
      {link && <LinkDialog title={`${e.name} is enrolled`} name={e.name} url={link.activationUrl} onClose={() => navigate(`/learners/${link.learnerId}`)}><div className="mb-5 flex items-center gap-4"><SuccessTick className="size-14" /><p className="text-[16px] font-medium">Enrolled in {link.course}. The course fee is on their account.</p></div></LinkDialog>}
    </Page>
  );
}
