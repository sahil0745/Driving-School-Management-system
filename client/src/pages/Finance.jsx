import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Banknote, Building2, Fuel, Megaphone, Package, Plus, Printer, ReceiptText, ShieldCheck, Users, Wallet, Wrench } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useDebounced, useQuery } from '../lib/useQuery.js';
import { addDays, dateKey, fmtDate, label, money, monthName, plural, shortMoney, toLocalInput } from '../lib/format.js';
import { Block, Button, Empty, Load, Meter, More, Page, Pager, Person, Pick, Plate, SearchBox, Section, Status, Table, Tabs, Toolbar } from '../components/ui.jsx';
import { FormModal, v } from '../components/Form.jsx';
import { useAction, useFeedback } from '../components/feedback.jsx';
import { MoneyDialog, PaymentsTable, RecordPayment } from '../components/account.jsx';
import { BarList } from '../components/shared.jsx';
import { BarsPanel, SERIES } from '../components/charts.jsx';
import { Logo } from '../components/brand.jsx';

const CATEGORIES = ['FUEL', 'MAINTENANCE', 'INSURANCE', 'SALARY', 'RENT', 'MARKETING', 'FINE', 'OTHER'];
const ICONS = { FUEL: Fuel, MAINTENANCE: Wrench, INSURANCE: ShieldCheck, SALARY: Users, RENT: Building2, MARKETING: Megaphone, FINE: ReceiptText, OTHER: Package };
const amounts = (byKey) => Object.entries(byKey).sort((a, b) => b[1] - a[1]).map(([k, x]) => ({ label: label(k), value: x, text: money(x) }));

