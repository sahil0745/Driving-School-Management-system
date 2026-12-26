import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarClock, IdCard } from 'lucide-react';
import { useDebounced, useQuery } from '../lib/useQuery.js';
import { dateKey, fmtDate, fmtTime, fmtWhen, inDays, label, plural } from '../lib/format.js';
import { Avatar, Button, Empty, Load, Modal, Page, Pager, SearchBox, Section, Table, Tabs, Tag } from '../components/ui.jsx';
import { LicencePanel, nextTest } from '../components/licence.jsx';

const VIEWS = [['all', 'Everyone'], ['expiring', 'Expiring in 30 days'], ['expired', 'Expired'], ['documents', 'Papers incomplete'], ['tests', 'Tests booked']];
const NONE = { all: ['No learners yet', 'Learners appear here once they are enrolled.'], expiring: ['No licence is about to expire', 'Nobody needs to renew in the next 30 days.'], expired: ['No licence has expired', 'Every learner licence on record is in date.'], documents: ['Every learner has their papers in', 'Nothing is missing or waiting to be checked.'], tests: ['No RTO tests are booked', 'Record one from a learner’s licence once the RTO gives a date.'] };

/** How long a learner licence has left, in words and colour. */
function Expiry({ r }) {
  const f = r.facts;
  if (r.licence?.status === 'PASSED') return <><span className="block font-medium">Test passed</span><span className="block text-[13.5px] text-muted">Issued {fmtDate(r.licence.issueDate)}</span></>;
  if (!f.hasLicence) return <span className="text-muted">{r.licence ? label(r.licence.status) : 'Not started'}</span>;
  const tone = f.isExpired || f.daysToExpiry <= 7 ? 'text-bad' : f.daysToExpiry <= 30 ? 'text-warn' : '';
  return <><span className={`block font-medium whitespace-nowrap ${tone}`}>{f.isExpired ? `Expired ${inDays(f.daysToExpiry)}` : f.daysToExpiry <= 60 ? `Expires ${inDays(f.daysToExpiry)}` : 'In date'}</span><span className="block text-[13.5px] text-muted">{fmtDate(f.expiryDate)}</span></>;
}
function Test({ r }) {
  const a = nextTest(r.licence);
  if (a) return <><span className="block font-medium">{fmtWhen(a.appointmentAt)}</span><span className="block text-[13.5px] text-muted">{a.status === 'CONFIRMED' ? 'Confirmed by the RTO' : 'Waiting for the RTO'}</span></>;
  const last = r.licence?.appointments.find((x) => x.result);
  if (r.licence?.status === 'PASSED') return <><span className="block font-medium text-good">Passed</span>{last && <span className="block text-[13.5px] text-muted">{last.attemptNumber === 1 ? 'First attempt' : `Attempt ${last.attemptNumber}`}</span>}</>;
  if (!r.facts.hasLicence || r.facts.isExpired) return <span className="text-muted">Needs a valid licence</span>;
  return r.facts.eligibleToday ? <span className="font-medium text-good">Can take it now</span> : <span>From {fmtDate(r.facts.earliestTestDate)}</span>;
}

/** Every booked RTO test in date order, so the office can prepare each learner. */
function ComingTests({ q, onOpen }) {
  const rows = (q.data ?? []).map((r) => ({ ...r, test: nextTest(r.licence) })).filter((r) => r.test).sort((a, b) => a.test.appointmentAt.localeCompare(b.test.appointmentAt));
  return (
    <section aria-label="Coming RTO tests" className="graphite on-graphite p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3"><h2 className="text-[18px]">Coming RTO tests</h2>{q.data && <span className="text-[14px] text-on-dark-2 tabular-nums">{plural(q.meta?.total ?? rows.length, 'booked', 'booked')}</span>}</div>
      {!q.data ? <div className="mt-5 space-y-4" data-loading>{[0, 1, 2].map((i) => <div key={i} className="h-12 rounded-lg bg-white/8" />)}</div>
        : rows.length ? <ol className="relative mt-5 space-y-1 max-xl:[&>li:nth-child(n+5)]:hidden">
          <span aria-hidden className="absolute top-5 bottom-8 left-[21px] w-px bg-white/15" />
          {rows.slice(0, 7).map((r) => { const late = new Date(r.test.appointmentAt) < new Date(); const today = dateKey(r.test.appointmentAt) === dateKey(); return (
            <li key={r.learnerId}><button type="button" onClick={() => onOpen(r.learnerId)} className="relative flex w-full items-center gap-4 rounded-control py-2 pr-2 text-left transition-colors hover:bg-white/8"><span className={`grid h-11 w-[43px] shrink-0 place-items-center rounded-[10px] text-center leading-none ${today ? 'bg-accent text-carbon' : 'bg-graphite-2'}`}><span><b className="block font-display text-[16px] tabular-nums">{Number(dateKey(r.test.appointmentAt).slice(8))}</b><span className={`mt-0.5 block text-[12px] ${today ? '' : 'text-on-dark-2'}`}>{new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(r.test.appointmentAt))}</span></span></span>
              <span className="min-w-0 flex-1"><b className="block truncate">{r.name}</b><span className="block truncate text-[13.5px] text-on-dark-2">{fmtTime(r.test.appointmentAt)}, {r.test.rtoOffice}</span></span>
              <span className={`shrink-0 text-[13.5px] font-medium ${late || r.test.status === 'REQUESTED' ? 'text-warn-on-dark' : 'text-good-on-dark'}`}>{late ? 'Add result' : label(r.test.status)}</span></button></li>
          ); })}
        </ol> : <p className="mt-4 flex items-start gap-3 text-[14.5px] text-on-dark-2"><CalendarClock className="mt-0.5 size-5 shrink-0" aria-hidden />None booked. Record a test from the learner’s licence once the RTO gives a date.</p>}
    </section>
  );
}

