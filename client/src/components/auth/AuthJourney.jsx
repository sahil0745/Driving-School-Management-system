import { useWidth } from '../../lib/motion.js';
import { road } from '../workflow.jsx';

const line = (d, props) => <path d={d} fill="none" strokeLinecap="round" {...props} />;
const drawn = (d, props) => <path d={d} fill="none" strokeLinecap="round" pathLength="1" className="draw" style={{ '--t': '900ms', '--d': 260 }} {...props} />;

// One route line, five characters. Each returns the height, the stops and the drawing.
const SHAPES = {
  // Learner: a wide road that climbs from enrolment to the licence.
  road: (w, n) => {
    const ys = [104, 70, 96, 56, 40]; const at = Array.from({ length: n }, (_, i) => [w * (0.09 + (0.82 / (n - 1)) * i), ys[i]]);
    const d = road([[-60, 150], ...at, [w + 60, 8]]);
    return { h: 172, at, node: 'size-[46px] rounded-full bg-white text-carbon shadow-[0_6px_18px_rgb(0_0_0/0.35)]', last: 'bg-vermilion! text-white!', text: 'text-white', drop: 32, art: <>{line(d, { stroke: 'rgb(10 11 13 / .72)', strokeWidth: 30 })}{line(d, { stroke: 'rgb(255 255 255 / .2)', strokeWidth: 1.5, strokeDasharray: '10 11' })}{drawn(d, { stroke: 'var(--accent)', strokeWidth: 4 })}</> };
  },
  // Instructor: the route follows the curved edge of the photo.
  arc: (w, n, ry) => {
    const at = Array.from({ length: n }, (_, i) => { const x = [0.17, 0.5, 0.83][i]; return [w * x, ry * Math.sqrt(1 - (1 - x) ** 2)]; });
    const d = `M0 0A${w} ${ry} 0 0 0 ${w} ${ry}`;
    return { h: ry + 74, at, node: 'size-12 rounded-full bg-graphite-2 text-white shadow-[0_0_0_3px_var(--graphite),0_0_0_4.5px_var(--accent)]', text: 'text-on-dark', drop: 36, art: <>{line(d, { stroke: 'rgb(255 255 255 / .16)', strokeWidth: 1.5, strokeDasharray: '8 9', transform: 'translate(0 9)' })}{drawn(d, { stroke: 'var(--accent)', strokeWidth: 4 })}</> };
  },
  // Owner: a fine instrument scale.
  dial: (w, n) => {
    const at = Array.from({ length: n }, (_, i) => [22 + ((w - 44) * 0.86 * i) / (n - 1), 26]);
    const ticks = Array.from({ length: Math.floor(w / 12) + 1 }, (_, i) => `M${i * 12} ${i % 5 ? 0 : -5}V8`).join('');
    return { h: 112, at, left: true, node: 'size-11 rounded-full border border-white/30 bg-carbon text-accent', text: 'text-white', drop: 34, art: <><path d={ticks} stroke="rgb(255 255 255 / .22)" strokeWidth="1" transform="translate(0 22)" />{drawn(`M0 26H${at.at(-1)[0]}`, { stroke: 'var(--accent)', strokeWidth: 2.5 })}</> };
  },
  // Office staff: a straight, tidy line of steps.
  line: (w, n) => {
    const at = Array.from({ length: n }, (_, i) => [24 + ((w - 48) * 0.88 * i) / (n - 1), 25]);
    return { h: 92, at, left: true, node: 'size-[46px] rounded-[13px] border border-line-strong bg-surface text-ink', text: 'text-white', drop: 32, art: <>{line(`M24 25H${at.at(-1)[0]}`, { stroke: 'rgb(255 255 255 / .4)', strokeWidth: 2 })}{drawn(`M24 25H${at.at(-1)[0]}`, { stroke: 'var(--accent)', strokeWidth: 2.5 })}</> };
  },
  // Parent: a gentle path walked together, from top to bottom.
  wave: (w, n) => {
    const at = Array.from({ length: n }, (_, i) => [i % 2 ? 50 : 24, 26 + i * 72]);
    const d = road(at, true);
    return { h: n * 72 - 18, at, side: true, node: 'size-12 rounded-full bg-surface text-brand-text shadow-card', text: 'text-ink', drop: 0, art: <>{line(d, { stroke: 'var(--line-strong)', strokeWidth: 2, strokeDasharray: '2 9' })}{drawn(d, { stroke: 'var(--vermilion)', strokeWidth: 2.5 })}</> };
  },
};

export default function AuthJourney({ steps, shape, curve = 0, label, className = '' }) {
  const [box, w] = useWidth();
  const g = SHAPES[shape](w || 600, steps.length, curve);
  return (
    <div ref={box} className={`relative ${className}`} style={{ height: g.h }}>
      {w > 0 && <>
        <svg width={w} height={g.h} className="absolute inset-0 overflow-visible" aria-hidden>{g.art}</svg>
        <ol aria-label={label}>{steps.map(([name, Icon], i) => (
          <li key={name} className={`absolute flex w-max ${g.side ? '-translate-y-1/2 items-center gap-3.5' : 'flex-col'} ${g.left ? 'items-start' : g.side ? '' : '-translate-x-1/2 items-center'}`} style={{ left: g.at[i][0] - (g.left || g.side ? 23 : 0), top: g.at[i][1] - (g.side ? 0 : 23) }}>
            <span className={`pop grid shrink-0 place-items-center ${g.node} ${i === steps.length - 1 ? g.last ?? '' : ''}`} style={{ '--d': 320 + i * 120 }}><Icon className="size-[21px]" strokeWidth={1.9} aria-hidden /></span>
            <span className={`fade text-[14px] leading-tight font-semibold ${g.side ? '' : 'mt-2.5'} ${g.text}`} style={{ animationDelay: `${380 + i * 120}ms` }}>{name}</span>
          </li>
        ))}</ol>
      </>}
    </div>
  );
}
