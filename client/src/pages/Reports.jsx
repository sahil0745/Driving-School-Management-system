import { Link } from 'react-router-dom';
import { ArrowUpRight, TrendingUp } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { useQuery } from '../lib/useQuery.js';
import { label, plural } from '../lib/format.js';
import { Avatar, Block, Empty, Load, Meter, Page, Ring, Section } from '../components/ui.jsx';
import { BarsPanel } from '../components/charts.jsx';

const OPEN = ['NEW', 'CONTACTED', 'TRIAL_SCHEDULED', 'TRIAL_COMPLETED', 'INTERESTED'];

/** Enquiries against learners, on one scale, with the source that turns out best. */
function Conversion({ d }) {
  const { total, converted, percent } = d.conversion;
  // Three enquiries is the least that says anything about a source.
  const best = d.sources.filter((s) => s.total >= 3).sort((a, b) => b.converted / b.total - a.converted / a.total)[0];
  const bar = (text, n, tone) => <div><p className="mb-2 flex justify-between gap-3 text-[14.5px]"><span className="text-on-dark-2">{text}</span><b className="tabular-nums">{n}</b></p><span aria-hidden className="block h-3 overflow-hidden rounded-full bg-white/10"><span className={`grow-x block h-full rounded-full ${tone}`} style={{ width: `${total ? Math.max(n ? 2 : 0, (n / total) * 100) : 0}%` }} /></span></div>;
  return (
    <section aria-label="From enquiry to learner" className="graphite on-graphite flex flex-col p-5 sm:p-7 lg:col-span-5">
      <h2 className="text-[18px]">From enquiry to learner</h2>
      {total ? <>
        <p className="mt-5 flex items-end gap-3"><span className="font-display text-[58px] leading-[0.9] font-extrabold tracking-[-0.045em] tabular-nums">{percent}%</span><span className="pb-0.5 text-[15px] text-on-dark-2">of enquiries<br />became learners</span></p>
        <div className="mt-7 space-y-4">{bar('Enquiries', total, 'bg-white/45')}{bar('Became learners', converted, 'bg-accent')}</div>
        <p className="mt-auto flex items-start gap-3 border-t border-white/12 pt-5 text-[14.5px] max-lg:mt-6">{best ? <><TrendingUp className="mt-0.5 size-[18px] shrink-0 text-accent" aria-hidden /><span><b className="font-semibold">{label(best.source)}</b> <span className="text-on-dark-2">does best: {best.converted} of {plural(best.total, 'enquiry', 'enquiries')} enrolled.</span></span></> : <span className="text-on-dark-2">Three enquiries from one source are needed before sources can be compared.</span>}</p>
      </> : <p className="mt-4 text-on-dark-2">No enquiries yet. The share that enrols appears here after the first one.</p>}
    </section>
  );
}
/** Where each enquiry stands now. Every row opens that list. */
function Stages({ d, open }) {
  const rows = [...OPEN, 'CONVERTED', 'LOST'].map((s) => [s, d.enquiryByStatus[s] ?? 0]); const top = Math.max(1, ...rows.map(([, n]) => n));
  const live = OPEN.reduce((n, s) => n + (d.enquiryByStatus[s] ?? 0), 0);
  const Row = open ? Link : 'div';
  return (
    <Section title="Where every enquiry stands" note={`${live} still open`} className="lg:col-span-7" flush>
      <ul className="border-t border-divider">{rows.map(([s, n]) => <li key={s} className={s === 'CONVERTED' ? 'mt-1.5 border-t border-divider pt-1.5' : ''}><Row {...(open && { to: `/enquiries?status=${s}` })} className={`grid min-h-[46px] grid-cols-[128px_minmax(0,1fr)_40px] items-center gap-4 px-5 sm:grid-cols-[150px_minmax(0,1fr)_48px] sm:px-6 ${open ? 'row-link' : ''}`}><span className="text-[14.5px]">{label(s)}</span><Meter value={n} max={top} label={`${label(s)}: ${n}`} tone={s === 'CONVERTED' ? 'good' : s === 'LOST' ? 'bg-line-strong' : 'steel'} className="h-2.5" /><b className="text-right font-semibold tabular-nums">{n}</b></Row></li>)}</ul>
    </Section>
  );
}
function FirstTests({ t }) {
  return (
    <Section title="Passing the RTO test" className="lg:col-span-4">
      {t.percent === null ? <Empty tight title="No results yet">The first-time pass rate appears once an RTO result is recorded.</Empty> : <div className="flex h-full flex-col items-center justify-center gap-5 pb-2 text-center"><Ring value={t.percent} size={176} stroke={9} tone="var(--good)" label={`${t.percent}% passed first time`}><span><b className="block font-display text-[40px] leading-none font-extrabold tracking-[-0.04em] tabular-nums">{t.percent}%</b><span className="mt-1 block text-[14px] text-muted">first time</span></span></Ring><p className="text-[14.5px] text-ink-2">{t.passed} of {plural(t.tried, 'learner')} passed on the first attempt.{t.tried < 10 && ' Too few results to read much into yet.'}</p></div>}
    </Section>
  );
}
function Hours({ rows }) {
  const list = [...rows].sort((a, b) => b.percent - a.percent); const average = list.length ? Math.round(list.reduce((n, u) => n + u.percent, 0) / list.length) : 0; const top = Math.max(20, ...list.map((u) => u.percent));
  return (
    <Section title="Instructor hours used" note="Time spent teaching, as a share of the hours each person works. Last 7 days." className="lg:col-span-12" actions={list.length > 0 && <span className="text-[14px] text-muted">Average <b className="text-ink tabular-nums">{average}%</b></span>}>
      {list.length ? <ul className="grid grid-cols-1 gap-x-12 gap-y-1 lg:grid-cols-2">{list.map((u) => <li key={u.id}><Link to={`/instructors?who=${u.id}`} className="group -mx-2 flex min-h-14 items-center gap-3.5 rounded-control px-2 transition-colors hover:bg-surface-2"><Avatar name={u.name} className="size-9 text-[13px]" /><span className="min-w-0 flex-1"><span className="mb-1.5 flex items-baseline justify-between gap-3"><b className="truncate font-semibold group-hover:text-brand-text">{u.name}</b><span className="text-[14px] whitespace-nowrap text-muted">{plural(u.lessons, 'lesson')}<b className="ml-3 inline-block w-9 text-right text-ink tabular-nums">{u.percent}%</b></span></span><Meter value={u.percent} max={top} tone="steel" label={`${u.name}: ${u.percent}% of hours used`} className="h-1.5" /></span></Link></li>)}</ul> : <p className="text-muted">Add instructors and their weekly hours to see this.</p>}
    </Section>
  );
}

