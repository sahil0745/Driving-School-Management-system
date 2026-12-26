import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, CircleCheck, Clock3, ListChecks, RotateCcw, Route, Signpost, Target, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { useQuery } from '../lib/useQuery.js';
import { fmtDate, plural } from '../lib/format.js';
import { Block, Button, Empty, Load, Meter, Page, Ring, Section, Segmented, Tag } from '../components/ui.jsx';
import { useAction, useFeedback } from '../components/feedback.jsx';
import { SuccessTick } from '../components/brand.jsx';

const LETTERS = 'ABCDEFGH';

/** One question. Real radio buttons sit under the answer cards, so arrow keys and screen readers work. */
function Question({ x, i, total, chosen, onChoose }) {
  const head = useRef(null);
  useEffect(() => { if (i || chosen !== undefined) head.current?.focus({ preventScroll: true }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [i]);
  return (
    <fieldset className="card fade min-w-0 p-5 sm:p-8">
      <legend className="sr-only">Question {i + 1} of {total}</legend>
      <p className="text-[14px] text-muted">Question {i + 1} of {total}</p>
      <h2 ref={head} tabIndex={-1} className="mt-2 text-[20px] leading-snug text-balance outline-none sm:text-[24px]">{x.prompt}</h2>
      <div className="mt-6 grid gap-3">{x.options.map((o, n) => { const on = chosen === n; return (
        <label key={o} className={`flex min-h-[60px] cursor-pointer items-center gap-4 rounded-card border px-4 py-3 text-[15.5px] transition-[background-color,border-color,box-shadow] duration-150 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-vermilion ${on ? 'border-vermilion bg-brand-wash shadow-[inset_0_0_0_1px_var(--vermilion)]' : 'border-line hover:border-line-strong hover:bg-surface-2'}`}>
          <input type="radio" className="sr-only" name={x.id} checked={on} onChange={() => onChoose(n)} />
          <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-full font-display text-[15px] font-bold transition-colors duration-150 ${on ? 'bg-vermilion text-white' : 'bg-silver text-ink-2'}`}>{on ? <Check className="pop size-[18px]" strokeWidth={3} /> : LETTERS[n]}</span>
          <span className={on ? 'font-semibold' : ''}>{o}</span>
        </label>
      ); })}</div>
    </fieldset>
  );
}

function Result({ t, result, onAgain, onLeave }) {
  const missed = result.review.filter((x) => x.chosen !== x.correctIndex);
  const [show, setShow] = useState(missed.length ? 'missed' : 'all');
  const rows = result.review.map((x, i) => ({ ...x, n: i + 1 })).filter((x) => show === 'all' || x.chosen !== x.correctIndex);
  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
      <section aria-label="Result" className="graphite on-graphite relative overflow-hidden p-6 sm:p-8 lg:sticky lg:top-[88px] lg:col-span-5">
        <div className="flex flex-col items-center text-center"><Ring value={result.percent} size={184} stroke={9} track="rgb(255 255 255 / 0.12)" tone={result.passed ? 'var(--color-good-on-dark)' : 'var(--color-warn-on-dark)'} label={`${result.percent}%`}><span><b className="block font-display text-[46px] leading-none font-extrabold tracking-[-0.045em] tabular-nums">{result.percent}%</b><span className="mt-1 block text-[14px] text-on-dark-2">{result.correct} of {result.total} right</span></span></Ring>
          <h2 className="mt-6 flex items-center gap-2.5 text-[26px]">{result.passed && <SuccessTick className="size-8" />}{result.passed ? 'You passed' : 'Not passed yet'}</h2><p className="mt-2 max-w-[32ch] text-[15px] text-on-dark-2">{!missed.length ? 'Every answer was right.' : result.passed ? `Look over the ${missed.length === 1 ? 'one' : missed.length} you missed.` : `You need ${t.passPercent}% to pass. Read the explanations, then try again.`}</p></div>
        <ul aria-label="Each question" className="mt-6 flex flex-wrap justify-center gap-2">{result.review.map((x, i) => { const ok = x.chosen === x.correctIndex; return <li key={x.id} className={`grid size-9 place-items-center rounded-[10px] text-[14px] font-semibold ${ok ? 'bg-good-on-dark/18 text-good-on-dark' : 'bg-bad-on-dark/18 text-bad-on-dark'}`}><span aria-hidden>{ok ? <Check className="size-4" strokeWidth={3} /> : <X className="size-4" strokeWidth={3} />}</span><span className="sr-only">Question {i + 1}, {ok ? 'right' : 'wrong'}</span></li>; })}</ul>
        <div className="mt-7 grid grid-cols-1 gap-2.5 sm:grid-cols-2"><Button kind="glass" onClick={onLeave}>All tests</Button><Button kind="primary" icon={RotateCcw} onClick={onAgain}>Try again</Button></div>
      </section>
      <div className="min-w-0 lg:col-span-7">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-[20px]">Your answers</h2>{missed.length > 0 && missed.length < result.total && <Segmented label="Show" value={show} onChange={setShow} tabs={[{ id: 'missed', label: `Missed ${missed.length}` }, { id: 'all', label: `All ${result.total}` }]} />}</div>
        <ol className="space-y-4">{rows.map((x) => (
          <li key={x.id} className="card p-5 sm:p-6"><h3 className="flex gap-3 text-[17px] leading-snug"><span className="text-muted tabular-nums">{x.n}.</span>{x.prompt}</h3>
            <ul className="mt-4 grid gap-2">{x.options.map((o, n) => { const right = n === x.correctIndex; const wrong = n === x.chosen && !right; return <li key={o} className={`flex min-h-11 items-center gap-3 rounded-control px-3.5 py-2 text-[15px] ${right ? 'bg-good-soft font-medium' : wrong ? 'bg-bad-soft' : 'text-ink-2'}`}>{right ? <CircleCheck className="size-5 shrink-0 text-good" aria-hidden /> : wrong ? <X className="size-5 shrink-0 text-bad" aria-hidden /> : <span aria-hidden className="mx-1.5 size-2 shrink-0 rounded-full bg-line-strong" />}<span className="flex-1">{o}</span>{(right || wrong) && <span className={`text-[13.5px] whitespace-nowrap ${right ? 'text-good' : 'text-bad'}`}>{right ? (x.chosen === n ? 'You got it' : 'Right answer') : 'You chose this'}</span>}</li>; })}</ul>
            {x.chosen === undefined || x.chosen === null ? <p className="mt-3 text-[14.5px] text-warn">You did not answer this one.</p> : null}
            {x.explanation && <p className="mt-4 border-t border-divider pt-4 text-[14.5px] text-ink-2">{x.explanation}</p>}
          </li>
        ))}</ol>
      </div>
    </div>
  );
}

function Attempt({ id, onLeave }) {
  const q = useQuery(`/mock-tests/${id}`);
  const [answers, setAnswers] = useState({});
  const [at, setAt] = useState(0);
  const [result, setResult] = useState(null);
  const [run, busy] = useAction();
  const { confirm } = useFeedback();
  const done = Object.keys(answers).length;
  const leave = async () => { if (result || !done || await confirm({ title: 'Leave this test?', body: 'Your answers so far are not kept.', action: 'Leave test', cancel: 'Keep going' })) onLeave(); };
  const send = async () => {
    const left = q.data.questions.length - done;
    if (left && !(await confirm({ title: `${plural(left, 'question')} not answered`, body: 'Unanswered questions count as wrong.', action: 'Finish anyway', cancel: 'Keep going' }))) return;
    const r = await run(() => api.post(`/mock-tests/${id}/attempts`, { answers }));
    if (r) { setResult(r.data); window.scrollTo(0, 0); }
  };
  return (
    <Page title={q.data?.title ?? 'Mock test'} back={{ to: '/mock-tests', label: 'Mock tests' }} intro={result ? null : 'Practice only. This is not the official RTO test.'} actions={!result && <Button onClick={leave}>Leave test</Button>}>
      <Load query={q} skeleton={<div className="grid grid-cols-1 gap-5 lg:grid-cols-12"><Block className="h-[430px] lg:col-span-8" /><Block className="h-[300px] lg:col-span-4" /></div>}>{(t) => { const total = t.questions.length; const x = t.questions[at]; return result ? <Result t={t} result={result} onLeave={onLeave} onAgain={() => { setResult(null); setAnswers({}); setAt(0); window.scrollTo(0, 0); }} /> : (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-8">
            <Meter value={done} max={total} label={`${done} of ${total} answered`} className="mb-5 h-1.5 lg:hidden" />
            <Question key={x.id} x={x} i={at} total={total} chosen={answers[x.id]} onChoose={(n) => setAnswers({ ...answers, [x.id]: n })} />
            <div className="mt-5 flex items-center justify-between gap-3"><Button icon={ArrowLeft} disabled={at === 0} onClick={() => setAt(at - 1)}>Previous</Button>{at < total - 1 ? <Button kind={answers[x.id] === undefined ? 'plain' : 'primary'} trail={ArrowRight} onClick={() => setAt(at + 1)}>{answers[x.id] === undefined ? 'Skip for now' : 'Next question'}</Button> : <Button kind="primary" busy={busy} onClick={send}>Finish test</Button>}</div>
          </div>
          <Section className="lg:sticky lg:top-[88px] lg:col-span-4" title={`${done} of ${total} answered`}>
            <Meter value={done} max={total} label={`${done} of ${total} answered`} className="mb-5 h-2 max-lg:hidden" />
            <nav aria-label="Questions" className="grid grid-cols-8 gap-2 lg:grid-cols-5">{t.questions.map((y, i) => { const has = answers[y.id] !== undefined; const now = i === at; return <button key={y.id} type="button" aria-current={now ? 'step' : undefined} aria-label={`Question ${i + 1}${has ? ', answered' : ', not answered'}`} onClick={() => setAt(i)} className={`grid h-11 place-items-center rounded-[10px] text-[15px] font-semibold tabular-nums transition-colors duration-150 ${has ? 'bg-graphite text-white dark:bg-ink dark:text-canvas' : 'bg-silver text-ink-2 hover:bg-line'} ${now ? 'outline-2 outline-offset-2 outline-vermilion' : ''}`}>{i + 1}</button>; })}</nav>
            <p className="mt-5 text-[14px] text-muted">You need {t.passPercent}% to pass. You can go back and change any answer until you finish.</p>
            <Button className="mt-4 w-full" busy={busy} onClick={send}>Finish test</Button>
          </Section>
        </div>
      ); }}</Load>
    </Page>
  );
}

const Rules = ({ t, dark }) => <ul className={`flex flex-wrap gap-x-6 gap-y-2 text-[14.5px] ${dark ? 'text-on-dark-2' : 'text-ink-2'}`}>{[[ListChecks, plural(t._count.questions, 'question')], [Clock3, `About ${t.minutes} minutes`], [Target, `${t.passPercent}% to pass`]].map(([Icon, text]) => <li key={text} className="flex items-center gap-2"><Icon className={`size-[18px] ${dark ? 'text-accent' : 'text-muted'}`} aria-hidden />{text}</li>)}</ul>;
/** Earlier scores, oldest first, against the pass mark. */
function History({ t, dark }) {
  const rows = [...t.attempts].reverse();
  return <div className={`border-t pt-5 ${dark ? 'border-white/12' : 'border-divider'}`}><p className={`mb-3 text-[14px] ${dark ? 'text-on-dark-2' : 'text-muted'}`}>Your last {rows.length === 1 ? 'attempt' : plural(rows.length, 'attempt')}. The line marks the {t.passPercent}% needed to pass.</p><ul className="space-y-3">{rows.map((a) => <li key={a.id} className="grid grid-cols-[88px_minmax(0,1fr)_auto] items-center gap-3 text-[14px]"><span className={dark ? 'text-on-dark-2' : 'text-ink-2'}>{fmtDate(a.createdAt)}</span><span aria-hidden className={`relative block h-2 rounded-full ${dark ? 'bg-white/12' : 'bg-silver'}`}><span className={`grow-x block h-full rounded-full ${a.passed ? (dark ? 'bg-good-on-dark' : 'bg-good') : dark ? 'bg-white/45' : 'bg-line-strong'}`} style={{ width: `${a.percent}%` }} /><span className={`absolute -top-1 h-4 w-0.5 ${dark ? 'bg-white' : 'bg-ink'}`} style={{ left: `${t.passPercent}%` }} /></span><span className="flex items-center gap-2.5"><b className="w-10 text-right tabular-nums">{a.percent}%</b>{!dark && <span className="flex w-[104px] justify-end"><Tag tone={a.passed ? 'good' : 'idle'}>{a.passed ? 'Passed' : 'Not passed'}</Tag></span>}{dark && <span className={`w-20 text-[13.5px] ${a.passed ? 'text-good-on-dark' : 'text-on-dark-2'}`}>{a.passed ? 'Passed' : 'Not passed'}</span>}</span></li>)}</ul></div>;
}

export default function MockTests() {
  const [params, setParams] = useSearchParams();
  const q = useQuery('/mock-tests');
  const taking = params.get('test');
  if (taking) return <Attempt key={taking} id={taking} onLeave={() => { setParams({}, { replace: true }); q.reload(); }} />;
  const start = (t) => setParams({ test: t.id });
  return (
    <Page title="Mock tests" intro="Practise the road rules before your Learner Licence test">
      <Load query={q} skeleton={<div className="grid grid-cols-1 gap-5 lg:grid-cols-12"><Block className="h-[330px] lg:col-span-7" /><Block className="h-[330px] lg:col-span-5" /></div>} empty={<div className="card"><Empty icon={ListChecks} title="No tests available yet">Your school has not added any practice tests.</Empty></div>}>{(rows) => {
        // The one still to pass goes first and gets the most room.
        const passed = (t) => t.attempts.some((a) => a.passed); const list = [...rows].sort((a, b) => passed(a) - passed(b)); const [first, ...rest] = list;
        const Art = ({ t, ...p }) => (/sign/i.test(t.title) ? <Signpost {...p} /> : <Route {...p} />);
        return <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          <section aria-label={first.title} className={`graphite on-graphite relative overflow-hidden p-6 sm:p-8 ${rest.length ? 'lg:col-span-7' : 'lg:col-span-12'}`}>
            <svg viewBox="0 0 600 340" preserveAspectRatio="xMaxYMid slice" className="absolute inset-0 size-full max-sm:translate-x-[24%] max-sm:[mask-image:linear-gradient(to_bottom,#000_12%,transparent_42%)]" aria-hidden><path d="M330 400C360 260 610 250 560 120S420 10 470 -40" fill="none" stroke="var(--graphite-line)" strokeWidth="62" /><path className="draw" pathLength="1" style={{ '--t': '900ms' }} d="M330 400C360 260 610 250 560 120S420 10 470 -40" fill="none" stroke="var(--accent)" strokeWidth="2.500" /></svg>
            <div className="relative"><p className="text-[14.5px] text-on-dark-2">{passed(first) ? 'You have passed every test. Keep it fresh.' : first.attempts.length ? 'Have another go' : 'Next one to take'}</p><h2 className="mt-2 flex items-center gap-3 text-[30px] sm:text-[36px]">{first.title}</h2><p className="mt-2 max-w-[38ch] text-[15.5px] text-on-dark-2">{first.description}</p><div className="mt-6"><Rules t={first} dark /></div><Button kind="primary" className="mt-7 max-sm:w-full" trail={ArrowRight} onClick={() => start(first)}>{first.attempts.length ? 'Try again' : 'Start test'}</Button>{first.attempts.length > 0 && <div className="mt-7 max-w-[460px]"><History t={first} dark /></div>}</div>
          </section>
          {rest.length > 0 && <div className="grid gap-5 lg:col-span-5">{rest.map((t) => <Section key={t.id}><div className="flex items-start gap-4"><span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-[14px] bg-brand-soft text-brand-text"><Art t={t} className="size-6" /></span><div className="min-w-0 flex-1"><h2 className="text-[20px]">{t.title}</h2><p className="mt-0.5 text-[14.5px] text-muted">{t.description}</p></div></div><div className="mt-5"><Rules t={t} /></div><Button className="mt-5 w-full" trail={ArrowRight} onClick={() => start(t)}>{t.attempts.length ? 'Try again' : 'Start test'}</Button>{t.attempts.length > 0 && <div className="mt-6"><History t={t} /></div>}</Section>)}</div>}
        </div>;
      }}</Load>
    </Page>
  );
}
