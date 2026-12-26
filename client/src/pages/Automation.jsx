import { useState } from 'react';
import { Ban, CheckCheck, ChevronRight, CirclePlus, FlaskConical, Hourglass, OctagonX, Play, RefreshCw, RotateCw, Send, Sparkles, Workflow } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useQuery } from '../lib/useQuery.js';
import { fmtWhen, label, plural } from '../lib/format.js';
import { Block, Button, Empty, Load, Modal, Note, Page, Pager, Pick, Section, Table, Tag, Toolbar } from '../components/ui.jsx';
import { useAction } from '../components/feedback.jsx';
import { Flow } from '../components/workflow.jsx';

const TYPES = { 'enquiry.created': 'New enquiry alert', 'lesson.reminder': 'Lesson reminder', 'licence.expiring': 'Licence expiry alert', 'payment.due': 'Payment reminder', 'vehicle.breakdown': 'Breakdown alert', 'lesson.updated': 'Lesson change notice', 'report.daily': 'Daily owner report' };
const word = (s) => ({ DRY_RUN: 'Practice run', DELIVERED: 'Sent', PENDING: 'Waiting', PROCESSING: 'Handing over', FAILED: 'Will retry', DEAD: 'Gave up' })[s] ?? label(s);
const TONE = { PENDING: 'warn', PROCESSING: 'info', DELIVERED: 'good', DRY_RUN: 'info', SKIPPED: 'idle', FAILED: 'warn', DEAD: 'bad' };
const LINE = [['PENDING', 'Waiting', 'In line to be sent', Hourglass, 'bg-warn-soft text-warn'], ['PROCESSING', 'Handing over', 'On its way to Make.com', Send, 'bg-steel-soft text-steel'], ['DELIVERED', 'Sent', 'Make.com accepted it', CheckCheck, 'bg-good-soft text-good']];
const ASIDE = [['DRY_RUN', 'Practice run', 'Every step ran, nothing was sent', FlaskConical, 'text-steel'], ['SKIPPED', 'Skipped', 'No consent, no email or too late', Ban, 'text-muted'], ['FAILED', 'Will retry', 'It tries again by itself', RotateCw, 'text-warn'], ['DEAD', 'Gave up', 'Needs someone to try again', OctagonX, 'text-bad']];

/** The path every message takes, with how many are at each point. Pressing one filters the list below. */
function Path({ counts, status, onPick }) {
  const all = Object.values(counts).reduce((n, x) => n + x, 0);
  const node = (id, text, note, Icon, tone, n) => { const on = status === id; return (
    <button type="button" aria-pressed={on} onClick={() => onPick(on ? '' : id)} className="group relative flex items-center gap-4 rounded-control text-left md:flex-col md:items-center md:gap-0 md:text-center">
      <span aria-hidden className={`relative z-[1] grid size-14 shrink-0 place-items-center rounded-full ring-[6px] ring-surface transition-[scale] duration-200 ease-glide group-hover:scale-105 ${n ? tone : 'border border-line-strong bg-surface text-muted'} ${on ? 'outline-2 outline-offset-2 outline-vermilion' : ''}`}><Icon className="size-6" /></span>
      <span className="min-w-0 flex-1 md:mt-3"><b className="block text-[15px]">{text}</b><span className="block text-[13.5px] text-muted">{note}</span></span>
      <b className="font-display text-[26px] leading-none font-bold tracking-[-0.03em] tabular-nums md:order-first md:mb-3">{n}</b>
    </button>
  ); };
  return (
    <Section flush title="What happens to a message" note="Press a step to see its messages" className="overflow-hidden [&>div:last-child]:pb-0">
      <div className="relative px-5 pb-6 sm:px-6">
        <span aria-hidden className="grow-x absolute top-[66px] left-[12.5%] h-0.5 w-3/4 bg-line-strong max-md:hidden" />
        <span aria-hidden className="absolute top-7 bottom-14 left-[47px] w-0.5 bg-line sm:left-[51px] md:hidden" />
        <div className="relative grid grid-cols-1 gap-5 md:grid-cols-4">{node('', 'Created', 'Something happened at the school', CirclePlus, 'bg-graphite text-white', all)}{LINE.map(([id, text, note, Icon, tone]) => <div key={id} className="grid">{node(id, text, note, Icon, tone, counts[id] ?? 0)}</div>)}</div>
      </div>
      <ul className="grid grid-cols-2 border-t border-divider bg-surface-2 lg:grid-cols-4">{ASIDE.map(([id, text, note, Icon, tone], i) => { const n = counts[id] ?? 0; const on = status === id; return <li key={id} className={`border-divider ${i % 2 ? 'border-l' : 'lg:border-l lg:first:border-l-0'} ${i > 1 ? 'max-lg:border-t' : ''}`}><button type="button" aria-pressed={on} onClick={() => onPick(on ? '' : id)} className={`flex h-full w-full items-start gap-3 px-5 py-4 text-left transition-colors sm:px-6 ${on ? 'bg-brand-soft' : 'hover:bg-silver'}`}><Icon aria-hidden className={`mt-0.5 size-[18px] shrink-0 ${n ? tone : 'text-muted'}`} /><span className="min-w-0 flex-1"><span className="flex items-baseline justify-between gap-2"><b className="text-[14.5px]">{text}</b><b className="font-display text-[18px] leading-none tabular-nums">{n}</b></span><span className="mt-0.5 block text-[13.5px] text-muted max-sm:hidden">{note}</span></span></button></li>; })}</ul>
    </Section>
  );
}

