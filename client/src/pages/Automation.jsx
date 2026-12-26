import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useQuery } from '../lib/useQuery.js';
import { fmtWhen, label, plural } from '../lib/format.js';
import { Button, Empty, Figures, Load, Note, Page, Pager, Pick, Section, Status, Table, Toolbar } from '../components/ui.jsx';
import { useAction } from '../components/feedback.jsx';

const TYPES = { 'enquiry.created': 'New enquiry alert', 'lesson.reminder': 'Lesson reminder', 'licence.expiring': 'Licence expiry alert', 'payment.due': 'Payment reminder', 'vehicle.breakdown': 'Breakdown alert', 'lesson.updated': 'Lesson change notice', 'report.daily': 'Daily owner report' };
export default function Automation() {
  const { can } = useAuth();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const q = useQuery('/admin/automation', { page, status, type });
  const [run, busy] = useAction();
  const manage = can('automation.manage');
  const go = async (path, m) => { if (await run(() => api.post(`/admin/automation/${path}`), m)) q.reload(); };
  return (
    <Page title="Automation" intro="Reminders and alerts sent through Make.com, with what happened to each one."
      actions={<><Button icon={RefreshCw} onClick={q.reload}>Refresh</Button>{manage && <><Button busy={busy} onClick={() => go('daily-report', (r) => (r.data.sent ? 'Daily report handed to Make.com' : 'Daily report queued'))}>Send today’s report</Button><Button kind="primary" busy={busy} onClick={() => go('run', (r) => `Checks run. ${plural(r.data.sent, 'message')} handed over.`)}>Run checks now</Button></>}</>}>
      <Load query={q}>{(d) => <>
        <div className="mb-5 grid gap-3 md:grid-cols-2">
          <Note tone={!d.make.configured ? 'warn' : d.make.dryRun ? 'info' : 'good'}><b className="font-semibold">Make.com:</b> {!d.make.configured ? 'not connected. Messages wait here until it is.' : d.make.dryRun ? 'connected in practice mode. Every step runs, but nothing is sent.' : d.make.whatsapp ? 'connected. Emails and WhatsApp messages are being sent.' : 'connected. Emails are being sent.'} Up to {d.make.dailyLimit} attempts a day.</Note>
          <Note tone={d.gemini.configured ? 'good' : 'warn'}><b className="font-semibold">Gemini:</b> {d.gemini.configured ? 'key is set.' : 'no key set. Summaries and drafts use built-in rules instead.'}</Note>
        </div>
        <Figures items={[{ label: 'Waiting', value: (d.counts.PENDING ?? 0) + (d.counts.PROCESSING ?? 0) }, { label: 'Sent', value: d.counts.DELIVERED ?? 0 }, { label: 'Practice runs', value: d.counts.DRY_RUN ?? 0 }, { label: 'Skipped', value: d.counts.SKIPPED ?? 0, note: 'No consent, no email or too late' }, { label: 'Will retry', value: d.counts.FAILED ?? 0, tone: d.counts.FAILED ? 'warn' : '' }, { label: 'Gave up', value: d.counts.DEAD ?? 0, tone: d.counts.DEAD ? 'bad' : '' }]} />
        <Section flush><Toolbar><Pick label="Type" any="All messages" value={type} onChange={(t) => { setType(t); setPage(1); }} options={Object.entries(TYPES).map(([value, l]) => ({ value, label: l }))} /><Pick label="Status" any="Any status" value={status} onChange={(s) => { setStatus(s); setPage(1); }} options={['PENDING', 'DELIVERED', 'DRY_RUN', 'SKIPPED', 'FAILED', 'DEAD']} /></Toolbar>
          {d.events.length ? <Table caption="Messages" rows={d.events} columns={[{ head: 'Message', cell: (e) => <b className="font-semibold">{TYPES[e.type] ?? e.type}</b> }, { head: 'For', cell: (e) => e.recipient ?? <span className="text-muted">No one</span> }, { head: 'Created', cell: (e) => fmtWhen(e.createdAt) }, { head: 'Attempts', cell: (e) => `${e.attempts} of ${d.maxAttempts}` }, { head: 'Result', cell: (e) => <><Status value={e.status} text={e.status === 'DRY_RUN' ? 'Practice run' : e.status === 'DELIVERED' ? 'Sent' : label(e.status)} />{e.lastError && <span className="block max-w-xs text-[14px] text-muted">{e.lastError}</span>}</> }, manage && { head: 'Action', quiet: true, cell: (e) => ['FAILED', 'DEAD'].includes(e.status) && <Button small busy={busy} onClick={() => go(`${e.id}/retry`, 'Queued to try again')}>Try again</Button> }].filter(Boolean)} /> : <Empty title="No messages here">Run the checks, or wait for the next reminder.</Empty>}
          <Pager meta={q.meta} onPage={setPage} /></Section>
      </>}</Load>
    </Page>
  );
}
