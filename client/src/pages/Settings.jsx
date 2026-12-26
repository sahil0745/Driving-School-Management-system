import { useState } from 'react';
import { KeyRound, Plus } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useDebounced, useQuery } from '../lib/useQuery.js';
import { fmtWhen, inputToMinute, label, minuteToInput } from '../lib/format.js';
import { Button, Empty, Load, Note, Page, Pager, Pick, SearchBox, Section, Table, Tabs, Tag, Toolbar } from '../components/ui.jsx';
import { FieldGrid, FormModal, useFields, v } from '../components/Form.jsx';
import { useAction, useFeedback } from '../components/feedback.jsx';
import { LinkDialog } from '../components/shared.jsx';

const GROUPS = { school: 'The school', booking: 'Bookings', pricing: 'Prices', licence: 'Licence and RTO', readiness: 'Test readiness guide', finance: 'Finance', automation: 'Automation' };
const DOCS = ['ID_PROOF', 'ADDRESS_PROOF', 'AGE_PROOF', 'PHOTO', 'LEARNER_LICENCE', 'DRIVING_LICENCE'];
// How each kind of setting is shown, and turned back into what the server stores.
const show = (s) => (s.unit === 'time' ? minuteToInput(s.value) : s.unit === 'money' || s.unit === 'bps' ? String(s.value / 100) : s.unit === 'list' ? s.value.join(', ') : s.unit === 'documents' ? s.value : String(s.value));
const read = (s, x) => {
  if (s.unit === 'time') return inputToMinute(x);
  if (s.unit === 'money' || s.unit === 'bps') return Math.round(Number(x) * 100);
  if (s.unit === 'documents') return x;
  if (s.unit === 'list') { const items = x.split(',').map((i) => i.trim()).filter(Boolean); return typeof s.default[0] === 'number' ? items.map(Number) : items.map((i) => i.toUpperCase().replaceAll(' ', '_')); }
  return typeof s.default === 'number' ? Number(x) : x.trim();
};
const suffix = (s) => ({ money: 'rupees', bps: 'percent', list: 'separate with commas', time: null, documents: null }[s.unit] ?? (s.unit in { money: 1, bps: 1, list: 1, time: 1, documents: 1 } ? null : s.unit));

