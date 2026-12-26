import { useEffect, useState } from 'react';
import { fmtRange, fmtTime, label, minuteLabel, minuteOfDay, dateKey } from '../lib/format.js';

const LOOK = {
  SCHEDULED: 'bg-white text-ink', IN_PROGRESS: 'bg-signal text-ink', COMPLETED: 'bg-[#c5d6ec] text-ink', NO_SHOW: 'bg-[#f3c9c9] text-ink',
};
export const learnerName = (b) => b.learner?.name ?? b.learner;

/** The school day drawn as road lanes: one lane per instructor or vehicle, lessons as blocks. */
export function DayBoard({ bookings, date = dateKey(), lanes, by = 'instructor', open = 360, close = 1200, onSelect }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t); }, []);
  const shown = bookings.filter((b) => LOOK[b.status]);
  const laneOf = (b) => (by === 'vehicle' ? b.vehicle.registrationNumber : b.instructor.name);
  const names = [...new Set([...(lanes ?? []), ...shown.map(laneOf)])].sort((a, b) => a.localeCompare(b));
  const span = close - open;
  const left = (m) => `${((m - open) / span) * 100}%`;
  const hours = Array.from({ length: Math.floor(span / 60) + 1 }, (_, i) => open + i * 60);
  const nowMinute = date === dateKey(now) ? minuteOfDay(now) : null;
  const showNow = nowMinute !== null && nowMinute >= open && nowMinute <= close;
  if (!names.length) return null;

  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Day board. Scroll sideways for later hours.">
      <div className="grid min-w-[1200px] grid-cols-[168px_1fr]">
        <div className="sticky left-0 z-20 bg-white" />
        <div className="relative mr-5 h-7 text-[14px] text-muted" aria-hidden>
          {hours.map((m, i) => <span key={m} className={`absolute bottom-0.5 ${i === 0 ? '' : i === hours.length - 1 ? '-translate-x-full' : '-translate-x-1/2'}`} style={{ left: left(m) }}>{minuteLabel(m)}</span>)}
        </div>
        <ul className="contents">
          {names.map((name, i) => (
            <li key={name} className="contents">
              <span className="sticky left-0 z-20 flex items-center border-r border-line bg-white pr-3 pl-5 text-[15px] font-medium">{name}</span>
              <div className={`lane relative mr-5 h-[46px] ${i === 0 ? 'rounded-t-md' : ''} ${i === names.length - 1 ? 'rounded-b-md bg-none!' : ''}`}>
                {shown.filter((b) => laneOf(b) === name).map((b) => {
                  const start = minuteOfDay(b.startAt);
                  const width = (new Date(b.endAt) - new Date(b.startAt)) / 60000;
                  return (
                    <button key={b.id} type="button" onClick={() => onSelect?.(b.id)} title={`${learnerName(b)}, ${fmtRange(b.startAt, b.endAt)}, ${b.vehicle.registrationNumber}`}
                      aria-label={`${learnerName(b)}, ${fmtRange(b.startAt, b.endAt)}, ${b.instructor.name}, ${b.vehicle.registrationNumber}, ${label(b.status)}`}
                      className={`absolute top-[6px] bottom-[8px] overflow-hidden rounded-[4px] px-1.5 text-left text-[13px] leading-[1.15] hover:z-10 hover:ring-2 hover:ring-signal ${LOOK[b.status]}`} style={{ left: left(start), width: `calc(${(width / span) * 100}% - 3px)` }}>
                      <span className="block truncate pt-[2px] font-semibold">{learnerName(b).split(' ')[0]}</span><span className="block truncate text-[12px] opacity-80">{fmtTime(b.startAt).replace(/ ?[ap]m/i, '')}</span>
                    </button>
                  );
                })}
                {showNow && <span aria-hidden className="pointer-events-none absolute inset-y-0 z-10 w-[3px] bg-signal" style={{ left: left(nowMinute) }} />}
              </div>
            </li>
          ))}
        </ul>
      </div>
      <p className="sticky left-0 flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-2.5 text-[14px] text-muted">
        {Object.entries(LOOK).map(([k, c]) => <span key={k} className="flex items-center gap-1.5"><span className={`inline-block size-3 rounded-[3px] border border-[#8d98a5] ${c}`} aria-hidden />{label(k)}</span>)}
        {showNow && <span className="flex items-center gap-1.5"><span className="inline-block h-3.5 w-[3px] bg-signal" aria-hidden />Now</span>}
      </p>
    </div>
  );
}
