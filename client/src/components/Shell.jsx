import { Suspense, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, Link } from 'react-router-dom';
import { Bell, CalendarDays, CalendarOff, Car, ChartColumn, ClipboardList, GraduationCap, IdCard, Inbox, LayoutDashboard, ListChecks, LogOut, Menu, Route, Settings, UserCog, Users, Wallet, Workflow, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useQuery } from '../lib/useQuery.js';
import { fmtLong, fmtWhen } from '../lib/format.js';
import { IconButton, Loading } from './ui.jsx';
import { useFeedback } from './feedback.jsx';

const OFFICE = [
  ['/', 'Today', LayoutDashboard], ['/enquiries', 'Enquiries', Inbox, 'enquiries.manage'], ['/learners', 'Learners', Users, 'learners.manage'], ['/calendar', 'Booking calendar', CalendarDays, 'bookings.manage'],
  ['/enrolments', 'Enrolments', ClipboardList, 'enrolments.manage'], ['/courses', 'Courses', GraduationCap, 'enrolments.manage'], ['/instructors', 'Instructors', UserCog, 'instructors.view'], ['/fleet', 'Fleet', Car, 'vehicles.view'],
  ['/licences', 'Licence & RTO', IdCard, 'licences.manage'], ['/finance', 'Finance', Wallet, 'payments.record'], ['/reports', 'Reports', ChartColumn, 'reports.view'], ['/automation', 'Automation', Workflow, 'automation.view'], ['/settings', 'Settings', Settings, 'settings.manage'],
];
const NAV = {
  OWNER: OFFICE, STAFF: OFFICE,
  INSTRUCTOR: [['/', 'Today', LayoutDashboard], ['/calendar', 'My lessons', CalendarDays], ['/my-learners', 'My learners', Users], ['/fleet', 'Vehicles', Car], ['/leave', 'Leave', CalendarOff]],
  LEARNER: [['/', 'Home', LayoutDashboard], ['/my-lessons', 'My lessons', CalendarDays], ['/my-progress', 'Progress', Route], ['/mock-tests', 'Mock tests', ListChecks], ['/my-licence', 'Licence & documents', IdCard], ['/my-payments', 'Payments', Wallet]],
  PARENT: [['/', 'Progress', Route]],
};

export const Logo = ({ className = '' }) => <span className={`flex items-center gap-2.5 ${className}`}><img src="/l-plate.svg" alt="" className="size-8" /><span className="text-[23px] leading-none font-bold" style={{ fontStretch: '112%' }}>DriveFlow</span></span>;

function Notifications() {
  const [open, setOpen] = useState(false);
  const q = useQuery('/notifications');
  const { reload } = q;
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) reload(); }, 60_000); return () => clearInterval(t); }, [reload]);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (e.key === 'Escape' || (e.type === 'pointerdown' && !e.target.closest('[data-bell]'))) setOpen(false); };
    document.addEventListener('keydown', close); document.addEventListener('pointerdown', close);
    return () => { document.removeEventListener('keydown', close); document.removeEventListener('pointerdown', close); };
  }, [open]);
  const unread = q.meta?.unread ?? 0;
  const toggle = async () => {
    setOpen(!open);
    if (!open && unread) { try { await api.post('/notifications/read'); } catch { /* the badge simply stays until next time */ } }
    if (open) reload();
  };
  return (
    <div className="relative" data-bell>
      <button type="button" onClick={toggle} aria-expanded={open} aria-label={`Notifications, ${unread} unread`} className="relative grid size-11 place-items-center rounded-md hover:bg-ground"><Bell className="size-[22px]" aria-hidden />{unread > 0 && <span className="absolute top-0.5 right-0 min-w-5 rounded-full bg-plate-red px-1 pt-[2px] text-center text-[13px] leading-[18px] font-semibold text-white">{unread > 99 ? '99+' : unread}</span>}</button>
      {open && (
        <div className="absolute right-0 z-40 mt-1 w-[min(380px,calc(100vw-2rem))] overflow-hidden rounded-lg border border-line bg-white shadow-xl max-sm:fixed max-sm:right-4">
          <h2 className="border-b border-line px-4 py-3 text-[18px]">Notifications</h2>
          <ul className="max-h-[60vh] divide-y divide-line overflow-y-auto">
            {(q.data ?? []).map((n) => <li key={n.id} className={`px-4 py-3 ${n.readAt ? '' : 'bg-sign-tint/60'}`}><p className="font-semibold">{n.title}</p><p className="text-[15px]">{n.body}</p><p className="text-[14px] text-muted">{fmtWhen(n.createdAt)}</p></li>)}
            {q.data?.length === 0 && <li className="px-4 py-6 text-center text-muted">Nothing new.</li>}
            {q.error && !q.data && <li className="px-4 py-6 text-center text-muted">{q.error.message}</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function Shell() {
  const { user, can, logout } = useAuth();
  const { fail } = useFeedback();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);
  const items = NAV[user.role].filter(([, , , p]) => !p || can(p));
  return (
    <div className="lg:grid lg:grid-cols-[248px_1fr]">
      <a href="#main" className="sr-only z-50 rounded bg-white p-3 font-semibold focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>
      {open && <div className="fixed inset-0 z-40 bg-asphalt-deep/60 lg:hidden" onClick={() => setOpen(false)} aria-hidden />}
      <aside className={`no-print sidebar z-50 flex-col overflow-y-auto p-5 max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:w-[272px] lg:sticky lg:top-0 lg:flex lg:h-dvh ${open ? 'flex' : 'hidden'}`}>
        <div className="mb-5 flex items-center justify-between px-1"><Link to="/"><Logo /></Link><IconButton icon={X} label="Close menu" className="hover:bg-white/15! lg:hidden" onClick={() => setOpen(false)} /></div>
        <nav aria-label="Main" className="flex-1"><ul className="space-y-0.5">
          {items.map(([to, text, Icon]) => <li key={to}><NavLink to={to} end={to === '/'} className={({ isActive }) => `flex min-h-[42px] items-center gap-3 rounded-lg px-3 font-medium transition-colors ${isActive ? 'bg-white text-sign-deep shadow-sm' : 'hover:bg-white/15'}`}><Icon className="size-5 shrink-0" aria-hidden />{text}</NavLink></li>)}
        </ul></nav>
        <p className="mt-4 border-t border-white/20 px-1 pt-4 text-[15px] text-white/85">Signed in as <b className="font-semibold text-white">{user.roleLabel}</b></p>
      </aside>
      <div className="min-w-0">
        <header className="no-print sticky top-0 z-30 flex h-[60px] items-center gap-2 border-b border-line bg-white px-3 sm:px-6 lg:px-8">
          <IconButton icon={Menu} label="Open menu" className="lg:hidden" onClick={() => setOpen(true)} />
          <p className="hidden text-muted sm:block">{fmtLong(new Date())}</p>
          <div className="ml-auto flex items-center gap-1 sm:gap-2"><Notifications />
            <Link to="/account" className="flex items-center gap-2.5 rounded-lg px-2 py-1 leading-tight hover:bg-ground"><span aria-hidden className="grid size-9 place-items-center rounded-full bg-sign text-[15px] font-semibold text-white">{user.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}</span><span className="max-sm:sr-only"><span className="block font-semibold">{user.name}</span><span className="block text-[14px] text-muted">{user.roleLabel}</span></span></Link>
            <IconButton icon={LogOut} label="Sign out" onClick={() => logout().catch(fail)} />
          </div>
        </header>
        <main id="main"><Suspense fallback={<div className="p-6"><Loading /></div>}><Outlet /></Suspense></main>
      </div>
    </div>
  );
}
