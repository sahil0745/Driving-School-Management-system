import { useEffect, useId, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, LoaderCircle, RefreshCw, Search, TriangleAlert, X } from 'lucide-react';
import { label } from '../lib/format.js';

const KINDS = {
  primary: 'bg-sign text-white shadow-sm hover:bg-sign-deep',
  plain: 'border border-[#aeb8c4] bg-white text-ink hover:bg-ground',
  danger: 'bg-plate-red text-white hover:bg-[#a01015]',
  quiet: 'text-sign hover:bg-sign-tint',
};
export function Button({ kind = 'plain', icon: Icon, busy, small, to, className = '', children, ...rest }) {
  const cls = `inline-flex items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap transition-colors disabled:opacity-55 ${small ? 'min-h-9 px-3 py-1 text-[15px]' : 'min-h-[42px] px-4 py-2'} ${KINDS[kind]} ${className}`;
  const inner = <>{busy ? <LoaderCircle className="size-[18px] animate-spin" aria-hidden /> : Icon && <Icon className="size-[18px] shrink-0" aria-hidden />}{children}</>;
  if (to) return <Link to={to} className={cls} {...rest}>{inner}</Link>;
  return <button type="button" className={cls} {...rest} disabled={busy || rest.disabled}>{inner}</button>;
}
export function IconButton({ icon: Icon, label: text, className = '', ...rest }) {
  return <button type="button" aria-label={text} title={text} className={`inline-grid size-10 place-items-center rounded-md hover:bg-black/5 disabled:opacity-40 ${className}`} {...rest}><Icon className="size-5" aria-hidden /></button>;
}

