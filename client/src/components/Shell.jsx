import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, CalendarDays, CalendarOff, Car, ChartColumn, ChevronRight, ClipboardList, GraduationCap, IdCard, Inbox, LayoutDashboard, ListChecks, LogOut, Menu as MenuIcon, Monitor, Moon, PanelLeftClose, PanelLeftOpen, Route, Search, Settings, Sun, UserCog, UserRound, Users, Wallet, Workflow, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useQuery, useDebounced } from '../lib/useQuery.js';
import { fmtLong, fmtWhen } from '../lib/format.js';
import { useCrumb } from '../lib/crumbs.js';
import { useIndicator, useMedia } from '../lib/motion.js';
import { useTheme } from '../lib/theme.jsx';
import { Mark } from './brand.jsx';
import { Avatar, BoardLoading, Empty, IconButton, Load, Menu, Modal, SearchBox } from './ui.jsx';
import { useFeedback } from './feedback.jsx';

// [group, [[path, name, icon, permission, short name for phones]]]
const OFFICE = [
  ['Overview', [['/', 'Dashboard', LayoutDashboard]]],
  ['Operations', [['/enquiries', 'Enquiries', Inbox, 'enquiries.manage'], ['/learners', 'Learners', Users, 'learners.manage'], ['/calendar', 'Booking calendar', CalendarDays, 'bookings.manage', 'Calendar'], ['/enrolments', 'Enrolments', ClipboardList, 'enrolments.manage'], ['/courses', 'Courses', GraduationCap, 'enrolments.manage'], ['/instructors', 'Instructors', UserCog, 'instructors.view']]],
  ['Fleet and compliance', [['/fleet', 'Fleet', Car, 'vehicles.view'], ['/licences', 'Licence & RTO', IdCard, 'licences.manage']]],
  ['Business', [['/finance', 'Finance', Wallet, 'payments.record'], ['/reports', 'Reports', ChartColumn, 'reports.view'], ['/automation', 'Automation', Workflow, 'automation.view']]],
  ['Administration', [['/settings', 'Settings', Settings, 'settings.manage'], ['/account', 'Account', UserRound]]],
];
const NAV = {
  OWNER: OFFICE, STAFF: OFFICE,
  INSTRUCTOR: [['Teaching', [['/', 'Today', LayoutDashboard], ['/calendar', 'My lessons', CalendarDays, null, 'Lessons'], ['/my-learners', 'My learners', Users, null, 'Learners']]], ['Support', [['/fleet', 'Vehicles', Car], ['/leave', 'Leave', CalendarOff], ['/account', 'Account', UserRound]]]],
  LEARNER: [['Learning', [['/', 'Home', LayoutDashboard], ['/my-lessons', 'My lessons', CalendarDays, null, 'Lessons'], ['/my-progress', 'Progress', Route], ['/mock-tests', 'Mock tests', ListChecks, null, 'Tests']]], ['Records', [['/my-licence', 'Licence & documents', IdCard], ['/my-payments', 'Payments', Wallet], ['/account', 'Account', UserRound]]]],
  PARENT: [['Family', [['/', 'Progress', Route], ['/account', 'Account', UserRound]]]],
};
const PHONE = { OWNER: ['/', '/learners', '/calendar', '/finance'], STAFF: ['/', '/enquiries', '/calendar', '/learners'], INSTRUCTOR: ['/', '/calendar', '/my-learners', '/fleet'], LEARNER: ['/', '/my-lessons', '/my-progress', '/mock-tests'], PARENT: ['/', '/account'] };
const saved = () => { try { return localStorage.getItem('driveflow.sidebar'); } catch { return null; } };

