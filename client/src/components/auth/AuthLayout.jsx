import { useEffect } from 'react';
import { ArrowLeft, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../lib/auth.jsx';
import { useGlide, useMedia } from '../../lib/motion.js';
import { Mark } from '../brand.jsx';
import { ThemeMenu } from '../Shell.jsx';
import { Note } from '../ui.jsx';

/** A link that moves between sign-in pages with a view transition. */
export function Glide({ to, state, onClick, children, ...rest }) {
  const glide = useGlide();
  return <Link to={to} state={state} onClick={(e) => { onClick?.(e); if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); glide(to, { state }); }} {...rest}>{children}</Link>;
}
export function SessionNote() {
  const { ended } = useAuth();
  return ended === 'expired' ? <div role="status" className="mb-5"><Note tone="warn">Your session ended, so we signed you out. Sign in to carry on where you were.</Note></div> : null;
}

/** Photo and story on the left, the form on the right. On phones the photo becomes a short banner. */
export default function AuthLayout({ title, visual, banner, back = { to: '/login', label: 'All roles' }, backState, wide, children }) {
  useEffect(() => { document.title = `${title} | DriveFlow`; }, [title]);
  const split = useMedia('(min-width: 1024px)');
  return (
    <div className="min-h-dvh bg-surface lg:grid lg:grid-cols-[minmax(0,54fr)_minmax(0,46fr)]">
      {split && <aside className="sticky top-0 h-dvh overflow-hidden">{visual}</aside>}
      <div className="flex min-h-dvh flex-col max-lg:min-h-0">
        <header className="flex h-[72px] shrink-0 items-center justify-between gap-3 px-4 max-lg:h-[60px] sm:px-8 lg:px-10">
          <div className="flex items-center gap-3"><Link to="/login" aria-label="DriveFlow, choose a role" className="-m-1.5 p-1.5 lg:hidden"><Mark className="size-8" /></Link>
            <Glide to={back.to} state={backState} className="group inline-flex min-h-11 items-center gap-2 rounded-control pr-3 text-[14.5px] font-semibold text-ink-2 hover:text-ink"><ArrowLeft className="size-[18px] transition-transform duration-200 group-hover:-translate-x-1" aria-hidden />{back.label}</Glide></div>
          <ThemeMenu />
        </header>
        {!split && banner}
        <main className="flex flex-1 justify-center px-5 pt-7 pb-10 sm:px-8 lg:items-center lg:py-6"><div className={`w-full ${wide ? 'max-w-[520px]' : 'max-w-[420px]'}`}>{children}</div></main>
        <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 pb-6 text-[13.5px] text-muted sm:px-8 lg:px-10"><span className="inline-flex items-center gap-1.5"><MapPin className="size-4" aria-hidden />FirstGear Driving School, Pune</span><Link to="/enquire" className="min-h-6 font-medium text-ink-2 underline-offset-4 hover:underline">Enquire about courses</Link></footer>
      </div>
    </div>
  );
}
