import { useEffect, useRef, useState } from 'react';
import { CarFront, Check, Clock3, MapPin, UserX } from 'lucide-react';
import { addDays, dateKey, fmtDay, fmtLong, fmtRange, fmtTime, label, minuteLabel, minuteOfDay, plural } from '../lib/format.js';
import { useWidth } from '../lib/motion.js';
import { Avatar, Plate, Status } from './ui.jsx';

export const learnerName = (b) => b.learner?.name ?? b.learner;
export const live = (b) => !/CANCELLED/.test(b.status);
export const noon = (key) => `${key}T12:00:00+05:30`;
const minutes = (b) => Math.round((new Date(b.endAt) - new Date(b.startAt)) / 60_000);

// Each lesson state has its own soft colour, edge, icon and word, so colour never works alone.
const LOOK = {
  SCHEDULED: { icon: Clock3, box: 'bg-steel-soft border-l-steel hover:border-steel/50', ink: 'text-steel' },
  IN_PROGRESS: { icon: CarFront, box: 'bg-warn-soft border-l-warn hover:border-warn/50', ink: 'text-warn' },
  COMPLETED: { icon: Check, box: 'bg-good-soft border-l-good hover:border-good/50', ink: 'text-good' },
  NO_SHOW: { icon: UserX, box: 'bg-bad-soft border-l-bad hover:border-bad/50', ink: 'text-bad' },
};
const BLOCK = 'absolute overflow-hidden rounded-[8px] border border-l-[3px] border-transparent text-left text-ink transition-[border-color,box-shadow] duration-150 hover:z-10 hover:shadow-raise focus-visible:z-10';
const speak = (b) => `${learnerName(b)}, ${fmtRange(b.startAt, b.endAt)}, ${b.instructor.name}, ${b.vehicle.registrationNumber}, ${label(b.status)}`;

export function LessonLegend({ now, className = '' }) {
  return (
    <ul className={`flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[13.5px] text-ink-2 ${className}`}>
      {Object.entries(LOOK).map(([k, { icon: Icon, box, ink }]) => <li key={k} className="flex items-center gap-2"><span aria-hidden className={`grid h-5 w-6 place-items-center rounded-[5px] border-l-[3px] ${box}`}><Icon className={`size-3 ${ink}`} strokeWidth={2.6} /></span>{label(k)}</li>)}
      {now && <li className="flex items-center gap-2"><span aria-hidden className="h-4 w-0.5 rounded-full bg-vermilion" />Now</li>}
    </ul>
  );
}
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t); }, []);
  return now;
}
const laneOf = (by) => (b) => (by === 'vehicle' ? b.vehicle.registrationNumber : b.instructor.name);
const lanesFor = (by, lanes, shown) => [...new Set([...(lanes ?? []), ...shown.map(laneOf(by))])].sort((a, b) => a.localeCompare(b));
const LaneName = ({ by, name, count }) => (by === 'vehicle'
  ? <span className="flex flex-col items-start gap-1"><Plate className="text-[12px]">{name}</Plate>{count !== undefined && <span className="text-[12.5px] text-muted">{count ? plural(count, 'lesson') : 'Free all day'}</span>}</span>
  : <span className="flex min-w-0 items-center gap-2.5"><Avatar name={name} className="size-8 text-[12px]" /><span className="min-w-0 leading-tight"><span className="block truncate text-[14px] font-semibold">{name}</span>{count !== undefined && <span className="block text-[12.5px] text-muted">{count ? plural(count, 'lesson') : 'Free all day'}</span>}</span></span>);

