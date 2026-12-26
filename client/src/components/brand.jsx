import { useId } from 'react';

// The mark: a learner's L in front, a road that sweeps up into the bowl of a D.
const L = 'M4 4h9v30.500h6V44H4z';
const ROAD = 'M22 44c13.500 0 21.500-8.200 21.500-20.500C43.500 11.500 35.500 4 22.500 4H16v4.200h6.600c9.400 0 13.400 6 13.400 14.800 0 7.500-4.500 11.500-14 11.500z';
const CENTRE = 'M24.500 39.400c9.300-.3 15.200-6 15.300-15.400.1-9.200-5-16.500-15-17.700';
const LEAN = 'translate(5.500) skewX(-9)';

export function Mark({ className = 'size-8', detail = true }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <g transform={LEAN}><path d={L} fill="currentColor" /><path d={ROAD} fill="var(--mark)" />{detail && <path d={CENTRE} fill="none" stroke="#fff" strokeWidth="1.500" strokeDasharray="5 4" />}</g>
    </svg>
  );
}

export function Logo({ className = '', mark = 'size-9', text = 'text-[22px]', compact }) {
  return <span className={`inline-flex items-center gap-2.5 text-ink ${className}`}><Mark className={mark} /><span className={`font-display leading-none font-extrabold tracking-[-0.035em] ${text} ${compact ? 'sr-only' : ''}`}>DriveFlow</span></span>;
}

/** Shown while the app opens: the road draws itself into the logo. */
export function LoadingMark({ className = 'size-16' }) {
  const id = useId();
  return (
    <svg viewBox="0 0 48 48" className={`text-ink ${className}`} aria-hidden>
      <defs><mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="48" height="48"><path d="M20 39.400h4.500c9.300-.3 15.200-6 15.300-15.400.1-9.200-5-17.700-24-17.900" fill="none" stroke="#fff" strokeWidth="13" pathLength="1" strokeDasharray="1" strokeDashoffset="1" style={{ animation: 'draw-loop 1.500s var(--ease) infinite' }} /></mask></defs>
      <g transform={LEAN}><path d={L} fill="currentColor" /><path d={ROAD} fill="var(--silver)" /><g mask={`url(#${id})`}><path d={ROAD} fill="var(--mark)" /><path d={CENTRE} fill="none" stroke="#fff" strokeWidth="1.500" strokeDasharray="5 4" /></g></g>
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
