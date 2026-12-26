import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Plus, TriangleAlert } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useQuery } from '../lib/useQuery.js';
import { fmtDate, fmtTime, fmtWhen, inDays, label, money, plural, toLocalInput } from '../lib/format.js';
import { Button, Empty, Facts, Load, Note, Page, Pick, Plate, Section, Status, Table, Tabs, Tag, Toolbar } from '../components/ui.jsx';
import { FormModal, v } from '../components/Form.jsx';
import { useAction, useFeedback } from '../components/feedback.jsx';
import { BarList } from '../components/shared.jsx';

const DUE = { insuranceExpiry: 'Insurance', pollutionExpiry: 'Pollution (PUC)', fitnessExpiry: 'Fitness', nextServiceDate: 'Service' };
const Deadline = ({ d }) => <span className={d.days <= 7 ? 'font-semibold text-plate-red' : 'text-caution'}>{DUE[d.kind]} {d.days < 0 ? `overdue since ${fmtDate(d.date)}` : `due ${inDays(d.days)}`}</span>;
const date = (name, text) => ({ name, label: text, type: 'date', half: true, rule: v.optDate });
const nowInput = () => toLocalInput(new Date());

/** Instructors and staff can report a breakdown. The vehicle is blocked at once. */
export function Report({ vehicle, kind, onClose, onDone }) {
  const { toast } = useFeedback();
  const down = kind === 'breakdown';
  return <FormModal title={down ? `Report a breakdown` : 'Report a problem'} submit={down ? 'Report breakdown' : 'Send report'} danger={down} onClose={onClose} intro={<><Plate>{vehicle.registrationNumber}</Plate><p className="mt-2">{down ? 'The vehicle comes off the road straight away and the office is alerted.' : 'For things that need attention but are safe to drive with. The vehicle stays in use.'}</p></>} fields={[{ name: 'description', label: 'What is wrong?', type: 'textarea', rule: v.text(500) }]}
    onSubmit={async (b) => { const { data } = await api.post(`/vehicles/${vehicle.id}/${down ? 'breakdown' : 'issues'}`, b); toast(down ? `Breakdown reported. ${plural(data.affected, 'upcoming lesson')} affected.` : 'Problem reported to the office'); onDone(data); }} />;
}

