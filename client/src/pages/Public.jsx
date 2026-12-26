import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Clock3, House, KeyRound, LinkIcon, MapPin, Phone } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useQuery } from '../lib/useQuery.js';
import { money } from '../lib/format.js';
import { v } from '../components/Form.jsx';
import { Logo, SuccessTick } from '../components/brand.jsx';
import { Button, Load, Loading, Note } from '../components/ui.jsx';
import { CarPhoto, VehicleArt } from '../components/vehicles.jsx';
import { ThemeMenu } from '../components/Shell.jsx';
import AuthForm from '../components/auth/AuthForm.jsx';
import AuthJourney from '../components/auth/AuthJourney.jsx';
import AuthLayout from '../components/auth/AuthLayout.jsx';
import Photo from '../components/auth/Photo.jsx';
import { ONBOARDING, ROLES } from '../components/auth/roleConfig.js';

export { default as RoleLogin } from '../components/auth/RoleLogin.jsx';

const consent = { name: 'contactConsent', type: 'checkbox', label: 'FirstGear may contact me about lessons by phone, message or email', rule: v.bool };
const HERO = 'rise font-display text-[clamp(38px,3.700vw,56px)] leading-[1.04] font-extrabold tracking-[-0.035em]';
const Head = ({ title, children }) => <div className="rise mb-7"><h1 className="text-[28px] sm:text-[34px]">{title}</h1>{children && <p className="mt-2 text-[15.5px] text-ink-2">{children}</p>}</div>;

/** What happens after registering, in order. */
function JoinVisual() {
  return (
    <div className="relative flex h-full flex-col bg-brand-soft pt-[116px] pb-10 pl-10 xl:pl-14">
      <Logo className="absolute top-9 left-10 xl:left-14" />
      <p className={`${HERO} max-w-[14ch] pr-6`}>From your first lesson to the open road.</p>
      <div className="flex min-h-0 flex-1 items-end gap-6 pt-8"><AuthJourney steps={ONBOARDING} shape="wave" label="What happens after you register" className="w-[210px] shrink-0" /><div className="settle h-full min-w-0 flex-1 overflow-hidden rounded-l-[28px]"><Photo eager name="learner" sizes="34vw" alt="A learner holding a car key beside a white training car" focus="66% 20%" /></div></div>
    </div>
  );
}
/** The studio car, for pages about the account itself. */
function KeyVisual() {
  return (
    <div className="on-graphite relative flex h-full flex-col justify-between overflow-hidden bg-graphite p-10 text-white xl:p-14">
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(70%_60%_at_70%_30%,rgb(255_255_255/0.16),transparent_70%),radial-gradient(60%_40%_at_100%_100%,rgb(217_67_32/0.28),transparent_70%)]" />
      <Logo className="relative text-white!" />
      <div className="arrive relative -mr-[14%]"><CarPhoto eager className="h-auto w-full" sizes="56vw" /></div>
      <p className={`${HERO} relative max-w-[14ch]`}>Confidence starts behind the wheel.</p>
    </div>
  );
}
const small = (text) => <div className="on-graphite relative flex h-[132px] items-end overflow-hidden bg-graphite px-5 pb-4 text-white sm:px-8"><div className="absolute -right-10 -bottom-4 w-[58%] max-w-[330px]"><CarPhoto eager className="h-auto w-full" sizes="60vw" /></div><p className="relative max-w-[11ch] font-display text-[22px] leading-tight font-extrabold tracking-[-0.03em]">{text}</p></div>;

