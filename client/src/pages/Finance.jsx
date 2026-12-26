import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Plus, Printer } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useDebounced, useQuery } from '../lib/useQuery.js';
import { addDays, dateKey, fmtDate, label, money, shortMoney, toLocalInput } from '../lib/format.js';
import { Button, Empty, Figures, Load, Page, Pager, Pick, Plate, SearchBox, Section, Status, Table, Tabs, Toolbar } from '../components/ui.jsx';
import { FormModal, v } from '../components/Form.jsx';
import { useAction, useFeedback } from '../components/feedback.jsx';
import { MoneyDialog, PaymentsTable } from '../components/account.jsx';
import { BarList } from '../components/shared.jsx';
import { BarsPanel } from '../components/charts.jsx';
import { Logo } from '../components/Shell.jsx';

const CATEGORIES = ['FUEL', 'MAINTENANCE', 'INSURANCE', 'SALARY', 'RENT', 'MARKETING', 'FINE', 'OTHER'];
const month = (m) => new Intl.DateTimeFormat('en-IN', { month: 'short' }).format(new Date(`${m}-15`));

function Overview() {
  const q = useQuery('/finance/summary');
  return <Load query={q} rows={8}>{(d) => <>
    <Figures items={[{ label: 'Today', value: money(d.dailyPaise) }, { label: 'This week', value: money(d.weeklyPaise) }, { label: 'This month', value: money(d.monthlyPaise) }, { label: 'Spent this month', value: money(d.expensesPaise) }, { label: 'Left over this month', value: money(d.netPaise), tone: d.netPaise < 0 ? 'bad' : '' }, { label: 'Still owed', value: money(d.outstandingPaise), tone: d.outstandingPaise ? 'warn' : '' }]} />
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <BarsPanel title="Money in and out" note="Last six months. Refunds are taken off what was collected." rows={d.trend.map((t) => ({ ...t, name: month(t.month) }))} xKey="name" format={money} axis={shortMoney} series={[{ key: 'revenuePaise', label: 'Collected' }, { key: 'expensesPaise', label: 'Spent' }]} />
      <Section title="Collected by course" note="All time"><BarList rows={d.byCourse.map((c) => ({ label: c.course, value: c.paise, text: money(c.paise) }))} /></Section>
      <Section title="Charged this month" note="Government fees are kept apart from school fees">{Object.keys(d.chargesByCategory).length ? <BarList rows={Object.entries(d.chargesByCategory).map(([k, x]) => ({ label: label(k), value: x, text: money(x) }))} /> : <p className="text-muted">Nothing charged yet this month.</p>}</Section>
      <Section title="Spent this month">{Object.keys(d.expensesByCategory).length ? <BarList tone="bg-[#e08a00]" rows={Object.entries(d.expensesByCategory).sort((a, b) => b[1] - a[1]).map(([k, x]) => ({ label: label(k), value: x, text: money(x) }))} /> : <p className="text-muted">Nothing spent yet this month.</p>}</Section>
      <Section title="Cost of each vehicle" note="All recorded fuel, repairs and other costs" flush className="lg:col-span-2"><Table caption="Vehicle costs" rows={d.vehicleCosts} columns={[{ head: 'Vehicle', cell: (r) => <Link to={`/fleet/${r.id}`}><Plate>{r.registrationNumber}</Plate></Link> }, { head: 'Model', cell: (r) => r.model }, { head: 'Fuel', align: 'right', cell: (r) => money(r.fuel) }, { head: 'Repairs and service', align: 'right', cell: (r) => money(r.maintenance) }, { head: 'Total', align: 'right', cell: (r) => <b className="font-semibold">{money(r.total)}</b> }]} /></Section>
    </div></>}</Load>;
}
function Outstanding() {
  const q = useQuery('/finance/outstanding');
  const [pay, setPay] = useState(null);
  const { toast } = useFeedback();
  return <><Section flush><Load query={q} empty={<Empty title="Everyone has paid in full" />}>{(rows) => <Table caption="Balances owed" rowKey={(r) => r.enrollmentId} rows={rows} columns={[{ head: 'Learner', cell: (r) => <Link className="font-semibold hover:underline" to={`/learners/${r.learnerId}`}>{r.name}</Link> }, { head: 'Phone', cell: (r) => <a className="text-sign underline" href={`tel:${r.phone}`}>{r.phone}</a> }, { head: 'Course', cell: (r) => r.course }, { head: 'Owed', align: 'right', cell: (r) => <b className="font-semibold">{money(r.outstandingPaise)}</b> }, { head: 'Action', quiet: true, align: 'right', cell: (r) => <Button small onClick={() => setPay(r)}>Record payment</Button> }]} />}</Load></Section>
    {pay && <MoneyDialog mode="payments" who={pay.name} id={pay.enrollmentId} account={pay} onClose={() => setPay(null)} onDone={(m) => { setPay(null); toast(m); q.reload(); }} />}</>;
}
function Payments() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [method, setMethod] = useState('');
  const methods = useQuery('/finance/methods');
  const q = useQuery('/finance/payments', { page, search: useDebounced(search), method });
  return <Section flush><Toolbar><SearchBox value={search} onChange={(s) => { setSearch(s); setPage(1); }} placeholder="Learner or reference" /><Pick label="Method" any="Any method" value={method} onChange={(m) => { setMethod(m); setPage(1); }} options={methods.data ?? []} /></Toolbar><Load query={q} empty={<Empty title="No payments match" />}>{(rows) => <PaymentsTable rows={rows} />}</Load><Pager meta={q.meta} onPage={setPage} /></Section>;
}
function Expenses() {
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState('');
  const [adding, setAdding] = useState(false);
  const { toast } = useFeedback();
  const q = useQuery('/finance/expenses', { page, category });
  const vehicles = useQuery(adding ? '/vehicles' : null);
  return <Section flush><Toolbar><Pick label="Category" any="All categories" value={category} onChange={(c) => { setCategory(c); setPage(1); }} options={CATEGORIES} /><Button icon={Plus} className="ml-auto" onClick={() => setAdding(true)}>Add expense</Button></Toolbar>
    <Load query={q} empty={<Empty title="No expenses here" />}>{(rows) => <Table caption="Expenses" rows={rows} columns={[{ head: 'What for', cell: (r) => r.description }, { head: 'Category', cell: (r) => label(r.category) }, { head: 'Vehicle', cell: (r) => r.vehicle && <Plate className="text-[13px]">{r.vehicle.registrationNumber}</Plate> }, { head: 'Date', cell: (r) => fmtDate(r.spentAt) }, { head: 'Amount', align: 'right', cell: (r) => <b className="font-semibold">{money(r.amountPaise)}</b> }]} />}</Load><Pager meta={q.meta} onPage={setPage} />
    {adding && vehicles.data && <FormModal title="Add expense" onClose={() => setAdding(false)} intro="Fuel, repairs, fines and payouts recorded elsewhere are added for you. Do not enter them twice." defaults={{ spentAt: toLocalInput(new Date()) }} fields={[{ name: 'category', label: 'Category', type: 'select', options: CATEGORIES, half: true, rule: v.pick }, { name: 'amountPaise', label: 'Amount', type: 'money', half: true, rule: v.rupees(0.01) }, { name: 'description', label: 'What for', rule: v.text(200) }, { name: 'spentAt', label: 'When', type: 'datetime', half: true, rule: v.datetime }, { name: 'vehicleId', label: 'Vehicle', type: 'select', any: 'Not for a vehicle', half: true, options: vehicles.data.map((x) => ({ value: x.id, label: x.registrationNumber })), rule: v.optPick }]} onSubmit={async (b) => { await api.post('/finance/expenses', b); setAdding(false); toast('Expense added'); q.reload(); }} />}</Section>;
}
function Payouts() {
  const q = useQuery('/finance/payouts');
  const [making, setMaking] = useState(false);
  const [run, busy] = useAction();
  const { toast, confirm } = useFeedback();
  return <Section flush title="Instructor payouts" note="Worked out from completed lessons" actions={<Button small icon={Plus} onClick={() => setMaking(true)}>Work out payouts</Button>}>
    <Load query={q} empty={<Empty title="No payouts yet">Choose a finished period to work out what each instructor earned.</Empty>}>{(rows) => <Table caption="Payouts" rows={rows} columns={[{ head: 'Instructor', cell: (r) => <b className="font-semibold">{r.instructor.user.name}</b> }, { head: 'Period', cell: (r) => `${fmtDate(r.periodStart)} to ${fmtDate(r.periodEnd)}` }, { head: 'Lessons', cell: (r) => `${r.lessonCount} at ${money(r.ratePaise)}` }, { head: 'Amount', align: 'right', cell: (r) => <b className="font-semibold">{money(r.amountPaise)}</b> }, { head: 'Status', cell: (r) => (r.status === 'PAID' ? <Status value="PAID" /> : <Button small busy={busy} onClick={async () => { if (await confirm({ title: `Mark ${money(r.amountPaise)} as paid?`, body: `This records that you have already paid ${r.instructor.user.name}. DriveFlow does not move money.`, action: 'Mark as paid' }) && await run(() => api.post(`/finance/payouts/${r.id}/pay`), 'Payout marked as paid')) q.reload(); }}>Mark as paid</Button>) }]} />}</Load>
    {making && <FormModal title="Work out payouts" submit="Work out payouts" onClose={() => setMaking(false)} defaults={{ periodStart: addDays(dateKey(), -7), periodEnd: addDays(dateKey(), -1) }} fields={[{ name: 'periodStart', label: 'First day', type: 'date', half: true, rule: v.date }, { name: 'periodEnd', label: 'Last day', type: 'date', half: true, rule: v.date }]} onSubmit={async (b) => { await api.post('/finance/payouts/generate', b); setMaking(false); toast('Payouts ready'); q.reload(); }} />}</Section>;
}

