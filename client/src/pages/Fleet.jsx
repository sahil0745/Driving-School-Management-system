import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { CalendarCheck2, Car, Check, ChevronRight, CircleAlert, Ellipsis, Fuel, Gauge, Pencil, Plus, ReceiptText, ScrollText, ShieldCheck, TriangleAlert, Undo2, UserRound, Wrench } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useQuery } from '../lib/useQuery.js';
import { fmtDate, fmtTime, fmtWhen, inDays, label, money, plural, toLocalInput } from '../lib/format.js';
import { Block, Button, Empty, Load, Menu, Modal, Note, Page, Plate, SearchBox, Section, Segmented, Status, Table, Tabs, Tag } from '../components/ui.jsx';
import { FormModal, v } from '../components/Form.jsx';
import { useAction, useFeedback } from '../components/feedback.jsx';
import { BarList } from '../components/shared.jsx';
import { VehicleArt } from '../components/vehicles.jsx';
import { Flow } from '../components/workflow.jsx';

const DUE = { insuranceExpiry: 'Insurance', pollutionExpiry: 'Pollution (PUC)', fitnessExpiry: 'Fitness', nextServiceDate: 'Service' };
const STATE = { ACTIVE: ['On the road', 'bg-good', 'text-good'], MAINTENANCE: ['In the workshop', 'bg-warn', 'text-warn'], BREAKDOWN: ['Broken down', 'bg-bad', 'text-bad'], INACTIVE: ['Not in use', 'bg-line-strong', 'text-muted'] };
const dueText = (d) => `${DUE[d.kind]} ${d.days < 0 ? `overdue since ${fmtDate(d.date)}` : `due ${inDays(d.days)}`}`;
const date = (name, text) => ({ name, label: text, type: 'date', half: true, rule: v.optDate });
const nowInput = () => toLocalInput(new Date());
const km = (n) => `${n.toLocaleString('en-IN')} km`;
const kinds = (rows) => [[rows.filter((x) => x.type === 'CAR').length, 'car'], [rows.filter((x) => x.type === 'SCOOTER').length, 'scooter']].filter(([n]) => n).map(([n, t]) => plural(n, t)).join(' and ');
const vehicleFields = (teachers) => [{ name: 'odometerKm', label: 'Odometer, km', type: 'number', half: true, rule: v.int(0, 2_000_000) }, { name: 'assignedInstructorId', label: 'Usually with', type: 'select', any: 'Anyone', half: true, options: (teachers ?? []).map((t) => ({ value: t.id, label: t.user.name })), rule: v.optPick }, date('nextServiceDate', 'Next service'), date('insuranceExpiry', 'Insurance expires'), date('pollutionExpiry', 'Pollution certificate expires'), date('fitnessExpiry', 'Fitness certificate expires'), { name: 'isDualControl', label: 'Dual controls fitted', type: 'checkbox', rule: v.bool }];

/** Instructors and staff can report a breakdown. The vehicle is blocked at once. */
export function Report({ vehicle, kind, onClose, onDone }) {
  const { toast } = useFeedback();
  const down = kind === 'breakdown';
  return <FormModal title={down ? 'Report a breakdown' : 'Report a problem'} submit={down ? 'Report breakdown' : 'Send report'} danger={down} onClose={onClose} intro={<><Plate className="text-[15px]">{vehicle.registrationNumber}</Plate><p className="mt-3">{down ? 'The vehicle comes off the road straight away and the office is alerted.' : 'For things that need attention but are safe to drive with. The vehicle stays in use.'}</p></>} fields={[{ name: 'description', label: 'What is wrong?', type: 'textarea', rule: v.text(500) }]}
    onSubmit={async (b) => { const { data } = await api.post(`/vehicles/${vehicle.id}/${down ? 'breakdown' : 'issues'}`, b); toast(down ? `Breakdown reported. ${plural(data.affected, 'upcoming lesson')} affected.` : 'Problem reported to the office'); onDone(data); }} />;
}

/* ---------- The garage ---------- */
/** The bay a vehicle stands in: a strip of road behind the drawing. */
const Bay = ({ x, dark, className = '', art = 'w-[176px]' }) => (
  <div className={`relative grid place-items-center overflow-hidden ${dark ? 'bg-graphite' : 'bg-surface-2 dark:bg-graphite-2'} ${className}`}>
    <svg viewBox="0 0 260 130" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden><path d="M-10 112H270" stroke={dark ? 'var(--graphite-line)' : 'var(--silver)'} strokeWidth="34" /><path d="M-6 112H270" stroke={dark ? 'var(--accent)' : 'var(--line-strong)'} strokeWidth="1.600" strokeDasharray="10 10" /></svg>
    <VehicleArt type={x.type} className={`relative transition-transform duration-300 ease-glide group-hover:translate-x-1.5 ${art} ${x.status === 'ACTIVE' ? '' : 'opacity-75 grayscale'}`} />
  </div>
);
const Dot = ({ status }) => <span className={`inline-flex items-center gap-1.5 text-[13.5px] font-medium ${STATE[status][2]}`}><span aria-hidden className={`size-2 rounded-full ${STATE[status][1]}`} />{STATE[status][0]}</span>;
const Papers = ({ x }) => { const d = x.deadlines[0]; return d ? <span className={`flex items-center gap-1.5 text-[13.5px] font-medium ${d.days <= 7 ? 'text-bad' : 'text-warn'}`}><CircleAlert className="size-4" aria-hidden />{dueText(d)}</span> : <span className="flex items-center gap-1.5 text-[13.5px] text-muted"><ShieldCheck className="size-4 text-good" aria-hidden />Nothing due for 30 days</span>; };

