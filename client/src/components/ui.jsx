import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronLeft, ChevronRight, CircleAlert, Inbox, LoaderCircle, RefreshCw, Search, TriangleAlert, WifiOff, X } from 'lucide-react';
import { label } from '../lib/format.js';
import { setCrumb } from '../lib/crumbs.js';
import { calm, useIndicator } from '../lib/motion.js';

/* ---------- Actions ---------- */
const KINDS = {
  primary: 'bg-brand text-on-brand shadow-[inset_0_1px_0_rgb(255_255_255/0.16),0_1px_2px_rgb(20_21_24/0.18)] hover:bg-brand-hover',
  plain: 'border border-line-strong bg-surface text-ink hover:border-muted hover:bg-surface-2',
  dark: 'bg-ink text-surface hover:opacity-90',
  glass: 'border border-white/20 bg-white/10 text-white hover:border-white/35 hover:bg-white/16',
  danger: 'bg-bad text-surface hover:brightness-110',
  quiet: 'text-brand-text hover:bg-brand-soft',
};
export function Button({ kind = 'plain', icon: Icon, trail: Trail, busy, small, to, className = '', children, ...rest }) {
  const cls = `group/b inline-flex items-center justify-center gap-2 rounded-control font-semibold whitespace-nowrap transition-[background-color,border-color,color,opacity,transform,filter] duration-150 ease-glide select-none active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 ${small ? 'min-h-10 px-3.5 text-[14px] max-sm:min-h-11' : 'min-h-11 px-[18px] text-[15px]'} ${KINDS[kind]} ${className}`;
  const inner = <>{busy ? <LoaderCircle className="size-[18px] animate-spin" aria-hidden /> : Icon && <Icon className="size-[18px] shrink-0" aria-hidden />}{children}{Trail && <Trail className="-mr-0.5 size-[18px] shrink-0 transition-transform duration-200 ease-glide group-hover/b:translate-x-0.5" aria-hidden />}</>;
  if (to) return <Link to={to} className={cls} {...rest}>{inner}</Link>;
  return <button type="button" className={cls} {...rest} disabled={busy || rest.disabled}>{inner}</button>;
}
export function IconButton({ icon: Icon, label: text, className = '', ...rest }) {
  return <button type="button" aria-label={text} title={text} className={`inline-grid size-10 shrink-0 place-items-center rounded-control text-ink-2 transition-[background-color,color,transform] duration-150 hover:bg-silver hover:text-ink active:scale-95 disabled:pointer-events-none disabled:opacity-40 max-lg:size-11 ${className}`} {...rest}><Icon className="size-5" aria-hidden /></button>;
}

/* ---------- Page structure ---------- */
export function Page({ title, name = title, intro, back, actions, lead, children }) {
  useEffect(() => { document.title = `${name} | DriveFlow`; setCrumb(name); return () => setCrumb(null); }, [name]);
  return (
    <div className="mx-auto w-full max-w-[1560px] px-4 pt-5 pb-12 sm:px-6 sm:pt-7 xl:px-8">
      {back && <Link to={back.to} className="no-print group mb-3 -ml-1 inline-flex min-h-8 items-center max-lg:-mt-1.5 max-lg:mb-1.5 max-lg:min-h-11 gap-1 rounded-md pr-2 text-[14px] font-medium text-ink-2 hover:text-ink"><ChevronLeft className="size-4 transition-transform duration-200 group-hover:-translate-x-0.5" aria-hidden />{back.label}</Link>}
      {title && (
        <header className="fade relative z-[15] mb-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
          <div className="flex min-w-0 items-center gap-4">{lead}<div className="min-w-0"><h1 className="text-[26px] break-words sm:text-[30px]">{title}</h1>{intro && <div className="mt-1 max-w-[68ch] text-[15px] text-ink-2">{intro}</div>}</div></div>
          {actions && <div className="no-print flex flex-wrap gap-2.5 max-sm:w-full max-sm:[&>*]:flex-1">{actions}</div>}
        </header>
      )}
      {children}
    </div>
  );
}

