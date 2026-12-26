import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarDays, CalendarOff, ChevronLeft, ChevronRight, Clock3, Mail, Pencil, Phone, Plus, UserRound, Users, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useQuery } from '../lib/useQuery.js';
import { addDays, dateKey, fmtDate, fmtDay, fmtTime, fmtWhen, hours, inputToMinute, label, minuteLabel, minuteToInput, money, plural, weekStart, weekdayOf } from '../lib/format.js';
import { Avatar, Button, Empty, Facts, IconButton, Load, Meter, Modal, Note, Page, Section, Status, Tag } from '../components/ui.jsx';
import { FormModal, v } from '../components/Form.jsx';
import { useAction, useFeedback } from '../components/feedback.jsx';
import { LinkDialog } from '../components/shared.jsx';
import { LessonDialog, LessonList } from '../components/bookings.jsx';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const teach = [{ name: 'car', label: 'Teaches car', type: 'checkbox', rule: v.bool }, { name: 'scooter', label: 'Teaches scooter', type: 'checkbox', rule: v.bool }];
const fields = [{ name: 'name', label: 'Full name', half: true, rule: v.text(100) }, { name: 'phone', label: 'Phone', type: 'tel', half: true, rule: v.phone }, { name: 'gender', label: 'Gender', type: 'select', options: ['FEMALE', 'MALE', 'OTHER'], half: true, rule: v.pick }, { name: 'licenceNumber', label: 'Driving licence number', half: true, rule: v.text(40) }, { name: 'ratePerLessonPaise', label: 'Pay per lesson', type: 'money', half: true, rule: v.rupees(0) }, ...teach];
export const leaveFields = [{ name: 'startAt', label: 'From', type: 'datetime', half: true, rule: v.datetime }, { name: 'endAt', label: 'To', type: 'datetime', half: true, rule: v.datetime }, { name: 'reason', label: 'Reason', rule: v.text(200) }];
const toBody = ({ car, scooter, ...b }) => {
  const teaches = [car && 'CAR', scooter && 'SCOOTER'].filter(Boolean);
  if (!teaches.length) throw new Error('Choose at least one vehicle type they teach.');
  return { ...b, teaches };
};

/* ---------- Reading someone's week ---------- */
const minutesOf = (p, weekday) => p.shifts.filter((s) => weekday === undefined || s.weekday === weekday).reduce((n, s) => n + s.endMinute - s.startMinute, 0);
const awayNow = (p) => p.leaves.some((l) => l.status === 'APPROVED' && new Date(l.startAt) <= new Date() && new Date(l.endAt) > new Date());
/** Leave touching one day: 'APPROVED', 'PENDING' or nothing. */
const leaveOn = (p, day) => { const from = new Date(`${day}T00:00+05:30`); const to = new Date(+from + 86_400_000); const hit = p.leaves.filter((l) => l.status !== 'REJECTED' && new Date(l.startAt) < to && new Date(l.endAt) > from); return hit.find((l) => l.status === 'APPROVED') ?? hit[0]; };
const clock = (m) => minuteLabel(m).replace(':00', '').replace(' ', '');
const State = ({ p }) => (!p.user.isActive ? <Tag>Deactivated</Tag> : awayNow(p) ? <Tag tone="warn">On leave</Tag> : <Tag tone="good">Working</Tag>);

/** One day of the week board: when they work, on a bar that runs over the school day. */
function DayCell({ p, day, open, close }) {
  const shifts = p.shifts.filter((s) => s.weekday === weekdayOf(day)).sort((a, b) => a.startMinute - b.startMinute);
  const off = leaveOn(p, day); const away = off?.status === 'APPROVED';
  const at = (m) => ((m - open) / (close - open)) * 100;
  const text = shifts.map((s) => `${clock(s.startMinute)}–${clock(s.endMinute)}`).join(', ');
  return (
    <div className="min-w-0">
      <span aria-hidden className="relative block h-2 overflow-hidden rounded-full bg-silver">{shifts.map((s) => <span key={s.id} className={`absolute inset-y-0 rounded-full ${away ? 'bg-line-strong' : 'bg-steel'}`} style={{ left: `${at(s.startMinute)}%`, width: `${at(s.endMinute) - at(s.startMinute)}%` }} />)}</span>
      <span className={`mt-1.5 block truncate text-[12.5px] tabular-nums ${off ? 'font-medium text-warn' : text ? 'text-ink-2' : 'text-muted'}`}>{away ? 'On leave' : off ? 'Leave asked' : text || 'Off'}</span>
    </div>
  );
}

