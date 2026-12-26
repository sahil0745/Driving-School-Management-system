import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { useQuery } from '../lib/useQuery.js';
import { fmtDate, plural } from '../lib/format.js';
import { Button, Empty, Load, Note, Page, Section, Tag } from '../components/ui.jsx';
import { useAction, useFeedback } from '../components/feedback.jsx';

function Attempt({ id, onLeave }) {
  const q = useQuery(`/mock-tests/${id}`);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [run, busy] = useAction();
  const { confirm } = useFeedback();
  const send = async () => {
    const left = q.data.questions.length - Object.keys(answers).length;
    if (left && !(await confirm({ title: `${plural(left, 'question')} not answered`, body: 'Unanswered questions count as wrong.', action: 'Finish anyway', cancel: 'Keep going' }))) return;
    const r = await run(() => api.post(`/mock-tests/${id}/attempts`, { answers }));
    if (r) { setResult(r.data); window.scrollTo(0, 0); }
  };
  return (
    <Page title={q.data?.title ?? 'Mock test'} intro={result ? null : 'Practice only. This is not the official RTO test.'} actions={<Button onClick={onLeave}>{result ? 'Back to tests' : 'Leave test'}</Button>}>
      <Load query={q}>{(t) => <div className="grid max-w-3xl gap-4">
        {result && <Note tone={result.passed ? 'good' : 'warn'}><b className="text-[20px] font-semibold">{result.percent}%, {result.passed ? 'passed' : 'not passed yet'}</b><p>{result.correct} of {result.total} right. {result.passed ? 'Review the ones you missed below.' : `You need ${t.passPercent}% to pass. Read the explanations, then try again.`}</p></Note>}
        {(result?.review ?? t.questions).map((x, i) => <fieldset key={x.id} className="panel p-5"><legend className="sr-only">Question {i + 1}</legend><p className="mb-3 text-[18px] font-semibold">{i + 1}. {x.prompt}</p><div className="grid gap-2">{x.options.map((o, n) => {
          if (result) { const right = n === x.correctIndex; const wrong = n === x.chosen && !right; return <p key={o} className={`flex items-center gap-2 rounded-md border px-3 py-2 ${right ? 'border-go bg-[#e2f3e9]' : wrong ? 'border-plate-red bg-[#fbe4e4]' : 'border-line'}`}>{right ? <Check className="size-5 text-go" aria-label="Right answer" /> : wrong ? <X className="size-5 text-plate-red" aria-label="Your answer, wrong" /> : <span className="size-5" />}{o}</p>; }
          return <label key={o} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 ${answers[x.id] === n ? 'border-sign bg-sign-tint' : 'border-[#aeb8c4] hover:bg-ground'}`}><input type="radio" className="size-5 accent-sign" name={x.id} checked={answers[x.id] === n} onChange={() => setAnswers({ ...answers, [x.id]: n })} />{o}</label>;
        })}</div>{result && x.explanation && <p className="mt-3 text-muted">{x.explanation}</p>}</fieldset>)}
        {!result && <div className="flex items-center justify-between gap-3"><span className="text-muted">{Object.keys(answers).length} of {t.questions.length} answered</span><Button kind="primary" busy={busy} onClick={send}>Finish test</Button></div>}
      </div>}</Load>
    </Page>
  );
}
export default function MockTests() {
  const [taking, setTaking] = useState(null);
  const q = useQuery('/mock-tests');
  if (taking) return <Attempt id={taking} onLeave={() => { setTaking(null); q.reload(); }} />;
  return (
    <Page title="Mock tests" intro="Practise the road rules questions before your Learner Licence test.">
      <Load query={q} empty={<div className="panel"><Empty title="No tests available yet" /></div>}>{(rows) => <div className="grid gap-5 md:grid-cols-2">{rows.map((t) => <Section key={t.id} title={t.title} note={`${plural(t._count.questions, 'question')}, about ${t.minutes} minutes, ${t.passPercent}% to pass`}><p className="mb-4">{t.description}</p><Button kind="primary" onClick={() => setTaking(t.id)}>{t.attempts.length ? 'Try again' : 'Start test'}</Button>{t.attempts.length > 0 && <ul className="mt-4 divide-y divide-line border-t border-line">{t.attempts.map((a) => <li key={a.id} className="flex items-center justify-between py-2"><span>{fmtDate(a.createdAt)}</span><span className="flex items-center gap-2"><b className="font-semibold">{a.percent}%</b><Tag tone={a.passed ? 'good' : 'idle'}>{a.passed ? 'Passed' : 'Not passed'}</Tag></span></li>)}</ul>}</Section>)}</div>}</Load>
    </Page>
  );
}
