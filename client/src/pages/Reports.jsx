import { useQuery } from '../lib/useQuery.js';
import { label, plural } from '../lib/format.js';
import { Empty, Figures, Load, Page, Section } from '../components/ui.jsx';
import { BarList } from '../components/shared.jsx';
import { BarsPanel } from '../components/charts.jsx';

const ORDER = ['NEW', 'CONTACTED', 'TRIAL_SCHEDULED', 'TRIAL_COMPLETED', 'INTERESTED', 'CONVERTED', 'LOST'];
export default function Reports() {
  const q = useQuery('/dashboard/reports');
  return (
    <Page title="Reports" intro="Worked out from live records each time you open this page.">
      <Load query={q} rows={8}>{(d) => {
        const best = [...d.sources].filter((s) => s.total >= 3).sort((a, b) => b.converted / b.total - a.converted / a.total)[0];
        return <>
          <Figures items={[{ label: 'Enquiries', value: d.conversion.total }, { label: 'Became learners', value: d.conversion.converted, note: `${d.conversion.percent}% of enquiries` }, { label: 'Pass first time', value: d.firstAttempt.percent === null ? 'No results' : `${d.firstAttempt.percent}%`, note: `${d.firstAttempt.passed} of ${plural(d.firstAttempt.tried, 'first test')}` }, best && { label: 'Best source', value: label(best.source), note: `${best.converted} of ${best.total} enrolled` }]} />
          <div className="grid items-start gap-5 lg:grid-cols-2">
            {d.sources.length ? <BarsPanel title="Where learners come from" rows={d.sources.map((s) => ({ ...s, name: label(s.source) }))} xKey="name" series={[{ key: 'total', label: 'Enquiries' }, { key: 'converted', label: 'Enrolled' }]} /> : <Section title="Where learners come from"><Empty title="No enquiries yet" /></Section>}
            <Section title="Enquiries by stage"><BarList rows={ORDER.map((s) => ({ label: label(s), value: d.enquiryByStatus[s] ?? 0 }))} /></Section>
            <Section title="Instructor hours used" note="Teaching time as a share of rostered hours, last 7 days" className="lg:col-span-2"><BarList max={100} rows={d.utilisation.map((u) => ({ label: u.name, value: u.percent, text: `${u.percent}%`, note: plural(u.lessons, 'lesson') }))} /></Section>
          </div></>;
      }}</Load>
    </Page>
  );
}