const lift = 'card group overflow-hidden transition-[border-color,box-shadow,translate] duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-raise';
const Use = ({ x, short }) => <span className="block truncate text-[14px] text-ink-2">{x.assignedInstructor?.user.name ?? 'Any instructor'}<span className="text-muted">, {!x._count.bookings ? 'none booked' : short ? `${x._count.bookings} ahead` : `${plural(x._count.bookings, 'lesson')} ahead`}</span></span>;
/** A vehicle that needs someone to look at it. */
function VehicleCard({ x, i }) {
  return (
    <li className="rise" style={{ '--i': Math.min(i, 9) }}>
      <Link to={`/fleet/${x.id}`} className={`${lift} flex h-full flex-col`}>
        <Bay x={x} className="h-[132px] max-sm:h-[104px]" art="w-[176px] max-sm:w-[136px]" />
        <span className="flex flex-1 flex-col px-4 pt-3.5 pb-4">
          <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 whitespace-nowrap"><Plate>{x.registrationNumber}</Plate><Dot status={x.status} /></span>
          <span className="mt-3 text-[16px] font-semibold">{x.model}{x.isDualControl && <span className="font-normal text-muted">, dual control</span>}</span>
          <Use x={x} />
          <span className="mt-3.5 border-t border-divider pt-3"><Papers x={x} /></span>
        </span>
      </Link>
    </li>
  );
}
/** A vehicle with nothing to do: enough to recognise it and open it. */
const ReadyCard = ({ x, i }) => (
  <li className="rise" style={{ '--i': Math.min(i, 9) }}><Link to={`/fleet/${x.id}`} className={`${lift} flex h-full items-stretch`}>
    <Bay x={x} className="w-[104px] shrink-0 sm:w-[108px]" art={x.type === 'CAR' ? 'w-[92px]' : 'w-[78px]'} />
    <span className="min-w-0 flex-1 px-4 py-3.5"><Plate className="text-[12.5px]">{x.registrationNumber}</Plate><span className="mt-2 block truncate font-semibold">{x.model}</span><Use x={x} short /><span className="sr-only">, {STATE[x.status][0]}</span></span>
  </Link></li>
);

/** How much of the fleet can teach right now, and which papers or services come up first. */
function FleetBand({ all, show, onShow }) {
  const fleet = all.filter((x) => x.status !== 'INACTIVE'); const n = (s) => all.filter((x) => x.status === s).length;
  const parts = ['ACTIVE', 'MAINTENANCE', 'BREAKDOWN', 'INACTIVE'].map((s) => [s, n(s)]).filter(([s, c]) => c || s === 'ACTIVE');
  const due = fleet.flatMap((x) => x.deadlines.map((d) => ({ ...d, x }))).sort((a, b) => a.days - b.days);
  return (
    <section aria-label="Fleet today" className="graphite on-graphite mb-5 grid grid-cols-1 overflow-hidden lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
      <div className="p-5 sm:p-7">
        <p className="text-[14px] text-on-dark-2">Ready to teach</p>
        <p className="mt-1.5 flex items-baseline gap-2.5"><span className="font-display text-[56px] leading-none font-extrabold tracking-[-0.045em] tabular-nums">{n('ACTIVE')}</span><span className="text-[17px] text-on-dark-2">of {fleet.length} vehicles</span></p>
        <div className="mt-6 flex h-2.5 gap-1" role="img" aria-label={parts.map(([s, c]) => `${STATE[s][0]} ${c}`).join(', ')}>{parts.filter(([, c]) => c).map(([s, c]) => <span key={s} className={`grow-x block rounded-full ${{ ACTIVE: 'bg-white', MAINTENANCE: 'bg-warn-on-dark', BREAKDOWN: 'bg-accent', INACTIVE: 'bg-white/25' }[s]}`} style={{ flexGrow: c }} />)}</div>
        <ul className="mt-3.5 flex flex-wrap gap-x-5 gap-y-1.5 text-[14px] text-on-dark-2">{parts.map(([s, c]) => <li key={s} className="flex items-center gap-2"><span aria-hidden className={`size-2 rounded-full ${{ ACTIVE: 'bg-white', MAINTENANCE: 'bg-warn-on-dark', BREAKDOWN: 'bg-accent', INACTIVE: 'bg-white/35' }[s]}`} />{STATE[s][0]}<b className="text-white tabular-nums">{c}</b></li>)}</ul>
      </div>
      <div className="border-white/12 p-5 max-lg:border-t sm:p-7 lg:border-l">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-[17px]">Papers and service due</h2>{due.length > 3 && <button type="button" onClick={() => onShow(show === 'due' ? '' : 'due')} className="min-h-9 rounded-md text-[14px] font-semibold text-accent hover:text-white">{show === 'due' ? 'Show every vehicle' : `See all ${due.length}`}</button>}</div>
        {due.length ? <ul className="mt-2 divide-y divide-white/10">{due.slice(0, 3).map((d) => <li key={d.x.id + d.kind}><Link to={`/fleet/${d.x.id}`} className="group flex min-h-[52px] items-center gap-3.5"><Plate className="text-[12.5px]">{d.x.registrationNumber}</Plate><span className="min-w-0 flex-1 truncate text-[14.5px]">{DUE[d.kind]}<span className="text-on-dark-2 max-sm:hidden">, {d.x.model}</span></span><span className={`text-[14px] font-semibold whitespace-nowrap ${d.days <= 7 ? 'text-bad-on-dark' : 'text-warn-on-dark'}`}>{d.days < 0 ? 'Overdue' : inDays(d.days).replace(/^./, (c) => c.toUpperCase())}</span></Link></li>)}</ul> : <p className="mt-3 flex items-center gap-2.5 text-on-dark-2"><ShieldCheck className="size-5 text-good-on-dark" aria-hidden />Nothing is due in the next 30 days.</p>}
      </div>
    </section>
  );
}

