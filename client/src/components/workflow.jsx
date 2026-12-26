import { Check, Minus, TriangleAlert, X } from 'lucide-react';
import { useMedia, useSeen, useWidth } from '../lib/motion.js';

const LOOK = {
  done: 'border-good bg-good-soft text-good', now: 'border-vermilion bg-brand-soft text-brand-text shadow-[0_0_0_5px_var(--brand-soft)]', next: 'border-line-strong bg-surface text-muted',
  warn: 'border-warn bg-warn-soft text-warn', stop: 'border-bad bg-bad-soft text-bad', skip: 'border-dashed border-line-strong bg-surface text-muted',
};
const SAYS = { done: 'Done', now: 'Current step', next: 'Not started yet', warn: 'Needs attention', stop: 'Stopped here', skip: 'Skipped' };
const SIGN = { done: Check, warn: TriangleAlert, stop: X, skip: Minus };

function Stop({ step, i, seen, className = 'size-10' }) {
  const Icon = SIGN[step.state] ?? step.icon;
  return <span className={`relative z-10 grid shrink-0 place-items-center rounded-full border-2 ${LOOK[step.state]} ${className} ${seen ? 'pop' : 'opacity-0'}`} style={{ '--d': 120 + i * 90 }}>{Icon && <Icon className="size-[46%]" strokeWidth={2.2} aria-hidden />}</span>;
}

/** A real record's path through its stages. Steps: { label, state: done|now|next|warn|stop|skip, note, icon, action }. Across on wide screens, down on phones. */
export function Flow({ steps, label, className = '' }) {
  const [ref, seen] = useSeen();
  const current = steps.findIndex((s) => s.state === 'now');
  return (
    <ol ref={ref} aria-label={label} className={`md:grid ${className}`} style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
      {steps.map((s, i) => {
        const passed = s.state === 'done' && i < steps.length - 1;
        return (
          <li key={s.label} className="relative flex gap-4 pb-6 last:pb-0 md:block md:pr-5 md:pb-0" aria-current={i === current ? 'step' : undefined}>
            {i < steps.length - 1 && <>
              <span aria-hidden className="absolute top-[46px] bottom-[6px] left-[19px] w-0.5 overflow-hidden rounded-full bg-line md:hidden">{passed && seen && <span className="grow-y block size-full bg-good" style={{ '--d': 160 + i * 90, transformOrigin: 'top' }} />}</span>
              <span aria-hidden className="absolute top-[19px] right-[10px] left-[50px] hidden h-0.5 overflow-hidden rounded-full bg-line md:block">{passed && seen && <span className="grow-x block size-full bg-good" style={{ '--d': 160 + i * 90 }} />}</span>
            </>}
            <Stop step={s} i={i} seen={seen} />
            <div className="min-w-0 pt-0.5 md:pt-3"><p className={`text-[14.5px] leading-snug font-semibold ${s.state === 'next' || s.state === 'skip' ? 'text-ink-2' : ''}`}>{s.label}<span className="sr-only">: {SAYS[s.state]}</span></p>{s.note && <p className="mt-0.5 text-[13.5px] leading-snug text-muted">{s.note}</p>}{s.action && <div className="mt-2">{s.action}</div>}</div>
          </li>
        );
      })}
    </ol>
  );
}

/** One smooth road through a list of points. */
export const road = (pts, down) => pts.reduce((d, [x, y], i) => {
  if (!i) return `M${x} ${y}`;
  const [px, py] = pts[i - 1]; const mx = (px + x) / 2; const my = (py + y) / 2;
  return `${d}${down ? `C${px} ${my} ${x} ${my} ${x} ${y}` : `C${mx} ${py} ${mx} ${y} ${x} ${y}`}`;
}, '');

/** The learner's road from registration to licence. The painted part ends where they are now. */
export function Journey({ steps, label }) {
  const [box, width] = useWidth();
  const [ref, seen] = useSeen();
  const wide = useMedia('(min-width: 740px)');
  const n = steps.length;
  const row = 78;
  const at = steps.map((_, i) => (wide ? [Math.round((width / n) * (i + 0.5)), i % 2 ? 92 : 40] : [i % 2 ? 62 : 28, 34 + i * row]));
  const height = wide ? (width < 820 ? 216 : 184) : n * row;
  const all = wide ? [[-30, 92], ...at, [width + 30, n % 2 ? 92 : 40]] : at;
  const current = steps.findIndex((s) => s.state === 'now');
  const reach = steps.reduce((far, s, i) => (s.state === 'done' || s.state === 'now' ? i : far), -1);
  const painted = reach < 0 ? null : road((wide ? all.slice(0, reach + 2) : at.slice(0, reach + 1)), !wide);
  return (
    <div ref={ref} className="overflow-hidden"><div ref={box} className="relative" style={{ height }}>
      {width > 0 && <svg width={width} height={height} className="absolute inset-0" aria-hidden>
        <path d={road(all, !wide)} fill="none" stroke="var(--silver)" strokeWidth="16" strokeLinecap="round" />
        <path d={road(all, !wide)} fill="none" stroke="var(--line-strong)" strokeWidth="1.500" strokeDasharray="7 8" />
        {painted && seen && <g><path d={painted} fill="none" stroke="var(--vermilion)" strokeWidth="16" strokeLinecap="round" pathLength="1" className="draw" style={{ '--t': '1100ms' }} /><path d={painted} fill="none" stroke="var(--surface)" strokeWidth="1.500" strokeDasharray="7 8" className="fade" style={{ animationDelay: '800ms' }} /></g>}
      </svg>}
      <ol aria-label={label}>{steps.map((s, i) => (
        <li key={s.label} aria-current={i === current ? 'step' : undefined} className={wide ? 'absolute flex flex-col items-center text-center' : 'absolute right-0 left-0 flex items-center'} style={wide ? { left: at[i][0] - width / n / 2, width: width / n, top: at[i][1] - 23 } : { top: at[i][1] - 23, minHeight: 46 }}>
          <span className={wide ? 'rounded-full bg-surface' : 'absolute top-0 rounded-full bg-surface'} style={wide ? undefined : { left: at[i][0] - 23 }}><Stop step={s} i={i} seen={seen} className="size-[46px]" /></span>
          <div className={wide ? `mt-2.5 w-full ${width < 820 ? 'px-0.5' : 'px-1.5'}` : 'pl-[104px]'}><p className={`${wide && width < 820 ? 'text-[13px]' : 'text-[14px]'} leading-tight font-semibold ${s.state === 'next' ? 'text-ink-2' : ''}`}>{s.label}<span className="sr-only">: {SAYS[s.state]}</span></p>{s.note && <p className={`mt-0.5 text-[13px] leading-snug ${s.state === 'warn' ? 'font-medium text-warn' : 'text-muted'}`}>{s.note}</p>}</div>
        </li>
      ))}</ol>
    </div></div>
  );
}