export default function Finance() {
  const { can } = useAuth();
  const all = can('finance.view');
  const [tab, setTab] = useState(all ? 'overview' : 'outstanding');
  const View = { overview: Overview, outstanding: Outstanding, payments: Payments, expenses: Expenses, payouts: Payouts }[tab];
  return <Page title="Finance"><Tabs label="Finance" value={tab} onChange={setTab} tabs={[all && { id: 'overview', label: 'Overview' }, { id: 'outstanding', label: 'Owed to us' }, { id: 'payments', label: 'Payments' }, all && { id: 'expenses', label: 'Expenses' }, all && { id: 'payouts', label: 'Instructor payouts' }].filter(Boolean)} /><View /></Page>;
}

export function Invoice() {
  const { id } = useParams();
  const { user } = useAuth();
  const q = useQuery(`/finance/invoices/${id}`);
  return (
    <Page title={q.data?.number ?? 'Invoice'} back={user.learnerId ? { to: '/my-payments', label: 'Payments' } : { to: `/learners/${q.data?.learnerId ?? ''}`, label: 'Learners' }} actions={<Button kind="primary" icon={Printer} disabled={!q.data} onClick={() => window.print()}>Print or save as PDF</Button>}>
      <Load query={q}>{(i) => (
        <article className="panel mx-auto max-w-3xl p-6 sm:p-10">
          <div className="flex flex-wrap justify-between gap-6 border-b-[3px] border-sign pb-5"><div><Logo /><p className="mt-3 font-semibold">{i.school.name}</p><p className="text-muted">{i.school.address}</p>{i.gstin && <p>GSTIN {i.gstin}</p>}</div><div className="sm:text-right"><p className="text-[22px] font-semibold">Invoice {i.number}</p><p>{fmtDate(i.issuedAt)}</p></div></div>
          <div className="py-5"><p className="text-muted">Billed to</p><p className="font-semibold">{i.billTo.name}</p><p>{i.billTo.phone}, {i.billTo.email}</p>{i.billTo.address && <p>{i.billTo.address}</p>}</div>
          <table className="w-full"><thead><tr className="border-b border-ink text-left"><th scope="col" className="py-2">Description</th><th scope="col" className="py-2 text-right">Quantity</th><th scope="col" className="py-2 text-right">Price</th><th scope="col" className="py-2 text-right">Amount</th></tr></thead><tbody>{i.charges.map((c) => <tr key={c.id} className="border-b border-line"><td className="py-2">{c.description}{c.category === 'GOVERNMENT_FEE' && <span className="block text-[15px] text-muted">Government fee, passed on at cost</span>}</td><td className="py-2 text-right">{c.quantity}</td><td className="py-2 text-right">{money(c.unitPaise)}</td><td className="py-2 text-right">{money(c.amountPaise)}</td></tr>)}</tbody></table>
          <dl className="mt-4 ml-auto max-w-xs space-y-1">{[['School fees', i.schoolPaise], i.governmentPaise > 0 && ['Government fees', i.governmentPaise]].filter(Boolean).map(([k, x]) => <div key={k} className="flex justify-between"><dt>{k}</dt><dd className="num">{money(x)}</dd></div>)}<div className="flex justify-between border-t border-ink pt-1 text-[20px] font-semibold"><dt>Total</dt><dd className="num">{money(i.totalPaise)}</dd></div>{i.taxPaise > 0 && <div className="flex justify-between text-muted"><dt>GST at {i.taxRateBps / 100}%, included</dt><dd className="num">{money(i.taxPaise)}</dd></div>}</dl>
        </article>
      )}</Load>
    </Page>
  );
}