/** Everyone's working week side by side. */
function WeekBoard({ rows, week, onWeek, use, onOpen }) {
  const today = dateKey(); const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const all = rows.flatMap((p) => p.shifts); const open = Math.min(...all.map((s) => s.startMinute), 420); const close = Math.max(...all.map((s) => s.endMinute), 1200);
  const most = Math.max(1, ...rows.map((p) => p._count.bookings));
  return (
    <Section flush title="Who works when" note={`${fmtDay(days[0])} to ${fmtDay(days[6])}`} actions={<div className="flex items-center gap-1"><IconButton icon={ChevronLeft} label="Week before" disabled={week <= weekStart(today)} onClick={() => onWeek(addDays(week, -7))} /><Button small disabled={week === weekStart(today)} onClick={() => onWeek(weekStart(today))}>This week</Button><IconButton icon={ChevronRight} label="Week after" onClick={() => onWeek(addDays(week, 7))} /></div>}>
      <table className="w-full table-fixed text-left max-lg:hidden">
        <caption className="sr-only">Working hours of each instructor for the week</caption>
        <thead><tr className="border-y border-divider bg-surface-2 text-[13px] text-muted"><th scope="col" className="w-[23%] py-2.5 pl-6 font-medium">Instructor</th>{days.map((d) => <th key={d} scope="col" aria-current={d === today ? 'date' : undefined} className={`px-2 py-2.5 font-medium ${d === today ? 'text-brand-text' : ''}`}>{DAYS[weekdayOf(d)]} {Number(d.slice(8))}{d === today && <span className="sr-only"> today</span>}</th>)}<th scope="col" className="w-[14%] py-2.5 pr-6 pl-3 text-right font-medium">Lessons ahead</th></tr></thead>
        <tbody>{rows.map((p) => (
          <tr key={p.id} onClick={(e) => { if (!e.target.closest('a,button')) onOpen(p.id); }} className="row-link cursor-pointer border-b border-divider last:border-0">
            <th scope="row" className="py-3 pr-2 pl-6 font-normal"><span className="flex items-center gap-3"><Avatar name={p.user.name} /><span className="min-w-0"><button type="button" onClick={() => onOpen(p.id)} className="block max-w-full truncate text-left text-[15px] font-semibold hover:text-brand-text">{p.user.name}</button><span className="block truncate text-[13px] text-muted">{p.user.isActive ? `${p.teaches.map(label).join(' and ')}, ${hours(minutesOf(p))} a week` : 'Deactivated'}</span></span></span></th>
            {days.map((d) => <td key={d} className={`px-2 py-3 ${d === today ? 'bg-brand-wash' : ''}`}><DayCell p={p} day={d} open={open} close={close} /></td>)}
            <td className="py-3 pr-6 pl-3 text-right"><b className="font-semibold tabular-nums">{p._count.bookings}</b><Meter value={p._count.bookings} max={most} tone="ink" label={`${p.user.name}: lessons ahead`} className="mt-2 ml-auto h-1.5 w-full max-w-24" /></td>
          </tr>
        ))}</tbody>
      </table>
      <ul className="divide-y divide-divider border-t border-divider lg:hidden">{rows.map((p) => (
        <li key={p.id}><button type="button" onClick={() => onOpen(p.id)} className="w-full px-5 py-4 text-left transition-colors active:bg-silver sm:px-6">
          <span className="flex items-center gap-3"><Avatar name={p.user.name} /><span className="min-w-0 flex-1"><b className="block truncate">{p.user.name}</b><span className="block truncate text-[13.5px] text-muted">{p.teaches.map(label).join(' and ')}, {plural(p._count.bookings, 'lesson')} ahead</span></span>{!p.user.isActive ? <Tag>Deactivated</Tag> : awayNow(p) ? <Tag tone="warn">On leave</Tag> : <ChevronRight className="size-5 text-muted" aria-hidden />}</span>
          <span className="mt-3 grid grid-cols-7 gap-1.5 sm:gap-2.5" aria-hidden>{days.map((d) => { const m = minutesOf(p, weekdayOf(d)); const off = leaveOn(p, d)?.status === 'APPROVED'; return <span key={d} className="text-center"><span className="relative block h-7 overflow-hidden rounded-md bg-silver"><span className={`absolute inset-x-0 bottom-0 rounded-md ${off ? 'bg-line-strong' : d === today ? 'bg-vermilion' : 'bg-steel'}`} style={{ height: `${Math.min(100, (m / 600) * 100)}%` }} /></span><span className={`mt-1 block text-[12px] ${d === today ? 'font-semibold text-brand-text' : 'text-muted'}`}>{DAYS[weekdayOf(d)].slice(0, 2)}</span></span>; })}</span>
        </button></li>
      ))}</ul>
      {use && <p className="border-t border-divider px-5 py-3 text-[13.5px] text-muted sm:px-6">In the last 7 days the team spent {use}% of its rostered hours teaching.</p>}
    </Section>
  );
}