/* ---------- Overview ---------- */
/** The month as one sum: what came in, less what went out, is what is left. */
function MonthSum({ d }) {
  const over = d.netPaise < 0; const spent = d.monthlyPaise > 0 ? Math.min(100, (d.expensesPaise / d.monthlyPaise) * 100) : d.expensesPaise ? 100 : 0;
  const part = (sign, value, text, big) => <div className="flex items-baseline gap-3 sm:block"><span aria-hidden className={`w-5 font-display text-[24px] leading-none text-on-dark-2 sm:hidden ${sign ? '' : 'invisible'}`}>{sign || '+'}</span><div className="min-w-0 max-sm:flex max-sm:flex-1 max-sm:items-baseline max-sm:justify-between max-sm:gap-3"><p className={`font-display leading-none font-bold tracking-[-0.035em] tabular-nums max-sm:order-2 ${big ? 'text-[36px] max-sm:text-[28px] 2xl:text-[46px]' : 'text-[27px] max-sm:text-[22px] 2xl:text-[34px]'} ${big && over ? 'text-bad-on-dark' : ''}`}>{money(value)}</p><p className="mt-2 text-[14.5px] text-on-dark-2 max-sm:mt-0">{text}</p></div></div>;
  const sign = (s) => <span aria-hidden className="pb-7 font-display text-[24px] leading-none font-medium text-on-dark-2 max-sm:hidden">{s}</span>;
  return (
    <section aria-label="This month" className="graphite on-graphite flex flex-col justify-between gap-7 p-5 sm:p-7 lg:col-span-7">
      <h2 className="text-[17px]">{monthName(dateKey().slice(0, 7), 'long')} so far</h2>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-5 2xl:gap-x-6 max-sm:flex-col max-sm:items-stretch max-sm:gap-4">{part('', d.monthlyPaise, 'Collected')}{sign('−')}{part('−', d.expensesPaise, 'Spent')}{sign('=')}{part('=', d.netPaise, over ? 'Short this month' : 'Left over', true)}</div>
      <div>
        <div className="flex h-2.5 gap-1 overflow-hidden" role="img" aria-label={`${Math.round(spent)}% of what was collected has been spent`}><span className="grow-x block rounded-full bg-white/35" style={{ width: `${spent}%` }} />{!over && <span className="grow-x block flex-1 rounded-full bg-accent" />}</div>
        <p className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[14px] text-on-dark-2"><span className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-[3px] bg-white/35" />{d.monthlyPaise ? `${Math.round((d.expensesPaise / d.monthlyPaise) * 100)}% spent` : 'Nothing collected yet'}</span>{!over && d.monthlyPaise > 0 && <span className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-[3px] bg-accent" />{100 - Math.round((d.expensesPaise / d.monthlyPaise) * 100)}% left over</span>}</p>
      </div>
    </section>
  );
}
/** What each vehicle has cost, as one bar split into fuel, repairs and the rest. */
function VehicleCosts({ rows }) {
  const [all, setAll] = useState(false);
  const top = Math.max(1, ...rows.map((r) => r.total)); const series = [{ key: 'fuel', label: 'Fuel' }, { key: 'maintenance', label: 'Repairs and service' }, { key: 'other', label: 'Other' }];
  const tone = [SERIES[1], SERIES[2], 'var(--line-strong)'];
  return (
    <Section title="Cost of each vehicle" note="Everything recorded since it joined" className="lg:col-span-7" flush>
      <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 px-5 text-[14px] text-ink-2 sm:px-6">{series.map((s, i) => <li key={s.key} className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: tone[i] }} />{s.label}</li>)}</ul>
      <ul className="divide-y divide-divider border-t border-divider">{(all ? rows : rows.slice(0, 7)).map((r) => { const cut = [r.fuel, r.maintenance, r.total - r.fuel - r.maintenance]; return (
        <li key={r.id}><Link to={`/fleet/${r.id}`} aria-label={`${r.registrationNumber}, ${r.model}: ${series.map((s, i) => `${s.label} ${money(cut[i])}`).join(', ')}`} className="row-link grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 px-5 py-3 sm:grid-cols-[210px_minmax(0,1fr)_90px] sm:px-6"><span className="flex min-w-0 items-center gap-3"><Plate className="text-[12.5px]">{r.registrationNumber}</Plate><span className="truncate text-[14px] text-muted max-2xs:hidden">{r.model.split(' ').slice(1).join(' ') || r.model}</span></span>
          <span aria-hidden className="flex h-2.5 gap-[2px] max-sm:order-3 max-sm:col-span-2" style={{ width: `${Math.max(2, (r.total / top) * 100)}%` }}>{cut.map((x, i) => x > 0 && <span key={i} className="grow-x block first:rounded-l-full last:rounded-r-full" style={{ flexGrow: x, background: tone[i] }} />)}</span>
          <b className="text-right font-semibold tabular-nums">{money(r.total)}</b></Link></li>
      ); })}</ul>
      {rows.length > 7 && <div className="border-t border-divider px-5 pt-3 pb-2 sm:px-6"><Button small kind="quiet" className="-ml-3.5" onClick={() => setAll(!all)}>{all ? 'Show the costliest seven' : `Show all ${rows.length} vehicles`}</Button></div>}
    </Section>
  );
}
function Overview() {
  const q = useQuery('/finance/summary');
  return <Load query={q} skeleton={<div role="status" aria-label="Loading finance" className="grid grid-cols-1 gap-5 lg:grid-cols-12"><Block className="h-[252px] lg:col-span-7" /><Block className="h-[252px] lg:col-span-5" /><Block className="h-[400px] lg:col-span-8" /><Block className="h-[400px] lg:col-span-4" /></div>}>{(d) => { const cost = [...d.vehicleCosts].sort((a, b) => b.total - a.total); const charged = amounts(d.chargesByCategory); const spent = amounts(d.expensesByCategory); return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <MonthSum d={d} />
      <section aria-label="Money at a glance" className="card grid grid-cols-2 divide-x divide-y divide-divider overflow-hidden lg:col-span-5 [&>*:nth-child(-n+2)]:border-t-0 [&>*:nth-child(odd)]:border-l-0">
        {[['Collected today', money(d.dailyPaise)], ['Collected this week', money(d.weeklyPaise)], ['Still owed', money(d.outstandingPaise), plural(d.outstandingCount, 'learner'), '/finance?tab=outstanding'], ['Payouts to pay', d.payouts.pendingPaise ? money(d.payouts.pendingPaise) : 'None', d.payouts.pendingPaise ? 'To instructors' : 'Nothing waiting', '/finance?tab=payouts']].map(([k, x, note, to]) => { const inner = <><span className="block text-[14px] text-muted">{k}</span><span className="mt-1.5 block font-display text-[26px] leading-tight font-bold tracking-[-0.03em] tabular-nums max-sm:text-[21px]">{x}</span>{note && <span className="mt-0.5 block text-[13.5px] text-muted">{note}</span>}</>; const box = 'flex min-h-[118px] flex-col justify-center border-divider px-5 py-4 sm:px-6'; return to ? <Link key={k} to={to} className={`${box} transition-colors hover:bg-surface-2`}>{inner}</Link> : <div key={k} className={box}>{inner}</div>; })}
      </section>
      <BarsPanel className="lg:col-span-8" title="Money in and out" note="Last six months. Refunds are taken off what was collected." rows={d.trend.map((t) => ({ ...t, name: monthName(t.month) }))} xKey="name" format={money} axis={shortMoney} series={[{ key: 'revenuePaise', label: 'Collected' }, { key: 'expensesPaise', label: 'Spent' }]} />
      <Section title="Collected by course" note="All time" className="lg:col-span-4">{d.byCourse.length ? <BarList tone="brand" rows={d.byCourse.map((c) => ({ label: c.course, value: c.paise, text: money(c.paise) }))} /> : <p className="text-muted">Nothing collected yet.</p>}</Section>
      <div className="grid content-start gap-5 lg:col-span-5">
        <Section title="Spent this month" actions={<More to="/finance?tab=expenses">Expenses</More>}>{spent.length ? <BarList rows={spent} /> : <p className="text-muted">Nothing spent yet this month.</p>}</Section>
        <Section title="Charged this month" note="Government fees are kept apart from school fees">{charged.length ? <ul className="divide-y divide-divider">{charged.map((c) => <li key={c.label} className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0 last:pb-0"><span>{c.label}</span><b className="font-semibold tabular-nums">{c.text}</b></li>)}</ul> : <p className="text-muted">Nothing charged yet this month.</p>}</Section>
      </div>
      <VehicleCosts rows={cost} />
    </div>
  ); }}</Load>;
}

/* ---------- Owed to us ---------- */
function Outstanding() {
  const q = useQuery('/finance/outstanding');
  const [pay, setPay] = useState(null);
  const [find, setFind] = useState('');
  const { toast } = useFeedback();
  const all = q.data ?? []; const text = find.trim().toLowerCase(); const digits = text.replace(/\D/g, '');
  const rows = all.filter((r) => !text || r.name.toLowerCase().includes(text) || r.course.toLowerCase().includes(text) || (digits && r.phone.replace(/\D/g, '').includes(digits)));
  const total = all.reduce((n, r) => n + r.outstandingPaise, 0); const top = Math.max(1, ...all.map((r) => r.outstandingPaise)); const big = all.slice(0, 5).reduce((n, r) => n + r.outstandingPaise, 0);
  return <>
    <Load query={q} rows={8} empty={<div className="card"><Empty icon={Wallet} title="Everyone has paid in full">Nobody owes the school anything.</Empty></div>}>{() => (
      <Section flush>
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 px-5 py-5 sm:px-6"><div><p className="font-display text-[34px] leading-none font-bold tracking-[-0.03em] tabular-nums">{money(total)}</p><p className="mt-2 text-[14.5px] text-muted">owed by {plural(all.length, 'learner')}{all.length > 8 && `. The five largest add up to ${money(big)}.`}</p></div><SearchBox value={find} onChange={setFind} placeholder="Name, phone or course" className="w-full sm:w-72" /></div>
        {rows.length ? <Table caption="Balances owed" rowKey={(r) => r.enrollmentId} rows={rows} columns={[{ head: 'Learner', cell: (r) => <Person name={r.name} to={`/learners/${r.learnerId}?tab=enrolment`} note={r.course} size="size-9 text-[13px]" /> }, { head: 'Phone', cell: (r) => <a className="link whitespace-nowrap" href={`tel:${r.phone.replace(/[^\d+]/g, '')}`}>{r.phone}</a> }, { head: 'Share', cell: (r) => <Meter value={r.outstandingPaise} max={top} tone="warn" label={`${r.name} owes ${money(r.outstandingPaise)}`} className="h-1.5 max-w-40" /> }, { head: 'Owed', align: 'right', corner: true, cell: (r) => <b className="font-semibold tabular-nums">{money(r.outstandingPaise)}</b> }, { head: 'Action', quiet: true, align: 'right', cell: (r) => <Button small onClick={() => setPay(r)}>Record payment</Button> }]} /> : <Empty tight icon={Wallet} title="Nobody matches" action={<Button onClick={() => setFind('')}>Show everyone</Button>}>Try a name, a phone number or a course.</Empty>}
      </Section>
    )}</Load>
    {pay && <MoneyDialog mode="payments" who={pay.name} id={pay.enrollmentId} account={pay} onClose={() => setPay(null)} onDone={(m) => { setPay(null); toast(m); q.reload(); }} />}
  </>;
}

/* ---------- Records ---------- */
function Payments() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [method, setMethod] = useState('');
  const methods = useQuery('/finance/methods');
  const q = useQuery('/finance/payments', { page, search: useDebounced(search), method });
  return <Section flush><Toolbar><SearchBox value={search} onChange={(s) => { setSearch(s); setPage(1); }} placeholder="Learner or reference" /><Pick label="Method" any="Any method" value={method} onChange={(m) => { setMethod(m); setPage(1); }} options={methods.data ?? []} /></Toolbar><Load query={q} rows={8} empty={<Empty icon={Banknote} title={search || method ? 'No payments match' : 'No payments yet'} action={(search || method) && <Button onClick={() => { setSearch(''); setMethod(''); }}>Show every payment</Button>}>{search || method ? 'Try another name, reference or method.' : 'Payments appear here as soon as they are recorded.'}</Empty>}>{(rows) => <PaymentsTable rows={rows} />}</Load><Pager meta={q.meta} onPage={setPage} /></Section>;
}
function Expenses() {
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState('');
  const [adding, setAdding] = useState(false);
  const { toast } = useFeedback();
  const q = useQuery('/finance/expenses', { page, category });
  const vehicles = useQuery(adding ? '/vehicles' : null);
  return <Section flush><Toolbar><Pick label="Category" any="All categories" value={category} onChange={(c) => { setCategory(c); setPage(1); }} options={CATEGORIES} /><Button icon={Plus} className="sm:ml-auto" busy={adding && !vehicles.data} onClick={() => setAdding(true)}>Add expense</Button></Toolbar>
    <Load query={q} rows={8} empty={<Empty icon={ReceiptText} title={category ? `No ${label(category).toLowerCase()} expenses` : 'No expenses yet'}>Fuel, repairs, fines and payouts are added here for you.</Empty>}>{(rows) => <Table caption="Expenses" rows={rows} columns={[{ head: 'What for', cell: (r) => { const Icon = ICONS[r.category] ?? Package; return <span className="flex items-center gap-3"><span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-silver text-ink-2"><Icon className="size-[18px]" /></span><span className="min-w-0"><b className="block font-semibold">{r.description}</b><span className="block text-[13.5px] text-muted">{label(r.category)}</span></span></span>; } }, { head: 'Vehicle', cell: (r) => (r.vehicle ? <Plate className="text-[12.5px]">{r.vehicle.registrationNumber}</Plate> : <span className="text-muted">Not for a vehicle</span>) }, { head: 'Date', cell: (r) => fmtDate(r.spentAt) }, { head: 'Amount', align: 'right', corner: true, cell: (r) => <b className="font-semibold tabular-nums">{money(r.amountPaise)}</b> }]} />}</Load><Pager meta={q.meta} onPage={setPage} />
    {adding && vehicles.data && <FormModal title="Add expense" submit="Add expense" onClose={() => setAdding(false)} intro="Fuel, repairs, fines and payouts recorded elsewhere are added for you. Do not enter them twice." defaults={{ spentAt: toLocalInput(new Date()) }} fields={[{ name: 'category', label: 'Category', type: 'select', options: CATEGORIES, half: true, rule: v.pick }, { name: 'amountPaise', label: 'Amount', type: 'money', half: true, rule: v.rupees(0.01) }, { name: 'description', label: 'What for', rule: v.text(200) }, { name: 'spentAt', label: 'When', type: 'datetime', half: true, rule: v.datetime }, { name: 'vehicleId', label: 'Vehicle', type: 'select', any: 'Not for a vehicle', half: true, options: vehicles.data.map((x) => ({ value: x.id, label: `${x.registrationNumber}, ${x.model}` })), rule: v.optPick }]} onSubmit={async (b) => { await api.post('/finance/expenses', b); setAdding(false); toast('Expense added'); q.reload(); }} />}</Section>;
}
function Payouts() {
  const q = useQuery('/finance/payouts');
  const { can } = useAuth();
  const [making, setMaking] = useState(false);
  const [run, busy] = useAction();
  const { toast, confirm } = useFeedback();
  const waiting = (q.data ?? []).filter((r) => r.status !== 'PAID'); const adjust = can('finance.adjust');
  const make = adjust && <Button icon={Plus} onClick={() => setMaking(true)}>Work out payouts</Button>;
  return <Section flush>
    <Load query={q} rows={6} empty={<Empty icon={Banknote} title="No payouts yet" action={make}>Choose a finished period to work out what each instructor earned from completed lessons.</Empty>}>{(rows) => <>
      <div className="flex flex-wrap items-end justify-between gap-4 px-5 py-5 sm:px-6"><div><p className="font-display text-[34px] leading-none font-bold tracking-[-0.03em] tabular-nums">{money(waiting.reduce((n, r) => n + r.amountPaise, 0))}</p><p className="mt-2 text-[14.5px] text-muted">{waiting.length ? `to pay across ${plural(waiting.length, 'payout')}` : 'Every payout is marked as paid'}</p></div>{make}</div>
      <Table caption="Payouts" rows={rows} columns={[{ head: 'Instructor', cell: (r) => <Person name={r.instructor.user.name} note={`${plural(r.lessonCount, 'lesson')} at ${money(r.ratePaise)}`} size="size-9 text-[13px]" /> }, { head: 'Period', cell: (r) => `${fmtDate(r.periodStart)} to ${fmtDate(r.periodEnd)}` }, { head: 'Amount', align: 'right', corner: true, cell: (r) => <b className="font-semibold tabular-nums">{money(r.amountPaise)}</b> }, { head: 'Status', cell: (r) => (r.status === 'PAID' ? <Status value="PAID" /> : adjust ? <Button small busy={busy} onClick={async () => { if (await confirm({ title: `Mark ${money(r.amountPaise)} as paid?`, body: `This records that you have already paid ${r.instructor.user.name}. DriveFlow does not move money.`, action: 'Mark as paid' }) && await run(() => api.post(`/finance/payouts/${r.id}/pay`), 'Payout marked as paid')) q.reload(); }}>Mark as paid</Button> : <Status value={r.status} />) }]} /></>}</Load>
    {making && <FormModal title="Work out payouts" submit="Work out payouts" onClose={() => setMaking(false)} intro="Counts every completed lesson in the period, at each instructor’s own rate." defaults={{ periodStart: addDays(dateKey(), -7), periodEnd: addDays(dateKey(), -1) }} fields={[{ name: 'periodStart', label: 'First day', type: 'date', half: true, rule: v.date }, { name: 'periodEnd', label: 'Last day', type: 'date', half: true, rule: v.date }]} onSubmit={async (b) => { await api.post('/finance/payouts/generate', b); setMaking(false); toast('Payouts ready'); q.reload(); }} />}</Section>;
}

const VIEWS = { overview: ['Overview', Overview, 'What came in, what went out and what is still owed'], outstanding: ['Owed to us', Outstanding, 'Learners with something left to pay'], payments: ['Payments', Payments, 'Every payment and refund'], expenses: ['Expenses', Expenses, 'What the school has spent'], payouts: ['Instructor payouts', Payouts, 'Worked out from completed lessons'] };
export default function Finance() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const [paying, setPaying] = useState(false);
  const [round, setRound] = useState(0); // bumped after a payment, so the open view reads fresh numbers
  const open = Object.keys(VIEWS).filter((k) => can('finance.view') || ['outstanding', 'payments'].includes(k));
  const tab = open.includes(params.get('tab')) ? params.get('tab') : open[0];
  const [, View, intro] = VIEWS[tab];
  return (
    <Page title="Finance" intro={intro} actions={can('payments.record') && <Button kind="primary" icon={Wallet} onClick={() => setPaying(true)}>Record payment</Button>}>
      <Tabs label="Finance" value={tab} onChange={(t) => setParams(t === open[0] ? {} : { tab: t })} tabs={open.map((id) => ({ id, label: VIEWS[id][0] }))} />
      <div key={`${tab}${round}`} className="fade"><View /></div>
      {paying && <RecordPayment onClose={() => setPaying(false)} onDone={() => setRound((n) => n + 1)} />}
    </Page>
  );
}

/* ---------- Invoice: one sheet of A4, light in either theme ---------- */
export function Invoice() {
  const { id } = useParams();
  const { user } = useAuth();
  const q = useQuery(`/finance/invoices/${id}`);
  return (
    <Page title={q.data ? `Invoice ${q.data.number}` : 'Invoice'} name={q.data?.number ?? 'Invoice'} back={user.learnerId ? { to: '/my-payments', label: 'Payments' } : { to: `/learners/${q.data?.learnerId ?? ''}?tab=enrolment`, label: 'Learner' }} actions={<Button kind="primary" icon={Printer} disabled={!q.data} onClick={() => window.print()}>Print or save as PDF</Button>}>
      <Load query={q} skeleton={<Block className="mx-auto h-[900px] max-w-[820px]" />}>{(i) => (
        <article className="paper mx-auto flex max-w-[820px] flex-col rounded-card px-5 py-7 shadow-raise ring-1 ring-black/5 sm:min-h-[1080px] sm:px-14 sm:py-14 print:min-h-0 print:max-w-none print:rounded-none print:p-0 print:shadow-none print:ring-0">
          <header className="flex flex-wrap items-start justify-between gap-6">
            <div><Logo /><p className="mt-5 font-semibold">{i.school.name}</p><p className="text-[14.5px] text-ink-2">{i.school.address}</p>{i.gstin && <p className="text-[14.5px] text-ink-2">GSTIN {i.gstin}</p>}</div>
            <div className="sm:text-right"><p className="font-display text-[34px] leading-none font-bold tracking-[-0.03em]">Invoice</p><p className="mt-3 font-semibold">{i.number}</p><p className="text-[14.5px] text-ink-2">{fmtDate(i.issuedAt)}</p></div>
          </header>
          <svg viewBox="0 0 800 28" preserveAspectRatio="none" className="mt-7 h-7 w-full" aria-hidden><path d="M0 26H560C650 26 680 3 800 3" fill="none" stroke="var(--ink)" strokeWidth="1.500" vectorEffect="non-scaling-stroke" /><path d="M560 26C650 26 680 3 800 3" fill="none" stroke="var(--mark)" strokeWidth="3" vectorEffect="non-scaling-stroke" /></svg>
          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2"><div><p className="text-[13.5px] text-muted">Billed to</p><p className="mt-1 text-[17px] font-semibold">{i.billTo.name}</p>{[i.billTo.address, i.billTo.phone, i.billTo.email].filter(Boolean).map((x) => <p key={x} className="text-[14.5px] break-words text-ink-2">{x}</p>)}</div><div className="sm:text-right"><p className="text-[13.5px] text-muted">Invoice total</p><p className="mt-1 font-display text-[28px] leading-tight font-bold tracking-[-0.03em] tabular-nums">{money(i.totalPaise)}</p></div></div>
          <table className="mt-9 w-full text-[14.5px]">
            <thead><tr className="border-b-2 border-ink text-left text-[13.5px]"><th scope="col" className="py-2.5 font-semibold">Description</th><th scope="col" className="w-16 py-2.5 text-right font-semibold max-sm:hidden print:table-cell">Quantity</th><th scope="col" className="w-28 py-2.5 text-right font-semibold max-sm:hidden print:table-cell">Price</th><th scope="col" className="w-28 py-2.5 text-right font-semibold">Amount</th></tr></thead>
            <tbody>{i.charges.map((c) => <tr key={c.id} className="break-inside-avoid border-b border-line align-top"><td className="py-3 pr-3"><span className="font-medium">{c.description}</span>{c.category === 'GOVERNMENT_FEE' && <span className="block text-[13.5px] text-muted">Government fee, passed on at cost</span>}<span className="block text-[13.5px] text-muted tabular-nums sm:hidden print:hidden">{c.quantity} at {money(c.unitPaise)}</span></td><td className="py-3 text-right tabular-nums max-sm:hidden print:table-cell">{c.quantity}</td><td className="py-3 text-right tabular-nums max-sm:hidden print:table-cell">{money(c.unitPaise)}</td><td className="py-3 text-right font-semibold tabular-nums">{money(c.amountPaise)}</td></tr>)}</tbody>
          </table>
          <dl className="mt-6 ml-auto w-full max-w-[320px] break-inside-avoid space-y-2 text-[14.5px]">
            {[['School fees', i.schoolPaise], i.governmentPaise > 0 && ['Government fees', i.governmentPaise]].filter(Boolean).map(([k, x]) => <div key={k} className="flex justify-between gap-4"><dt className="text-ink-2">{k}</dt><dd className="tabular-nums">{money(x)}</dd></div>)}
            <div className="flex items-baseline justify-between gap-4 border-t-2 border-ink pt-3"><dt className="text-[17px] font-semibold">Total</dt><dd className="font-display text-[24px] leading-none font-bold tracking-[-0.03em] tabular-nums">{money(i.totalPaise)}</dd></div>
            {i.taxPaise > 0 && <div className="flex justify-between gap-4 text-muted"><dt>GST at {i.taxRateBps / 100}%, included</dt><dd className="tabular-nums">{money(i.taxPaise)}</dd></div>}
          </dl>
          <footer className="mt-auto pt-12 text-[13.5px] text-muted print:pt-10"><p className="border-t border-line pt-4">{i.school.name}, {i.school.address}{i.governmentPaise > 0 && '. Government fees are collected for the RTO and passed on at cost.'}</p></footer>
        </article>
      )}</Load>
    </Page>
  );
}