function Notifications() {
  const q = useQuery('/notifications');
  const { reload } = q;
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) reload(); }, 60_000); return () => clearInterval(t); }, [reload]);
  const [seen, setSeen] = useState(null);
  const fresh = q.meta?.unread ?? 0;
  const unread = seen && seen === q.data ? 0 : fresh; // the number goes once the list has been opened; the dots stay while it is being read
  const pressed = async (open, toggle) => {
    toggle();
    if (open) return;
    const now = await reload(); // the newest first, so nothing is marked as read before it was shown
    if (!now?.meta?.unread) return;
    try { await api.post('/notifications/read'); setSeen(now.data); } catch { /* the number simply stays until next time */ }
  };
  return (
    <Menu className="right-0 w-[min(392px,calc(100vw-1.5rem))] max-sm:fixed! max-sm:top-[60px] max-sm:right-3" trigger={({ open, toggle }) => (
      <button type="button" onClick={() => pressed(open, toggle)} aria-expanded={open} aria-label={`Notifications, ${unread} unread`} title="Notifications" className={`relative grid size-10 place-items-center rounded-control text-ink-2 transition-colors hover:bg-silver hover:text-ink max-lg:size-11 ${open ? 'bg-silver text-ink' : ''}`}><Bell className="size-5" aria-hidden />{unread > 0 && <span className="pop absolute top-1 right-1 min-w-[18px] rounded-full bg-brand px-1 text-center text-[11px] leading-[18px] font-bold text-on-brand ring-2 ring-surface">{unread > 99 ? '99+' : unread}</span>}</button>
    )}>{() => (
      <>
        <div className="flex items-center justify-between border-b border-divider px-5 py-3.5"><h2 className="text-[17px]">Notifications</h2>{fresh > 0 && <span className="text-[13px] text-muted">{fresh} new</span>}</div>
        {q.error && !q.data ? <p className="px-5 py-8 text-center text-[14.5px] text-muted">{q.error.message}</p>
          : q.data?.length === 0 ? <Empty tight icon={Bell} title="You are up to date">Lesson, licence and payment updates will show here.</Empty>
            : <ul className="scroll-thin max-h-[min(60vh,480px)] divide-y divide-divider overflow-y-auto">{(q.data ?? []).map((n) => <li key={n.id} className="flex gap-3 px-5 py-3.5"><span aria-hidden className={`mt-[7px] size-2 shrink-0 rounded-full ${n.readAt ? 'bg-line' : 'bg-vermilion'}`} /><div className="min-w-0"><p className="text-[14.5px] font-semibold">{n.title}{!n.readAt && <span className="sr-only"> (new)</span>}</p><p className="mt-0.5 text-[14px] text-ink-2">{n.body}</p><p className="mt-1 text-[13px] text-muted">{fmtWhen(n.createdAt)}</p></div></li>)}</ul>}
      </>
    )}</Menu>
  );
}

const THEMES = [['light', 'Light', Sun], ['dark', 'Dark', Moon], ['system', 'Match device', Monitor]];
export function ThemeMenu() {
  const { choice, dark, setTheme } = useTheme();
  const Icon = dark ? Moon : Sun;
  return (
    <Menu className="right-0 w-48 p-1.5" trigger={({ open, toggle }) => <button type="button" onClick={toggle} aria-expanded={open} aria-label="Change theme" title="Theme" className={`grid size-10 place-items-center rounded-control text-ink-2 transition-colors hover:bg-silver hover:text-ink max-lg:size-11 ${open ? 'bg-silver text-ink' : ''}`}><Icon key={dark ? 'd' : 'l'} className="pop size-5" aria-hidden /></button>}>
      {(close) => THEMES.map(([id, name, I]) => <button key={id} type="button" aria-pressed={choice === id} onClick={() => { setTheme(id); close(); }} className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-[14.5px] font-medium ${choice === id ? 'bg-brand-soft text-brand-text' : 'text-ink-2 hover:bg-silver hover:text-ink'}`}><I className="size-[18px]" aria-hidden />{name}</button>)}
    </Menu>
  );
}

/** The same three choices inside the account menu, for phones where the top bar has no room. */
function ThemeRow() {
  const { choice, setTheme } = useTheme();
  return <div role="group" aria-label="Theme" className="flex gap-1 border-b border-divider p-1.5 xs:hidden">{THEMES.map(([id, name, I]) => <button key={id} type="button" aria-pressed={choice === id} onClick={() => setTheme(id)} className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-1 text-[12.5px] font-medium ${choice === id ? 'bg-brand-soft text-brand-text' : 'text-ink-2 hover:bg-silver'}`}><I className="size-[18px]" aria-hidden />{id === 'system' ? 'Device' : name}</button>)}</div>;
}

