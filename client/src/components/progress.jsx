import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, BookOpenCheck, CalendarDays, Check, ChevronDown, ClipboardCheck, FileCheck2, Gauge, GraduationCap, IdCard, Lightbulb, ListChecks, MessageSquareText, Minus, Route, ThumbsUp, TrafficCone, UserRound, UserRoundCheck } from 'lucide-react';
import { fmtDate, fmtDay, fmtWhen, inDays, plural } from '../lib/format.js';
import { useQuery } from '../lib/useQuery.js';
import { Avatar, BoardLoading, Button, Dial, Empty, Load, Loading, Note, Ring, Section, Status, Tag } from './ui.jsx';
import { AiSource } from './shared.jsx';
import { LessonFeedback, LessonList } from './bookings.jsx';
import { Journey } from './workflow.jsx';

/* ---------- The road to a licence ---------- */
/** Turns recorded facts into the eight milestones. `docs` (which papers are missing) is only passed where the reader may see it. */
export function journeySteps(p, { docs, holder } = {}) {
  const b = p.enrollment?.balance;
  const [, skills, mock] = p.readiness.criteria;
  const l = p.licence;
  const passed = l?.status === 'PASSED';
  const paper = docs ? (docs.complete ? ['done', 'All verified'] : docs.missing.length ? ['warn', `${docs.missing.length} missing`] : ['now', 'Being checked']) : p.documentsComplete ? ['done', 'All verified'] : ['now', 'Not complete yet'];
  const lessons = !b ? ['next', 'After enrolment'] : b.completed >= b.total ? ['done', `All ${b.total} done`] : b.completed || b.scheduled ? ['now', `${b.completed} of ${b.total} done`] : ['next', `${b.total} to take`];
  const skill = p.skillAverage === null ? ['next', 'Not scored yet'] : [skills.met ? 'done' : 'now', `${p.skillAverage} of 5 average`];
  const test = mock.met ? ['done', `Passed, best ${Math.max(...p.mockAttempts.map((a) => a.percent))}%`] : p.mockAttempts.length ? ['now', mock.detail] : ['next', 'Optional practice'];
  const next = l?.nextAppointment;
  const rto = passed ? ['done', 'Test taken']
    : next ? ['now', next.status === 'CONFIRMED' ? fmtDay(next.appointmentAt) : `${fmtDay(next.appointmentAt)}, to be confirmed`]
      : l?.isExpired ? ['warn', 'Learner Licence expired']
        : l?.status === 'FAILED' ? ['warn', 'Book another attempt']
          : l?.hasLicence && l.daysToExpiry <= 30 ? ['warn', `Licence expires ${inDays(l.daysToExpiry)}`]
            : ['next', !l?.hasLicence ? 'Needs a Learner Licence' : l.eligibleToday ? 'Can be booked now' : `From ${fmtDate(l.earliestTestDate)}`];
  const steps = [
    { label: 'Registration', icon: UserRoundCheck, state: 'done', note: 'Account ready' },
    { label: 'Course enrolment', icon: GraduationCap, state: p.enrollment ? 'done' : 'now', note: p.enrollment ? p.enrollment.course.name : 'Choose with the office' },
    { label: 'Documents', icon: FileCheck2, state: paper[0], note: paper[1] },
    { label: 'Driving lessons', icon: Route, state: lessons[0], note: lessons[1] },
    { label: 'Skills', icon: Gauge, state: skill[0], note: skill[1] },
    { label: 'Mock test', icon: ListChecks, state: test[0], note: test[1] },
  ];
  // Someone who already holds a driving licence is brushing up, so the RTO steps do not apply.
  if (holder) return steps;
  return [...steps, { label: 'RTO test', icon: TrafficCone, state: rto[0], note: rto[1] }, { label: 'Driving licence', icon: IdCard, state: passed ? 'done' : 'next', note: passed ? 'Test passed' : 'After the RTO test' }];
}
export function JourneyPanel({ progress, docs, holder, title = 'Your road to a licence', className }) {
  const steps = useMemo(() => journeySteps(progress, { docs, holder }), [progress, docs, holder]);
  const done = steps.filter((s) => s.state === 'done').length;
  return <Section title={title} note={`${done} of ${steps.length} milestones reached`} className={className} actions={<ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13.5px] text-ink-2 max-sm:hidden">{[['bg-good', 'Done'], ['bg-vermilion', 'Happening now'], ['bg-warn', 'Needs attention']].map(([c, t]) => <li key={t} className="flex items-center gap-1.5"><span aria-hidden className={`size-2 rounded-full ${c}`} />{t}</li>)}</ul>}><Journey steps={steps} label={title} /></Section>;
}

