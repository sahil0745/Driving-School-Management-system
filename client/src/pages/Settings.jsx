import { useEffect, useId, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Building2, CalendarClock, ChevronDown, Gauge, History, IdCard, IndianRupee, KeyRound, LogOut, Plus, ReceiptText, UserCheck, Users, UserX, Workflow, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useIndicator } from '../lib/motion.js';
import { useTheme } from '../lib/theme.jsx';
import { useDebounced, useQuery } from '../lib/useQuery.js';
import { addDays, dateKey, fmtDate, fmtLong, fmtTime, fmtWhen, inputToMinute, label, minuteLabel, minuteToInput, money, plural } from '../lib/format.js';
import { Avatar, Block, Button, Empty, Load, Note, Page, Pager, Person, Pick, SearchBox, Section, Table, Tag, Toolbar } from '../components/ui.jsx';
import { FieldGrid, FormModal, useFields, v } from '../components/Form.jsx';
import { useAction, useFeedback } from '../components/feedback.jsx';
import { LinkDialog } from '../components/shared.jsx';

const DOCS = ['ID_PROOF', 'ADDRESS_PROOF', 'AGE_PROOF', 'PHOTO', 'LEARNER_LICENCE', 'DRIVING_LICENCE'];

/* ---------- What a stored setting looks like ---------- */
// How each kind of setting is shown, and turned back into what the server stores.
const show = (s, x = s.value) => (s.unit === 'time' ? minuteToInput(x) : s.unit === 'money' || s.unit === 'bps' ? String(x / 100) : s.unit === 'list' ? x.join(', ') : s.unit === 'documents' ? x : String(x));
const read = (s, x) => {
  if (s.unit === 'time') return inputToMinute(x);
  if (s.unit === 'money' || s.unit === 'bps') return Math.round(Number(x) * 100);
  if (s.unit === 'documents') return x;
  if (s.unit === 'list') { const items = x.split(',').map((i) => i.trim()).filter(Boolean); return typeof s.default[0] === 'number' ? items.map(Number) : items.map((i) => i.toUpperCase().replaceAll(' ', '_')); }
  return typeof s.default === 'number' ? Number(x) : x.trim();
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const one = (unit, n) => (n === 1 ? unit.replace(/s$/, '') : unit);
/** A value in words, for "was 3 hours" and "the default is 24 hours". */
const say = (s, x) => {
  if (s.unit === 'time') return minuteLabel(x);
  if (s.unit === 'money') return money(x);
  if (s.unit === 'bps') return `${x / 100}%`;
  if (s.unit === 'percent') return `${x}%`;
  if (s.unit === 'documents') return x.map(label).join(', ') || 'none';
  if (s.unit === 'list') return typeof x[0] === 'number' ? `${x.join(', ')} days` : x.map(label).join(', ');
  return x === '' ? 'empty' : s.unit ? `${x} ${one(s.unit, x)}` : String(x);
};
const problem = (s, x) => (typeof s.default === 'number' && (String(x).trim() === '' || Number.isNaN(read(s, x))) ? (s.unit === 'time' ? 'Choose a time' : 'Enter a number') : null);

/** Each group, and what its rules mean in one plain sentence that follows the fields as they change. */
const GROUPS = {
  school: ['The school', Building2, (x) => <>Lessons run between <b>{minuteLabel(x('school.open_minute'))}</b> and <b>{minuteLabel(x('school.close_minute'))}</b>. Office alerts go to <b>{x('school.notification_email') || 'the owner’s own email'}</b>.</>],
  booking: ['Bookings', CalendarClock, (x) => <>Learners can book up to <b>{plural(x('booking.max_advance_days'), 'day')}</b> ahead. Cancelling less than <b>{plural(x('booking.cancel_window_hours'), 'hour')}</b> before the start uses up the lesson.</>],
  pricing: ['Prices', IndianRupee, (x) => <>One extra lesson costs <b>{money(x('pricing.extra_lesson_paise'))}</b>, unless the course has its own price for it.</>],
  licence: ['Licence and RTO', IdCard, (x) => <>A Learner Licence issued today allows an RTO test from <b>{fmtDate(addDays(dateKey(), x('licence.min_wait_days')))}</b>. The school needs <b>{plural(x('licence.required_documents').length, 'paper')}</b> on file before asking for a date.</>],
  readiness: ['Test readiness', Gauge, (x) => <>Learners look ready after <b>{x('readiness.min_lesson_percent')}%</b> of their lessons and a skill average of <b>{x('readiness.min_skill_average')}</b> out of 5, with a mock test passed and a valid licence.</>],
  finance: ['Finance', ReceiptText, (x) => (x('finance.tax_rate_bps') ? <>School fees include <b>{x('finance.tax_rate_bps') / 100}% GST</b>, and every invoice shows how much.</> : <>Prices include <b>no GST</b>, so invoices show no tax line.</>)],
  automation: ['Automation', Workflow, (x) => <>Lesson reminders go out <b>{plural(x('automation.reminder_hours'), 'hour')}</b> before the start. The owner’s report leaves at <b>{minuteLabel(x('automation.daily_report_minute'))}</b>.</>],
};
const HINTS = {
  'school.notification_email': 'New enquiries, breakdowns and the daily report. Leave empty to use the owner’s email.',
  'booking.cancel_window_hours': 'The school can always cancel without using up the lesson.',
  'booking.pickup_buffer_minutes': 'Keeps the instructor and vehicle free to reach the learner’s home.',
  'booking.slot_step_minutes': 'How far apart the offered start times are.',
  'licence.validity_months': 'Used to work out the expiry date when none is entered.',
  'licence.required_documents': 'An RTO test cannot be requested until these are on file.',
  'finance.tax_rate_bps': 'Ask your accountant for the right rate. Leave at 0 if the school is not registered.',
  'finance.gstin': 'Printed on new invoices. Leave empty if the school is not registered.',
  'automation.max_events_per_day': 'Each attempt uses Make.com credits. Urgent messages go first.',
};
const RECORDS = { people: ['Accounts', Users], audit: ['Activity log', History] };

/* ---------- Controls ---------- */
/** A short list as removable chips, with a box to add one more. */
function Chips({ s, value, id, onChange }) {
  const [next, setNext] = useState('');
  const numbers = typeof s.default[0] === 'number';
  const items = value.split(',').map((i) => i.trim()).filter(Boolean);
  const text = (i) => (numbers ? plural(Number(i), 'day') : label(i));
  const add = () => { const t = next.trim(); if (t && !items.some((i) => i.toUpperCase() === t.toUpperCase().replaceAll(' ', '_'))) onChange([...items, t.replaceAll(',', ' ')].join(', ')); setNext(''); };
  return (
    <div>
      <ul className="mb-2.5 flex flex-wrap gap-2">{items.map((i) => <li key={i} className="flex h-10 items-center rounded-full bg-silver pl-4 text-[14.5px] font-medium">{text(i)}<button type="button" aria-label={`Remove ${text(i)}`} disabled={items.length === 1} onClick={() => onChange(items.filter((y) => y !== i).join(', '))} className="ml-0.5 grid size-10 place-items-center rounded-full text-muted transition-colors hover:text-bad disabled:opacity-40"><X className="size-4" aria-hidden /></button></li>)}</ul>
      <div className="flex gap-2"><input id={id} className="field" type={numbers ? 'number' : 'text'} min={numbers ? 0 : undefined} value={next} placeholder={numbers ? 'Number of days' : 'Another method'} onChange={(e) => setNext(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} /><Button disabled={!next.trim()} onClick={add}>Add</Button></div>
    </div>
  );
}
function Control({ s, value, id, bad, onChange }) {
  if (s.unit === 'documents') return <div role="group" aria-label={s.label} className="grid gap-2">{DOCS.map((d) => { const on = value.includes(d); return <label key={d} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-control border px-3.5 text-[15px] transition-colors duration-150 ${on ? 'border-line-strong bg-surface font-medium' : 'border-line text-ink-2 hover:bg-surface-2'}`}><input type="checkbox" className="size-5 accent-(--vermilion)" checked={on} onChange={(e) => onChange(e.target.checked ? [...value, d] : value.filter((x) => x !== d))} />{label(d)}</label>; })}</div>;
  if (s.unit === 'list') return <Chips s={s} value={value} id={id} onChange={onChange} />;
  const number = typeof s.default === 'number' && s.unit !== 'time';
  const unit = { money: null, bps: '%', percent: '%' }[s.unit] ?? (number && s.unit !== 'money' ? one(s.unit, Number(value)) : null);
  return (
    <div className="relative">
      {s.unit === 'money' && <span aria-hidden className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted">₹</span>}
      <input id={id} aria-invalid={Boolean(bad)} aria-describedby={`${id}-n`} className={`field ${number ? 'tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none' : ''} ${s.unit === 'money' ? 'pl-8!' : ''} ${unit ? 'pr-20!' : ''}`} type={s.unit === 'time' ? 'time' : number ? 'number' : s.key.endsWith('email') ? 'email' : 'text'} inputMode={number ? 'decimal' : undefined} step="any" value={value} onChange={(e) => onChange(e.target.value)} />
      {unit && <span aria-hidden className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-[14.5px] text-muted">{unit}</span>}
    </div>
  );
}
function Row({ s, draft, onChange, onUndo }) {
  const id = useId();
  const changed = draft !== undefined; const value = changed ? draft : show(s); const bad = changed && problem(s, value);
  const standard = !changed && !same(s.value, s.default);
  return (
    <li className="grid grid-cols-1 items-start gap-x-10 gap-y-3 px-5 py-5 sm:px-7 md:grid-cols-[minmax(0,1fr)_minmax(0,300px)]">
      <div className="md:pt-2">
        {s.unit === 'documents' ? <p className="font-semibold">{s.label}</p> : <label htmlFor={id} className="font-semibold">{s.label}</label>}
        {HINTS[s.key] && <p className="mt-0.5 max-w-[46ch] text-[14px] text-muted">{HINTS[s.key]}</p>}
        <div id={`${id}-n`} className="text-[14px]">
          {bad ? <p className="mt-1.5 font-medium text-bad">{bad}</p> : changed ? <p className="mt-1.5 flex flex-wrap items-center gap-x-3 text-brand-text"><span>Changed. It was {say(s, s.value)}.</span></p> : null}
          {changed && <button type="button" onClick={onUndo} className="link inline-flex min-h-8 items-center max-lg:min-h-11">Undo</button>}
          {standard && <p className="mt-1.5 text-muted">Usually {say(s, s.default)}. <button type="button" onClick={() => onChange(show(s, s.default))} className="link inline-flex min-h-8 items-center max-lg:min-h-11">Use that</button></p>}
        </div>
      </div>
      <Control s={s} value={value} id={id} bad={bad} onChange={onChange} />
    </li>
  );
}

/* ---------- School rules ---------- */
function Rules({ group, all, draft, setDraft, busy, onSave }) {
  const [title, Icon, sentence] = GROUPS[group];
  const find = (k) => all.find((s) => s.key === k);
  const now = (k) => { const s = find(k); return draft[k] !== undefined && !problem(s, draft[k]) ? read(s, draft[k]) : s.value; };
  const count = Object.keys(draft).length; const bad = Object.entries(draft).some(([k, x]) => problem(find(k), x));
  const set = (s, x) => { const next = { ...draft }; if (!problem(s, x) && same(read(s, x), s.value)) delete next[s.key]; else next[s.key] = x; setDraft(next); };
  const undo = (k) => { const next = { ...draft }; delete next[k]; setDraft(next); };
  const elsewhere = Object.keys(draft).filter((k) => !k.startsWith(`${group}.`)).length;
  return (
    <div className="min-w-0">
      <section aria-label={title} className="card overflow-hidden">
        <header className="graphite on-graphite relative overflow-hidden rounded-none! px-5 py-6 sm:px-7 sm:py-7">
          <svg viewBox="0 0 400 160" preserveAspectRatio="xMaxYMid slice" aria-hidden className="absolute inset-y-0 right-0 h-full w-2/5 max-md:hidden"><path d="M120 200C190 120 330 130 340 60S300 -20 330 -60" fill="none" stroke="var(--graphite-line)" strokeWidth="44" /><path key={group} className="draw" pathLength="1" style={{ '--t': '700ms' }} d="M120 200C190 120 330 130 340 60S300 -20 330 -60" fill="none" stroke="var(--accent)" strokeWidth="2" /></svg>
          <div className="relative"><h2 className="flex items-center gap-2.5 text-[16px]"><Icon className="size-5 text-accent" aria-hidden />{title}</h2><p aria-live="polite" className="mt-3 max-w-[56ch] md:max-w-[min(56ch,calc(100%-190px))] font-display text-[19px] leading-relaxed font-medium tracking-[-0.015em] text-on-dark-2 sm:text-[21px] [&_b]:font-bold [&_b]:text-white">{sentence(now)}</p></div>
        </header>
        <ul className="divide-y divide-divider">{all.filter((s) => s.key.startsWith(`${group}.`)).map((s) => <Row key={s.key} s={s} draft={draft[s.key]} onChange={(x) => set(s, x)} onUndo={() => undo(s.key)} />)}</ul>
      </section>
      {count > 0 && <div role="status" className="rise sticky bottom-[88px] z-20 mt-5 flex flex-wrap items-center gap-3 rounded-[16px] bg-graphite p-2.5 pl-5 text-white shadow-pop lg:bottom-5"><p className="min-w-0 flex-1 text-[15px] font-medium">{plural(count, 'change')} not saved{elsewhere > 0 && <span className="font-normal text-on-dark-2">, {elsewhere} in other sections</span>}</p><div className="flex gap-2"><Button kind="glass" onClick={() => setDraft({})}>Discard</Button><Button kind="primary" busy={busy} disabled={bad} onClick={onSave}>Save changes</Button></div></div>}
    </div>
  );
}

/* ---------- People and records ---------- */
function People() {
  const { user } = useAuth();
  const { confirm, toast } = useFeedback();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [adding, setAdding] = useState(false);
  const [link, setLink] = useState(null);
  const [who, setWho] = useState(null); // whose password is being changed
  const [run, busy] = useAction();
  const q = useQuery('/admin/users', { page, search: useDebounced(search), role });
  const toggle = async (u) => {
    if (u.isActive && !(await confirm({ title: `Deactivate ${u.name}?`, body: 'They are signed out at once and cannot sign in again. Their records stay.', action: 'Deactivate', danger: true }))) return;
    if (await run(() => api.patch(`/admin/users/${u.id}/active`, { isActive: !u.isActive }), u.isActive ? 'Account deactivated' : 'Account activated')) q.reload();
  };
  const newLink = async (u) => { const r = await run(() => api.post(`/admin/users/${u.id}/password-link`)); if (r) setLink({ url: r.data.url, name: u.name, days: 1, title: 'New password link' }); };
  return (
    <Section flush title="Accounts" note="Everyone who can sign in" className="min-w-0" actions={<Button icon={Plus} onClick={() => setAdding(true)}>Add office account</Button>}>
      <Toolbar><SearchBox value={search} onChange={(s) => { setSearch(s); setPage(1); }} placeholder="Name or email" /><Pick label="Role" any="Every role" value={role} onChange={(r) => { setRole(r); setPage(1); }} options={['OWNER', 'STAFF', 'INSTRUCTOR', 'LEARNER', 'PARENT']} /></Toolbar>
      <Load query={q} rows={8} empty={<Empty icon={Users} title="No accounts match" action={<Button onClick={() => { setSearch(''); setRole(''); }}>Show everyone</Button>}>Try another name, email or role.</Empty>}>{(rows) => <Table caption="Accounts" rows={rows} columns={[
        { head: 'Name', cell: (u) => <Person name={u.name} note={u.email} size="size-9 text-[13px]" /> },
        { head: 'Role', corner: true, cell: (u) => <>{u.isActive ? <span className="block">{label(u.roleName)}</span> : <Tag>{label(u.roleName)}, deactivated</Tag>}<span className="block text-[13.5px] whitespace-nowrap text-muted in-[[data-stack]]:hidden">{u.lastLoginAt ? `Last here ${fmtWhen(u.lastLoginAt)}` : 'Never signed in'}</span></> },
        { head: 'Actions', quiet: true, align: 'right', cell: (u) => <span className="flex gap-2 justify-end in-[[data-stack]]:justify-start">{u.roleName === 'OWNER' ? <Button small icon={KeyRound} busy={busy} disabled={!u.isActive} onClick={() => newLink(u)}>Password link</Button> : <Button small disabled={busy || !u.isActive} onClick={() => setWho(u)} aria-label={`Change password for ${u.name}`}><KeyRound className="hidden size-[18px] in-[[data-stack]]:inline" aria-hidden />Change password</Button>}{u.id !== user.id && <Button small icon={u.isActive ? UserX : UserCheck} busy={busy} onClick={() => toggle(u)} aria-label={`${u.isActive ? 'Deactivate' : 'Activate'} ${u.name}`} title={u.isActive ? 'Deactivate' : 'Activate'}><span className="hidden in-[[data-stack]]:inline">{u.isActive ? 'Deactivate' : 'Activate'}</span></Button>}</span> },
      ]} />}</Load><Pager meta={q.meta} onPage={setPage} />
      {adding && <FormModal title="Add office account" submit="Add account" onClose={() => setAdding(false)} intro="Add instructors, learners and parents from their own pages." defaults={{ role: 'STAFF' }} fields={[{ name: 'name', label: 'Full name', rule: v.text(100) }, { name: 'email', label: 'Email', type: 'email', half: true, rule: v.email }, { name: 'phone', label: 'Phone', type: 'tel', half: true, rule: v.phone }, { name: 'role', label: 'Role', type: 'select', any: null, options: [{ value: 'STAFF', label: 'Office staff' }, { value: 'OWNER', label: 'Owner, with full access' }], rule: v.pick }]} onSubmit={async (b) => { const { data } = await api.post('/admin/users', b); setAdding(false); setLink({ url: data.activationUrl, name: b.name, days: 7, title: `${b.name} is added` }); q.reload(); }} />}
      {who && <FormModal title="Change password" note={`${who.name}, ${who.email}`} submit="Change password" onClose={() => setWho(null)} intro="They are signed out at once and sign in with the new password from then on. Tell them yourself, because nobody can look it up later." fields={[{ name: 'password', label: 'New password', type: 'password', autoComplete: 'new-password', hint: 'At least 8 characters', rule: v.password, aside: <button type="button" className="link relative text-[14px] after:absolute after:-inset-x-2 after:-inset-y-3" onClick={() => { setWho(null); newLink(who); }}>Make a link instead</button> }]} onSubmit={async (b) => { await api.post(`/admin/users/${who.id}/password`, b); setWho(null); toast(`Password changed for ${who.name}`); }} />}
      {link && <LinkDialog {...link} onClose={() => setLink(null)} />}
    </Section>
  );
}

const words = (code) => label(code.replace('.', ' ').toUpperCase().replaceAll('_', ' '));
const plain = (k, x) => (x === null || x === undefined ? 'None' : k.endsWith('Paise') && typeof x === 'number' ? money(x) : typeof x === 'boolean' ? (x ? 'Yes' : 'No') : typeof x === 'object' ? JSON.stringify(x, null, 1) : String(x));
const heading = (k) => label(k.replace(/Paise$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').replaceAll('.', ' ').toUpperCase());
/** Who did what, newest first, under one heading per day. */
function Audit() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const q = useQuery('/admin/audit', { page, search: useDebounced(search) });
  return (
    <Section flush title="Activity log" note="Important changes, who made them and when. Nobody can edit this list." className="min-w-0">
      <Toolbar><SearchBox value={search} onChange={(s) => { setSearch(s); setPage(1); }} placeholder="Person or action" /></Toolbar>
      <Load query={q} rows={8} empty={<Empty icon={History} title={search ? 'Nothing matches' : 'Nothing recorded yet'} action={search && <Button onClick={() => setSearch('')}>Show everything</Button>}>{search ? 'Try another person or action.' : 'Payments, bookings, account changes and other important actions appear here.'}</Empty>}>{(rows) => {
        const days = Map.groupBy ? [...Map.groupBy(rows, (a) => dateKey(a.createdAt))] : Object.entries(rows.reduce((o, a) => ({ ...o, [dateKey(a.createdAt)]: [...(o[dateKey(a.createdAt)] ?? []), a] }), {}));
        return <div className="border-t border-divider">{days.map(([day, list]) => <section key={day}><h3 className="bg-surface-2 px-5 py-2 font-sans text-[13.5px] font-medium tracking-normal text-muted sm:px-6">{day === dateKey() ? 'Today' : fmtLong(list[0].createdAt)}</h3><ul className="divide-y divide-divider">{list.map((a) => {
          const row = <><Avatar name={a.actorName} className="size-9 text-[13px]" /><span className="min-w-0 flex-1"><b className="block font-semibold">{words(a.action)}</b><span className="block text-[14px] text-muted">{a.actorName}</span></span><time dateTime={a.createdAt} className="text-[14px] whitespace-nowrap text-ink-2 tabular-nums">{fmtTime(a.createdAt)}</time></>; const box = 'flex items-center gap-3.5 px-5 py-3 sm:px-6';
          return <li key={a.id}>{a.detail && Object.keys(a.detail).length ? <details className="group"><summary className={`row-link cursor-pointer list-none [&::-webkit-details-marker]:hidden ${box}`}>{row}<ChevronDown aria-hidden className="size-[18px] text-muted transition-transform duration-200 group-open:rotate-180" /></summary><dl className="grid grid-cols-1 gap-x-6 gap-y-2 px-5 pt-1 pb-4 text-[14px] sm:grid-cols-[180px_minmax(0,1fr)] sm:pl-[74px]">{Object.entries(a.detail).map(([k, x]) => <div key={k} className="contents"><dt className="text-muted">{heading(k)}</dt><dd className="break-words whitespace-pre-wrap max-sm:-mt-1.5">{plain(k, x)}</dd></div>)}</dl></details> : <div className={`${box} pr-[54px]! sm:pr-[56px]!`}>{row}</div>}</li>;
        })}</ul></section>)}</div>;
      }}</Load><Pager meta={q.meta} onPage={setPage} />
    </Section>
  );
}

/* ---------- The page ---------- */
const MENU = [['School rules', GROUPS], ['People and records', RECORDS]];
function SideMenu({ value, onChange, draft }) {
  const [ref, at] = useIndicator(value);
  return (
    <nav aria-label="Settings" ref={ref} className="sticky top-[92px] border-l border-line max-lg:hidden">
      {at && <span aria-hidden className="absolute top-0 -left-px w-[3px] rounded-full bg-vermilion transition-transform duration-280 ease-glide" style={{ height: at.h - 16, transform: `translateY(${at.y + 8}px)` }} />}
      {MENU.map(([title, set]) => <div key={title} className="pb-5 last:pb-0"><h2 className="mb-1 pl-5 font-sans text-[13px] font-medium tracking-normal text-muted">{title}</h2><ul>{Object.entries(set).map(([id, [text, Icon]]) => { const on = id === value; const n = Object.keys(draft).filter((k) => k.startsWith(`${id}.`)).length; return <li key={id}><button type="button" data-on={on} aria-current={on ? 'page' : undefined} onClick={() => onChange(id)} className={`flex min-h-[42px] w-full items-center gap-3 pr-2 pl-5 text-left text-[15px] transition-colors duration-150 ${on ? 'font-semibold text-ink' : 'text-ink-2 hover:text-ink'}`}><Icon className={`size-[18px] ${on ? 'text-brand-text' : 'text-muted'}`} strokeWidth={on ? 2.1 : 1.8} aria-hidden /><span className="flex-1">{text}</span>{n > 0 && <span className="grid size-5 place-items-center rounded-full bg-brand-soft text-[12px] font-semibold text-brand-text"><span aria-hidden>{n}</span><span className="sr-only">{plural(n, 'change')} not saved</span></span>}</button></li>; })}</ul></div>)}
    </nav>
  );
}
export default function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const asked = params.get('section'); const at = GROUPS[asked] || RECORDS[asked] ? asked : 'school';
  const q = useQuery('/admin/settings');
  const [draft, setDraft] = useState({});
  const [run, busy] = useAction();
  const dirty = Object.keys(draft).length > 0;
  useEffect(() => { // leaving the site with changes not saved asks first
    if (!dirty) return undefined;
    const ask = (e) => e.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [dirty]);
  const open = (id) => setParams(id === 'school' ? {} : { section: id });
  const save = async () => { const body = Object.fromEntries(Object.entries(draft).map(([k, x]) => [k, read(q.data.find((s) => s.key === k), x)])); if (await run(() => api.put('/admin/settings', body), 'Settings saved')) { await q.reload(); setDraft({}); } };
  return (
    <Page title="Settings" intro="How the school runs, who can sign in and what has changed">
      <label className="mb-5 block lg:hidden"><span className="mb-1.5 block text-[14px] font-semibold">Section</span><select className="field" value={at} onChange={(e) => open(e.target.value)}>{MENU.map(([title, set]) => <optgroup key={title} label={title}>{Object.entries(set).map(([id, [text]]) => <option key={id} value={id}>{text}</option>)}</optgroup>)}</select></label>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[208px_minmax(0,1fr)] xl:gap-8">
        <SideMenu value={at} onChange={open} draft={draft} />
        <div key={at} className="fade min-w-0">{at === 'people' ? <People /> : at === 'audit' ? <Audit /> : <Load query={q} skeleton={<Block className="h-[520px]" />}>{(all) => <Rules group={at} all={all} draft={draft} setDraft={setDraft} busy={busy} onSave={save} />}</Load>}</div>
      </div>
    </Page>
  );
}

/* ---------- Your account ---------- */
/** A tiny picture of the app. The wrapper decides whether its colours are the light or the dark ones. */
const Mini = ({ className = '' }) => <span aria-hidden className={`flex h-full w-full bg-canvas ${className}`}><span className="flex w-[28%] flex-col gap-1.5 border-r border-line bg-porcelain p-2"><span className="h-1.5 w-3/4 rounded-full bg-vermilion" /><span className="h-1.5 rounded-full bg-line-strong" /><span className="h-1.5 rounded-full bg-line" /><span className="h-1.5 w-4/5 rounded-full bg-line" /></span><span className="flex flex-1 flex-col gap-1.5 p-2"><span className="h-7 rounded-[5px] bg-graphite" /><span className="grid flex-1 grid-cols-2 gap-1.5"><span className="rounded-[5px] border border-line bg-surface" /><span className="rounded-[5px] border border-line bg-surface" /></span></span></span>;
function Appearance() {
  const { choice, setTheme } = useTheme();
  const light = <span className="paper block size-full"><Mini /></span>; const dark = <span data-theme="dark" className="block size-full"><Mini /></span>;
  return (
    <Section title="Appearance" note="Kept on this device">
      <div role="radiogroup" aria-label="Appearance" className="grid grid-cols-3 gap-3 sm:gap-4">{[['light', 'Light', light], ['dark', 'Dark', dark], ['system', 'Match device', <span key="both" className="relative block size-full">{light}<span className="absolute inset-0" style={{ clipPath: 'polygon(58% 0, 100% 0, 100% 100%, 42% 100%)' }}>{dark}</span></span>]].map(([id, text, art]) => { const on = choice === id; return (
        <label key={id} className="group block cursor-pointer text-center">
          <input type="radio" name="theme" className="peer sr-only" checked={on} onChange={() => setTheme(id)} />
          <span className={`block h-[92px] overflow-hidden rounded-[12px] border transition-shadow duration-200 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-vermilion sm:h-[104px] ${on ? 'border-vermilion shadow-[0_0_0_2px_var(--vermilion)]' : 'border-line group-hover:border-line-strong'}`}>{art}</span>
          <span className={`mt-2 block text-[14px] ${on ? 'font-semibold' : 'text-ink-2'}`}>{text}</span>
        </label>
      ); })}</div>
    </Section>
  );
}
export function Account() {
  const { user, setUser, logout } = useAuth();
  const { toast, fail } = useFeedback();
  const details = [{ name: 'name', label: 'Full name', autoComplete: 'name', half: true, rule: v.text(100) }, { name: 'phone', label: 'Phone', type: 'tel', autoComplete: 'tel', half: true, rule: v.phone }];
  const passwords = [{ name: 'currentPassword', label: 'Current password', type: 'password', autoComplete: 'current-password', half: true, rule: v.text(200) }, { name: 'newPassword', label: 'New password', type: 'password', autoComplete: 'new-password', hint: 'At least 8 characters', half: true, rule: v.password }];
  const a = useFields(details, async (b) => { setUser((await api.patch('/auth/me', b)).data); toast('Details saved'); }, { name: user.name, phone: user.phone ?? '' });
  const p = useFields(passwords, async (b, form) => { await api.post('/auth/change-password', b); form.reset(); toast('Password changed. Other devices were signed out.'); });
  const box = (f, fields, text) => <form onSubmit={f.submit} noValidate>{f.problem && <div role="alert" className="mb-4"><Note tone="bad">{f.problem}</Note></div>}<FieldGrid fields={fields} form={f.form} /><Button kind="primary" type="submit" busy={f.busy} className="mt-5 max-sm:w-full">{text}</Button></form>;
  return (
    <Page title="Your account" intro="Your details, password and how DriveFlow looks on this device">
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        <section aria-label="Signed in as" className="graphite on-graphite relative overflow-hidden p-6 sm:p-7 lg:sticky lg:top-[92px] lg:col-span-4">
          <svg viewBox="0 0 320 300" preserveAspectRatio="xMaxYMin slice" aria-hidden className="absolute inset-0 size-full"><path d="M292 -30C190 60 236 150 296 176S330 214 420 214" fill="none" stroke="var(--graphite-line)" strokeWidth="46" /><path className="draw" pathLength="1" style={{ '--t': '800ms' }} d="M292 -30C190 60 236 150 296 176S330 214 420 214" fill="none" stroke="var(--accent)" strokeWidth="2" /></svg>
          <div className="relative"><Avatar name={user.name} tone="bg-white text-carbon" className="size-[72px] text-[24px]" /><h2 className="mt-5 text-[24px] break-words">{user.name}</h2><p className="mt-0.5 text-[15px] text-on-dark-2">{user.roleLabel}</p>
            <dl className="mt-6 space-y-3 text-[15px]"><div><dt className="text-[13.5px] text-on-dark-2">Email, used to sign in</dt><dd className="break-words">{user.email}</dd></div><div><dt className="text-[13.5px] text-on-dark-2">Phone</dt><dd>{user.phone || 'Not added'}</dd></div></dl>
            <Button kind="glass" icon={LogOut} className="mt-7 w-full" onClick={() => logout().catch(fail)}>Sign out</Button></div>
        </section>
        <div className="grid gap-5 lg:col-span-8"><Section title="Your details">{box(a, details, 'Save details')}</Section><Section title="Password" note="Changing it signs out your other devices">{box(p, passwords, 'Change password')}</Section><Appearance /></div>
      </div>
    </Page>
  );
}
