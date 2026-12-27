import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUpRight, MapPin, ShieldCheck } from 'lucide-react';
import { Logo } from '../brand.jsx';
import { ThemeMenu } from '../Shell.jsx';
import { Button } from '../ui.jsx';
import { SessionNote } from './AuthLayout.jsx';
import RoleCard from './RoleCard.jsx';
import { ROLES } from './roleConfig.js';

const ROUTE = 'M380 229C470 182 570 92 728 87';
const WRAP = 'mx-auto w-full max-w-[1406px] px-4 sm:px-8';
const car = (ext) => [800, 1600].map((w) => `/assets/vehicles/hero-car-${w}.${ext} ${w}w`).join(', ');
function Hero() {
  return (
    <section className="on-graphite relative isolate h-[clamp(214px,31.2vh,284px)] overflow-hidden rounded-[26px] bg-[linear-gradient(100deg,var(--graphite),var(--carbon)_60%)] text-white">
      <picture>{['avif', 'webp'].map((t) => <source key={t} type={`image/${t}`} srcSet={car(t)} sizes="(min-width: 640px) 900px, 460px" />)}
        <img src="/assets/vehicles/hero-car-800.webp" width="1600" height="666" alt="" fetchPriority="high" decoding="async" className="fade absolute right-0 bottom-0 -z-10 h-full w-auto max-w-none sm:max-lg:h-auto sm:max-lg:w-[58%] max-sm:h-[clamp(94px,30vw,124px)] [mask-image:linear-gradient(to_right,transparent,#000_16%)] max-lg:[mask-image:linear-gradient(to_right,transparent,#000_20%),linear-gradient(to_bottom,transparent,#000_30%)] max-lg:[mask-composite:intersect]" />
      </picture>
      <svg aria-hidden viewBox="0 0 1342 254" preserveAspectRatio="none" className="absolute inset-0 -z-10 size-full max-xl:hidden">
        <defs><linearGradient id="route" x1="380" x2="728" y1="0" y2="0" gradientUnits="userSpaceOnUse"><stop stopColor="var(--accent)" stopOpacity="0" /><stop offset=".45" stopColor="var(--accent)" stopOpacity=".85" /><stop offset="1" stopColor="var(--accent)" stopOpacity="0" /></linearGradient></defs>
        <path d={ROUTE} fill="none" stroke="url(#route)" strokeWidth="1.800" pathLength="1" className="draw" style={{ '--t': '1000ms', '--d': 150 }} />
        <path d={ROUTE} fill="none" stroke="url(#route)" strokeWidth="1.200" strokeDasharray="7 6" transform="translate(4 5)" className="fade" /><path d={ROUTE} fill="none" stroke="url(#route)" strokeWidth=".8" opacity=".6" transform="translate(-6 -7)" className="fade" />
      </svg>
      <div className="flex h-full flex-col justify-center px-6 max-sm:justify-start max-sm:pt-5 sm:px-10 lg:px-[62px]">
        <p className="rise flex items-center gap-2.5 text-[12px] font-bold tracking-[0.12em] whitespace-nowrap text-[var(--mark-2)] max-xs:text-[11px] max-xs:tracking-[0.06em] sm:text-[13px]"><span aria-hidden className="h-[2px] w-[27px] bg-accent" />FIRSTGEAR DRIVING SCHOOL</p>
        <h1 className="rise mt-3 text-[clamp(29px,min(3.400vw,5.900vh),53px)] leading-[1.09] font-extrabold tracking-[-0.04em] sm:max-lg:text-[38px]" style={{ '--i': 1 }}>Your journey.<br />Your workspace<span className="text-accent">.</span></h1>
        <p className="rise mt-3 max-w-[46ch] text-[16px] leading-[1.55] text-on-dark-2 max-xl:max-w-[29ch] max-sm:sr-only" style={{ '--i': 2 }}>Choose your role to access your personalized DriveFlow experience.</p>
      </div>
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
    <div className="flex min-h-dvh flex-col bg-[linear-gradient(var(--surface),var(--canvas)_60%)]">
      <header className="border-b border-line bg-surface">
        <div className={`${WRAP} flex h-[76px] items-center justify-between gap-3 max-sm:h-16`}>
          <div className="flex min-w-0 items-center gap-5"><Logo className="fade" /><span className="flex items-center gap-5 border-l border-line pl-5 text-[15px] max-md:hidden"><span className="font-semibold">FirstGear Driving School</span><span className="inline-flex items-center gap-1.5 text-muted max-lg:hidden"><MapPin className="size-4" aria-hidden />Pune, India</span></span></div>
          <div className="flex items-center gap-2 sm:gap-4"><Link to="/enquire" className="group inline-flex min-h-12 items-center gap-2.5 rounded-control border border-line px-[18px] text-[15px] font-semibold transition-colors hover:border-line-strong hover:text-brand-text max-sm:hidden">Enquire about courses<ArrowUpRight className="size-[18px] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden /></Link><ThemeMenu /></div>
        </div>
      </header>
      <main className={`${WRAP} flex-1 pt-3 pb-6 sm:pt-5`}>
        <Hero />
        <div className="mt-5 mb-4 sm:mt-6">
          <SessionNote />
          <h2 className="text-[23px] tracking-[-0.035em] sm:text-[33px]">Choose your workspace</h2><p className="mt-1 text-[15px] text-muted sm:text-[16px]">Select your role to continue.</p>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:gap-4 lg:grid-cols-2">{card('learner', 1)}{card('instructor', 2)}</div>
        <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:mt-4 sm:gap-4 md:grid-cols-3">{card('owner', 3)}{card('staff', 4)}{card('parent', 5)}</div>
        <div className="mt-5 sm:hidden"><Button to="/enquire" className="w-full" trail={ArrowUpRight}>Enquire about courses</Button></div>
      </main>
      <footer className={`${WRAP} flex flex-wrap items-center justify-between gap-x-8 gap-y-1 pb-5 text-[14px] text-muted`}><p>FirstGear Driving School · Pune</p><p className="inline-flex items-center gap-2"><ShieldCheck className="size-4" aria-hidden />Secure sign-in</p></footer>
    </div>
  );
}