export function Register() {
  const { register } = useAuth();
  return (
    <AuthLayout title="Create your learner account" visual={<JoinVisual />} banner={small('Start your journey')} back={{ to: '/login/learner', label: 'Learner sign-in' }} wide>
      <Head title="Create your learner account">It takes a minute. The office sets up accounts for instructors, staff and parents.</Head>
      <AuthForm submit="Create account" done="Account created" onSubmit={(b, welcome) => register(b, () => welcome(() => import('./LearnerPages.jsx')))} fields={[
        { name: 'name', label: 'Full name', autoComplete: 'name', rule: v.text(100) },
        { name: 'email', label: 'Email address', type: 'email', autoComplete: 'email', half: true, rule: v.email }, { name: 'phone', label: 'Phone', type: 'tel', autoComplete: 'tel', half: true, rule: v.phone },
        { name: 'password', label: 'Password', type: 'password', autoComplete: 'new-password', hint: 'At least 8 characters', rule: v.password },
        { name: 'pickupLocation', label: 'Pickup point for car lessons', hint: 'You can add this later', rule: v.opt(200) }, consent,
      ]} />
      <p className="mt-6 text-[14.5px] text-ink-2">Already have an account? <Link to="/login/learner" className="link">Sign in</Link></p>
    </AuthLayout>
  );
}
export function Forgot() {
  const [message, setMessage] = useState(null);
  const role = useLocation().state?.role;
  const back = ROLES[role] ? { to: `/login/${role}`, label: `${ROLES[role].name} sign-in` } : undefined;
  return (
    <AuthLayout title="Reset your password" visual={<KeyVisual />} banner={small('Get back in')} back={back}>
      <span className="mb-5 grid size-[52px] place-items-center rounded-[15px] bg-brand-soft text-brand-text"><KeyRound className="size-6" aria-hidden /></span>
      <Head title="Reset your password">The school office checks who you are, then gives you a one-time link.</Head>
      {message ? <div role="status"><Note tone="good">{message}</Note><Button to={back?.to ?? '/login'} className="mt-5 w-full">Back to sign in</Button></div>
        : <AuthForm submit="Ask for a reset link" onSubmit={async (b) => setMessage((await api.post('/auth/forgot-password', b)).data.message)} fields={[{ name: 'email', label: 'Email address', type: 'email', autoComplete: 'username', rule: v.email }]} />}
    </AuthLayout>
  );
}
export function ResetPassword() {
  // The token is kept after "#", so browsers never send it to any server or log.
  const [token] = useState(() => window.location.hash.slice(1));
  const [done, setDone] = useState(false);
  const { setUser } = useAuth();
  const navigate = useNavigate();
  useEffect(() => { window.history.replaceState(null, '', window.location.pathname); }, []);
  const frame = (title, body) => <AuthLayout title={title} visual={<KeyVisual />} banner={small('One last step')} back={{ to: '/login', label: 'Sign in' }}>{body}</AuthLayout>;
  if (done) return frame('Password saved', <div className="text-center"><SuccessTick className="mx-auto mb-5 size-20" /><h1 className="text-[28px] sm:text-[32px]">Password saved</h1><p className="mt-2 text-ink-2">You can now sign in with your new password.</p><Button kind="primary" className="mt-7 min-h-12! w-full" trail={ArrowRight} onClick={() => { setUser(null); navigate('/login'); }}>Sign in</Button></div>);
  if (token.length < 20) return frame('This link is incomplete', <><span className="mb-5 grid size-[52px] place-items-center rounded-[15px] bg-warn-soft text-warn"><LinkIcon className="size-6" aria-hidden /></span><Head title="This link is incomplete">Open the full link you were given, or ask the school office for a new one.</Head><Button to="/forgot-password" kind="primary" className="w-full">Ask for a new link</Button></>);
  return frame('Choose a password', <><Head title="Choose a password">This link works once.</Head>
    <AuthForm submit="Save password" onSubmit={async (b, welcome, form) => {
      if (b.password !== b.again) { form.setError('again', { message: 'The two passwords are different' }); return; }
      await api.post('/auth/reset-password', { token, password: b.password }); setDone(true);
    }} fields={[{ name: 'password', label: 'New password', type: 'password', autoComplete: 'new-password', hint: 'At least 8 characters', rule: v.password }, { name: 'again', label: 'Type it again', type: 'password', autoComplete: 'new-password', rule: v.password }]} /></>);
}