export default function Fleet() {
  const q = useQuery('/vehicles');
  const { can } = useAuth();
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [adding, setAdding] = useState(false);
  const [report, setReport] = useState(null);
  const navigate = useNavigate();
  const office = can('vehicles.view');
  const teachers = useQuery(can('vehicles.manage') ? '/instructors' : null);
  const { toast } = useFeedback();
  return (
    <Page title={office ? 'Fleet' : 'Vehicles'} intro={!office && 'Report a problem as soon as you notice it.'} actions={can('vehicles.manage') && <Button kind="primary" icon={Plus} onClick={() => setAdding(true)}>Add vehicle</Button>}>
      <Section flush><Toolbar><Pick label="Type" any="Cars and scooters" value={type} onChange={setType} options={['CAR', 'SCOOTER']} /><Pick label="Status" any="Any status" value={status} onChange={setStatus} options={['ACTIVE', 'MAINTENANCE', 'BREAKDOWN', 'INACTIVE']} /></Toolbar>
        <Load query={q}>{(all) => { const rows = all.filter((x) => (!type || x.type === type) && (!status || x.status === status)); return rows.length ? <Table caption="Vehicles" rows={rows} onRow={office ? (r) => navigate(`/fleet/${r.id}`) : undefined} columns={[
          { head: 'Vehicle', cell: (r) => (office ? <button type="button" onClick={() => navigate(`/fleet/${r.id}`)}><Plate>{r.registrationNumber}</Plate></button> : <Plate>{r.registrationNumber}</Plate>) }, { head: 'Model', cell: (r) => <>{r.model}{r.isDualControl && <span className="block text-[14px] whitespace-nowrap text-muted">Dual control</span>}</> },
          office && { head: 'Usually with', cell: (r) => r.assignedInstructor?.user.name ?? <span className="text-muted">Anyone</span> }, office && { head: 'Lessons ahead', cell: (r) => r._count.bookings }, { head: 'Needs attention', cell: (r) => (r.deadlines.length ? <Deadline d={r.deadlines[0]} /> : <span className="text-muted">Nothing due</span>) }, { head: 'Status', cell: (r) => <Status value={r.status} text={r.status === 'ACTIVE' ? 'On the road' : undefined} /> },
          !office && { head: 'Report', quiet: true, cell: (r) => <span className="flex flex-wrap gap-2"><Button small onClick={() => setReport({ vehicle: r, kind: 'issue' })}>Problem</Button><Button small icon={TriangleAlert} disabled={r.status === 'BREAKDOWN'} onClick={() => setReport({ vehicle: r, kind: 'breakdown' })}>Breakdown</Button></span> },
        ].filter(Boolean)} /> : <Empty title="No vehicles match">Try another filter.</Empty>; }}</Load>
      </Section>
      {report && <Report {...report} onClose={() => setReport(null)} onDone={() => { setReport(null); q.reload(); }} />}
      {adding && <FormModal title="Add vehicle" size="lg" submit="Add vehicle" onClose={() => setAdding(false)} defaults={{ type: 'CAR', isDualControl: true, odometerKm: '0' }} fields={[{ name: 'registrationNumber', label: 'Registration', half: true, placeholder: 'MH 12 AB 1234', rule: v.text(20) }, { name: 'type', label: 'Type', type: 'select', any: null, options: ['CAR', 'SCOOTER'], half: true, rule: v.pick }, { name: 'model', label: 'Model', half: true, rule: v.text(60) }, ...vehicleFields(teachers.data)]} onSubmit={async (b) => { await api.post('/vehicles', b); setAdding(false); toast('Vehicle added'); q.reload(); }} />}
    </Page>
  );
}
const vehicleFields = (teachers) => [{ name: 'odometerKm', label: 'Odometer, km', type: 'number', half: true, rule: v.int(0, 2_000_000) }, { name: 'assignedInstructorId', label: 'Usually with', type: 'select', any: 'Anyone', half: true, options: (teachers ?? []).map((t) => ({ value: t.id, label: t.user.name })), rule: v.optPick }, date('nextServiceDate', 'Next service'), date('insuranceExpiry', 'Insurance expires'), date('pollutionExpiry', 'Pollution certificate expires'), date('fitnessExpiry', 'Fitness certificate expires'), { name: 'isDualControl', label: 'Dual controls fitted', type: 'checkbox', rule: v.bool }];

