import { useId } from 'react';

// The mark: a D leaning forward, with a road running through the middle of it.
const D = 'M55 4H195C258 4 300 42 300 104C300 182 250 240 168 240H0L52 80H110L82 186H150C204 186 238 152 238 106C238 78 218 60 186 60H38Z';
const ROAD = 'M134 80H197L120 163H104Z';
const STROKE = 'M46 32H190C236 32 269 60 269 104C269 164 228 213 160 213H40L84 70';

export function Mark({ className = 'size-8' }) {
  return <svg viewBox="0 0 300 244" className={className} aria-hidden><path d={D} fill="var(--mark)" /><path d={ROAD} fill="var(--mark-2)" /></svg>;
}
export const Wordmark = ({ className = '' }) => <span className={`font-display leading-none font-extrabold tracking-[-0.035em] ${className}`}>Drive<span className="text-[var(--mark)]">Flow</span></span>;

export function Logo({ className = '', mark = 'h-[34px] w-[42px]', text = 'text-[25px]' }) {
  return <span className={`inline-flex items-center gap-2.5 text-ink ${className}`}><Mark className={mark} /><Wordmark className={text} /></span>;
}

/** Shown while the app opens: the D draws itself. */
export function LoadingMark({ className = 'size-16' }) {
  const id = useId();
  return (
    <svg viewBox="0 0 300 244" className={className} aria-hidden>
      <defs><mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="300" height="244"><path d={STROKE} fill="none" stroke="#fff" strokeWidth="80" pathLength="1" strokeDasharray="1" strokeDashoffset="1" style={{ animation: 'draw-loop 1.500s var(--ease) infinite' }} /></mask></defs>
      <path d={D} fill="var(--silver)" /><path d={D} fill="var(--mark)" mask={`url(#${id})`} />
    </svg>
  );
}

/** The tick used whenever something important has been saved. */
export function SuccessTick({ className = 'size-16' }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <circle cx="32" cy="32" r="30" fill="var(--good-soft)" className="pop" style={{ transformOrigin: '32px 32px' }} />
      <circle cx="32" cy="32" r="28" fill="none" stroke="var(--good)" strokeWidth="3" pathLength="1" className="draw" style={{ '--t': '420ms' }} transform="rotate(-90 32 32)" />
      <path d="m20.500 33 7.800 7.800L44 25" fill="none" stroke="var(--good)" strokeWidth="4.500" strokeLinecap="round" strokeLinejoin="round" pathLength="1" className="draw" style={{ '--t': '300ms', '--d': 260 }} />
    </svg>
  );
}