/** What instructors see: find the vehicle, say what is wrong. */
function ReportBoard({ all, mine, onReport }) {
  const [find, setFind] = useState('');
  const fleet = all.filter((x) => x.status !== 'INACTIVE'); const own = fleet.filter((x) => x.assignedInstructor?.id === mine);
  const text = find.toLowerCase().replace(/\s/g, '');
  const others = fleet.filter((x) => !own.includes(x) && `${x.registrationNumber}${x.model}`.toLowerCase().replace(/\s/g, '').includes(text));
  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
      {own.map((x) => (
        <section key={x.id} aria-label={`Your usual vehicle, ${x.registrationNumber}`} className="graphite on-graphite overflow-hidden lg:sticky lg:top-[88px] lg:col-span-5">
          <Bay x={x} dark className="h-[190px] max-sm:h-[150px]" art="w-[260px] max-sm:w-[210px]" />
          <div className="p-5 sm:p-6"><p className="text-[14px] text-on-dark-2">You usually drive</p><div className="mt-1.5 flex flex-wrap items-center justify-between gap-3"><h2 className="text-[24px]">{x.model}</h2><Plate className="text-[14px]">{x.registrationNumber}</Plate></div>
            <p className="mt-3 flex items-center gap-2 text-[14.5px] text-on-dark-2"><span aria-hidden className={`size-2 rounded-full ${x.status === 'ACTIVE' ? 'bg-good-on-dark' : x.status === 'BREAKDOWN' ? 'bg-accent' : 'bg-warn-on-dark'}`} />{STATE[x.status][0]}</p>
            <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2"><Button kind="glass" icon={Wrench} onClick={() => onReport({ vehicle: x, kind: 'issue' })}>Report a problem</Button><Button kind="danger" icon={TriangleAlert} disabled={x.status === 'BREAKDOWN'} onClick={() => onReport({ vehicle: x, kind: 'breakdown' })}>It broke down</Button></div></div>
        </section>
      ))}
      <Section flush title={own.length ? 'Driving a different one?' : 'Which vehicle?'} className={own.length ? 'lg:col-span-7' : 'lg:col-span-12'}>
        <div className="px-5 pb-4 sm:px-6"><SearchBox value={find} onChange={setFind} placeholder="Plate or model" className="w-full" /></div>
        {others.length ? <ul className="divide-y divide-divider border-t border-divider">{others.map((x) => <li key={x.id} className="flex items-center gap-3.5 px-5 py-3 sm:px-6"><VehicleArt type={x.type} className={`shrink-0 max-xs:hidden ${x.type === 'CAR' ? 'w-16' : 'mx-3 w-10'} ${x.status === 'ACTIVE' ? '' : 'opacity-70 grayscale'}`} /><span className="min-w-0 flex-1"><Plate className="text-[12.5px]">{x.registrationNumber}</Plate><span className="mt-1 flex flex-wrap items-center gap-x-2.5"><b className="font-semibold">{x.model}</b>{x.status !== 'ACTIVE' && <Dot status={x.status} />}</span></span><Button small aria-label={`Report ${x.registrationNumber}`} onClick={() => onReport({ vehicle: x })}>Report</Button></li>)}</ul> : <Empty tight icon={Car} title="No vehicle matches">Check the plate and try again.</Empty>}
      </Section>
    </div>
  );
}
/** One question first, so a small problem never takes a vehicle off the road. */
function WhatHappened({ vehicle, onClose, onPick }) {
  const down = vehicle.status === 'BREAKDOWN';
  const choice = (kind, Icon, title, text, off) => <button type="button" disabled={off} onClick={() => onPick(kind)} className="group flex w-full items-center gap-4 rounded-card border border-line p-4 text-left transition-colors duration-200 hover:border-vermilion hover:bg-brand-wash disabled:pointer-events-none disabled:opacity-55"><span aria-hidden className={`grid size-12 shrink-0 place-items-center rounded-full ${kind === 'issue' ? 'bg-warn-soft text-warn' : 'bg-bad-soft text-bad'}`}><Icon className="size-[22px]" /></span><span className="min-w-0 flex-1"><b className="block text-[16px]">{title}</b><span className="block text-[14px] text-muted">{text}</span></span><ChevronRight aria-hidden className="size-5 text-muted transition-transform duration-200 group-hover:translate-x-0.5" /></button>;
  return <Modal title="What happened?" size="sm" onClose={onClose}><Plate className="text-[14px]">{vehicle.registrationNumber}</Plate><div className="mt-4 space-y-3">{choice('issue', Wrench, 'Something needs attention', 'It is safe to drive. The office is told.')}{choice('breakdown', TriangleAlert, 'It broke down', down ? 'Already reported as broken down.' : 'It comes off the road straight away.', down)}</div></Modal>;
}

