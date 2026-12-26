import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, MapPin } from 'lucide-react';
import { Logo } from '../brand.jsx';
import { ThemeMenu } from '../Shell.jsx';
import { CarPhoto } from '../vehicles.jsx';
import { Button } from '../ui.jsx';
import { SessionNote } from './AuthLayout.jsx';
import RoleCard from './RoleCard.jsx';
import { ROLES } from './roleConfig.js';

const ROUTE = 'M-60 352C250 352 520 336 742 262 930 199 962 74 1150 62c150-9 226 74 420 40';
function Hero() {
  return (
    <section className="on-graphite relative isolate h-[clamp(204px,32.500vh,340px)] overflow-clip bg-graphite text-white max-sm:h-[214px] sm:max-lg:h-[264px]">
      <div aria-hidden className="fade absolute inset-0 -z-10 bg-[radial-gradient(46%_120%_at_74%_-6%,rgb(255_255_255/0.2),transparent_66%),radial-gradient(30%_80%_at_100%_96%,rgb(217_67_32/0.22),transparent_74%),linear-gradient(90deg,#141518,#1d1f23_40%,#292c31)]" style={{ animationDuration: '550ms' }} />
      <svg aria-hidden viewBox="0 0 1440 340" preserveAspectRatio="xMaxYMid slice" className="absolute inset-0 -z-10 size-full max-sm:opacity-70">
        <path d={ROUTE} fill="none" stroke="#0f1012" strokeOpacity=".6" strokeWidth="62" /><path d={ROUTE} fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="2" strokeDasharray="20 20" />
        <path d={ROUTE} fill="none" stroke="var(--accent)" strokeWidth="4" pathLength="1" className="draw" style={{ '--t': '1000ms', '--d': 150 }} transform="translate(0 34)" />
      </svg>
      <div className="mx-auto flex h-full max-w-[1320px] items-center px-5 sm:px-8">
        <div className="max-sm:self-start max-sm:pt-5">
          <p className="rise text-[12.5px] font-semibold tracking-[0.14em] text-on-dark-2">FIRSTGEAR DRIVING SCHOOL</p>
          <h1 className="rise mt-2.5 text-[clamp(30px,min(4.200vw,7.200vh),58px)] sm:max-lg:text-[40px] leading-[1.03] font-extrabold tracking-[-0.04em]" style={{ '--i': 1 }}>Your journey.<br />Your workspace.</h1>
          <p className="rise mt-3 max-w-[38ch] text-[15px] text-on-dark max-sm:mt-2 max-sm:max-w-[26ch] max-sm:text-[14px] sm:text-[16px] sm:max-lg:max-w-[30ch]" style={{ '--i': 2 }}>Choose your role to access your personalized DriveFlow experience.</p>
        </div>
      </div>
      <div className="arrive absolute right-[max(1.500rem,calc(50vw-660px))] bottom-[-3%] h-[96%] max-sm:-right-14 max-sm:-bottom-2 max-sm:h-[48%] sm:max-lg:right-4 sm:max-lg:bottom-1 sm:max-lg:h-auto sm:max-lg:w-[50vw]"><CarPhoto eager className="h-full w-auto max-w-none sm:max-lg:h-auto sm:max-lg:w-full" /></div>
    </section>
  );
}

export default function RoleSelection() {
  const { state } = useLocation();
  // Coming back from a sign-in page, its photo travels back to its card.
  const [chosen, setChosen] = useState(state?.last ?? null);
  useEffect(() => { document.title = 'Choose your workspace | DriveFlow'; }, []);
  const choose = (id) => flushSync(() => setChosen(id));
  const onward = state?.from ? { from: state.from } : undefined;
  const card = (id, i) => <RoleCard key={id} id={id} role={ROLES[id]} i={i} chosen={chosen === id} onChoose={choose} state={onward} />;
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-3 px-5 sm:px-8">
          <Logo className="fade" />
          <div className="flex items-center gap-1 sm:gap-2"><span className="hidden items-center gap-1.5 text-[14px] text-ink-2 md:inline-flex"><MapPin className="size-4 text-brand-text" aria-hidden />FirstGear Driving School, Pune</span><span aria-hidden className="mx-2 hidden h-5 w-px bg-line md:block" /><Link to="/enquire" className="group inline-flex min-h-11 items-center gap-1.5 rounded-control px-2 text-[14.5px] font-semibold hover:text-brand-text max-xs:hidden">Enquire about courses<ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden /></Link><ThemeMenu /></div>
        </div>
      </header>
      <Hero />
      <main className="mx-auto w-full max-w-[1320px] flex-1 px-5 pt-4 pb-6 sm:px-8 sm:pt-6">
        <SessionNote />
        <div className="mb-3 flex flex-wrap items-baseline gap-x-4 sm:mb-4"><h2 className="text-[21px] sm:text-[25px]">Choose your workspace</h2><p className="text-[15px] text-ink-2">Select your role to continue securely.</p></div>
        <div className="grid grid-cols-1 gap-2.5 sm:gap-4 md:grid-cols-2 lg:gap-5">{card('learner', 1)}{card('instructor', 2)}</div>
        <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:mt-4 sm:gap-4 md:grid-cols-3 lg:mt-5 lg:gap-5">{card('owner', 3)}{card('staff', 4)}{card('parent', 5)}</div>
        <div className="mt-5 xs:hidden"><Button to="/enquire" className="w-full" trail={ArrowRight}>Enquire about courses</Button></div>
      </main>
      <footer className="mx-auto flex w-full max-w-[1320px] flex-wrap items-center justify-between gap-x-8 gap-y-1 px-5 pb-5 text-[14px] text-muted sm:px-8"><p>Confidence starts behind the wheel.</p><p>New learner? <Link to="/register" className="link">Create your account</Link></p></footer>
    </div>
  );
}