/** Whether the outside services are switched on, in plain words. */
function Services({ make, gemini }) {
  const rows = [
    [Workflow, 'Make.com', !make.configured ? 'Not connected' : make.dryRun ? 'Practice mode' : 'Sending', !make.configured ? 'warn' : make.dryRun ? 'info' : 'good', `${!make.configured ? 'Messages wait here until it is connected.' : make.dryRun ? 'Every step runs, but nothing is sent.' : make.whatsapp ? 'Emails and WhatsApp messages are being sent.' : 'Emails are being sent.'} Up to ${plural(make.dailyLimit, 'attempt')} a day.`],
    [Sparkles, 'Google Gemini', gemini.configured ? 'Key is set' : 'No key', gemini.configured ? 'good' : 'warn', gemini.configured ? 'Writes summaries and drafts. People check everything it writes.' : 'Summaries and drafts use built-in rules instead.'],
  ];
  const dot = { good: 'bg-good', warn: 'bg-warn', info: 'bg-steel' };
  return <section aria-label="Connected services" className="card grid grid-cols-1 divide-divider max-md:divide-y md:grid-cols-2 md:divide-x">{rows.map(([Icon, name, state, tone, text]) => <div key={name} className="flex items-start gap-4 p-5 sm:p-6"><span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-graphite text-white"><Icon className="size-5" /></span><div className="min-w-0"><h2 className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[17px]">{name}<span className="inline-flex items-center gap-2 font-sans text-[14px] font-medium tracking-normal text-ink-2"><span aria-hidden className={`size-2 rounded-full ${dot[tone]}`} />{state}</span></h2><p className="mt-1 text-[14.5px] text-ink-2">{text}</p></div></div>)}</section>;
}

/** One message from its own record: when it was made, how often it was tried and how it ended. */
function Message({ e, max, manage, busy, onRetry, onClose }) {
  const s = e.status; const tried = e.attempts > 0 || s !== 'PENDING';
  const last = { DELIVERED: { label: 'Sent', icon: CheckCheck, state: 'done', note: e.deliveredAt && fmtWhen(e.deliveredAt) }, DRY_RUN: { label: 'Practice run', icon: FlaskConical, state: 'done', note: 'Nothing was sent' }, SKIPPED: { label: 'Skipped', icon: Ban, state: 'stop' }, FAILED: { label: 'Will retry', icon: RotateCw, state: 'warn', note: e.nextAttemptAt && fmtWhen(e.nextAttemptAt) }, DEAD: { label: 'Gave up', icon: OctagonX, state: 'stop', note: `After ${plural(e.attempts, 'attempt')}` } }[s] ?? { label: 'Sent', icon: CheckCheck, state: 'next' };
  return (
    <Modal title={TYPES[e.type] ?? e.type} note={e.recipient ? `For ${e.recipient}` : 'No recipient'} size="lg" onClose={onClose} footer={<>{manage && ['FAILED', 'DEAD'].includes(s) && <Button kind="primary" icon={RotateCw} busy={busy} onClick={onRetry}>Try again</Button>}<Button onClick={onClose}>Close</Button></>}>
      <Flow label="What happened to this message" steps={[
        { label: 'Created', icon: CirclePlus, state: 'done', note: fmtWhen(e.createdAt) },
        { label: 'Waiting', icon: Hourglass, state: tried ? 'done' : 'now', note: !tried && e.nextAttemptAt ? `Next try ${fmtWhen(e.nextAttemptAt)}` : null },
        { label: 'Handing over', icon: Send, state: s === 'PROCESSING' ? 'now' : s === 'SKIPPED' ? 'skip' : ['FAILED', 'DEAD'].includes(s) ? 'warn' : tried ? 'done' : 'next', note: e.attempts ? `Attempt ${e.attempts} of ${max}` : null },
        last,
      ]} />
      {e.lastError && <div className="mt-6"><Note tone={s === 'DEAD' ? 'bad' : s === 'FAILED' ? 'warn' : 'info'}>{e.lastError}</Note></div>}
    </Modal>
  );
}