const perLesson = (c) => c.pricingModel === 'PER_LESSON';
export function PublicEnquiry() {
  const courses = useQuery('/public/courses');
  const [sent, setSent] = useState(false);
  const [course, setCourse] = useState('');
  useEffect(() => { document.title = 'Courses and enquiries | DriveFlow'; }, []);
  const choose = (id) => { setCourse(id); document.getElementById('ask')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="sticky top-0 z-20 border-b border-line bg-surface"><div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-3 px-5 sm:px-8"><Link to="/" aria-label="DriveFlow, home"><Logo /></Link><div className="flex items-center gap-2"><Button to="/login" small>Sign in</Button><ThemeMenu /></div></div></header>
      <main className="mx-auto max-w-[1320px] px-5 pt-8 pb-14 sm:px-8 sm:pt-10">
        <div className="grid grid-cols-1 gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1.150fr)_minmax(0,1fr)]">
          <section aria-labelledby="courses">
            <h1 id="courses" className="rise max-w-[16ch] text-[clamp(32px,3.800vw,50px)] leading-[1.05] font-extrabold tracking-[-0.035em]">Find the lessons that fit you</h1>
            <p className="rise mt-3 max-w-[52ch] text-[16px] text-ink-2" style={{ '--i': 1 }}>Dual-control cars and scooters, taught in and around Pune. Pick a course, or just tell us what you need.</p>
            <div className="mt-7"><Load query={courses} skeleton={<Loading rows={4} />}>{(rows) => (
              <ul className="space-y-3.5">{rows.map((c, i) => (
                <li key={c.id} className={`card rise relative grid grid-cols-[92px_minmax(0,1fr)] items-center gap-x-4 gap-y-3 p-4 transition-colors sm:grid-cols-[132px_minmax(0,1fr)_auto] sm:gap-x-6 sm:px-6 ${course === c.id ? 'border-vermilion!' : ''}`} style={{ '--i': i + 2 }}>
                  <VehicleArt type={c.vehicleType} className="w-full" />
                  <div className="min-w-0"><h2 className="text-[18px]">{c.name}</h2><p className="mt-1 text-[14px] text-ink-2 max-sm:hidden">{c.description}</p><p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13.5px] text-muted"><span className="inline-flex items-center gap-1.5"><Clock3 className="size-4" aria-hidden />{perLesson(c) ? `${c.lessonMinutes} minutes each` : `${c.lessonCount} lessons of ${c.lessonMinutes} min`}</span>{c.homePickup && <span className="inline-flex items-center gap-1.5"><House className="size-4" aria-hidden />Home pickup</span>}</p></div>
                  <div className="max-sm:col-span-2 max-sm:flex max-sm:items-center max-sm:justify-between sm:text-right"><p className="text-[22px] font-bold tracking-[-0.03em] tabular-nums">{money(c.pricePaise)}<span className="block text-[13px] font-normal tracking-normal text-muted max-sm:inline max-sm:pl-1.5">{perLesson(c) ? 'a lesson' : 'full course'}</span></p><Button small className="sm:mt-2.5" onClick={() => choose(c.id)} aria-pressed={course === c.id}>{course === c.id ? 'Chosen' : 'Ask about this'}</Button></div>
                </li>
              ))}</ul>
            )}</Load></div>
          </section>
          <section id="ask" aria-labelledby="ask-title" className="scroll-mt-24">
            <div className="card p-5 sm:p-8 lg:sticky lg:top-24">
              {sent ? <div role="status" className="py-8 text-center"><SuccessTick className="mx-auto mb-5 size-20" /><h2 id="ask-title" className="text-[25px]">We have your enquiry</h2><p className="mx-auto mt-2 max-w-[40ch] text-ink-2">Someone from the school will call you. If you gave a preferred time, we will plan around it.</p><Button to="/register" kind="primary" className="mt-7" trail={ArrowRight}>Create a learner account</Button></div> : <>
                <h2 id="ask-title" className="text-[25px]">Ask about lessons</h2><p className="mt-1.5 mb-6 flex items-center gap-2 text-[15px] text-ink-2"><Phone className="size-4 text-brand-text" aria-hidden />Tell us what you want to learn and we will call you back.</p>
                <AuthForm key={course} defaults={{ courseId: course }} submit="Send enquiry" onSubmit={async (b) => { await api.post('/public/enquiries', { ...b, hasLearnerLicence: b.hasLearnerLicence === '' ? null : b.hasLearnerLicence === 'yes' }); setSent(true); }} fields={[
                  { name: 'name', label: 'Full name', autoComplete: 'name', half: true, rule: v.text(100) }, { name: 'phone', label: 'Phone', type: 'tel', autoComplete: 'tel', half: true, rule: v.phone },
                  { name: 'email', label: 'Email (optional)', type: 'email', autoComplete: 'email', half: true, rule: v.optEmail }, { name: 'courseId', label: 'Course', type: 'select', any: 'Not sure yet', half: true, options: (courses.data ?? []).map((c) => ({ value: c.id, label: c.name })), rule: v.optPick },
                  { name: 'hasLearnerLicence', label: 'Do you have a Learner Licence?', type: 'select', any: 'Not sure', half: true, options: [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }], rule: v.bool.or(v.optPick).transform((x) => x ?? '') },
                  { name: 'preferredTime', label: 'Best time for lessons', half: true, placeholder: 'Weekday mornings', rule: v.opt(100) }, { name: 'pickupLocation', label: 'Pickup point', placeholder: 'Baner', rule: v.opt(200) },
                  { name: 'notes', label: 'Anything else?', type: 'textarea', rows: 2, rule: v.opt(2000) }, consent,
                ]} />
              </>}
            </div>
          </section>
        </div>
        <p className="mt-12 flex items-center gap-2 text-[14px] text-muted"><MapPin className="size-4" aria-hidden />FirstGear Driving School, Pune</p>
      </main>
    </div>
  );
}