/** Weekly hours editor. A day can have more than one row for a split shift. */
function Shifts({ person, onClose, onDone }) {
  const [rows, setRows] = useState(person.shifts.map((s) => ({ ...s, key: s.id })));
  const [run, busy] = useAction();
  const edit = (key, change) => setRows(rows.map((r) => (r.key === key ? { ...r, ...change } : r)));
  const save = async () => { if (await run(() => api.put(`/instructors/${person.id}/shifts`, { shifts: rows.map(({ weekday, startMinute, endMinute }) => ({ weekday, startMinute, endMinute })) }), 'Hours saved')) { onDone(); onClose(); } };
  const total = rows.reduce((n, r) => n + Math.max(0, r.endMinute - r.startMinute), 0);
  return (
    <Modal title={`Weekly hours for ${person.user.name}`} note="Lessons already booked stay where they are" onClose={onClose} size="md" footer={<><p className="mr-auto text-[14.5px] text-muted"><b className="text-ink tabular-nums">{hours(total)}</b> a week</p><Button onClick={onClose}>Cancel</Button><Button kind="primary" busy={busy} onClick={save}>Save hours</Button></>}>
      <ul className="divide-y divide-divider">{[1, 2, 3, 4, 5, 6, 0].map((d) => { const mine = rows.filter((r) => r.weekday === d); return (
        <li key={d} className="flex items-start gap-3 py-3 first:pt-0"><b className="w-10 pt-3 font-semibold">{DAYS[d]}</b><div className="min-w-0 flex-1 space-y-2">{mine.map((r) => (
          <div key={r.key} className="flex items-center gap-2"><input aria-label={`${DAYS[d]} start`} type="time" className="field min-w-0 flex-1" value={minuteToInput(r.startMinute)} onChange={(e) => e.target.value && edit(r.key, { startMinute: inputToMinute(e.target.value) })} /><span className="text-muted">to</span><input aria-label={`${DAYS[d]} end`} type="time" className="field min-w-0 flex-1" value={minuteToInput(r.endMinute)} onChange={(e) => e.target.value && edit(r.key, { endMinute: inputToMinute(e.target.value) })} /><IconButton icon={X} label={`Remove ${DAYS[d]} hours`} onClick={() => setRows(rows.filter((x) => x.key !== r.key))} /></div>))}
          <Button small kind="quiet" icon={Plus} onClick={() => setRows([...rows, { key: crypto.randomUUID(), weekday: d, startMinute: mine.length ? Math.min(1200, Math.max(...mine.map((r) => r.endMinute)) + 60) : 540, endMinute: mine.length ? Math.min(1320, Math.max(...mine.map((r) => r.endMinute)) + 240) : 1020 }])}>{mine.length ? 'Split this day' : 'Add hours'}</Button></div></li>
      ); })}</ul>
    </Modal>
  );
}