export function Page({ title, name = title, intro, back, actions, children }) {
  useEffect(() => { document.title = `${name} | DriveFlow`; }, [name]);
  return (
    <div className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6 lg:px-8">
      {back && <nav aria-label="Breadcrumb" className="no-print mb-2"><Link to={back.to} className="inline-flex items-center gap-1 text-[15px] font-medium text-sign hover:underline"><ChevronLeft className="size-4" aria-hidden />{back.label}</Link></nav>}
      <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0"><h1 className="text-[28px] sm:text-[32px]">{title}</h1>{intro && <div className="mt-1 max-w-2xl text-muted">{intro}</div>}</div>
        {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  );
}
export function Section({ title, note, actions, flush, className = '', children }) {
  return (
    <section className={`panel min-w-0 ${className}`}>
      {title && <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 pb-2 sm:px-5"><div><h2 className="text-[19px]">{title}</h2>{note && <p className="text-[15px] text-muted">{note}</p>}</div>{actions}</div>}
      <div className={flush ? 'pb-1' : `px-4 pb-4 sm:px-5 sm:pb-5 ${title ? '' : 'pt-4 sm:pt-5'}`}>{children}</div>
    </section>
  );
}

/** Vehicle registration, drawn as the plate on the car. */
export const Plate = ({ children, className = 'text-[15px]' }) => <span className={`plate ${className}`}><i aria-hidden>IND</i><b>{children}</b></span>;

const TONES = {
  good: 'bg-[#e2f3e9] text-[#0b5d34]', warn: 'bg-[#fff1cc] text-[#6e4300]', bad: 'bg-[#fbe4e4] text-[#9b1015]', info: 'bg-sign-tint text-sign-deep', idle: 'bg-[#e8ecf0] text-[#46515f]',
};
const STATUS_TONE = {
  ACTIVE: 'good', COMPLETED: 'good', VERIFIED: 'good', PASSED: 'good', CONVERTED: 'good', PAID: 'good', DELIVERED: 'good', CONFIRMED: 'good', APPROVED: 'good', DONE: 'good',
  NEW: 'info', SCHEDULED: 'info', ISSUED: 'info', TEST_BOOKED: 'info', TRIAL_SCHEDULED: 'info', TRIAL_COMPLETED: 'info', INTERESTED: 'info', DRY_RUN: 'info', PROCESSING: 'info',
  IN_PROGRESS: 'warn', PENDING: 'warn', MAINTENANCE: 'warn', REQUESTED: 'warn', LATE_CANCELLED: 'warn', DOCUMENTS_PENDING: 'warn', OPEN: 'warn', APPLIED: 'warn', CONTACTED: 'warn',
  BREAKDOWN: 'bad', NO_SHOW: 'bad', FAILED: 'bad', REJECTED: 'bad', MISSING: 'bad', DEAD: 'bad',
};
export const Tag = ({ tone = 'idle', children }) => <span className={`inline-block rounded px-2 pt-[3px] pb-[1px] text-[14px] font-semibold whitespace-nowrap ${TONES[tone]}`}>{children}</span>;
export const Status = ({ value, text }) => (value ? <Tag tone={STATUS_TONE[value]}>{text ?? label(value)}</Tag> : null);

export function Meter({ value, max = 100, tone = 'bg-sign', label: text }) {
  const pct = max ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return <div role="meter" aria-label={text} aria-valuenow={value ?? 0} aria-valuemin={0} aria-valuemax={max} className="h-2 w-full overflow-hidden rounded-full bg-[#dfe5eb]"><div className={`h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} /></div>;
}

/** One strip of figures. Items: { label, value, note, to, tone }. */
export function Figures({ items }) {
  const shown = items.filter(Boolean);
  return (
    <dl className={`panel mb-5 grid grid-cols-2 overflow-hidden sm:grid-cols-3 ${shown.length > 5 ? 'min-[1500px]:flex' : 'lg:flex'}`}>
      {shown.map(({ label: text, value, note, to, tone }) => (
        <div key={text} className={`relative -mb-px -ml-px flex-1 border-b border-l border-line px-4 py-3.5 ${to ? 'hover:bg-sign-tint' : ''}`}>
          <dt className="text-[15px] text-muted">{to ? <Link to={to} className="after:absolute after:inset-0">{text}</Link> : text}</dt>
          <dd className={`mt-0.5 text-[26px] leading-tight font-semibold whitespace-nowrap ${tone === 'bad' ? 'text-plate-red' : tone === 'warn' ? 'text-caution' : ''}`}>{value}</dd>
          {note && <dd className="text-[14px] text-muted">{note}</dd>}
        </div>
      ))}
    </dl>
  );
}

export function Loading({ rows = 4 }) {
  return <div role="status" aria-label="Loading" className="space-y-3 p-4">{Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton h-9" style={{ width: `${100 - (i % 3) * 12}%` }} />)}</div>;
}
export function ErrorState({ error, onRetry }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 p-5">
      <p className="flex items-center gap-2 font-semibold"><TriangleAlert className="size-5 text-plate-red" aria-hidden />{error?.message ?? 'This could not be loaded.'}</p>
      {onRetry && error?.status !== 403 && error?.status !== 404 && <Button icon={RefreshCw} onClick={onRetry}>Try again</Button>}
    </div>
  );
}
export const Empty = ({ title, children, action }) => <div className="px-5 py-8 text-center"><p className="font-semibold">{title}</p>{children && <p className="mx-auto mt-1 max-w-md text-muted">{children}</p>}{action && <div className="mt-4">{action}</div>}</div>;

/** Renders loading, error and empty states for a query, then the content. */
export function Load({ query, empty, rows, children }) {
  if (query.error && !query.data) return <ErrorState error={query.error} onRetry={query.reload} />;
  if (query.data === undefined) return <Loading rows={rows} />;
  if (empty && Array.isArray(query.data) && !query.data.length) return empty;
  return <>{query.error && <ErrorState error={query.error} onRetry={query.reload} />}{children(query.data)}</>;
}

/** columns: { head, cell(row), align, hide }. On small screens each row becomes a labelled block. */
export function Table({ columns, rows, rowKey = (r) => r.id, onRow, caption }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left">
        <caption className="sr-only">{caption}</caption>
        <thead className="max-md:sr-only"><tr className="border-b border-line text-[15px] text-muted">{columns.map((c) => <th key={c.head} scope="col" className={`px-4 py-2 font-medium first:pl-5 last:pr-5 ${c.align === 'right' ? 'text-right' : ''}`}>{c.quiet ? <span className="sr-only">{c.head}</span> : c.head}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={rowKey(r)} onClick={onRow && ((e) => { if (!e.target.closest('a,button,input,select')) onRow(r); })} className={`border-b border-line last:border-0 max-md:block max-md:px-4 max-md:py-3 ${onRow ? 'cursor-pointer hover:bg-sign-tint/60' : ''}`}>
              {columns.map((c, i) => { const body = c.cell(r); return (
                <td key={c.head} className={`${typeof body === 'string' && body.length < 20 ? 'whitespace-nowrap' : ''} px-4 py-2.5 align-middle first:pl-5 last:pr-5 max-md:flex max-md:items-center max-md:justify-between max-md:gap-4 max-md:px-0! max-md:py-1 ${c.align === 'right' ? 'md:text-right' : ''}`}>
                  {i > 0 && !c.quiet && <span className="text-[15px] text-muted md:hidden" aria-hidden>{c.head}</span>}<div className={i === 0 ? '' : 'max-md:text-right'}>{body}</div>
                </td>
              ); })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Pager({ meta, onPage }) {
  if (!meta || meta.pages <= 1) return meta ? <p className="px-5 py-3 text-[15px] text-muted">{meta.total} in total</p> : null;
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-3 px-5 py-2">
      <p className="text-[15px] text-muted">Page {meta.page} of {meta.pages}, {meta.total} in total</p>
      <div className="flex"><IconButton icon={ChevronLeft} label="Previous page" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)} /><IconButton icon={ChevronRight} label="Next page" disabled={meta.page >= meta.pages} onClick={() => onPage(meta.page + 1)} /></div>
    </nav>
  );
}
export function SearchBox({ value, onChange, placeholder }) {
  return <label className="relative block min-w-0 flex-1 sm:max-w-xs"><span className="sr-only">{placeholder}</span><Search className="pointer-events-none absolute top-3 left-3 size-[18px] text-muted" aria-hidden /><input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="field pl-9!" /></label>;
}
export function Pick({ label: text, value, onChange, options, any }) {
  return <label className="block"><span className="sr-only">{text}</span><select aria-label={text} className="field" value={value} onChange={(e) => onChange(e.target.value)}>{any && <option value="">{any}</option>}{options.map((o) => (typeof o === 'string' ? <option key={o} value={o}>{label(o)}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}</select></label>;
}
export const Toolbar = ({ children }) => <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 sm:px-5">{children}</div>;

export function Tabs({ tabs, value, onChange, label: text }) {
  return (
    <div role="tablist" aria-label={text} className="mb-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line">
      {tabs.map((t) => <button key={t.id} type="button" role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)} className={`-mb-px border-b-[3px] px-3 py-2 font-semibold whitespace-nowrap ${value === t.id ? 'border-sign text-sign' : 'border-transparent text-muted hover:text-ink'}`}>{t.label}</button>)}
    </div>
  );
}

const SIZES = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl' };
/** Built on <dialog>, which gives focus trapping, Escape and an inert page for free. */
export function Modal({ title, onClose, children, footer, size = 'md' }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el.open) el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }} className={`m-auto w-[calc(100%-1.5rem)] ${SIZES[size]} max-h-[calc(100dvh-2rem)] overflow-hidden rounded-xl bg-white text-ink backdrop:bg-asphalt-deep/60 open:flex open:flex-col`}>
      <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-2"><h2 id={id} className="pt-1.5 text-[22px]">{title}</h2><IconButton icon={X} label="Close" onClick={onClose} /></div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-5">{children}</div>
      {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
    </dialog>
  );
}

export const Facts = ({ items }) => <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">{items.filter(Boolean).map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-[15px] text-muted">{k}</dt><dd className="font-medium break-words">{v || <span className="font-normal text-muted">Not recorded</span>}</dd></div>)}</dl>;
export const Note = ({ tone = 'info', children }) => <div className={`rounded-md px-3.5 py-2.5 ${TONES[tone]}`}>{children}</div>;