export default function Automation() {
  const { can } = useAuth();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [open, setOpen] = useState(null);
  const q = useQuery('/admin/automation', { page, status, type });
  const [run, busy] = useAction();
  const manage = can('automation.manage');
  const go = async (path, m) => { if (await run(() => api.post(`/admin/automation/${path}`), m)) { setOpen(null); q.reload(); } };
  const pick = (s) => { setStatus(s); setPage(1); };
  return (
    <Page title="Automation" intro="Reminders and alerts sent through Make.com, and what happened to each one"
      actions={manage && <><Button icon={Send} busy={busy} onClick={() => go('daily-report', (r) => (r.data.sent ? 'Daily report handed to Make.com' : 'Daily report queued'))}>Send today’s report</Button><Button kind="primary" icon={Play} busy={busy} onClick={() => go('run', (r) => `Checks run. ${plural(r.data.sent, 'message')} handed over.`)}>Run checks now</Button></>}>
      <Load query={q} skeleton={<div role="status" aria-label="Loading automation" className="grid gap-5"><Block className="h-[118px]" /><Block className="h-[340px]" /><Block className="h-[300px]" /></div>}>{(d) => <div className="grid gap-5">
        <Services make={d.make} gemini={d.gemini} />
        <Path counts={d.counts} status={status} onPick={pick} />
        <Section flush title={status ? `${word(status)} messages` : 'All messages'} actions={<Button small icon={RefreshCw} onClick={q.reload}>Refresh</Button>}>
          <Toolbar><Pick label="Type" any="Every kind" value={type} onChange={(t) => { setType(t); setPage(1); }} options={Object.entries(TYPES).map(([value, l]) => ({ value, label: l }))} /><Pick label="Status" any="Any status" value={status} onChange={pick} options={['PENDING', 'PROCESSING', 'DELIVERED', 'DRY_RUN', 'SKIPPED', 'FAILED', 'DEAD'].map((value) => ({ value, label: word(value) }))} /></Toolbar>
          {d.events.length ? <Table caption="Messages" rows={d.events} onRow={setOpen} columns={[
            { head: 'Message', cell: (e) => <><button type="button" onClick={() => setOpen(e)} className="block text-left font-semibold hover:text-brand-text">{TYPES[e.type] ?? e.type}</button><span className="block text-[13.5px] text-muted">{e.recipient ? `For ${e.recipient}` : 'No recipient'}</span></> },
            { head: 'Created', cell: (e) => fmtWhen(e.createdAt) },
            { head: 'Attempts', cell: (e) => <span className="tabular-nums">{e.attempts} of {d.maxAttempts}</span> },
            { head: 'Result', corner: true, cell: (e) => <><Tag tone={TONE[e.status]}>{word(e.status)}</Tag>{e.lastError && <span className="mt-1 block max-w-xs truncate text-[13.5px] text-muted in-[[data-stack]]:hidden">{e.lastError}</span>}</> },
            { head: 'Open', quiet: true, desk: true, cell: () => <ChevronRight className="ml-auto size-[18px] text-muted" aria-hidden /> },
          ]} /> : <Empty icon={Workflow} title={status || type ? 'No messages like this' : 'No messages yet'} action={(status || type) && <Button onClick={() => { pick(''); setType(''); }}>Show every message</Button>}>{status || type ? 'Try another step or kind.' : 'Run the checks, or wait for the next reminder.'}</Empty>}
          <Pager meta={q.meta} onPage={setPage} />
        </Section>
      </div>}</Load>
      {open && <Message e={open} max={q.data?.maxAttempts} manage={manage} busy={busy} onRetry={() => go(`${open.id}/retry`, 'Queued to try again')} onClose={() => setOpen(null)} />}
    </Page>
  );
}