/* ---------- One instructor ---------- */
/** Seven days ahead: how much of each working day is already booked. */
function LoadAhead({ p, lessons }) {
  const today = dateKey(); const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const top = Math.max(60, ...days.map((d) => minutesOf(p, weekdayOf(d))));
  return (
    <ul className="grid grid-cols-7 gap-2 sm:gap-4">{days.map((d, i) => {
      const work = leaveOn(p, d)?.status === 'APPROVED' ? 0 : minutesOf(p, weekdayOf(d));
      const mine = lessons.filter((b) => dateKey(b.startAt) === d && !['CANCELLED', 'LATE_CANCELLED'].includes(b.status));
      const taught = mine.reduce((n, b) => n + (new Date(b.endAt) - new Date(b.startAt)) / 60_000, 0);
      return (
        <li key={d} className="min-w-0 text-center"><Link to={`/calendar?date=${d}&instructor=${p.id}`} className="group block rounded-lg" aria-label={`${fmtDay(d)}: ${plural(mine.length, 'lesson')}, ${hours(taught)} of ${hours(work)}`}>
          <span className="flex h-28 items-end justify-center"><span className={`relative block w-full max-w-12 overflow-hidden rounded-lg ${work ? 'bg-steel-soft' : 'border border-dashed border-line-strong'}`} style={{ height: `${Math.max(12, (work / top) * 100)}%` }}><span className="grow-y absolute inset-x-0 bottom-0 rounded-lg bg-steel transition-colors group-hover:bg-vermilion" style={{ height: `${work ? Math.min(100, (taught / work) * 100) : 0}%`, '--i': i }} /></span></span>
          <span className="mt-2 block text-[14.5px] font-semibold tabular-nums">{work || mine.length ? mine.length : 'Off'}</span><span className={`block text-[13px] ${i === 0 ? 'font-medium text-brand-text' : 'text-muted'}`}>{i === 0 ? 'Today' : DAYS[weekdayOf(d)]}</span>
        </Link></li>
      );
    })}</ul>
  );
}
function Profile({ p, use, manage, act }) {
  const [all, setAll] = useState(false);
  const today = dateKey();
  const q = useQuery('/bookings', { instructorId: p.id, from: addDays(today, -30), to: addDays(today, 21), limit: 500 });
  const learners = useMemo(() => {
    const by = new Map();
    for (const b of q.data ?? []) { if (['CANCELLED', 'LATE_CANCELLED'].includes(b.status)) continue; const x = by.get(b.learner.id) ?? { ...b.learner, course: b.course?.name, taught: 0, next: null }; if (b.status === 'COMPLETED') x.taught += 1; if (b.status === 'SCHEDULED' && new Date(b.startAt) > new Date() && !x.next) x.next = b.startAt; by.set(b.learner.id, x); }
    return [...by.values()].sort((a, b) => (a.next ?? '9').localeCompare(b.next ?? '9'));
  }, [q.data]);
  const week = [1, 2, 3, 4, 5, 6, 0].map((d) => [DAYS[d], p.shifts.filter((s) => s.weekday === d).sort((a, b) => a.startMinute - b.startMinute)]);
  const shown = all ? learners : learners.slice(0, 6);
  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
      <div className="grid gap-5 lg:col-span-7">
        <Section title="The next seven days" note="Lessons booked, out of the hours they work"><LoadAhead p={p} lessons={q.data ?? []} /></Section>
        <Section title="Learners they teach" note="Anyone with a lesson from the last 30 days to the next 21" flush>
          <Load query={q} rows={4}>{() => (learners.length ? <><ul className="divide-y divide-divider border-t border-divider">{shown.map((l) => <li key={l.id}><Link to={`/learners/${l.id}`} className="row-link flex items-center gap-3 px-5 py-3 sm:px-6"><Avatar name={l.name} className="size-9 text-[13px]" /><span className="min-w-0 flex-1"><b className="block truncate">{l.name}</b><span className="block truncate text-[13.5px] text-muted">{l.course}</span></span><span className="text-right text-[14px]"><span className="block">{l.next ? fmtWhen(l.next) : 'Nothing booked'}</span><span className="block text-[13.5px] text-muted">{l.taught ? `${plural(l.taught, 'lesson')} taught` : 'First lesson to come'}</span></span></Link></li>)}</ul>{learners.length > 6 && <div className="border-t border-divider px-5 py-3 sm:px-6"><Button small kind="quiet" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${learners.length}`}</Button></div>}</> : <Empty tight icon={Users} title="No learners yet">They appear here once lessons are booked.</Empty>)}</Load>
        </Section>
      </div>
      <div className="grid gap-5 lg:col-span-5">
        <section aria-label="Workload" className="graphite on-graphite p-5 sm:p-6">
          <div className="flex items-end justify-between gap-4"><div><p className="text-[14px] text-on-dark-2">Lessons ahead</p><p className="mt-1 font-display text-[40px] leading-none font-bold tracking-[-0.03em] tabular-nums">{p._count.bookings}</p></div><State p={p} /></div>
          <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-white/12 pt-4 text-[14.5px]">
            {[['Works each week', hours(minutesOf(p))], use && ['Taught, last 7 days', `${plural(use.lessons, 'lesson')}, ${use.percent}%`], p.ratePerLessonPaise !== undefined && ['Pay per lesson', money(p.ratePerLessonPaise)], ['With the school since', fmtDate(p.joinedOn)]].filter(Boolean).map(([k, x]) => <div key={k}><dt className="text-[13.5px] text-on-dark-2">{k}</dt><dd className="mt-0.5 font-semibold tabular-nums">{x}</dd></div>)}
          </dl>
        </section>
        <Section title="Leave" actions={manage && <Button small icon={Plus} onClick={() => act.open('leave', p)}>Add leave</Button>}>{p.leaves.length ? <Leaves p={p} manage={manage} act={act} /> : <p className="text-muted">No leave now or planned.</p>}</Section>
        <Section title="Weekly hours" actions={manage && <Button small icon={Clock3} onClick={() => act.open('shifts', p)}>Change hours</Button>}><ul className="space-y-2">{week.map(([d, s]) => <li key={d} className="flex justify-between gap-4"><span className="text-ink-2">{d}</span><span className={`text-right tabular-nums ${s.length ? '' : 'text-muted'}`}>{s.length ? s.map((x) => `${minuteLabel(x.startMinute)} to ${minuteLabel(x.endMinute)}`).join(', ') : 'Off'}</span></li>)}</ul></Section>
        <Section title="Details"><Facts items={[['Teaches', p.teaches.map(label).join(' and ')], ['Gender', label(p.gender)], ['Driving licence', p.licenceNumber]]} /></Section>
      </div>
    </div>
  );
}
function Leaves({ p, manage, act, who }) {
  return (
    <ul className="divide-y divide-divider">{p.leaves.map((l) => (
      <li key={l.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 py-3 first:pt-0 last:pb-0"><span className="min-w-0">{who && <b className="block">{p.user.name}</b>}<span className={who ? 'text-ink-2' : 'font-medium'}>{fmtDay(l.startAt)}, {fmtTime(l.startAt)} to {dateKey(l.startAt) === dateKey(l.endAt) ? '' : `${fmtDay(l.endAt)}, `}{fmtTime(l.endAt)}</span><span className="block text-[13.5px] text-muted">{l.reason}</span></span>
        {manage && l.status === 'PENDING' ? <span className="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1"><Button small busy={act.busy} onClick={() => act.decide(p, l, 'REJECTED')}>Refuse</Button><Button small kind="primary" busy={act.busy} onClick={() => act.decide(p, l, 'APPROVED')}>Approve</Button></span>
          : <span className="flex items-center gap-1"><Status value={l.status} />{manage && <IconButton icon={X} label="Remove leave" onClick={() => act.remove(p, l)} />}</span>}</li>
    ))}</ul>
  );
}

export default function Instructors() {
  const q = useQuery('/instructors');
  const { can } = useAuth();
  const manage = can('instructors.manage');
  const reports = useQuery(can('reports.view') ? '/dashboard/reports' : null);
  const { toast, confirm } = useFeedback();
  const [run, busy] = useAction();
  const [params, setParams] = useSearchParams();
  const [week, setWeek] = useState(weekStart(dateKey()));
  const [mode, setMode] = useState(null); // { kind, person }
  const [link, setLink] = useState(null);
  const [affected, setAffected] = useState(null);
  const [lesson, setLesson] = useState(null);
  const close = () => setMode(null);
  const after = (m, hit) => { close(); toast(m); q.reload(); if (hit?.length) setAffected(hit); };
  const act = {
    busy, open: (kind, person) => setMode({ kind, person }),
    decide: async (p, l, status) => { const r = await run(() => api.patch(`/instructors/${p.id}/leaves/${l.id}`, { status })); if (r) after(status === 'APPROVED' ? 'Leave approved' : 'Leave refused', r.data.affected); },
    remove: async (p, l) => { if (await confirm({ title: 'Remove this leave?', body: `${p.user.name} becomes available for bookings again.`, action: 'Remove leave', danger: true }) && await run(() => api.delete(`/instructors/${p.id}/leaves/${l.id}`), 'Leave removed')) q.reload(); },
  };
  const who = params.get('who'); const p = who && q.data?.find((x) => x.id === who);
  const use = reports.data?.utilisation; const asked = (q.data ?? []).filter((x) => x.leaves.some((l) => l.status === 'PENDING')).map((x) => ({ ...x, leaves: x.leaves.filter((l) => l.status === 'PENDING') }));
  const active = q.data?.filter((x) => x.user.isActive); const away = active?.filter(awayNow).length;
  return (
    <Page {...(who ? { title: p?.user.name ?? 'Instructor', back: { to: '/instructors', label: 'Instructors' }, lead: p && <Avatar name={p.user.name} className="size-16 text-[20px] max-sm:hidden" />, intro: p && <span className="flex flex-wrap items-center gap-x-5 gap-y-1 max-lg:gap-y-0"><a href={`tel:${p.user.phone.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-1.5 hover:text-brand-text max-lg:min-h-10"><Phone className="size-4 text-muted" aria-hidden />{p.user.phone}</a><a href={`mailto:${p.user.email}`} className="inline-flex items-center gap-1.5 break-all hover:text-brand-text max-lg:min-h-10"><Mail className="size-4 shrink-0 text-muted" aria-hidden />{p.user.email}</a></span>, actions: p && <>{manage && <Button icon={Pencil} onClick={() => act.open('edit', p)}>Edit</Button>}<Button kind="primary" icon={CalendarDays} to={`/calendar?view=week&instructor=${p.id}`}>Open calendar</Button></> }
      : { title: 'Instructors', intro: active ? `${active.length} teaching${away ? `, ${away} on leave now` : ', nobody on leave now'}` : 'Who teaches, and when', actions: manage && <Button kind="primary" icon={Plus} onClick={() => setMode({ kind: 'add' })}>Add instructor</Button> })}>
      <Load query={q} rows={8} empty={<div className="card"><Empty icon={UserRound} title="No instructors yet" action={manage && <Button kind="primary" icon={Plus} onClick={() => setMode({ kind: 'add' })}>Add instructor</Button>}>Add the first one, then set their weekly hours.</Empty></div>}>{(rows) => (who ? (p ? <Profile p={p} use={use?.find((u) => u.id === p.id)} manage={manage} act={act} /> : <div className="card"><Empty icon={UserRound} title="This instructor is not on the list" action={<Button to="/instructors">All instructors</Button>}>They may have been removed.</Empty></div>) : <>
        {asked.length > 0 && <section aria-label="Leave requests" className="card mb-5 grid grid-cols-1 gap-x-8 gap-y-4 p-5 sm:p-6 lg:grid-cols-[240px_minmax(0,1fr)]"><div className="flex items-start gap-3.5"><span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-warn-soft text-warn"><CalendarOff className="size-5" /></span><div><h2 className="text-[18px]">{plural(asked.reduce((n, x) => n + x.leaves.length, 0), 'leave request')}</h2><p className="text-[14px] text-muted">{manage ? 'Waiting for your answer' : 'Waiting for the owner'}</p></div></div><div className="divide-y divide-divider">{asked.map((x) => <div key={x.id} className="py-3 first:pt-0 last:pb-0"><Leaves p={x} manage={manage} act={act} who /></div>)}</div></section>}
        <WeekBoard rows={[...rows].sort((a, b) => b.user.isActive - a.user.isActive)} week={week} onWeek={setWeek} use={use?.length ? Math.round(use.reduce((n, u) => n + u.percent, 0) / use.length) : null} onOpen={(x) => setParams({ who: x })} />
      </>)}</Load>
      {mode?.kind === 'add' && <FormModal title="Add instructor" size="lg" submit="Add instructor" onClose={close} intro="Set their weekly hours next, so lessons can be booked with them." fields={[fields[0], { name: 'email', label: 'Email', type: 'email', half: true, rule: v.email }, ...fields.slice(1)]} defaults={{ car: true }} onSubmit={async (b) => { const { data } = await api.post('/instructors', toBody(b)); after('Instructor added'); setLink({ url: data.activationUrl, name: b.name }); }} />}
      {mode?.kind === 'edit' && <FormModal title={`Edit ${mode.person.user.name}`} size="lg" onClose={close} fields={fields} defaults={{ ...mode.person, name: mode.person.user.name, phone: mode.person.user.phone, ratePerLessonPaise: String((mode.person.ratePerLessonPaise ?? 0) / 100), car: mode.person.teaches.includes('CAR'), scooter: mode.person.teaches.includes('SCOOTER') }} onSubmit={async (b) => { await api.patch(`/instructors/${mode.person.id}`, toBody(b)); after('Instructor saved'); }} />}
      {mode?.kind === 'leave' && <FormModal title={`Leave for ${mode.person.user.name}`} submit="Add leave" onClose={close} fields={leaveFields} onSubmit={async (b) => { const { data } = await api.post(`/instructors/${mode.person.id}/leaves`, b); after('Leave added', data.affected); }} />}
      {mode?.kind === 'shifts' && <Shifts person={mode.person} onClose={close} onDone={q.reload} />}
      {affected && <Modal title={`${plural(affected.length, 'lesson')} need another instructor`} size="lg" onClose={() => setAffected(null)} footer={<Button kind="primary" onClick={() => setAffected(null)}>Done</Button>}><Note tone="warn">These lessons fall inside the leave. Open each one to move it or change the instructor.</Note><div className="-mx-5 mt-3 sm:-mx-6"><LessonList lessons={affected} showDate onSelect={setLesson} empty="All sorted" /></div></Modal>}
      {lesson && <LessonDialog id={lesson} onClose={() => setLesson(null)} onChange={() => { setAffected(affected.filter((a) => a.id !== lesson)); q.reload(); }} />}
      {link && <LinkDialog title={`${link.name} is added`} {...link} onClose={() => setLink(null)} />}
    </Page>
  );
}
