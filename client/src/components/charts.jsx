import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button, Section } from './ui.jsx';

// Blue, amber and green: checked for colour-blind separation. Amber is low contrast on white,
// so every chart also has a legend and a table view.
export const SERIES = ['#2563b8', '#e08a00', '#0e8f6e'];

/** Grouped bars on one axis, with a table view of the same numbers. */
export function BarsPanel({ title, note, rows, xKey, series, format = String, axis = format }) {
  const [table, setTable] = useState(false);
  return (
    <Section title={title} note={note} actions={<Button small onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show table'}</Button>}>
      <ul className="mb-2 flex gap-5 text-[15px]">{series.map((s, i) => <li key={s.key} className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-[3px]" style={{ background: SERIES[i] }} />{s.label}</li>)}</ul>
      {table ? (
        <table className="w-full"><thead><tr className="border-b border-line text-left text-[15px] text-muted"><th className="py-1.5 font-medium" scope="col"><span className="sr-only">Group</span></th>{series.map((s) => <th key={s.key} scope="col" className="py-1.5 text-right font-medium">{s.label}</th>)}</tr></thead><tbody>{rows.map((r) => <tr key={r[xKey]} className="border-b border-line last:border-0"><th scope="row" className="py-1.5 text-left font-medium">{r[xKey]}</th>{series.map((s) => <td key={s.key} className="py-1.5 text-right">{format(r[s.key])}</td>)}</tr>)}</tbody></table>
      ) : (
        <div className="h-[260px]" role="img" aria-label={`${title}. Use "Show table" for the numbers.`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} barGap={2} barCategoryGap="28%" margin={{ top: 6, right: 0, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#e3e8ed" />
              <XAxis interval={0} dataKey={xKey} tickLine={false} axisLine={{ stroke: '#c3cbd4' }} tick={{ fill: '#566272', fontSize: rows.length > 4 ? 12 : 14 }} />
              <YAxis width={64} tickFormatter={axis} tickLine={false} axisLine={false} tick={{ fill: '#566272', fontSize: 14 }} />
              <Tooltip cursor={{ fill: '#eef1f4' }} content={({ active, payload, label }) => (active && payload?.length ? <div className="rounded-md border border-line bg-white px-3 py-2 shadow-md"><b className="font-semibold">{label}</b>{payload.map((p) => <p key={p.dataKey} className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-[2px]" style={{ background: p.fill }} />{p.name}: {format(p.value)}</p>)}</div> : null)} />
              {series.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={SERIES[i]} radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false} />)}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Section>
  );
}