/** Search across learners this account may already see. */
export function FindLearner({ onClose }) {
  const [text, setText] = useState('');
  const search = useDebounced(text.trim());
  const q = useQuery(search ? '/learners' : null, { search, pageSize: 7 });
  return (
    <Modal title="Find a learner" onClose={onClose} size="md">
      <SearchBox value={text} onChange={setText} placeholder="Name, phone or email" className="w-full" autoFocus />
      <div className="mt-3 min-h-[260px]">
        {!search ? <Empty icon={Search} title="Start typing">You can search by name, phone number or email.</Empty>
          : <Load query={q} rows={3} empty={<Empty icon={Search} title="No learner matches">Check the spelling, or try a phone number.</Empty>}>{(rows) => (
            <ul className="-mx-2">{rows.map((r) => <li key={r.id}><Link to={`/learners/${r.id}`} onClick={onClose} className="flex min-h-14 items-center gap-3 rounded-control px-2 py-2 hover:bg-silver"><Avatar name={r.name} /><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{r.name}</span><span className="block truncate text-[13.5px] text-muted">{[r.course ?? 'Not enrolled', r.phone].filter(Boolean).join(', ')}</span></span><ChevronRight className="size-4 text-muted" aria-hidden /></Link></li>)}</ul>
          )}</Load>}
      </div>
    </Modal>
  );
}

function Side({ groups, small, user, onPick, onPoint }) {
  const { pathname } = useLocation();
  const [ref, at] = useIndicator(pathname, small, groups.length);
  const [tip, setTip] = useState(null);
  const point = (text) => (small ? { onMouseEnter: (e) => show(e, text), onFocus: (e) => show(e, text), onMouseLeave: () => setTip(null), onBlur: () => setTip(null) } : {});
  const show = (e, text) => { const r = e.currentTarget.getBoundingClientRect(); setTip({ text, x: r.right + 12, y: r.top + r.height / 2 }); };
  return (
    <>
      <nav aria-label="Main" ref={ref} className="scroll-thin relative flex-1 overflow-x-hidden overflow-y-auto px-3 pb-4">
        {at && <span aria-hidden className="absolute top-0 left-3 w-[calc(100%-24px)] rounded-control bg-brand-soft transition-transform duration-280 ease-glide" style={{ height: at.h, transform: `translateY(${at.y}px)` }}><span className="absolute top-2.5 bottom-2.5 left-0 w-[3px] rounded-r-full bg-vermilion" /></span>}
        {groups.map(([group, items]) => (
          <div key={group} className="pt-4 first:pt-1 short:pt-2">
            <h2 className={`mb-1 h-5 px-3 short:mb-0 font-sans text-[12.5px] font-medium tracking-normal text-muted ${small ? 'invisible' : ''}`}>{group}</h2>
            <ul className="space-y-0.5">{items.map(([to, text, Icon]) => {
              const on = to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(`${to}/`);
              return <li key={to}><NavLink to={to} end={to === '/'} data-on={on} aria-label={small ? text : undefined} onClick={onPick} onPointerEnter={() => onPoint(to)} {...point(text)} className={`relative flex min-h-[42px] items-center gap-3 rounded-control px-3 text-[14.5px] whitespace-nowrap transition-colors duration-150 short:min-h-8 max-lg:min-h-11 ${on ? 'font-semibold text-brand-text' : 'font-medium text-ink-2 hover:text-ink'}`}><Icon className="size-[19px] shrink-0" strokeWidth={on ? 2.1 : 1.8} aria-hidden /><span className={`transition-opacity duration-150 ${small ? 'opacity-0' : ''}`}>{text}</span></NavLink></li>;
            })}</ul>
          </div>
        ))}
      </nav>
      <Link to="/account" onClick={onPick} {...point(user.name)} className="m-3 flex items-center gap-3 rounded-[14px] border border-line p-2 transition-colors hover:border-line-strong hover:bg-surface-2"><Avatar name={user.name} tone="bg-ink text-canvas" className="size-9 text-[13px]" /><span className={`min-w-0 leading-tight ${small ? 'sr-only' : ''}`}><span className="block truncate text-[14px] font-semibold">{user.name}</span><span className="block truncate text-[13px] text-muted">{user.roleLabel}</span></span></Link>
      {tip && <span role="tooltip" className="fade pointer-events-none fixed z-[70] -translate-y-1/2 rounded-lg bg-graphite px-3 py-1.5 text-[13.5px] font-medium text-white shadow-pop" style={{ left: tip.x, top: tip.y }}>{tip.text}</span>}
    </>
  );
}
const Brand = ({ small }) => <Link to="/" className="flex items-center gap-2.5 text-ink"><Mark className="size-9" /><span className={`leading-none transition-opacity duration-150 ${small ? 'opacity-0' : ''}`}><span className="block font-display text-[20px] font-extrabold tracking-[-0.035em]">DriveFlow</span><span className="mt-1 block text-[12px] whitespace-nowrap text-muted">FirstGear, Pune</span></span><span className="sr-only">, home</span></Link>;