export default function Reports() {
  const q = useQuery('/dashboard/reports');
  const { can } = useAuth();
  return (
    <Page title="Reports" intro="Worked out from live records each time you open this page">
      <Load query={q} skeleton={<div role="status" aria-label="Loading reports" className="grid grid-cols-1 gap-5 lg:grid-cols-12"><Block className="h-[400px] lg:col-span-5" /><Block className="h-[400px] lg:col-span-7" /><Block className="h-[380px] lg:col-span-8" /><Block className="h-[380px] lg:col-span-4" /></div>}>{(d) => (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Conversion d={d} />
          <Stages d={d} open={can('enquiries.manage')} />
          {d.sources.length ? <BarsPanel className="lg:col-span-8" title="Where learners come from" note="Every enquiry by source, and how many enrolled" rows={d.sources.map((s) => ({ ...s, name: label(s.source) }))} xKey="name" series={[{ key: 'total', label: 'Enquiries' }, { key: 'converted', label: 'Enrolled' }]} height={290} /> : <Section className="lg:col-span-8" title="Where learners come from"><Empty tight icon={ArrowUpRight} title="No enquiries yet">Sources are compared here once enquiries come in.</Empty></Section>}
          <FirstTests t={d.firstAttempt} />
          <Hours rows={d.utilisation} />
        </div>
      )}</Load>
    </Page>
  );
}