/** One day as a compact strip per instructor or vehicle. It always fits its space: blocks show a full name, a first name or initials, depending on room. */
export function LaneBoard({ bookings, date = dateKey(), lanes, by = 'instructor', open = 360, close = 1200, onSelect, tall }) {
  const now = useNow();
  const [track, width] = useWidth();
  const shown = bookings.filter((b) => LOOK[b.status]);
  const names = lanesFor(by, lanes, shown);
  if (!names.length) return null;
  const from = Math.min(open, ...shown.map((b) => Math.floor(minuteOfDay(b.startAt) / 60) * 60));
  const to = Math.max(close, ...shown.map((b) => minuteOfDay(b.startAt) + minutes(b)));
  const px = width / (to - from);
  const every = px * 60 < 46 ? 120 : 60;
  const hours = Array.from({ length: Math.floor((to - from) / every) + 1 }, (_, i) => from + i * every);
  const minute = date === dateKey(now) ? minuteOfDay(now) : null;
  const isNow = minute !== null && minute >= from && minute <= to;
  return (
    <div className={tall ? 'scroll-thin max-h-[calc(100dvh-318px)] min-h-[430px] overflow-y-auto' : ''} tabIndex={tall ? 0 : undefined} role={tall ? 'region' : undefined} aria-label={tall ? 'Schedule. Scroll for more.' : undefined}>
      <div className="grid grid-cols-[176px_minmax(0,1fr)] pr-5 pl-5 sm:pr-7 sm:pl-6">
        <span className={tall ? 'sticky top-0 z-20 bg-surface' : ''} />
        <div ref={track} aria-hidden className={`h-7 text-[12.5px] text-muted ${tall ? 'sticky top-0 z-20 bg-surface pt-1 pb-1' : 'relative'}`}>{width > 0 && hours.map((m, i) => <span key={m} className={`absolute top-1 whitespace-nowrap ${i === 0 ? '' : m >= to ? '-translate-x-full' : '-translate-x-1/2'}`} style={{ left: (m - from) * px }}>{minuteLabel(m)}</span>)}</div>
        {names.map((name) => { const mine = shown.filter((b) => laneOf(by)(b) === name).sort((a, b) => new Date(a.startAt) - new Date(b.startAt)); return (
          <div key={name} role="group" aria-label={name} className="contents">
            <div className="flex items-center border-t border-divider pr-3"><LaneName by={by} name={name} count={mine.length} /></div>
            <div className="relative h-[54px] border-t border-divider" style={{ backgroundImage: 'linear-gradient(to right, var(--divider) 1px, transparent 1px)', backgroundSize: `${60 * px}px 100%` }}>
              {width > 0 && mine.map((b, i) => {
                const { icon: Icon, box, ink } = LOOK[b.status]; const w = minutes(b) * px - 3; const name1 = learnerName(b);
                const x = (minuteOfDay(b.startAt) - from) * px + 1; const next = mine[i + 1] ? (minuteOfDay(mine[i + 1].startAt) - from) * px : width;
                const room = next - x - w - 14; const beside = w <= 112 && room > 78;
                if (beside) return (
                  <button key={b.id} type="button" onClick={() => onSelect?.(b.id)} title={speak(b)} aria-label={speak(b)} className="group/l absolute inset-y-[6px] flex items-center gap-2 rounded-[8px] text-left" style={{ left: x, maxWidth: w + 8 + room }}>
                    <span className={`grid h-full shrink-0 place-items-center rounded-[8px] border border-l-[3px] border-transparent transition-[border-color] ${box}`} style={{ width: Math.max(w, 18) }}><Icon className={`size-4 ${ink}`} strokeWidth={2.3} aria-hidden /></span>
                    <span className="min-w-0 leading-[1.25]"><span className="block truncate text-[13px] font-semibold group-hover/l:text-brand-text">{room > 124 ? name1 : name1.split(' ')[0]}</span><span className="block text-[12px] text-muted">{fmtTime(b.startAt)}</span></span>
                  </button>
                );
                return (
                  <button key={b.id} type="button" onClick={() => onSelect?.(b.id)} title={speak(b)} aria-label={speak(b)} className={`${BLOCK} inset-y-[6px] flex flex-col justify-center ${w > 58 ? 'px-1.5' : 'items-center'} ${box}`} style={{ left: x, width: Math.max(w, 18) }}>
                    {w > 58 ? <><span className="w-full truncate text-[13px] leading-[1.25] font-semibold">{w > 112 ? name1 : name1.split(' ')[0]}</span><span className={`flex w-full items-center gap-1 truncate text-[12px] leading-[1.25] ${ink}`}><Icon className="size-3" strokeWidth={2.4} aria-hidden />{fmtTime(b.startAt).replace(/\s?[ap]m/i, '')}</span></>
                      : <><span className="text-[12px] leading-[1.2] font-semibold">{name1.split(' ').map((x) => x[0]).slice(0, 2).join('')}</span><Icon className={`size-3 ${ink}`} strokeWidth={2.4} aria-hidden /></>}
                  </button>
                );
              })}
              {isNow && width > 0 && <span aria-hidden className="pointer-events-none absolute -inset-y-px z-10 w-0.5 bg-vermilion" style={{ left: (minute - from) * px - 1 }} />}
            </div>
          </div>
        ); })}
      </div>
      {!tall && <LessonLegend now={isNow} className="mt-1 border-t border-divider px-5 pt-3.5 pb-1 sm:px-6" />}
    </div>
  );
}