function Crumbs({ groups }) {
  const { pathname } = useLocation();
  const name = useCrumb();
  const [group, item] = groups.flatMap(([g, items]) => items.map((i) => [g, i])).filter(([, [to]]) => (to === '/' ? pathname === '/' : pathname.startsWith(to))).at(-1) ?? [null, null];
  const deep = item && pathname !== item[0] && name;
  const trail = item ? [{ text: group }, { text: item[1], short: item[4], to: deep ? item[0] : null }, deep && { text: name }] : [{ text: name }];
  return (
    <nav aria-label="Breadcrumb" className="min-w-0"><ol className="flex min-w-0 items-center gap-1.5 text-[14px]">{trail.filter((t) => t?.text).map((t, i, all) => <li key={t.text + i} className={`flex min-w-0 items-center gap-1.5 ${i < all.length - 1 ? 'max-md:hidden' : ''}`}>{i > 0 && <ChevronRight className="size-3.5 shrink-0 text-muted max-md:hidden" aria-hidden />}{t.to ? <Link to={t.to} className="rounded-md whitespace-nowrap text-muted hover:text-ink">{t.text}</Link> : <span aria-current={i === all.length - 1 ? 'page' : undefined} className={`truncate ${i === all.length - 1 ? 'font-semibold text-ink' : 'whitespace-nowrap text-muted'}`}>{t.short ? <><span className="sm:hidden">{t.short}</span><span className="max-sm:hidden">{t.text}</span></> : t.text}</span>}</li>)}</ol></nav>
  );
}