const SHOWS = [['', 'All'], ['on', 'On the road'], ['off', 'Off the road'], ['due', 'Something due']];
const fits = { '': () => true, on: (x) => x.status === 'ACTIVE', off: (x) => x.status !== 'ACTIVE', due: (x) => x.deadlines.length > 0 };
export default function Fleet() {
  const q = useQuery('/vehicles');
  const { can, user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [type, setType] = useState('');
  const [adding, setAdding] = useState(false);
  const [report, setReport] = useState(null);
  const office = can('vehicles.view');
  const teachers = useQuery(can('vehicles.manage') ? '/instructors' : null);
  const { toast } = useFeedback();
  const show = fits[params.get('show')] ? params.get('show') : '';
  const setShow = (s) => setParams(s ? { show: s } : {}, { replace: true });
  const add = can('vehicles.manage') && <Button kind="primary" icon={Plus} onClick={() => setAdding(true)}>Add vehicle</Button>;
  return (
    <Page title={office ? 'Fleet' : 'Vehicles'} intro={!office ? 'Report a problem as soon as you notice it.' : q.data ? kinds(q.data) || 'No vehicles yet' : 'Every car and scooter the school teaches with'} actions={add}>
      <Load query={q} skeleton={<div role="status" aria-label="Loading vehicles"><Block className="mb-5 h-[210px]" /><div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Block key={i} className="h-[290px]" />)}</div></div>} empty={<div className="card"><Empty icon={Car} title="No vehicles yet" action={add}>Add the first car or scooter to start booking lessons.</Empty></div>}>{(all) => {
        if (!office) return <ReportBoard all={all} mine={user.instructorId} onReport={setReport} />;
        const urgent = (x) => (x.status === 'BREAKDOWN' ? 0 : x.status === 'MAINTENANCE' ? 1 : x.deadlines.length ? 2 + x.deadlines[0].days / 100 : 9);
        const rows = all.filter((x) => (!type || x.type === type) && fits[show](x)).sort((a, b) => urgent(a) - urgent(b));
        const look = rows.filter((x) => x.status !== 'ACTIVE' || x.deadlines.length); const fine = rows.filter((x) => !look.includes(x));
        return <>
          <FleetBand all={all} show={show} onShow={setShow} />
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div className="scroll-thin max-w-full overflow-x-auto"><Segmented label="Show" value={show || 'all'} onChange={(s) => setShow(s === 'all' ? '' : s)} tabs={SHOWS.map(([id, text]) => ({ id: id || 'all', label: `${text}${id ? ` ${all.filter(fits[id]).length}` : ''}` }))} /></div>
            <Segmented label="Type" value={type || 'all'} onChange={(t) => setType(t === 'all' ? '' : t)} tabs={[{ id: 'all', label: 'Both' }, { id: 'CAR', label: 'Cars' }, { id: 'SCOOTER', label: 'Scooters' }]} /></div>
          {rows.length ? <div className="space-y-7">
            {look.length > 0 && <div><h2 className="mb-3.5 text-[18px]">Needs a look</h2><ul className="grid grid-cols-1 gap-5 sm:grid-cols-[repeat(auto-fill,minmax(262px,1fr))]">{look.map((x, i) => <VehicleCard key={x.id} x={x} i={i} />)}</ul></div>}
            {fine.length > 0 && <div><h2 className="mb-3.5 text-[18px]">All clear<span className="ml-2 font-sans text-[14px] font-normal text-muted">On the road, no papers or service due for 30 days</span></h2><ul className="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(262px,1fr))]">{fine.map((x, i) => <ReadyCard key={x.id} x={x} i={look.length + i} />)}</ul></div>}
          </div> : <div className="card"><Empty icon={Car} title={show === 'off' ? 'Every vehicle is on the road' : show === 'due' ? 'Nothing is due in 30 days' : 'No vehicles match'} action={<Button onClick={() => { setShow(''); setType(''); }}>Show every vehicle</Button>}>{show === 'off' ? 'None are in the workshop or broken down.' : 'Try another filter.'}</Empty></div>}
        </>;
      }}</Load>
      {report && !report.kind && <WhatHappened vehicle={report.vehicle} onClose={() => setReport(null)} onPick={(kind) => setReport({ ...report, kind })} />}
      {report?.kind && <Report {...report} onClose={() => setReport(null)} onDone={() => { setReport(null); q.reload(); }} />}
      {adding && <FormModal title="Add vehicle" size="lg" submit="Add vehicle" onClose={() => setAdding(false)} defaults={{ type: 'CAR', isDualControl: true, odometerKm: '0' }} fields={[{ name: 'registrationNumber', label: 'Registration', half: true, placeholder: 'MH 12 AB 1234', rule: v.text(20) }, { name: 'type', label: 'Type', type: 'select', any: null, options: ['CAR', 'SCOOTER'], half: true, rule: v.pick }, { name: 'model', label: 'Model', half: true, rule: v.text(60) }, ...vehicleFields(teachers.data)]} onSubmit={async (b) => { await api.post('/vehicles', b); setAdding(false); toast('Vehicle added'); q.reload(); }} />}
    </Page>
  );
}

