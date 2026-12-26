import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDebounced, useQuery } from '../lib/useQuery.js';
import { fmtDate, fmtWhen, label } from '../lib/format.js';
import { Button, Empty, Load, Modal, Page, Pager, SearchBox, Section, Status, Table, Tabs, Tag, Toolbar } from '../components/ui.jsx';
import { LicencePanel, expiryText } from '../components/licence.jsx';

export default function Licences() {
  const [view, setView] = useState('all');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState(null);
  const q = useQuery('/licences', { view, page, search: useDebounced(search) });
  const navigate = useNavigate();
  const open = q.data?.find((r) => r.learnerId === openId);
  return (
    <Page title="Licence & RTO" intro="Dates here come from your Settings. The RTO makes every final decision.">
      <Tabs label="Show" value={view} onChange={(x) => { setView(x); setPage(1); }} tabs={[{ id: 'all', label: 'Everyone' }, { id: 'expiring', label: 'Expiring in 30 days' }, { id: 'expired', label: 'Expired' }, { id: 'tests', label: 'Tests booked' }, { id: 'documents', label: 'Papers incomplete' }]} />
      <Section flush><Toolbar><SearchBox value={search} onChange={(s) => { setSearch(s); setPage(1); }} placeholder="Learner name" /></Toolbar>
        <Load query={q} empty={<Empty title="No one in this list" />}>{(rows) => <Table caption="Learner licences" rowKey={(r) => r.learnerId} rows={rows} onRow={(r) => setOpenId(r.learnerId)} columns={[
          { head: 'Learner', cell: (r) => <button type="button" className="text-left font-semibold text-sign hover:underline" onClick={() => setOpenId(r.learnerId)}>{r.name}</button> },
          { head: 'Status', cell: (r) => (r.licence ? <Status value={r.licence.status} /> : <Tag>Not started</Tag>) },
          { head: 'Licence expires', cell: (r) => <span className={r.facts.hasLicence && r.licence.status !== 'PASSED' && r.facts.daysToExpiry <= 7 ? 'font-semibold text-plate-red' : ''}>{expiryText(r.facts)}</span> },
          { head: 'Can test from', cell: (r) => (r.facts.hasLicence ? fmtDate(r.facts.earliestTestDate) : '') },
          { head: 'Test', cell: (r) => { const a = r.licence?.appointments.find((x) => ['REQUESTED', 'CONFIRMED'].includes(x.status)); return a ? <>{fmtWhen(a.appointmentAt)}<span className="block text-[14px] text-muted">{label(a.status)}</span></> : ''; } },
          { head: 'Papers', cell: (r) => (r.documents.complete ? 'Verified' : r.documents.missing.length ? <Tag tone="warn">{r.documents.missing.length} missing</Tag> : <Tag tone="info">To verify</Tag>) },
        ]} />}</Load><Pager meta={q.meta} onPage={setPage} />
      </Section>
      {open && <Modal title={open.name} onClose={() => setOpenId(null)} footer={<Button onClick={() => navigate(`/learners/${open.learnerId}`)}>Open learner record</Button>}><LicencePanel learnerId={open.learnerId} licence={open.licence} facts={open.facts} manage onChange={q.reload} /></Modal>}
    </Page>
  );
}