/** `onPoint` runs when someone points at a menu entry, so its page is ready by the time they click. */
export default function Shell({ onPoint }) {
  const { user, can, logout } = useAuth();
  const { fail } = useFeedback();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // Until someone chooses, small laptops and tablets start with the narrow menu, so pages get the room.
  const tight = useMedia('(max-width: 1279px)');
  const [chosen, setChosen] = useState(saved);
  const small = chosen ? chosen === 'small' : tight;
  const [drawer, setDrawer] = useState(false);
  const [finding, setFinding] = useState(false);
  const dialog = useRef(null);
  useEffect(() => { setDrawer(false); window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => { const d = dialog.current; if (drawer && !d.open) d.showModal(); if (!drawer && d.open) d.close(); }, [drawer]);
  const resize = () => { const next = small ? 'wide' : 'small'; setChosen(next); try { localStorage.setItem('driveflow.sidebar', next); } catch { /* lasts for this visit */ } };
  const groups = NAV[user.role].map(([g, items]) => [g, items.filter(([, , , p]) => !p || can(p))]).filter(([, items]) => items.length);
  const all = groups.flatMap(([, items]) => items);
  const quick = PHONE[user.role].map((to) => all.find(([t]) => t === to)).filter(Boolean);
  const leave = () => logout().catch(fail);
  return (
    <div className={`app-shell lg:grid lg:transition-[grid-template-columns] lg:duration-280 lg:ease-glide ${small ? 'lg:grid-cols-[76px_minmax(0,1fr)]' : 'lg:grid-cols-[248px_minmax(0,1fr)]'}`}>
      <a href="#main" className="sr-only z-[80] rounded-control bg-raised px-4 py-3 font-semibold shadow-pop focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>
      <aside className="no-print sticky top-0 z-30 hidden h-dvh flex-col overflow-hidden border-r border-line bg-porcelain lg:flex"><div className="flex h-[72px] shrink-0 items-center px-5"><Brand small={small} /></div><Side onPoint={onPoint} groups={groups} small={small} user={user} /></aside>
      <dialog ref={dialog} aria-label="Menu" onCancel={(e) => { e.preventDefault(); setDrawer(false); }} onClick={(e) => { if (e.target === dialog.current) setDrawer(false); }} className="drawer m-0 h-dvh max-h-none w-[288px] max-w-[86vw] border-0 bg-porcelain p-0 shadow-pop open:flex open:flex-col"><div className="flex h-16 shrink-0 items-center justify-between pr-2 pl-5"><Brand /><IconButton icon={X} label="Close menu" onClick={() => setDrawer(false)} /></div><Side onPoint={onPoint} groups={groups} user={user} onPick={() => setDrawer(false)} /></dialog>
      <div className="min-w-0 max-lg:pb-[calc(68px+env(safe-area-inset-bottom))]">
        <header className="no-print sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-line bg-surface px-3 sm:px-5 xl:px-7">
          <IconButton icon={small ? PanelLeftOpen : PanelLeftClose} label={small ? 'Widen the menu' : 'Narrow the menu'} aria-pressed={small} onClick={resize} className="max-lg:hidden!" />
          <Link to="/" aria-label="DriveFlow, home" className="-m-1.5 p-1.5 text-ink lg:hidden"><Mark className="size-8" /></Link>
          <span aria-hidden className="mx-1 h-5 w-px bg-line" />
          <Crumbs groups={groups} />
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {can('learners.manage') && <button type="button" onClick={() => setFinding(true)} className="mr-2 flex h-10 items-center gap-2.5 rounded-control border border-line bg-surface-2 text-[14px] text-muted transition-colors hover:border-line-strong hover:text-ink max-xl:size-10 max-xl:justify-center max-lg:size-11 max-xl:border-transparent max-xl:bg-transparent xl:w-56 xl:px-3"><Search className="size-[18px]" aria-hidden /><span className="max-xl:sr-only">Find a learner</span></button>}
            <p className="mr-2 hidden text-[14px] whitespace-nowrap text-muted 2xl:block">{fmtLong(new Date())}</p>
            <Notifications /><span className="max-xs:hidden"><ThemeMenu /></span>
            <Menu className="right-0 w-64" trigger={({ open, toggle }) => <button type="button" onClick={toggle} aria-expanded={open} aria-label={`Account menu, ${user.name}, ${user.roleLabel}`} className={`ml-1 flex min-h-11 items-center gap-2.5 rounded-control px-1.5 text-left leading-tight transition-colors hover:bg-silver ${open ? 'bg-silver' : ''}`}><Avatar name={user.name} tone="bg-ink text-canvas" className="size-9 text-[13px]" /><span className="hidden pr-1.5 md:block"><span className="block text-[14px] font-semibold">{user.name}</span><span className="block text-[13px] text-muted">{user.roleLabel}</span></span></button>}>
              {(close) => <><div className="border-b border-divider px-4 py-3.5"><p className="truncate font-semibold">{user.name}</p><p className="truncate text-[13.5px] text-muted">{user.email}</p></div><ThemeRow /><div className="p-1.5"><button type="button" onClick={() => { close(); navigate('/account'); }} className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-[14.5px] font-medium text-ink-2 hover:bg-silver hover:text-ink"><UserRound className="size-[18px]" aria-hidden />Your account</button><button type="button" onClick={leave} className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-[14.5px] font-medium text-bad hover:bg-bad-soft"><LogOut className="size-[18px]" aria-hidden />Sign out</button></div></>}
            </Menu>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="outline-none"><Suspense fallback={<div className="mx-auto max-w-[1560px] p-4 sm:p-8"><BoardLoading /></div>}><Outlet /></Suspense></main>
      </div>
      <nav aria-label="Quick links" className="no-print fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-porcelain pb-[env(safe-area-inset-bottom)] lg:hidden">
        {quick.map(([to, text, Icon, , short]) => { const on = to === '/' ? pathname === '/' : pathname.startsWith(to); return <NavLink key={to} to={to} end={to === '/'} onPointerEnter={() => onPoint(to)} className={`flex h-[66px] min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[12px] font-medium transition-colors max-2xs:text-[11px] ${on ? 'text-brand-text' : 'text-muted'}`}><span className={`grid h-7 w-12 place-items-center rounded-full transition-colors duration-200 ${on ? 'bg-brand-soft' : ''}`}><Icon className="size-5" aria-hidden /></span><span className="max-w-full truncate px-0.5">{short ?? text}</span></NavLink>; })}
        {user.role !== 'PARENT' && <button type="button" onClick={() => setDrawer(true)} aria-label="Open menu" className="flex h-[66px] min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[12px] font-medium text-muted"><span className="grid h-7 w-12 place-items-center"><MenuIcon className="size-5" aria-hidden /></span>Menu</button>}
      </nav>
      {finding && <FindLearner onClose={() => setFinding(false)} />}
    </div>
  );
}