/* ---------- One vehicle ---------- */
/** Lessons left without a vehicle, each with replacements the server has already checked. */
function Replacements({ vehicleId, q, onChange }) {
  const [pick, setPick] = useState({});
  const [results, setResults] = useState(null);
  const [run, busy] = useAction();
  const refresh = () => { q.reload(); onChange(); };
  const one = async (b) => { if (await run(() => api.post(`/bookings/${b.id}/reassign`, { vehicleId: pick[b.id] ?? b.options[0].id, reason: 'Vehicle unavailable' }), (r) => `${b.learner} now has ${r.data.vehicle.registrationNumber}`)) refresh(); };
  const all = async () => { const r = await run(() => api.post(`/vehicles/${vehicleId}/reassign-affected`), (x) => `${x.data.filter((y) => y.ok).length} of ${plural(x.data.length, 'lesson')} moved to another vehicle`); if (r) { setResults(r.data); refresh(); } };
  const failed = results?.filter((r) => !r.ok) ?? [];
  if (q.data?.length === 0 && !failed.length) return null;
  return (
    <Section title="Lessons that need another vehicle" note="Times stay the same. Each swap is checked again before it is saved." actions={q.data?.length > 0 && <Button small kind="primary" icon={Undo2} busy={busy} onClick={all}>Reassign all {q.data.length}</Button>} flush>
      {failed.length > 0 && <div className="px-5 pb-4 sm:px-6"><Note tone="bad"><b className="font-semibold">Still to sort out:</b> {failed.map((f) => `${f.learner}, ${fmtWhen(f.startAt)} (${f.reason})`).join('; ')}</Note></div>}
      <Load query={q} rows={3}>{(rows) => <ul className="divide-y divide-divider border-t border-divider">{rows.map((b) => <li key={b.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-3 sm:px-6"><span className="min-w-0 flex-1 basis-60"><b className="block">{b.learner}</b><span className="block text-[13.5px] text-muted">{fmtWhen(b.startAt)} to {fmtTime(b.endAt)}, {b.instructor.name}</span></span>
        {b.options.length ? <span className="flex gap-2.5 max-sm:w-full"><label className="min-w-0 max-sm:flex-1"><span className="sr-only">Replacement for {b.learner}</span><select className="field" value={pick[b.id] ?? b.options[0].id} onChange={(e) => setPick({ ...pick, [b.id]: e.target.value })}>{b.options.map((o) => <option key={o.id} value={o.id}>{o.registrationNumber}, {o.model}</option>)}</select></label><Button busy={busy} onClick={() => one(b)}>Reassign</Button></span> : <Tag tone="bad">No vehicle free. Move or cancel this lesson.</Tag>}</li>)}</ul>}</Load>
    </Section>
  );
}

/** From the report to the road, read from this vehicle's own records. */
function repairPath(x, affected, act) {
  const open = x.maintenance.find((m) => m.status === 'OPEN' && m.kind !== 'ISSUE_REPORT'); const issue = x.maintenance.find((m) => m.status === 'OPEN' && m.kind === 'ISSUE_REPORT');
  const finish = (m) => act.complete && m && <Button small onClick={() => act.complete(m)}>Repair is done</Button>;
  if (['BREAKDOWN', 'MAINTENANCE'].includes(x.status)) {
    const left = affected?.length;
    return ['From breakdown to back on the road', [
      { label: x.status === 'BREAKDOWN' ? 'Breakdown reported' : open ? `${label(open.kind)} started` : 'Taken in for work', icon: TriangleAlert, state: 'done', note: open ? fmtWhen(open.startAt) : null },
      { label: 'Off the road', icon: Car, state: 'done', note: 'No new lessons can use it' },
      ...(affected ? [{ label: 'Lessons moved', icon: CalendarCheck2, state: left ? 'warn' : 'done', note: left ? `${plural(left, 'lesson')} still to move` : 'None left without a vehicle' }] : []),
      { label: 'Repair', icon: Wrench, state: 'now', note: open?.description ?? 'Work in progress', action: finish(open) },
      { label: 'Back on the road', icon: Check, state: 'next' },
    ]];
  }
  if (issue) return ['A problem was reported', [{ label: 'Problem reported', icon: CircleAlert, state: 'done', note: fmtWhen(issue.startAt) }, { label: 'Look at it', icon: Wrench, state: 'now', note: issue.description, action: act.complete && <Button small onClick={() => act.complete(issue)}>It is fixed</Button> }, { label: 'Sorted', icon: Check, state: 'next' }]];
  return null;
}

/** Days left on each paper, on one scale so the shortest stands out. */
function PaperDates({ x }) {
  return (
    <ul className="space-y-4">{Object.entries(DUE).map(([k, n]) => {
      const days = x[k] ? Math.round((Date.parse(x[k].slice(0, 10)) - Date.parse(new Date().toISOString().slice(0, 10))) / 86_400_000) : null;
      const tone = days === null ? 'text-muted' : days <= 7 ? 'text-bad' : days <= 30 ? 'text-warn' : 'text-ink';
      return (
        <li key={k}><div className="flex items-baseline justify-between gap-3"><span className="font-medium">{n}</span><b className={`text-[14.5px] whitespace-nowrap ${tone}`}>{days === null ? 'No date set' : days < 0 ? `Overdue by ${plural(-days, 'day')}` : days > 60 ? `${Math.round(days / 30.4)} months left` : `${plural(days, 'day')} left`}</b></div>
          <div className="mt-1.5 flex items-center gap-3"><span aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-silver"><span className={`grow-x block h-full rounded-full ${days === null ? '' : days <= 7 ? 'bg-bad' : days <= 30 ? 'bg-warn' : 'bg-steel'}`} style={{ width: `${days === null ? 0 : Math.max(3, Math.min(100, (days / 365) * 100))}%` }} /></span><span className="w-[88px] text-right text-[13px] text-muted tabular-nums">{x[k] ? fmtDate(x[k]) : ''}</span></div></li>
      );
    })}</ul>
  );
}

const RECORDS = [['work', 'Service and repairs', Wrench], ['fuel', 'Fuel', Fuel], ['fines', 'Traffic fines', ReceiptText], ['documents', 'Papers', ScrollText]];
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
  const affected = useQuery(down && can('bookings.manage') ? `/vehicles/${id}/affected` : null);
  const done = (m) => { setMode(null); toast(m); q.reload(); };
  const post = (path, m) => async (b) => { await api.post(`/vehicles/${id}/${path}`, b); done(m); };
  const setStatus = async (status, ask, m) => { if (await confirm(ask) && await run(() => api.post(`/vehicles/${id}/status`, { status }), m)) q.reload(); };
  const path = x && repairPath(x, affected.data, { complete: manage && ((m) => setMode({ complete: m })) });
  const entry = 'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-[14.5px] font-medium text-ink-2 hover:bg-silver hover:text-ink';
  const add = (kind, text, ok = manage) => ok && <Button small icon={Plus} onClick={() => setMode(kind)}>{text}</Button>;
  const none = (icon, title, text) => <Empty tight icon={icon} title={title}>{text}</Empty>;
  return (
    <Page title={x ? <Plate className="text-[27px]">{x.registrationNumber}</Plate> : 'Vehicle'} name={x?.registrationNumber ?? 'Vehicle'} back={{ to: '/fleet', label: 'Fleet' }}
      actions={x && <>
        {manage && x.status !== 'ACTIVE' && <Button kind="primary" icon={Check} busy={busy} onClick={() => setStatus('ACTIVE', { title: 'Return to the road?', body: 'Open repair work is closed and the vehicle can be booked again. To record a repair cost, finish the repair below instead.', action: 'Return to the road' }, 'Vehicle is back on the road')}>Return to the road</Button>}
        {!['BREAKDOWN', 'INACTIVE'].includes(x.status) && <Button kind="danger" icon={TriangleAlert} onClick={() => setMode('breakdown')}>Report breakdown</Button>}
        {manage && <div className="max-sm:flex-none!"><Menu className="right-0 w-60" trigger={({ open, toggle }) => <Button icon={Ellipsis} aria-label="More actions" aria-expanded={open} onClick={toggle} className="px-3!" />}>{(close) => <div className="p-1.5">
          <button type="button" className={entry} onClick={() => { close(); setMode('edit'); }}><Pencil className="size-[18px]" aria-hidden />Edit details</button>
          <button type="button" className={entry} onClick={() => { close(); setMode('maintenance'); }}><Wrench className="size-[18px]" aria-hidden />Plan service or repair</button>
          {x.status === 'ACTIVE' && <button type="button" className={entry} onClick={() => { close(); setStatus('MAINTENANCE', { title: 'Take off the road?', body: 'No new lessons can use it. You can then move its upcoming lessons.', action: 'Take off the road' }, 'Vehicle is in the workshop'); }}><Car className="size-[18px]" aria-hidden />Take off the road</button>}
        </div>}</Menu></div>}</>}>
      <Load query={q} rows={6}>{() => (
        <div className="grid gap-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <section aria-label="Vehicle" className="graphite on-graphite flex flex-col overflow-hidden lg:col-span-8">
              <div className="relative flex-1 px-5 pt-5 sm:px-7 sm:pt-7">
                <svg viewBox="0 0 800 300" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full" aria-hidden><path d="M-20 262H560C670 262 740 232 840 150" fill="none" stroke="var(--graphite-line)" strokeWidth="44" /><path className="draw" pathLength="1" d="M-20 266H560C672 266 742 236 842 154" fill="none" stroke="var(--accent)" strokeWidth="2" style={{ '--t': '900ms' }} /></svg>
                <div className="relative flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-[26px]">{x.model}</h2><p className="mt-1 text-on-dark-2">{label(x.type)}{x.isDualControl && ' with dual controls'}</p></div><span className="inline-flex min-h-8 items-center gap-2 rounded-full bg-white/12 px-3.5 text-[14px] font-semibold"><span aria-hidden className={`size-2.5 rounded-full ${{ ACTIVE: 'bg-good-on-dark', MAINTENANCE: 'bg-warn-on-dark', BREAKDOWN: 'bg-accent', INACTIVE: 'bg-white/50' }[x.status]}`} />{STATE[x.status][0]}</span></div>
                <VehicleArt type={x.type} className={`settle relative mx-auto mb-3 ${x.type === 'CAR' ? 'w-full max-w-[420px]' : 'mt-3 w-full max-w-[230px]'} ${x.status === 'ACTIVE' ? '' : 'opacity-85 grayscale'}`} />
              </div>
              <div className="border-t border-white/10 bg-carbon/45 px-5 py-4 sm:px-7">
                <dl className="flex flex-wrap gap-x-12 gap-y-3">{[[Gauge, 'Odometer', km(x.odometerKm)], [CalendarCheck2, 'Lessons ahead', affected.data ? `${affected.data.length} to move` : null], [UserRound, 'Usually with', x.assignedInstructor ? <Link className="hover:text-accent" to={`/instructors?who=${x.assignedInstructor.id}`}>{x.assignedInstructor.user.name}</Link> : 'Anyone']].filter(([, , b]) => b).map(([Icon, k, b]) => <div key={k} className="min-w-0"><dt className="flex items-center gap-1.5 text-[13.5px] text-on-dark-2"><Icon className="size-4 max-sm:hidden" aria-hidden />{k}</dt><dd className="mt-0.5 text-[16px] font-semibold">{b}</dd></div>)}</dl>
              </div>
            </section>
            <Section title="Papers and service" className="lg:col-span-4" actions={manage && <Button small onClick={() => setMode('edit')}>Update</Button>}><PaperDates x={x} /></Section>
          </div>
          {path && <Section title={path[0]}><Flow label={path[0]} steps={path[1]} /></Section>}
          {down && can('bookings.manage') && <Replacements vehicleId={id} q={affected} onChange={q.reload} />}
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
            <Section flush className={x.costs?.length ? 'lg:col-span-8' : 'lg:col-span-12'}>
              <div className="flex items-end justify-between gap-3 border-b border-line px-5 sm:px-6"><Tabs label="Records" className="-mb-px min-w-0 border-b-0!" value={tab} onChange={setTab} tabs={RECORDS.map(([t, text]) => ({ id: t, label: text, count: { work: x.maintenance, fuel: x.fuel, fines: x.fines, documents: x.documents }[t].length }))} /></div>
              <div key={tab} className="fade">
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-[14px] text-muted sm:px-6"><span>{{ work: 'Planned work blocks the vehicle for those hours', fuel: 'Each fill is added to expenses for you', fines: 'An instructor is named only when a lesson record shows who was teaching', documents: 'Insurance, pollution, fitness and registration' }[tab]}</span>{{ work: add('maintenance', 'Plan work'), fuel: add('fuel', 'Add fuel', can('vehicles.manage', 'payments.record')), fines: add('fines', 'Add fine'), documents: add('documents', 'Add papers') }[tab]}</div>
                {tab === 'work' && (x.maintenance.length ? <Table caption="Work" rows={x.maintenance} columns={[{ head: 'Work', cell: (m) => <><b className="block font-semibold">{m.description}</b><span className="block text-[13.5px] text-muted">{label(m.kind)}</span></> }, { head: 'From', cell: (m) => fmtWhen(m.startAt) }, { head: 'To', cell: (m) => (m.endAt ? fmtWhen(m.endAt) : <span className="text-muted">Not finished</span>) }, { head: 'Cost', align: 'right', cell: (m) => (m.costPaise ? money(m.costPaise) : <span className="text-muted">None</span>) }, { head: 'Status', corner: true, cell: (m) => <Status value={m.status} /> }, manage && { head: 'Action', quiet: true, cell: (m) => m.status !== 'DONE' && <Button small onClick={() => setMode({ complete: m })}>Complete</Button> }].filter(Boolean)} /> : none(Wrench, 'No work recorded', 'Services and repairs appear here with their cost.'))}
                {tab === 'fuel' && (x.fuel.length ? <Table caption="Fuel" rows={x.fuel} columns={[{ head: 'Date', cell: (f) => fmtWhen(f.filledAt) }, { head: 'Litres', cell: (f) => `${(f.millilitres / 1000).toFixed(1)} L` }, { head: 'Price per litre', cell: (f) => money(Math.round((f.amountPaise * 1000) / f.millilitres)) }, { head: 'Odometer', cell: (f) => (f.odometerKm ? km(f.odometerKm) : <span className="text-muted">Not noted</span>) }, { head: 'Amount', align: 'right', corner: true, cell: (f) => <b className="font-semibold tabular-nums">{money(f.amountPaise)}</b> }]} /> : none(Fuel, 'No fuel recorded', 'Add each fill to see what this vehicle costs to run.'))}
                {tab === 'fines' && (x.fines.length ? <Table caption="Fines" rows={x.fines} columns={[{ head: 'Offence', cell: (f) => <><b className="block font-semibold">{f.offence}</b><span className="block text-[13.5px] text-muted">Challan {f.challanNumber}</span></> }, { head: 'When', cell: (f) => fmtWhen(f.occurredAt) }, { head: 'Instructor', cell: (f) => f.instructor?.user.name ?? <span className="text-muted">Not known</span> }, { head: 'Amount', align: 'right', corner: true, cell: (f) => <b className="font-semibold tabular-nums">{money(f.amountPaise)}</b> }, { head: 'Status', cell: (f) => (f.isPaid ? <Status value="PAID" /> : manage ? <Button small busy={busy} onClick={async () => { if (await run(() => api.post(`/vehicles/${id}/fines/${f.id}/pay`), 'Fine marked as paid')) q.reload(); }}>Mark paid</Button> : <Tag tone="warn">Unpaid</Tag>) }]} /> : none(ReceiptText, 'No fines recorded', 'Good driving. Any challan can be added here.'))}
                {tab === 'documents' && (x.documents.length ? <Table caption="Papers" rows={x.documents} columns={[{ head: 'Type', cell: (d) => <b className="font-semibold">{label(d.type)}</b> }, { head: 'Number', cell: (d) => d.number }, { head: 'Provider', cell: (d) => d.provider ?? <span className="text-muted">Not noted</span> }, { head: 'Expires', corner: true, cell: (d) => fmtDate(d.expiryDate) }]} /> : none(ScrollText, 'No papers recorded', 'Add the certificate numbers and expiry dates.'))}
              </div>
            </Section>
            {x.costs?.length > 0 && <Section title="What it has cost" className="lg:col-span-4"><p className="mb-5 font-display text-[34px] leading-none font-bold tracking-[-0.03em] tabular-nums">{money(x.costs.reduce((n, c) => n + c.paise, 0))}<span className="mt-1.5 block font-sans text-[14px] font-normal tracking-normal text-muted">All recorded expenses</span></p><BarList rows={[...x.costs].sort((a, b) => b.paise - a.paise).map((c) => ({ label: label(c.category), value: c.paise, text: money(c.paise) }))} /></Section>}
          </div>
        </div>
      )}</Load>
      {mode === 'breakdown' && <Report vehicle={x} kind="breakdown" onClose={() => setMode(null)} onDone={() => { setMode(null); q.reload(); }} />}
      {mode === 'edit' && teachers.data && <FormModal title="Edit vehicle" size="lg" onClose={() => setMode(null)} fields={[{ name: 'model', label: 'Model', half: true, rule: v.text(60) }, ...vehicleFields(teachers.data)]} defaults={{ ...x, assignedInstructorId: x.assignedInstructorId ?? '', odometerKm: String(x.odometerKm), ...Object.fromEntries(Object.keys(DUE).map((k) => [k, x[k]?.slice(0, 10) ?? ''])) }} onSubmit={async (b) => { await api.patch(`/vehicles/${id}`, b); done('Vehicle saved'); }} />}
      {mode === 'maintenance' && <FormModal title="Plan service or repair" submit="Save" onClose={() => setMode(null)} intro="The vehicle cannot be booked during this time." fields={[{ name: 'kind', label: 'Type', type: 'select', options: ['SERVICE', 'REPAIR'], rule: v.pick }, { name: 'startAt', label: 'From', type: 'datetime', half: true, rule: v.datetime }, { name: 'endAt', label: 'To', type: 'datetime', half: true, rule: v.datetime }, { name: 'description', label: 'Work to do', type: 'textarea', rule: v.text(500) }]} onSubmit={async (b) => { const { data } = await api.post(`/vehicles/${id}/maintenance`, b); done(data.affected ? `Saved. ${plural(data.affected, 'booked lesson')} overlap and need another vehicle.` : 'Work planned'); }} />}
      {mode?.complete && <FormModal title="Finish this work" submit="Mark as finished" onClose={() => setMode(null)} intro={mode.complete.description} defaults={{ costPaise: '0' }} fields={[{ name: 'costPaise', label: 'Cost', type: 'money', half: true, hint: 'Added to expenses', rule: v.rupees(0) }, date('nextServiceDate', 'Next service')]} onSubmit={({ costPaise, nextServiceDate }) => post(`maintenance/${mode.complete.id}/complete`, 'Work completed')({ costPaise, ...(nextServiceDate && { nextServiceDate }) })} />}
      {mode === 'fuel' && <FormModal title="Add fuel" submit="Add fuel" onClose={() => setMode(null)} defaults={{ filledAt: nowInput() }} fields={[{ name: 'filledAt', label: 'When', type: 'datetime', half: true, rule: v.datetime }, { name: 'litres', label: 'Litres', type: 'number', step: '0.1', half: true, rule: v.text(6) }, { name: 'amountPaise', label: 'Amount', type: 'money', half: true, rule: v.rupees(1) }, { name: 'odometerKm', label: 'Odometer, km', type: 'number', half: true, rule: v.optPick }]} onSubmit={({ litres, odometerKm, ...b }) => post('fuel', 'Fuel added')({ ...b, millilitres: Math.round(Number(litres) * 1000), odometerKm: odometerKm ? Number(odometerKm) : null })} />}
      {mode === 'fines' && <FormModal title="Add traffic fine" submit="Add fine" onClose={() => setMode(null)} fields={[{ name: 'challanNumber', label: 'Challan number', half: true, rule: v.text(60) }, { name: 'occurredAt', label: 'When it happened', type: 'datetime', half: true, rule: v.datetime }, { name: 'amountPaise', label: 'Amount', type: 'money', half: true, rule: v.rupees(1) }, { name: 'offence', label: 'Offence', half: true, rule: v.text(200) }, { name: 'evidenceNote', label: 'Notes', type: 'textarea', rule: v.opt(300) }]} onSubmit={post('fines', 'Fine added')} />}
      {mode === 'documents' && <FormModal title="Add papers" submit="Add papers" onClose={() => setMode(null)} fields={[{ name: 'type', label: 'Type', type: 'select', options: ['INSURANCE', 'POLLUTION', 'FITNESS', 'REGISTRATION'], half: true, rule: v.pick }, { name: 'number', label: 'Number', half: true, rule: v.text(80) }, { name: 'provider', label: 'Provider', rule: v.opt(100) }, date('issueDate', 'Issued'), { name: 'expiryDate', label: 'Expires', type: 'date', half: true, rule: v.date }]} onSubmit={post('documents', 'Papers added')} />}
    </Page>
  );
}