/** One purpose, one surface. `plain` drops the box and lets the content sit on the page. */
export function Section({ title, note, actions, flush, plain, className = '', style, children, as: Tag = 'section' }) {
  return (
    <Tag style={style} className={`flex min-w-0 flex-col ${plain ? '' : 'card'} ${className}`}>
      {title && <div className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 ${plain ? 'pb-4' : `px-5 sm:px-6 ${note ? 'pt-[18px] pb-3.5' : 'min-h-[60px] py-3.5'}`}`}><div className="min-w-0"><h2 className="text-[18px]">{title}</h2>{note && <p className="mt-0.5 text-[14px] text-muted">{note}</p>}</div>{actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}</div>}
      <div className={`min-w-0 flex-1 ${plain ? '' : flush ? 'pb-1.5' : `px-5 pb-5 sm:px-6 sm:pb-6 ${title ? '' : 'pt-5 sm:pt-6'}`}`}>{children}</div>
    </Tag>
  );
}
/** A small "see all" link for section headers. */
export const More = ({ to, children }) => <Link to={to} className="group inline-flex min-h-8 items-center max-lg:-my-1.5 max-lg:min-h-11 gap-1 rounded-md text-[14px] font-semibold text-brand-text">{children}<ChevronRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden /></Link>;

/* ---------- Identity ---------- */
const SOFT = ['bg-steel-soft text-steel', 'bg-teal-soft text-teal', 'bg-brand-soft text-brand-text', 'bg-warn-soft text-warn', 'bg-silver text-ink-2'];
export function Avatar({ name = '', className = 'size-10 text-[14px]', tone }) {
  const letters = name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const pick = [...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) % SOFT.length;
  return <span aria-hidden className={`grid shrink-0 place-items-center rounded-full font-semibold tracking-[0.01em] ${tone ?? SOFT[pick]} ${className}`}>{letters}</span>;
}
/** Avatar, name and one supporting line. */
export const Person = ({ name, note, to, size }) => <span className="flex min-w-0 items-center gap-3"><Avatar name={name} className={size} /><span className="min-w-0">{to ? <Link to={to} className="-my-2 block truncate py-2 font-semibold hover:text-brand-text">{name}</Link> : <span className="block truncate font-semibold">{name}</span>}{note && <span className="block truncate text-[13.5px] text-muted">{note}</span>}</span></span>;
export const Plate = ({ children, className = 'text-[13px]' }) => <span className={`plate shrink-0 ${className}`}><i aria-hidden>IND</i><b>{children}</b></span>;

/* ---------- State ---------- */
const TONES = { good: 'bg-good-soft text-good', warn: 'bg-warn-soft text-warn', bad: 'bg-bad-soft text-bad', info: 'bg-steel-soft text-steel', idle: 'bg-silver text-ink-2', brand: 'bg-brand-soft text-brand-text' };
const STATUS_TONE = {
  ACTIVE: 'good', COMPLETED: 'good', VERIFIED: 'good', PASSED: 'good', CONVERTED: 'good', PAID: 'good', DELIVERED: 'good', CONFIRMED: 'good', APPROVED: 'good', DONE: 'good',
  NEW: 'brand', SCHEDULED: 'info', ISSUED: 'info', TEST_BOOKED: 'info', TRIAL_SCHEDULED: 'info', TRIAL_COMPLETED: 'info', INTERESTED: 'info', DRY_RUN: 'info', PROCESSING: 'info',
  IN_PROGRESS: 'warn', PENDING: 'warn', MAINTENANCE: 'warn', REQUESTED: 'warn', LATE_CANCELLED: 'warn', DOCUMENTS_PENDING: 'warn', OPEN: 'warn', APPLIED: 'warn', CONTACTED: 'warn',
  BREAKDOWN: 'bad', NO_SHOW: 'bad', FAILED: 'bad', REJECTED: 'bad', MISSING: 'bad', DEAD: 'bad',
};
export const Tag = ({ tone = 'idle', children }) => <span className={`inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium whitespace-nowrap ${TONES[tone]}`}><span aria-hidden className="size-1.5 rounded-full bg-current" />{children}</span>;
export const Status = ({ value, text }) => (value ? <Tag tone={STATUS_TONE[value]}>{text ?? label(value)}</Tag> : null);
export const Note = ({ tone = 'info', children }) => <div className={`flex items-start gap-2.5 rounded-control px-4 py-3 text-[14.5px] ${TONES[tone]}`}><CircleAlert className="mt-0.5 size-[18px]" aria-hidden /><div className="min-w-0 flex-1">{children}</div></div>;

const FILL = { brand: 'bg-vermilion', good: 'bg-good', warn: 'bg-warn', bad: 'bg-bad', steel: 'bg-steel', teal: 'bg-teal', ink: 'bg-ink' };
export function Meter({ value, max = 100, tone = 'brand', label: text, className = 'h-2' }) {
  const pct = max ? Math.min(100, Math.max(0, ((value ?? 0) / max) * 100)) : 0;
  return <div role="meter" aria-label={text} aria-valuenow={value ?? 0} aria-valuemin={0} aria-valuemax={max || 1} className={`w-full overflow-hidden rounded-full bg-silver ${className}`}><div className={`grow-x h-full rounded-full transition-[width] duration-500 ease-glide ${FILL[tone] ?? tone}`} style={{ width: `${pct}%` }} /></div>;
}
/** Progress ring. Children sit in the middle. */
export function Ring({ value, max = 100, label: text, size = 128, stroke = 10, tone = 'var(--vermilion)', track = 'var(--silver)', children }) {
  const part = max ? Math.min(1, Math.max(0, (value ?? 0) / max)) : 0;
  const r = 60 - stroke / 2 - 1;
  return (
    <div role="meter" aria-label={text} aria-valuenow={value ?? 0} aria-valuemin={0} aria-valuemax={max || 1} className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="60" cy="60" r={r} fill="none" stroke={track} strokeWidth={stroke} />
        {part > 0 && <circle cx="60" cy="60" r={r} fill="none" stroke={tone} strokeWidth={stroke} strokeLinecap="round" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - part} className="transition-[stroke-dashoffset] duration-500 ease-glide" style={{ animation: 'draw 900ms var(--ease)' }} />}
      </svg>
      <div className="relative text-center">{children}</div>
    </div>
  );
}
/** An instrument-style dial: one lit segment for each thing that is done. */
export function Dial({ value, max, label: text, size = 132, children }) {
  const n = Math.max(1, max); const sweep = 250; const gap = n > 1 ? 7 : 0; const each = (sweep - gap * (n - 1)) / n;
  const at = (deg, r) => { const a = ((deg - 90) * Math.PI) / 180; return `${(60 + r * Math.cos(a)).toFixed(2)} ${(60 + r * Math.sin(a)).toFixed(2)}`; };
  return (
    <div role="meter" aria-label={text} aria-valuenow={value} aria-valuemin={0} aria-valuemax={n} className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" className="absolute inset-0" aria-hidden>
        {Array.from({ length: 26 }, (_, i) => { const d = -sweep / 2 + (sweep / 25) * i; return <path key={i} d={`M${at(d, 58)}L${at(d, i % 5 ? 55.5 : 53.5)}`} stroke="var(--line-strong)" strokeWidth="1" />; })}
        {Array.from({ length: n }, (_, i) => { const from = -sweep / 2 + i * (each + gap); const on = i < value; return <path key={i} d={`M${at(from, 45)}A45 45 0 ${each > 180 ? 1 : 0} 1 ${at(from + each, 45)}`} fill="none" stroke={on ? 'var(--good)' : 'var(--silver)'} strokeWidth="9" strokeLinecap="round" pathLength="1" className={on ? 'draw' : ''} style={{ '--t': '420ms', '--d': i * 110 }} />; })}
      </svg>
      <div className="relative text-center">{children}</div>
    </div>
  );
}

/** A small line of real monthly values for a feature card, with its first and last month named. */
export function Spark({ values, labels, className = 'h-14', stroke = 'var(--accent)' }) {
  const top = Math.max(...values, 1); const w = 240; const h = 56;
  const pts = values.map((v, i) => [(i / Math.max(1, values.length - 1)) * w, h - 5 - (v / top) * (h - 14)]);
  const line = pts.map(([x, y], i) => { if (!i) return `M${x} ${y.toFixed(1)}`; const [px, py] = pts[i - 1]; const m = (px + x) / 2; return `C${m} ${py.toFixed(1)} ${m} ${y.toFixed(1)} ${x} ${y.toFixed(1)}`; }).join('');
  const end = pts.at(-1);
  return (
    <div>
      <div className={`relative ${className}`}>
        <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden><path d={`${line}L${w} ${h}L0 ${h}Z`} fill={stroke} opacity=".13" className="fade" /><path d={line} fill="none" stroke={stroke} strokeWidth="2.500" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg>
        <span aria-hidden className="pop absolute -right-[5px] size-[10px] -translate-y-1/2 rounded-full border-2 border-white" style={{ top: `${(end[1] / h) * 100}%`, background: stroke, '--d': 300 }} />
      </div>
      {labels && <p className="mt-1.5 flex justify-between text-[13px] text-on-dark-2"><span>{labels[0]}</span><span>{labels.at(-1)}</span></p>}
    </div>
  );
}

/** Related figures on one surface, separated by fine lines. Items: { label, value, note, to, tone, icon }. */
export function Figures({ items, className = 'mb-6' }) {
  const shown = items.filter(Boolean);
  return (
    <dl className={`card grid grid-cols-2 overflow-hidden ${shown.length > 4 ? 'md:grid-cols-3 2xl:flex' : shown.length === 3 ? 'sm:grid-cols-3' : 'lg:flex'} ${className}`}>
      {shown.map((it) => <Figure key={it.label} {...it} className="-mb-px -ml-px flex-1 border-b border-l border-divider" />)}
    </dl>
  );
}
export function Figure({ label: text, value, note, to, tone, icon: Icon, className = '' }) {
  return (
    <div className={`group relative min-w-0 px-5 py-[18px] transition-colors max-2xs:px-4 duration-150 ${to ? 'hover:bg-surface-2' : ''} ${className}`}>
      <dt className="flex items-center gap-2 text-[14px] font-medium text-ink-2">{Icon && <Icon className="size-4 text-muted max-sm:hidden" aria-hidden />}{to ? <Link to={to} className="after:absolute after:inset-0">{text}</Link> : text}{to && <ArrowUpRight aria-hidden className="ml-auto size-4 text-muted opacity-0 transition-[opacity,transform] duration-200 group-focus-within:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />}</dt>
      <dd className={`mt-1.5 text-[26px] leading-[1.15] font-bold tracking-[-0.03em] break-words max-2xs:text-[21px] sm:text-[30px] ${tone === 'bad' ? 'text-bad' : tone === 'warn' ? 'text-warn' : tone === 'good' ? 'text-good' : ''}`}>{value}</dd>
      {note && <dd className="mt-1 text-[13.5px] text-muted">{note}</dd>}
    </div>
  );
}

/* ---------- Loading, empty and error ---------- */
export function Loading({ rows = 4 }) {
  return <div role="status" aria-label="Loading" className="space-y-1 px-5 py-4 sm:px-6">{Array.from({ length: rows }, (_, i) => <div key={i} className="flex items-center gap-4 py-2.5"><div className="skeleton size-10 rounded-full!" /><div className="flex-1 space-y-2"><div className="skeleton h-3.5" style={{ width: `${46 - (i % 3) * 8}%` }} /><div className="skeleton h-3" style={{ width: `${30 - (i % 2) * 8}%` }} /></div><div className="skeleton h-6 w-20 rounded-full!" /></div>)}</div>;
}
export const Block = ({ className = 'h-40' }) => <div className={`skeleton rounded-card! ${className}`} />;
/** Skeleton for a dashboard, close to its real shape, so nothing jumps when data arrives. */
export function BoardLoading() {
  return <div role="status" aria-label="Loading" className="grid grid-cols-1 gap-5 lg:grid-cols-12"><Block className="h-[236px] lg:col-span-4" /><Block className="h-[236px] lg:col-span-8" /><Block className="h-[360px] lg:col-span-8" /><Block className="h-[360px] lg:col-span-4" /><Block className="h-[300px] lg:col-span-12" /></div>;
}
const Badge = ({ icon: Icon, tone = 'bg-silver text-ink-2' }) => <span className={`mb-3.5 grid size-12 place-items-center rounded-full ${tone}`}><Icon className="size-[22px]" aria-hidden /></span>;
export function ErrorState({ error, onRetry }) {
  const offline = error?.code === 'NETWORK';
  return (
    <div role="alert" className="flex flex-col items-center px-6 py-9 text-center">
      <Badge icon={offline ? WifiOff : TriangleAlert} tone="bg-bad-soft text-bad" />
      <p className="font-semibold">{error?.message ?? 'This could not be loaded.'}</p>
      {onRetry && error?.status !== 403 && error?.status !== 404 && <Button small icon={RefreshCw} onClick={onRetry} className="mt-4">Try again</Button>}
    </div>
  );
}
export const Empty = ({ title, children, action, icon = Inbox, tight, className = '' }) => <div className={`flex flex-col items-center justify-center px-6 text-center ${tight ? 'py-7' : 'py-12'} ${className}`}><Badge icon={icon} /><p className="font-display text-[17px] font-bold">{title}</p>{children && <p className="mt-1 max-w-[44ch] text-[14.5px] text-muted">{children}</p>}{action && <div className="mt-5">{action}</div>}</div>;

/** Renders loading, error and empty states for a query, then the content. Data already on screen stays during a refresh. */
export function Load({ query, empty, rows, skeleton, children }) {
  if (query.error && !query.data) return <ErrorState error={query.error} onRetry={query.reload} />;
  if (query.data === undefined) return skeleton ?? <Loading rows={rows} />;
  if (empty && Array.isArray(query.data) && !query.data.length) return empty;
  return <>{query.error && <div className="mb-4"><Note tone="warn">{query.error.message} What you see is from the last successful update. <button type="button" className="font-semibold underline underline-offset-2" onClick={query.reload}>Try again</button></Note></div>}{children(query.data)}</>;
}

/* ---------- Data ---------- */
/** On phones each row becomes a labelled record. Columns: head, cell(row), align, quiet (no heading),
 *  corner (top right on phones), desk (left out on phones). */
export function Table({ columns, rows, rowKey = (r) => r.id, onRow, caption }) {
  const corner = columns.some((c) => c.corner);
  const box = useRef(null);
  const need = useRef(0);
  const [stack, setStack] = useState(() => window.innerWidth < 768);
  // Too many columns for this card: each row becomes a small labelled record instead of scrolling sideways.
  useLayoutEffect(() => {
    const el = box.current;
    const check = () => {
      if (window.innerWidth < 768) { need.current = 0; setStack(true); return; }
      if (!stack && el.scrollWidth > el.clientWidth + 1) { need.current = el.scrollWidth; setStack(true); } else if (stack && el.clientWidth >= need.current) setStack(false);
    };
    check();
    const ro = new ResizeObserver(check); ro.observe(el);
    return () => ro.disconnect();
  }, [stack, rows]);
  const side = (c) => (c.align === 'right' ? 'text-right' : '');
  return (
    <div ref={box} className="scroll-thin @container relative overflow-x-auto" tabIndex={-1}>
      <table className="w-full text-left" data-stack={stack || undefined}>
        <caption className="sr-only">{caption}</caption>
        <thead className={stack ? 'sr-only' : ''}><tr className="border-y border-divider bg-surface-2 text-[13px] text-muted">{columns.map((c) => <th key={c.head} scope="col" className={`px-4 py-2.5 font-medium whitespace-nowrap first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6 ${side(c)}`}>{c.quiet ? <span className="sr-only">{c.head}</span> : c.head}</th>)}</tr></thead>
        <tbody className={stack ? 'block border-t border-divider' : ''}>
          {rows.map((r) => (
            <tr key={rowKey(r)} onClick={onRow && ((e) => { if (!e.target.closest('a,button,input,select')) onRow(r); })} className={`border-b border-divider last:border-0 ${stack ? 'relative grid grid-cols-2 gap-x-4 gap-y-3 px-5 py-4 sm:px-6 @xl:grid-cols-4' : ''} ${onRow ? 'row-link cursor-pointer' : ''}`}>
              {columns.map((c, i) => { const body = c.cell(r); return (
                <td key={c.head} className={`align-middle text-[14.5px] ${stack ? `${c.desk ? 'hidden' : 'block'} min-w-0 ${i === 0 ? `col-span-full ${corner ? 'pr-28' : ''}` : ''} ${c.quiet ? 'col-span-full' : ''} ${c.corner ? 'absolute top-4 right-5 text-right sm:right-6' : ''}` : `px-4 py-3 first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6 ${typeof body === 'string' && body.length < 20 ? 'whitespace-nowrap' : ''} ${side(c)}`}`}>
                  {stack && i > 0 && !c.quiet && !c.corner && <span className="mb-0.5 block text-[13px] text-muted" aria-hidden>{c.head}</span>}<div className={i === 0 && stack ? 'min-w-0 text-[15.5px]' : 'min-w-0'}>{body}</div>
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
  if (!meta || meta.pages <= 1) return meta ? <p className="px-5 py-3.5 text-[13.5px] text-muted sm:px-6">{meta.total} in total</p> : null;
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-3 border-t border-divider px-5 py-2.5 sm:px-6">
      <p className="text-[13.5px] text-muted">Page {meta.page} of {meta.pages}<span className="max-xs:hidden">, {meta.total} in total</span></p>
      <div className="flex gap-1"><IconButton icon={ChevronLeft} label="Previous page" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)} /><IconButton icon={ChevronRight} label="Next page" disabled={meta.page >= meta.pages} onClick={() => onPage(meta.page + 1)} /></div>
    </nav>
  );
}
export function SearchBox({ value, onChange, placeholder, autoFocus, className = 'min-w-0 flex-1 max-sm:basis-full sm:max-w-sm', ...rest }) {
  return (
    <label className={`relative block ${className}`}><span className="sr-only">{placeholder}</span><Search className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-muted" aria-hidden />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="field pr-10! pl-10.5!" autoFocus={autoFocus} data-first={autoFocus} {...rest} />
      {value && <button type="button" aria-label="Clear search" onClick={() => onChange('')} className="absolute top-1/2 right-1.5 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-silver hover:text-ink"><X className="size-4" aria-hidden /></button>}
    </label>
  );
}
export function Pick({ label: text, value, onChange, options, any, className = '' }) {
  return <label className={`block ${className}`}><span className="sr-only">{text}</span><select aria-label={text} className="field" value={value} onChange={(e) => onChange(e.target.value)}>{any && <option value="">{any}</option>}{options.map((o) => (typeof o === 'string' ? <option key={o} value={o}>{label(o)}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}</select></label>;
}
export const Toolbar = ({ children }) => <div className="flex flex-wrap items-center gap-3 px-5 py-4 sm:px-6">{children}</div>;
export const Facts = ({ items, className = 'grid-cols-2' }) => <dl className={`grid gap-x-5 gap-y-4 sm:gap-x-8 ${className}`}>{items.filter(Boolean).map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-[13.5px] text-muted">{k}</dt><dd className="mt-0.5 font-medium break-words">{v || <span className="font-normal text-muted">Not recorded</span>}</dd></div>)}</dl>;

/* ---------- Switching ---------- */
const arrows = (tabs, value, onChange) => (e) => {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  const box = e.currentTarget;
  if (!step) return;
  e.preventDefault();
  const next = tabs[(tabs.findIndex((t) => t.id === value) + step + tabs.length) % tabs.length];
  onChange(next.id);
  requestAnimationFrame(() => box.querySelector('[data-on="true"]')?.focus());
};
export function Tabs({ tabs, value, onChange, label: text, className = 'mb-6' }) {
  const [ref, at] = useIndicator(value, tabs.length);
  const strip = useRef(null);
  // On a narrow screen the chosen tab slides into view.
  useEffect(() => {
    const box = strip.current; const on = box?.querySelector('[data-on=true]');
    if (on && box.scrollWidth > box.clientWidth) box.scrollTo({ left: on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2, behavior: calm() ? 'auto' : 'smooth' });
  }, [value, tabs.length]);
  return (
    <div ref={strip} className={`scroll-thin overflow-x-auto border-b border-line ${className}`}>
      <div ref={ref} role="tablist" aria-label={text} className="relative flex w-max gap-6" onKeyDown={arrows(tabs, value, onChange)}>
        {tabs.map((t) => <button key={t.id} type="button" role="tab" data-on={value === t.id} aria-selected={value === t.id} tabIndex={value === t.id ? 0 : -1} onClick={() => onChange(t.id)} className={`flex min-h-11 items-center gap-2 text-[15px] font-semibold whitespace-nowrap transition-colors duration-150 ${value === t.id ? 'text-ink' : 'text-muted hover:text-ink'}`}>{t.label}{t.count > 0 && <span className="rounded-full bg-silver px-2 py-0.5 text-[12.5px] font-semibold text-ink-2">{t.count}</span>}</button>)}
        {at && <span aria-hidden className="absolute bottom-0 left-0 h-[3px] w-px origin-left rounded-t-full bg-vermilion transition-transform duration-250 ease-glide" style={{ transform: `translateX(${at.x}px) scaleX(${at.w})` }} />}
      </div>
    </div>
  );
}
export function Segmented({ tabs, value, onChange, label: text }) {
  const [ref, at] = useIndicator(value, tabs.length);
  return (
    <div ref={ref} role="tablist" aria-label={text} className="relative inline-flex rounded-control bg-silver p-1" onKeyDown={arrows(tabs, value, onChange)}>
      {at && <span aria-hidden className="absolute top-1 left-0 h-[calc(100%-8px)] rounded-[7px] bg-surface shadow-card transition-[transform,width] duration-250 ease-glide dark:bg-line" style={{ width: at.w, transform: `translateX(${at.x}px)` }} />}
      {tabs.map((t) => <button key={t.id} type="button" role="tab" data-on={value === t.id} aria-selected={value === t.id} tabIndex={value === t.id ? 0 : -1} onClick={() => onChange(t.id)} className={`relative min-h-[38px] rounded-[7px] px-3.5 text-[14px] font-semibold whitespace-nowrap transition-colors duration-150 max-sm:min-h-10 ${value === t.id ? 'text-ink' : 'text-ink-2 hover:text-ink'}`}>{t.label}</button>)}
    </div>
  );
}

/* ---------- Layers ---------- */
const SIZES = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' };
/** Built on <dialog>, which gives focus trapping, Escape, an inert page and focus return. */
export function Modal({ title, note, onClose, children, footer, size = 'md', lead }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el.open) el.showModal();
    el.querySelector('[data-first]')?.focus(); // opening a dialog puts the cursor on its Close button; a search box wants it
    return () => el.close();
  }, []);
  const leave = () => { if (calm()) { onClose(); return; } ref.current.close(); setTimeout(onClose, 180); };
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); leave(); }} className={`sheet m-auto w-[calc(100%-1.5rem)] ${SIZES[size]} max-h-[calc(100dvh-2rem)] overflow-hidden rounded-dialog border border-line bg-raised text-ink shadow-pop open:flex open:flex-col`}>
      <div className="flex items-start gap-3.5 px-5 pt-5 pb-3 sm:px-7 sm:pt-6">{lead}<div className="min-w-0 flex-1"><h2 id={id} className="text-[21px] sm:text-[22px]">{title}</h2>{note && <p className="mt-0.5 text-[14.5px] text-muted">{note}</p>}</div><IconButton icon={X} label="Close" onClick={leave} className="-mt-1 -mr-2" /></div>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-6 sm:px-7">{children}</div>
      {footer && <div className="flex flex-wrap justify-end gap-2.5 border-t border-divider bg-surface-2 px-5 py-4 max-sm:py-3.5 max-sm:[&>a]:flex-1 max-sm:[&>button]:flex-1 max-sm:[&>p]:w-full sm:px-7 dark:bg-transparent">{footer}</div>}
    </dialog>
  );
}

/** A button with a panel under it. Closes on Escape, on a click elsewhere, and when focus leaves. */
export function Menu({ trigger, children, className = 'right-0 w-64' }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (e.type === 'keydown') { if (e.key === 'Escape') { setOpen(false); box.current?.querySelector('button')?.focus(); } } else if (!box.current?.contains(e.target)) setOpen(false);
    };
    for (const t of ['keydown', 'pointerdown', 'focusin']) document.addEventListener(t, close);
    return () => { for (const t of ['keydown', 'pointerdown', 'focusin']) document.removeEventListener(t, close); };
  }, [open]);
  return (
    <div className="relative" ref={box}>
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      {open && <div className={`menu absolute z-40 mt-2 overflow-hidden rounded-[14px] border border-line bg-raised shadow-pop ${className}`}>{children(() => setOpen(false))}</div>}
    </div>
  );
}