export default function Licences() {
  const [params, setParams] = useSearchParams();
  const view = VIEWS.some(([v]) => v === params.get('view')) ? params.get('view') : 'all';
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState(null);
  const q = useQuery('/licences', { view, page, search: useDebounced(search) });
  const tests = useQuery('/licences', { view: 'tests' });
  const navigate = useNavigate();
  // Someone picked from the test list may not be on this page of the table.
  const open = openId && (q.data?.find((r) => r.learnerId === openId) ?? tests.data?.find((r) => r.learnerId === openId));
  const setView = (x) => { setParams(x === 'all' ? {} : { view: x }, { replace: true }); setPage(1); };
  return (
    <Page title="Licence and RTO" intro="Dates here follow the rules in Settings. The RTO makes every final decision.">
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        <Section flush className="xl:col-span-8">
          <div className="px-5 pt-1.5 sm:px-6"><Tabs label="Show" className="mb-0" value={view} onChange={setView} tabs={VIEWS.map(([id, text]) => ({ id, label: text, count: id === view && id !== 'all' ? q.meta?.total : 0 }))} /></div>
          <div className="px-5 py-4 sm:px-6"><SearchBox value={search} onChange={(s) => { setSearch(s); setPage(1); }} placeholder="Learner name" className="w-full sm:max-w-sm" /></div>
          <Load query={q} rows={8} empty={<Empty icon={IdCard} title={search ? 'Nobody matches' : NONE[view][0]} action={(search || view !== 'all') && <Button onClick={() => { setSearch(''); setView('all'); }}>Show everyone</Button>}>{search ? 'Try part of the name.' : NONE[view][1]}</Empty>}>{(rows) => <Table caption="Learner licences" rowKey={(r) => r.learnerId} rows={rows} onRow={(r) => setOpenId(r.learnerId)} columns={[
            { head: 'Learner', cell: (r) => <span className="flex items-center gap-3"><Avatar name={r.name} className="size-9 text-[13px]" /><span className="min-w-0"><button type="button" className="block max-w-full truncate text-left font-semibold hover:text-brand-text" onClick={() => setOpenId(r.learnerId)}>{r.name}</button><span className="block truncate text-[13.5px] whitespace-nowrap text-muted">{r.licence?.number ?? r.phone}</span></span></span> },
            { head: 'Learner Licence', cell: (r) => <Expiry r={r} /> },
            { head: 'RTO test', cell: (r) => <Test r={r} /> },
            { head: 'Papers', corner: true, cell: (r) => (r.documents.complete ? <span className="text-good">Verified</span> : r.documents.missing.length ? <Tag tone="warn">{r.documents.missing.length} missing</Tag> : <Tag tone="info">To check</Tag>) },
          ]} />}</Load><Pager meta={q.meta} onPage={setPage} />
        </Section>
        <div className="min-w-0 max-xl:order-first xl:sticky xl:top-[88px] xl:col-span-4"><ComingTests q={tests} onOpen={setOpenId} /></div>
      </div>
      {open && <Modal title={open.name} note="Learner Licence and RTO tests" size="lg" onClose={() => setOpenId(null)} footer={<><Button onClick={() => setOpenId(null)}>Close</Button><Button kind="dark" onClick={() => navigate(`/learners/${open.learnerId}?tab=licence`)}>Open learner record</Button></>}><LicencePanel learnerId={open.learnerId} licence={open.licence} facts={open.facts} docs={open.documents} manage onChange={() => { q.reload(); tests.reload(); }} /></Modal>}
    </Page>
  );
}