/** Lessons left without a vehicle, each with replacements the server has already checked. */
function Replacements({ vehicleId, onChange }) {
  const q = useQuery(`/vehicles/${vehicleId}/affected`);
  const [pick, setPick] = useState({});
  const [results, setResults] = useState(null);
  const [run, busy] = useAction();
  const refresh = () => { q.reload(); onChange(); };
  const one = async (b) => { if (await run(() => api.post(`/bookings/${b.id}/reassign`, { vehicleId: pick[b.id] ?? b.options[0].id, reason: 'Vehicle unavailable' }), (r) => `${b.learner} now has ${r.data.vehicle.registrationNumber}`)) refresh(); };
  const all = async () => { const r = await run(() => api.post(`/vehicles/${vehicleId}/reassign-affected`), (x) => `${x.data.filter((y) => y.ok).length} of ${plural(x.data.length, 'lesson')} moved to another vehicle`); if (r) { setResults(r.data); refresh(); } };
  const failed = results?.filter((r) => !r.ok) ?? [];
  if (q.data?.length === 0 && !failed.length) return <Note tone="good">Every upcoming lesson has a working vehicle.</Note>;
  return (
    <Section title="Lessons that need another vehicle" note="Times stay the same. Each swap is checked again before it is saved." actions={q.data?.length > 0 && <Button kind="primary" busy={busy} onClick={all}>Reassign all {q.data.length}</Button>} flush>
      {failed.length > 0 && <div className="px-5 pb-3"><Note tone="bad"><b className="font-semibold">Still to sort out:</b> {failed.map((f) => `${f.learner}, ${fmtWhen(f.startAt)} (${f.reason})`).join('; ')}</Note></div>}
      <Load query={q}>{(rows) => <ul className="divide-y divide-line">{rows.map((b) => <li key={b.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5"><span className="min-w-52 flex-1"><b className="font-semibold">{b.learner}</b><span className="block text-[15px] text-muted">{fmtWhen(b.startAt)} to {fmtTime(b.endAt)}, {b.instructor.name}</span></span>
        {b.options.length ? <><label><span className="sr-only">Replacement for {b.learner}</span><select className="field w-auto!" value={pick[b.id] ?? b.options[0].id} onChange={(e) => setPick({ ...pick, [b.id]: e.target.value })}>{b.options.map((o) => <option key={o.id} value={o.id}>{o.registrationNumber}, {o.model}</option>)}</select></label><Button small busy={busy} onClick={() => one(b)}>Reassign</Button></> : <Tag tone="bad">No vehicle free. Move or cancel this lesson.</Tag>}</li>)}</ul>}</Load>
    </Section>
  );
}

export function VehicleDetail() {
  const { id } = useParams();
  const q = useQuery(`/vehicles/${id}`);
  const { can } = useAuth();
  const manage = can('vehicles.manage');
  const [tab, setTab] = useState('work');
  const [mode, setMode] = useState(null);
  const teachers = useQuery(mode === 'edit' ? '/instructors' : null);
  const { toast, confirm } = useFeedback();
  const [run, busy] = useAction();
  const x = q.data;
  const down = x && ['BREAKDOWN', 'MAINTENANCE'].includes(x.status);
  const done = (m) => { setMode(null); toast(m); q.reload(); };
  const post = (path, m) => async (b) => { await api.post(`/vehicles/${id}/${path}`, b); done(m); };
  const setStatus = async (status, ask, m) => { if (await confirm(ask) && await run(() => api.post(`/vehicles/${id}/status`, { status }), m)) q.reload(); };
  return (
    <Page title={x ? <Plate className="text-[30px]">{x.registrationNumber}</Plate> : 'Vehicle'} name={x?.registrationNumber ?? 'Vehicle'} back={{ to: '/fleet', label: 'Fleet' }} intro={x && <span className="flex flex-wrap items-center gap-3"><Status value={x.status} text={x.status === 'ACTIVE' ? 'On the road' : undefined} />{x.model}</span>}
      actions={x && <>{manage && <Button onClick={() => setMode('edit')}>Edit</Button>}
        {manage && x.status === 'ACTIVE' && <Button busy={busy} onClick={() => setStatus('MAINTENANCE', { title: 'Take off the road?', body: 'No new lessons can use it. You can then move its upcoming lessons.', action: 'Take off the road' }, 'Vehicle is in maintenance')}>Take off the road</Button>}
        {manage && x.status !== 'ACTIVE' && <Button kind="primary" busy={busy} onClick={() => setStatus('ACTIVE', { title: 'Return to the road?', body: 'Open repair work is closed and the vehicle can be booked again. To record a repair cost, complete the work below instead.', action: 'Return to the road' }, 'Vehicle is back on the road')}>Return to the road</Button>}
        {!['BREAKDOWN', 'INACTIVE'].includes(x.status) && <Button kind="danger" icon={TriangleAlert} onClick={() => setMode('breakdown')}>Report breakdown</Button>}</>}>
      <Load query={q} rows={6}>{() => (
        <div className="grid gap-5">
          {down && can('bookings.manage') && <Replacements vehicleId={id} onChange={q.reload} />}
          <Section title="Papers and service"><Facts items={[...Object.entries(DUE).map(([k, n]) => { const d = x.deadlines.find((y) => y.kind === k); return [n, x[k] && <>{fmtDate(x[k])}{d && <span className="block"><Deadline d={d} /></span>}</>]; }), ['Odometer', `${x.odometerKm.toLocaleString('en-IN')} km`], ['Usually with', x.assignedInstructor?.user.name ?? 'Anyone']]} /></Section>
          {x.costs?.length > 0 && <Section title="What it has cost" note="Every recorded expense for this vehicle"><BarList rows={x.costs.map((c) => ({ label: label(c.category), value: c.paise, text: money(c.paise) }))} /></Section>}
          <div><Tabs label="Records" value={tab} onChange={setTab} tabs={[{ id: 'work', label: 'Service and repairs' }, { id: 'fuel', label: 'Fuel' }, { id: 'fines', label: 'Traffic fines' }, { id: 'documents', label: 'Papers' }]} />
            {tab === 'work' && <Section flush title="Service and repairs" actions={manage && <Button small icon={Plus} onClick={() => setMode('maintenance')}>Plan work</Button>}>{x.maintenance.length ? <Table caption="Work" rows={x.maintenance} columns={[{ head: 'Work', cell: (m) => <>{m.description}<span className="block text-[14px] text-muted">{label(m.kind)}</span></> }, { head: 'From', cell: (m) => fmtWhen(m.startAt) }, { head: 'To', cell: (m) => fmtWhen(m.endAt) }, { head: 'Cost', align: 'right', cell: (m) => (m.costPaise ? money(m.costPaise) : '') }, { head: 'Status', cell: (m) => <Status value={m.status} /> }, { head: 'Action', quiet: true, cell: (m) => manage && m.status !== 'DONE' && <Button small onClick={() => setMode({ complete: m })}>Complete</Button> }]} /> : <Empty title="No work recorded" />}</Section>}
            {tab === 'fuel' && <Section flush title="Fuel" actions={can('vehicles.manage', 'payments.record') && <Button small icon={Plus} onClick={() => setMode('fuel')}>Add fuel</Button>}>{x.fuel.length ? <Table caption="Fuel" rows={x.fuel} columns={[{ head: 'Date', cell: (f) => fmtWhen(f.filledAt) }, { head: 'Litres', cell: (f) => (f.millilitres / 1000).toFixed(1) }, { head: 'Odometer', cell: (f) => f.odometerKm && `${f.odometerKm.toLocaleString('en-IN')} km` }, { head: 'Amount', align: 'right', cell: (f) => money(f.amountPaise) }]} /> : <Empty title="No fuel recorded" />}</Section>}
            {tab === 'fines' && <Section flush title="Traffic fines" note="An instructor is named only when a lesson record shows who was teaching" actions={manage && <Button small icon={Plus} onClick={() => setMode('fines')}>Add fine</Button>}>{x.fines.length ? <Table caption="Fines" rows={x.fines} columns={[{ head: 'Offence', cell: (f) => <>{f.offence}<span className="block text-[14px] text-muted">Challan {f.challanNumber}</span></> }, { head: 'When', cell: (f) => fmtWhen(f.occurredAt) }, { head: 'Instructor', cell: (f) => f.instructor?.user.name ?? 'Not known' }, { head: 'Amount', align: 'right', cell: (f) => money(f.amountPaise) }, { head: 'Status', cell: (f) => (f.isPaid ? <Status value="PAID" /> : manage ? <Button small busy={busy} onClick={async () => { if (await run(() => api.post(`/vehicles/${id}/fines/${f.id}/pay`), 'Fine marked as paid')) q.reload(); }}>Mark paid</Button> : <Tag tone="warn">Unpaid</Tag>) }]} /> : <Empty title="No fines recorded" />}</Section>}
            {tab === 'documents' && <Section flush title="Papers" actions={manage && <Button small icon={Plus} onClick={() => setMode('documents')}>Add papers</Button>}>{x.documents.length ? <Table caption="Papers" rows={x.documents} columns={[{ head: 'Type', cell: (d) => label(d.type) }, { head: 'Number', cell: (d) => d.number }, { head: 'Provider', cell: (d) => d.provider }, { head: 'Expires', cell: (d) => fmtDate(d.expiryDate) }]} /> : <Empty title="No papers recorded" />}</Section>}
          </div>
        </div>
      )}</Load>
      {mode === 'breakdown' && <Report vehicle={x} kind="breakdown" onClose={() => setMode(null)} onDone={() => { setMode(null); q.reload(); }} />}
      {mode === 'edit' && teachers.data && <FormModal title="Edit vehicle" size="lg" onClose={() => setMode(null)} fields={[{ name: 'model', label: 'Model', half: true, rule: v.text(60) }, ...vehicleFields(teachers.data)]} defaults={{ ...x, assignedInstructorId: x.assignedInstructorId ?? '', odometerKm: String(x.odometerKm), ...Object.fromEntries(Object.keys(DUE).map((k) => [k, x[k]?.slice(0, 10) ?? ''])) }} onSubmit={async (b) => { await api.patch(`/vehicles/${id}`, b); done('Vehicle saved'); }} />}
      {mode === 'maintenance' && <FormModal title="Plan service or repair" submit="Save" onClose={() => setMode(null)} intro="The vehicle cannot be booked during this time." fields={[{ name: 'kind', label: 'Type', type: 'select', options: ['SERVICE', 'REPAIR'], rule: v.pick }, { name: 'startAt', label: 'From', type: 'datetime', half: true, rule: v.datetime }, { name: 'endAt', label: 'To', type: 'datetime', half: true, rule: v.datetime }, { name: 'description', label: 'Work to do', type: 'textarea', rule: v.text(500) }]} onSubmit={async (b) => { const { data } = await api.post(`/vehicles/${id}/maintenance`, b); done(data.affected ? `Saved. ${plural(data.affected, 'booked lesson')} overlap and need another vehicle.` : 'Work planned'); }} />}
      {mode?.complete && <FormModal title="Complete this work" submit="Complete" onClose={() => setMode(null)} intro={mode.complete.description} defaults={{ costPaise: '0' }} fields={[{ name: 'costPaise', label: 'Cost', type: 'money', half: true, hint: 'Added to expenses', rule: v.rupees(0) }, date('nextServiceDate', 'Next service')]} onSubmit={({ costPaise, nextServiceDate }) => post(`maintenance/${mode.complete.id}/complete`, 'Work completed')({ costPaise, ...(nextServiceDate && { nextServiceDate }) })} />}
      {mode === 'fuel' && <FormModal title="Add fuel" onClose={() => setMode(null)} defaults={{ filledAt: nowInput() }} fields={[{ name: 'filledAt', label: 'When', type: 'datetime', half: true, rule: v.datetime }, { name: 'litres', label: 'Litres', type: 'number', step: '0.1', half: true, rule: v.text(6) }, { name: 'amountPaise', label: 'Amount', type: 'money', half: true, rule: v.rupees(1) }, { name: 'odometerKm', label: 'Odometer, km', type: 'number', half: true, rule: v.optPick }]} onSubmit={({ litres, odometerKm, ...b }) => post('fuel', 'Fuel added')({ ...b, millilitres: Math.round(Number(litres) * 1000), odometerKm: odometerKm ? Number(odometerKm) : null })} />}
      {mode === 'fines' && <FormModal title="Add traffic fine" onClose={() => setMode(null)} fields={[{ name: 'challanNumber', label: 'Challan number', half: true, rule: v.text(60) }, { name: 'occurredAt', label: 'When it happened', type: 'datetime', half: true, rule: v.datetime }, { name: 'amountPaise', label: 'Amount', type: 'money', half: true, rule: v.rupees(1) }, { name: 'offence', label: 'Offence', half: true, rule: v.text(200) }, { name: 'evidenceNote', label: 'Notes', type: 'textarea', rule: v.opt(300) }]} onSubmit={post('fines', 'Fine added')} />}
      {mode === 'documents' && <FormModal title="Add papers" onClose={() => setMode(null)} fields={[{ name: 'type', label: 'Type', type: 'select', options: ['INSURANCE', 'POLLUTION', 'FITNESS', 'REGISTRATION'], half: true, rule: v.pick }, { name: 'number', label: 'Number', half: true, rule: v.text(80) }, { name: 'provider', label: 'Provider', rule: v.opt(100) }, date('issueDate', 'Issued'), { name: 'expiryDate', label: 'Expires', type: 'date', half: true, rule: v.date }]} onSubmit={post('documents', 'Papers added')} />}
    </Page>
  );
}