/** Lessons that overlap inside one column share its width. */
function pack(items) {
  const out = []; let group = []; let end = 0;
  const flush = () => { const cols = []; for (const it of group) { let c = cols.findIndex((e) => e <= it.from); if (c < 0) { c = cols.length; cols.push(0); } cols[c] = it.to; it.col = c; } for (const it of group) { it.of = cols.length; out.push(it); } group = []; end = 0; };
  for (const b of [...items].sort((x, y) => new Date(x.startAt) - new Date(y.startAt))) { const from = minuteOfDay(b.startAt); const to = from + minutes(b); if (group.length && from >= end) flush(); group.push({ b, from, to }); end = Math.max(end, to); }
  if (group.length) flush();
  return out;
}

/** The full scheduler: time runs down, one column per instructor, vehicle or day. Headings and hours stay in view while scrolling. */
export function TimeGrid({ columns, open = 360, close = 1200, onSelect, min = 122 }) {
  const now = useNow();
  const box = useRef(null);
  const all = columns.flatMap((c) => c.items).filter((b) => LOOK[b.status]);
  const from = Math.min(open, ...all.map((b) => Math.floor(minuteOfDay(b.startAt) / 60) * 60));
  const to = Math.max(close, ...all.map((b) => Math.ceil((minuteOfDay(b.startAt) + minutes(b)) / 60) * 60));
  const px = 1.08; const height = (to - from) * px;
  const hours = Array.from({ length: Math.floor((to - from) / 60) }, (_, i) => from + i * 60);
  const minute = minuteOfDay(now);
  const today = columns.some((c) => c.today) && minute >= from && minute <= to;
  const key = columns.map((c) => c.id).join();
  useEffect(() => {
    // Open at the current hour today, or at the first lesson on other days.
    const first = Math.min(...all.map((b) => minuteOfDay(b.startAt)));
    const at = today ? minute - 60 : Number.isFinite(first) ? first - 30 : from;
    box.current.scrollTop = Math.max(0, (at - from) * px);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return (
    <div ref={box} tabIndex={0} role="region" aria-label="Schedule. Scroll for later hours." className="scroll-thin relative h-[calc(100dvh-318px)] min-h-[430px] overflow-auto focus-visible:outline-offset-[-2px]">
      <div className="grid min-w-max" style={{ gridTemplateColumns: `62px repeat(${columns.length}, minmax(${min}px, 1fr))` }}>
        <div className="sticky top-0 left-0 z-30 border-r border-b border-line bg-surface" />
        {columns.map((c) => <div key={c.id} className={`@container sticky top-0 z-20 flex min-w-0 items-center border-b border-line px-2.5 py-2 not-last:border-r not-last:border-r-divider ${c.today ? 'bg-brand-wash' : 'bg-surface'}`}>{c.head}</div>)}
        <div className="sticky left-0 z-20 border-r border-line bg-surface" style={{ height }} aria-hidden>
          {hours.map((m, i) => <span key={m} className={`absolute right-2 text-[12.5px] whitespace-nowrap text-muted ${i ? '-translate-y-1/2' : 'translate-y-1'}`} style={{ top: (m - from) * px }}>{minuteLabel(m)}</span>)}
          {today && <span className="absolute right-1 z-10 -translate-y-1/2 rounded-full bg-brand px-1.5 py-0.5 text-[11.5px] font-semibold whitespace-nowrap text-on-brand" style={{ top: (minute - from) * px }}>{fmtTime(now)}</span>}
        </div>
        {columns.map((c) => (
          <div key={c.id} role="group" aria-label={c.label} className={`relative not-last:border-r not-last:border-divider ${c.today && columns.length <= 7 ? 'bg-brand-wash/60' : ''}`} style={{ height, backgroundImage: 'linear-gradient(to bottom, var(--divider) 1px, transparent 1px)', backgroundSize: `100% ${60 * px}px` }}>
            {pack(c.items.filter((b) => LOOK[b.status])).map(({ b, from: s, to: e, col, of }) => {
              const { icon: Icon, box: soft, ink } = LOOK[b.status]; const h = (e - s) * px - 3;
              return (
                <button key={b.id} type="button" onClick={() => onSelect(b.id)} title={speak(b)} aria-label={speak(b)} className={`${BLOCK} flex flex-col px-2 ${h < 40 ? 'justify-center' : 'pt-1'} ${soft}`} style={{ top: (s - from) * px + 1, height: h, left: `calc(${(col / of) * 100}% + 4px)`, width: `calc(${100 / of}% - 8px)` }}>
                  <span className="flex w-full min-w-0 items-center gap-1">{h < 40 && <Icon className={`size-3.5 shrink-0 ${ink}`} strokeWidth={2.4} aria-hidden />}<span className="min-w-0 truncate text-[13px] leading-[1.35] font-semibold">{learnerName(b)}</span></span>
                  {h >= 40 && <span className="flex w-full min-w-0 items-center gap-1 text-[12px] leading-[1.4] text-ink-2"><Icon className={`size-3.5 shrink-0 ${ink}`} strokeWidth={2.4} aria-hidden /><span className="truncate">{fmtTime(b.startAt)}</span></span>}
                  {h >= 60 && <span className="w-full truncate text-[12px] leading-[1.4] text-ink-2">{b.vehicle.registrationNumber}</span>}
                </button>
              );
            })}
            {c.today && today && <span aria-hidden className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-vermilion" style={{ top: (minute - from) * px - 1 }}><span className="absolute -top-[3px] -left-1 size-2 rounded-full bg-vermilion" /></span>}
          </div>
        ))}
      </div>
    </div>
  );
}
/** A column heading. Narrow columns show the name on two lines; wide ones add the initials and the count. */
export function LaneHead({ name, count }) {
  const [first, ...rest] = name.split(' ');
  return <span className="flex min-w-0 items-center gap-2.5"><Avatar name={name} className="size-8 text-[12px] @max-[136px]:hidden" /><span className="min-w-0 text-[13.5px] leading-[1.3]"><b className="block truncate font-semibold">{first} <span className="@max-[136px]:hidden">{rest.join(' ')}</span></b><span className="block truncate text-[12.5px] text-muted"><span className="@min-[137px]:hidden">{rest.join(' ')}</span><span className="@max-[136px]:hidden">{count ? plural(count, 'lesson') : 'Free all day'}</span></span></span></span>;
}
export const lanesOf = (by, lanes, rows) => lanesFor(by, lanes, rows).map((name) => ({ name, items: rows.filter((b) => laneOf(by)(b) === name) }));

/** The whole school's week: a row per instructor or vehicle, a cell per day. */
export function WeekMatrix({ rows, days, by, onSelect, onDay }) {
  const today = dateKey();
  return (
    <div className="scroll-thin relative max-h-[calc(100dvh-318px)] min-h-[430px] overflow-auto" tabIndex={0} role="region" aria-label="Week by instructor or vehicle">
      <table className="w-full min-w-[980px] table-fixed border-separate border-spacing-0 text-left">
        <caption className="sr-only">Lessons this week</caption>
        <thead><tr><th scope="col" className="sticky top-0 left-0 z-30 w-[176px] border-r border-b border-line bg-surface px-4 py-2.5 text-[13px] font-medium text-muted">{by === 'vehicle' ? 'Vehicle' : 'Instructor'}</th>{days.map((d) => <th key={d} scope="col" className={`sticky top-0 z-20 border-b border-line px-2 py-1.5 font-medium not-last:border-r not-last:border-r-divider ${d === today ? 'bg-brand-wash' : 'bg-surface'}`}><button type="button" onClick={() => onDay(d)} aria-label={`Open ${fmtLong(noon(d))}`} className={`flex min-h-9 items-center rounded-lg px-1.5 text-[14px] font-semibold whitespace-nowrap hover:bg-silver ${d === today ? 'text-brand-text' : ''}`}>{fmtDay(noon(d))}</button></th>)}</tr></thead>
        <tbody>{rows.map(({ name, items }) => (
          <tr key={name}><th scope="row" className="sticky left-0 z-10 border-r border-b border-line border-b-divider bg-surface px-4 py-2.5 text-left align-top font-normal"><LaneName by={by} name={name} count={items.length} /></th>
            {days.map((d) => { const list = items.filter((b) => dateKey(b.startAt) === d); return (
              <td key={d} className={`border-b border-divider p-1.5 align-top not-last:border-r ${d === today ? 'bg-brand-wash/60' : ''}`}>
                <ul className="space-y-1">{list.slice(0, 3).map((b) => { const { icon: Icon, box, ink } = LOOK[b.status]; return <li key={b.id}><button type="button" onClick={() => onSelect(b.id)} title={speak(b)} aria-label={speak(b)} className={`flex h-[26px] w-full items-center gap-1.5 overflow-hidden rounded-[7px] border border-l-[3px] border-transparent px-1.5 text-left text-[12.5px] transition-colors ${box}`}><Icon className={`size-3 ${ink}`} strokeWidth={2.6} aria-hidden /><span className="tabular-nums">{fmtTime(b.startAt).replace(/\s?[ap]m/i, '')}</span><span className="min-w-0 truncate font-semibold">{learnerName(b).split(' ')[0]}</span></button></li>; })}</ul>
                {list.length > 3 && <button type="button" onClick={() => onDay(d)} className="mt-1 min-h-6 rounded-md px-1.5 text-[12.5px] font-semibold text-brand-text hover:bg-brand-soft">{list.length - 3} more</button>}
              </td>
            ); })}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

/** Phones get a list for the chosen day instead of a wide grid. */
export function DayStrip({ value, onPick, counts, min, max, start }) {
  const first = start ?? addDays(value, -3);
  return (
    <ul className="grid grid-cols-7 gap-1.5">{Array.from({ length: 7 }, (_, i) => addDays(first, i)).map((d) => {
      const on = d === value; const off = (min && d < min) || (max && d > max); const today = d === dateKey();
      const [wd, rest] = fmtDay(noon(d)).split(/,?\s+/);
      return <li key={d}><button type="button" disabled={off} aria-pressed={on} aria-label={`${fmtLong(noon(d))}${counts ? `, ${plural(counts(d), 'lesson')}` : ''}`} onClick={() => onPick(d)} className={`flex min-h-[62px] w-full flex-col items-center justify-center rounded-[12px] border text-center transition-colors duration-150 disabled:opacity-35 ${on ? 'border-brand bg-brand text-on-brand' : `border-line bg-surface hover:border-vermilion/60 ${today ? 'text-brand-text' : ''}`}`}><span className={`text-[12.5px] leading-tight ${on ? '' : 'text-muted'}`}>{wd}</span><span className="font-display text-[18px] leading-tight font-bold tabular-nums">{rest}</span>{counts && <span aria-hidden className={`mt-0.5 h-1 rounded-full ${counts(d) ? (on ? 'w-4 bg-on-brand' : 'w-4 bg-vermilion') : 'w-1 bg-transparent'}`} />}</button></li>;
    })}</ul>
  );
}
export function Agenda({ lessons, onSelect, who = 'learner', office }) {
  return (
    <ol className="space-y-2.5">{lessons.filter((b) => LOOK[b.status]).map((b) => { const { box } = LOOK[b.status]; const name = who === 'learner' ? learnerName(b) : b.instructor.name; return (
      <li key={b.id}><button type="button" onClick={() => onSelect(b.id)} className="card flex w-full items-stretch gap-3 overflow-hidden p-3.5 text-left transition-colors active:bg-surface-2">
        <span className="w-[70px] shrink-0"><span className="block text-[15px] leading-6 font-semibold tabular-nums">{fmtTime(b.startAt)}</span><span className="block text-[13px] text-muted">{minutes(b)} min</span></span>
        <span aria-hidden className={`w-1 shrink-0 rounded-full border-l-4 ${box}`} />
        <span className="min-w-0 flex-1"><span className="block text-[16px] leading-snug font-semibold">{who === 'learner' ? name : `With ${name}`}</span>{office && <span className="block text-[14px] text-ink-2">With {b.instructor.name}</span>}<span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[14px] text-muted"><MapPin className="size-4 shrink-0" aria-hidden /><span className="truncate">{b.pickupLocation ?? 'At the school'}</span></span><span className="mt-2 flex flex-wrap items-center gap-2"><Status value={b.status} /><Plate className="text-[11px]">{b.vehicle.registrationNumber}</Plate></span></span>
      </button></li>
    ); })}</ol>
  );
}