/* ---------- Lessons, readiness, skills ---------- */
/** All lessons in one bar: done, booked, missed, and what is left. */
export function LessonBar({ balance: b, className = '' }) {
  const parts = [['Done', b.completed, 'bg-vermilion'], ['Booked', b.scheduled, 'bg-steel'], b.missed > 0 && ['Missed', b.missed, 'bg-bad'], ['Still to book', b.bookable, 'bg-line-strong']].filter(Boolean);
  return (
    <div className={className}>
      <div className="flex h-3 gap-[3px] overflow-hidden rounded-full" role="img" aria-label={parts.map(([k, n]) => `${k} ${n}`).join(', ')}>{parts.filter(([, n]) => n > 0).map(([k, n, c]) => <span key={k} className={`grow-x block h-full rounded-[3px] ${c}`} style={{ flexGrow: n }} />)}</div>
      <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 text-[14px]">{parts.map(([k, n, c]) => <li key={k} className="flex items-center gap-2 text-ink-2"><span aria-hidden className={`size-2.5 rounded-[3px] ${c}`} />{k}<b className="text-ink tabular-nums">{n}</b></li>)}</ul>
    </div>
  );
}
export const LessonRing = ({ balance: b, size = 136 }) => <Ring value={b.completed} max={b.total} label="Lessons completed" size={size}><span className="block font-display text-[30px] leading-none font-bold tracking-[-0.03em] tabular-nums">{b.completed}</span><span className="mt-1 block text-[13px] text-muted">of {plural(b.total, 'lesson')}</span></Ring>;
export const ReadinessDial = ({ readiness: r, size = 136 }) => <Dial value={r.met} max={r.criteria.length} label="Test readiness" size={size}><span className="block font-display text-[30px] leading-none font-bold tracking-[-0.03em] tabular-nums">{r.met}<span className="text-[18px] text-muted">/{r.criteria.length}</span></span><span className="mt-1 block text-[13px] text-muted">{r.ready ? 'Ready' : 'steps met'}</span></Dial>;
export const Criteria = ({ readiness: r }) => (
  <ul className="space-y-3">{r.criteria.map((c) => <li key={c.label} className="flex items-start gap-3"><span aria-hidden className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full ${c.met ? 'bg-good text-surface' : 'border-2 border-line-strong'}`}>{c.met && <Check className="size-3" strokeWidth={3.5} />}</span><span className="min-w-0 text-[14.5px]"><span className="block font-medium">{c.label}<span className="sr-only">: {c.met ? 'met' : 'not yet'}</span></span><span className="block text-[13.5px] text-muted">{c.detail}</span></span></li>)}</ul>
);
export function ReadinessPanel({ readiness: r, className }) {
  return (
    <Section title={r.ready ? 'Ready for the driving test' : 'Getting ready for the test'} note="A guide only. The RTO decides the result." className={className}>
      <div className="flex items-start gap-6 max-sm:flex-col sm:gap-7"><ReadinessDial readiness={r} size={118} /><div className="min-w-0 flex-1"><Criteria readiness={r} /></div></div>
    </Section>
  );
}
const LEVEL = ['Not scored yet', 'Needs a lot of help', 'Needs some help', 'Getting there', 'Good', 'Confident alone'];
export function Skills({ skills, className = 'sm:grid-cols-2' }) {
  return (
    <ul className={`grid gap-x-10 ${className}`}>{skills.map((s) => { const move = s.score && s.previous ? s.score - s.previous : 0; const Move = move > 0 ? ArrowUp : ArrowDown; return (
      <li key={s.id} className="flex items-center gap-4 border-b border-divider py-3 last:border-b-0 sm:nth-last-[2]:odd:border-b-0 max-sm:py-2.5">
        <div className="min-w-0 flex-1">
          <p className="flex items-baseline justify-between gap-3 text-[14.5px] font-semibold">{s.name}<span aria-hidden className={`shrink-0 text-[13px] font-medium sm:hidden ${move > 0 ? 'text-good' : move < 0 ? 'text-warn' : 'text-muted'}`}>{move ? `${move > 0 ? 'Up' : 'Down'} from ${s.previous}` : LEVEL[s.score ?? 0]}</span></p>
          <div role="meter" aria-label={s.name} aria-valuenow={s.score ?? 0} aria-valuemin={0} aria-valuemax={5} aria-valuetext={s.score ? `${s.score} of 5, ${LEVEL[s.score]}` : LEVEL[0]} className="mt-2 grid grid-cols-5 gap-1">{[1, 2, 3, 4, 5].map((n) => <span key={n} className="h-2 overflow-hidden rounded-full bg-silver">{n <= (s.score ?? 0) && <span className="grow-x block h-full bg-steel" style={{ '--d': n * 60 }} />}</span>)}</div>
          <p className="mt-1.5 flex justify-between gap-3 text-[13px] text-muted max-sm:sr-only">{LEVEL[s.score ?? 0]}{move !== 0 && <span className={`flex shrink-0 items-center gap-0.5 font-medium ${move > 0 ? 'text-good' : 'text-warn'}`}><Move className="size-3.5" strokeWidth={2.4} aria-hidden />{move > 0 ? 'up' : 'down'} from {s.previous}</span>}</p>
        </div>
        <span aria-hidden className={`w-7 shrink-0 text-right font-display text-[24px] leading-none font-bold tabular-nums ${s.score ? '' : 'text-line-strong'}`}>{s.score ?? <Minus className="ml-auto size-5" />}</span>
      </li>
    ); })}</ul>
  );
}
export const SkillsPanel = ({ progress: p, className, columns }) => <Section title="Driving skills" note={p.skillAverage ? `Scored by instructors from 1 to 5. Average ${p.skillAverage}.` : 'Instructors score these from 1 to 5 after each lesson.'} className={className}>{p.skills.length ? <Skills skills={p.skills} className={columns} /> : <Empty tight icon={Gauge} title="No skills set for this course" />}</Section>;

/* ---------- Feedback and practice ---------- */
/** Newest first. The first three open the story; the rest are a click away. */
export function FeedbackTimeline({ lessons, first = 3 }) {
  const [all, setAll] = useState(false);
  if (!lessons.length) return <Empty tight icon={MessageSquareText} title="No feedback yet">Instructors add it after each lesson.</Empty>;
  const shown = all ? lessons : lessons.slice(0, first);
  return (
    <>
      <ol className="relative space-y-1 before:absolute before:top-4 before:bottom-6 before:left-[19px] before:w-0.5 before:rounded-full before:bg-divider">{shown.map((l, i) => (
        <li key={l.id} className="relative pl-14"><span aria-hidden className={`absolute top-2 left-0 grid size-10 place-items-center rounded-full border-4 border-surface font-display text-[15px] font-bold tabular-nums ${l.feedback.rating >= 4 ? 'bg-good-soft text-good' : l.feedback.rating === 3 ? 'bg-steel-soft text-steel' : 'bg-warn-soft text-warn'}`}>{l.feedback.rating}</span>
          <details className="group" open={i === 0}><summary className="flex min-h-14 list-none items-center justify-between gap-3 rounded-control py-2 [&::-webkit-details-marker]:hidden"><span className="min-w-0"><b className="block">{fmtDay(l.startAt)}</b><span className="block truncate text-[13.5px] text-muted">{l.instructor.name}, rated {l.feedback.rating} of 5</span></span><ChevronDown className="size-5 text-muted transition-transform duration-200 group-open:rotate-180" aria-hidden /></summary>
            <div className="pt-1 pb-5"><LessonFeedback lesson={l.feedback} />{l.feedback.skills.length > 0 && <ul className="mt-3.5 flex flex-wrap gap-1.5">{l.feedback.skills.map((x) => <li key={x.name} className="rounded-full bg-silver px-2.5 py-1 text-[13px] text-ink-2">{x.name} <b className="text-ink">{x.score}</b></li>)}</ul>}</div></details></li>
      ))}</ol>
      {lessons.length > first && <Button small kind="quiet" className="mt-2" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${lessons.length} lessons`}</Button>}
    </>
  );
}
/** What to practise next, with its source always shown. */
export function PracticePanel({ learnerId, title = 'What to practise next', className }) {
  const q = useQuery(`/learners/${learnerId}/progress-summary`);
  return (
    <Section title={title} className={className}><Load query={q} skeleton={<Loading rows={2} />}>{(a) => (
      <div className="flex h-full flex-col gap-4">
        <p className="flex items-start gap-3 rounded-[14px] bg-brand-wash p-4"><Lightbulb className="mt-0.5 size-5 text-brand-text" aria-hidden /><span className="font-medium">{a.practiceFocus}</span></p>
        <p className="text-ink-2">{a.recentProgress}</p>
        {[[a.strengths, 'Going well', ThumbsUp, 'text-good'], [a.improvements, 'To work on', BookOpenCheck, 'text-warn']].map(([list, text, Icon, tone]) => list.length > 0 && <div key={text}><h3 className="mb-2 flex items-center gap-2 font-sans text-[14.5px] font-semibold tracking-normal"><Icon className={`size-[18px] ${tone}`} aria-hidden />{text}</h3><ul className="flex flex-wrap gap-1.5">{list.map((x) => <li key={x} className="rounded-full bg-silver px-2.5 py-1 text-[13.5px] text-ink-2">{x}</li>)}</ul></div>)}
        <div className="mt-auto pt-1"><AiSource source={a.source} /></div>
      </div>
    )}</Load></Section>
  );
}
export const Attempts = ({ attempts, max = 5 }) => <ul className="divide-y divide-divider">{attempts.slice(0, max).map((a) => <li key={a.id} className="flex items-center justify-between gap-3 py-2.5"><span className="min-w-0"><b className="block truncate">{a.title}</b><span className="block text-[13.5px] text-muted">{fmtDate(a.createdAt)}</span></span><span className="flex shrink-0 items-center gap-3"><b className="tabular-nums">{a.percent}%</b><Tag tone={a.passed ? 'good' : 'warn'}>{a.passed ? 'Passed' : 'Not passed'}</Tag></span></li>)}</ul>;
export const Modules = ({ modules }) => <ul className="grid grid-cols-1 gap-x-10 sm:grid-cols-2">{modules.map((m) => { const done = m.completed >= m.sessions; return <li key={m.id} className="flex min-h-11 items-center gap-3 border-b border-divider py-2 text-[14.5px]"><span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-full ${done ? 'bg-good text-surface' : 'border-2 border-line-strong'}`}>{done && <Check className="size-3" strokeWidth={3.5} />}</span><span className="min-w-0 flex-1 font-medium">{m.title}</span><span className="text-[13.5px] whitespace-nowrap text-muted">{done ? 'Done' : `${m.completed} of ${m.sessions}`}</span></li>; })}</ul>;

/** Progress for one learner. The same view serves learners, parents, instructors and staff, and the server decides what each may read. */
export function ProgressView({ learnerId, onLesson, showSummary = true, journey = 'The road to a licence', docs, holder }) {
  const q = useQuery(`/learners/${learnerId}/progress`);
  return (
    <Load query={q} skeleton={<BoardLoading />}>{(p) => {
      if (!p.enrollment) return <div className="card"><Empty icon={UserRound} title="Not enrolled in a course yet">Progress appears here after the first lesson.</Empty></div>;
      const b = p.enrollment.balance;
      return (
        <div className="grid items-start gap-5 xl:gap-6">
          <section className="card grid grid-cols-1 gap-y-8 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:divide-x lg:divide-divider">
            <div className="flex flex-wrap items-center gap-x-7 gap-y-5 lg:pr-8"><LessonRing balance={b} /><div className="min-w-[220px] flex-1"><h2 className="flex flex-wrap items-center gap-3 text-[20px]">{p.enrollment.course.name}<Status value={p.enrollment.status} /></h2><LessonBar balance={b} className="mt-4" />{b.attendancePercent !== null && <p className="mt-3 text-[14px] text-muted">Attendance {b.attendancePercent}%</p>}</div></div>
            <div className="flex flex-wrap items-center gap-x-7 gap-y-5 lg:pl-8"><ReadinessDial readiness={p.readiness} /><div className="min-w-[220px] flex-1"><h2 className="mb-3.5 text-[18px]">{p.readiness.ready ? 'Ready for the driving test' : 'Getting ready for the test'}</h2><Criteria readiness={p.readiness} /><p className="mt-3.5 text-[13.5px] text-muted">A guide only. The RTO decides the result.</p></div></div>
          </section>
          {journey && <JourneyPanel progress={p} docs={docs} holder={holder} title={journey} />}
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12 xl:gap-6">
            <div className="grid gap-5 lg:col-span-7 xl:gap-6"><SkillsPanel progress={p} /><Section title="Lesson feedback" note={p.lessons.length ? `${plural(p.lessons.length, 'lesson')} with feedback` : null}><FeedbackTimeline lessons={p.lessons} /></Section></div>
            <div className="grid gap-5 lg:col-span-5 xl:gap-6">
              {showSummary && <PracticePanel learnerId={learnerId} title="How it is going" />}
              {onLesson !== undefined && <Section title="Coming up" flush>{onLesson ? <LessonList lessons={p.upcoming} showDate onSelect={onLesson} empty="Nothing booked" /> : <UpcomingRead lessons={p.upcoming} />}</Section>}
              {p.licence && <Section title="Learner Licence"><LicenceLine licence={p.licence} /></Section>}
              {p.enrollment.modules.length > 0 && <Section title="Theory and practice sessions"><Modules modules={p.enrollment.modules} /></Section>}
              {p.mockAttempts.length > 0 && <Section title="Mock tests"><Attempts attempts={p.mockAttempts} /></Section>}
            </div>
          </div>
        </div>
      );
    }}</Load>
  );
}
/** Upcoming lessons for people who may look but not change them. */
export const UpcomingRead = ({ lessons }) => (lessons.length ? <ul className="divide-y divide-divider px-5 sm:px-6">{lessons.map((u) => <li key={u.id} className="flex items-center gap-3 py-3"><Avatar name={u.instructor.name} className="size-9 text-[13px]" /><span className="min-w-0"><b className="block">{fmtWhen(u.startAt)}</b><span className="block truncate text-[13.5px] text-muted">With {u.instructor.name}</span></span></li>)}</ul> : <Empty tight icon={CalendarDays} title="Nothing booked yet">New lessons appear here once they are booked.</Empty>);
export function LicenceLine({ licence: l }) {
  if (!l.hasLicence) return <p className="text-ink-2">Details not recorded yet.</p>;
  const soon = l.status !== 'PASSED' && l.daysToExpiry <= 30;
  return (
    <div className="space-y-3">
      {l.status === 'PASSED' ? <p className="flex items-center gap-2.5 font-medium"><ClipboardCheck className="size-5 text-good" aria-hidden />Driving test passed</p> : soon ? <Note tone={l.daysToExpiry <= 7 ? 'bad' : 'warn'}>{l.isExpired ? 'Expired' : 'Expires'} on {fmtDate(l.expiryDate)}, {inDays(l.daysToExpiry)}.</Note> : <p>Valid until <b>{fmtDate(l.expiryDate)}</b>, {inDays(l.daysToExpiry)}.</p>}
      {l.nextAppointment && <p>RTO test {l.nextAppointment.status === 'CONFIRMED' ? 'confirmed' : 'requested'} for <b>{fmtWhen(l.nextAppointment.appointmentAt)}</b>.</p>}
    </div>
  );
}
