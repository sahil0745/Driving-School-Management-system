import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartColumn, Table2 } from 'lucide-react';
import { useSeen, useWidth } from '../lib/motion.js';
import { Button, Section } from './ui.jsx';

// Vermilion, steel and teal. Checked for colour-blind separation on the light and the dark surface.
export const SERIES = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)'];

export const Legend = ({ series }) => <ul className="flex flex-wrap gap-x-5 gap-y-1 text-[14px] text-ink-2">{series.map((s, i) => <li key={s.key} className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: SERIES[i] }} />{s.label}</li>)}</ul>;
export function Tip({ active, payload, label, format }) {
  if (!active || !payload?.length) return null;
  return <div className="min-w-40 rounded-[12px] border border-line bg-raised px-3.5 py-3 text-[13.5px] shadow-pop"><p className="mb-1.5 font-semibold">{label}</p>{payload.map((p) => <p key={p.dataKey} className="flex items-center gap-2 py-0.5 text-ink-2"><span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: p.fill ?? p.stroke }} />{p.name}<b className="ml-auto pl-4 text-ink">{format(p.value)}</b></p>)}</div>;
}

/** Grouped bars on one axis, with a table of the same numbers. */
export function BarsPanel({ title, note, rows, xKey, series, format = String, axis = format, className, height = 268, actions, footer }) {
  const [table, setTable] = useState(false);
  const [ref, seen] = useSeen();
  const [box, width] = useWidth();
  const tight = width > 0 && width < 420 && rows.length > 4;
  return (
    <Section title={title} note={note} className={className} actions={<>{actions}<Button small icon={table ? ChartColumn : Table2} onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show table'}</Button></>}>
      <div ref={box} className="mb-4"><Legend series={series} /></div>
      {table ? (
        <div className="scroll-thin overflow-x-auto"><table className="fade w-full text-[14.5px]"><thead><tr className="border-b border-line text-[13.5px] text-muted"><th className="py-2 text-left font-medium" scope="col">{xKey === 'month' ? 'Month' : <span className="sr-only">Group</span>}</th>{series.map((s) => <th key={s.key} scope="col" className="py-2 text-right font-medium">{s.label}</th>)}</tr></thead><tbody>{rows.map((r) => <tr key={r[xKey]} className="border-b border-divider last:border-0"><th scope="row" className="py-2.5 text-left font-medium">{r[xKey]}</th>{series.map((s) => <td key={s.key} className="py-2.5 text-right">{format(r[s.key])}</td>)}</tr>)}</tbody></table></div>
      ) : (
        <div ref={ref} style={{ height }} role="img" aria-label={`${title}. Use "Show table" for the numbers.`}>
          {seen && <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} barGap={3} barCategoryGap="30%" margin={{ top: 6, right: 0, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--divider)" />
              <XAxis interval={0} dataKey={xKey} tickLine={false} axisLine={{ stroke: 'var(--line-strong)' }} tick={{ fill: 'var(--muted)', fontSize: tight ? 11 : rows.length > 4 ? 12.5 : 13.5 }} dy={4} />
              <YAxis width={axis === String ? 32 : 62} tickFormatter={axis} tickLine={false} axisLine={false} tick={{ fill: 'var(--muted)', fontSize: 12.5 }} />
              <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={<Tip format={format} />} />
              {series.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={SERIES[i]} radius={[5, 5, 0, 0]} maxBarSize={30} animationDuration={500} animationEasing="ease-out" />)}
            </BarChart>
          </ResponsiveContainer>}
        </div>
      )}
      {footer}
    </Section>
  );
}