function Policies() {
  const q = useQuery('/admin/settings');
  const [draft, setDraft] = useState({});
  const [run, busy] = useAction();
  const save = async () => { const body = Object.fromEntries(Object.entries(draft).map(([k, x]) => [k, read(q.data.find((s) => s.key === k), x)])); if (await run(() => api.put('/admin/settings', body), 'Settings saved')) { setDraft({}); q.reload(); } };
  const changed = Object.keys(draft).length;
  return <Load query={q} rows={8}>{(all) => <>
    <div className="grid items-start gap-5 lg:grid-cols-2">{Object.entries(GROUPS).map(([g, title]) => <Section key={g} title={title}><div className="space-y-4">{all.filter((s) => s.key.startsWith(`${g}.`)).map((s) => {
      const value = draft[s.key] ?? show(s);
      const set = (x) => setDraft({ ...draft, [s.key]: x });
      if (s.unit === 'documents') return <fieldset key={s.key}><legend className="mb-1 font-medium">{s.label}</legend>{DOCS.map((d) => <label key={d} className="flex items-center gap-2 py-0.5"><input type="checkbox" className="size-5 accent-sign" checked={value.includes(d)} onChange={(e) => set(e.target.checked ? [...value, d] : value.filter((x) => x !== d))} />{label(d)}</label>)}</fieldset>;
      return <label key={s.key} className="block"><span className="mb-1 block font-medium">{s.label}{suffix(s) && <span className="font-normal text-muted">, {suffix(s)}</span>}</span><input className="field" type={s.unit === 'time' ? 'time' : typeof s.default === 'number' ? 'number' : 'text'} step="any" value={value} onChange={(e) => set(e.target.value)} />{s.key === 'finance.tax_rate_bps' && <span className="mt-1 block text-[14px] text-muted">Ask your accountant for the right rate. Leave at 0 if the school is not registered.</span>}</label>;
    })}</div></Section>)}</div>
    <div className="sticky bottom-3 mt-5 flex items-center justify-end gap-2">{changed > 0 && <div className="flex items-center gap-2 rounded-lg border border-line bg-white p-2 pl-4 shadow-lg"><span>{changed} changed</span><Button onClick={() => setDraft({})}>Undo</Button><Button kind="primary" busy={busy} onClick={save}>Save settings</Button></div>}</div>
  </>}</Load>;
}
function People() {
  const { user } = useAuth();
  const { confirm } = useFeedback();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [adding, setAdding] = useState(false);
  const [link, setLink] = useState(null);
  const [run, busy] = useAction();
  const q = useQuery('/admin/users', { page, search: useDebounced(search), role });
  const toggle = async (u) => { if (u.isActive && !(await confirm({ title: `Deactivate ${u.name}?`, body: 'They are signed out at once and cannot sign in again. Their records stay.', action: 'Deactivate', danger: true }))) return; if (await run(() => api.patch(`/admin/users/${u.id}/active`, { isActive: !u.isActive }), u.isActive ? 'Account deactivated' : 'Account activated')) q.reload(); };
  return <Section flush><Toolbar><SearchBox value={search} onChange={(s) => { setSearch(s); setPage(1); }} placeholder="Name or email" /><Pick label="Role" any="Every role" value={role} onChange={(r) => { setRole(r); setPage(1); }} options={['OWNER', 'STAFF', 'INSTRUCTOR', 'LEARNER', 'PARENT']} /><Button icon={Plus} className="ml-auto" onClick={() => setAdding(true)}>Add office account</Button></Toolbar>
    <Load query={q} empty={<Empty title="No accounts match" />}>{(rows) => <Table caption="Accounts" rows={rows} columns={[{ head: 'Name', cell: (u) => <><b className="font-semibold">{u.name}</b><span className="block text-[14px] text-muted">{u.email}</span></> }, { head: 'Role', cell: (u) => label(u.roleName) }, { head: 'Last signed in', cell: (u) => (u.lastLoginAt ? fmtWhen(u.lastLoginAt) : <span className="text-muted">Never</span>) }, { head: 'Status', cell: (u) => <Tag tone={u.isActive ? 'good' : 'idle'}>{u.isActive ? 'Active' : 'Deactivated'}</Tag> }, { head: 'Actions', quiet: true, cell: (u) => <span className="flex justify-end gap-2"><Button small icon={KeyRound} busy={busy} disabled={!u.isActive} onClick={async () => { const r = await run(() => api.post(`/admin/users/${u.id}/password-link`)); if (r) setLink({ url: r.data.url, name: u.name, days: 1, title: 'New password link' }); }}>Password link</Button>{u.id !== user.id && <Button small busy={busy} onClick={() => toggle(u)}>{u.isActive ? 'Deactivate' : 'Activate'}</Button>}</span> }]} />}</Load><Pager meta={q.meta} onPage={setPage} />
    {adding && <FormModal title="Add office account" submit="Add account" onClose={() => setAdding(false)} intro="Add instructors, learners and parents from their own pages." defaults={{ role: 'STAFF' }} fields={[{ name: 'name', label: 'Full name', rule: v.text(100) }, { name: 'email', label: 'Email', type: 'email', half: true, rule: v.email }, { name: 'phone', label: 'Phone', type: 'tel', half: true, rule: v.phone }, { name: 'role', label: 'Role', type: 'select', any: null, options: [{ value: 'STAFF', label: 'Office staff' }, { value: 'OWNER', label: 'Owner, with full access' }], rule: v.pick }]} onSubmit={async (b) => { const { data } = await api.post('/admin/users', b); setAdding(false); setLink({ url: data.activationUrl, name: b.name, days: 7, title: `${b.name} is added` }); q.reload(); }} />}
    {link && <LinkDialog {...link} onClose={() => setLink(null)} />}</Section>;
}
function Audit() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const q = useQuery('/admin/audit', { page, search: useDebounced(search) });
  return <Section flush><Toolbar><SearchBox value={search} onChange={(s) => { setSearch(s); setPage(1); }} placeholder="Person or action" /></Toolbar><Load query={q} empty={<Empty title="Nothing recorded" />}>{(rows) => <Table caption="Audit log" rows={rows} columns={[{ head: 'Action', cell: (a) => <b className="font-semibold">{label(a.action.replace('.', ' ').toUpperCase().replaceAll('_', ' '))}</b> }, { head: 'By', cell: (a) => a.actorName }, { head: 'When', cell: (a) => fmtWhen(a.createdAt) }, { head: 'Details', cell: (a) => a.detail && <details><summary className="cursor-pointer text-sign">Show</summary><pre className="max-w-sm text-left text-[13px] whitespace-pre-wrap">{JSON.stringify(a.detail, null, 1)}</pre></details> }]} />}</Load><Pager meta={q.meta} onPage={setPage} /></Section>;
}
export default function SettingsPage() {
  const [tab, setTab] = useState('policies');
  const View = { policies: Policies, people: People, audit: Audit }[tab];
  return <Page title="Settings"><Tabs label="Settings" value={tab} onChange={setTab} tabs={[{ id: 'policies', label: 'School policies' }, { id: 'people', label: 'Accounts' }, { id: 'audit', label: 'Audit log' }]} /><View /></Page>;
}

export function Account() {
  const { user, setUser } = useAuth();
  const { toast } = useFeedback();
  const details = [{ name: 'name', label: 'Full name', rule: v.text(100) }, { name: 'phone', label: 'Phone', type: 'tel', rule: v.phone }];
  const passwords = [{ name: 'currentPassword', label: 'Current password', type: 'password', autoComplete: 'current-password', rule: v.text(200) }, { name: 'newPassword', label: 'New password', type: 'password', autoComplete: 'new-password', hint: 'At least 8 characters', rule: v.password }];
  const a = useFields(details, async (b) => { setUser((await api.patch('/auth/me', b)).data); toast('Details saved'); }, { name: user.name, phone: user.phone ?? '' });
  const p = useFields(passwords, async (b, form) => { await api.post('/auth/change-password', b); form.reset(); toast('Password changed. Other devices were signed out.'); });
  const box = (f, fields, text) => <form onSubmit={f.submit} noValidate>{f.problem && <div role="alert" className="mb-4"><Note tone="bad">{f.problem}</Note></div>}<FieldGrid fields={fields} form={f.form} /><Button kind="primary" type="submit" busy={f.busy} className="mt-4">{text}</Button></form>;
  return <Page title="Your account" intro={`${user.email}, ${user.roleLabel.toLowerCase()}`}><div className="grid items-start gap-5 md:grid-cols-2"><Section title="Your details">{box(a, details, 'Save details')}</Section><Section title="Password">{box(p, passwords, 'Change password')}</Section></div></Page>;
}
