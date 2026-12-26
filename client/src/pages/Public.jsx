import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Car, ClipboardList, GraduationCap, ShieldCheck, Users } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useQuery } from '../lib/useQuery.js';
import { money } from '../lib/format.js';
import { FieldGrid, useFields, v } from '../components/Form.jsx';
import { Button, Note } from '../components/ui.jsx';
import { Logo } from '../components/Shell.jsx';

/** Sign-in pages: a direction sign on the left, the form on the right. */
function Frame({ title, intro, children, wide }) {
  useEffect(() => { document.title = `${title} | DriveFlow`; }, [title]);
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(380px,5fr)_7fr]">
      <aside className="gantry flex flex-col justify-between gap-6 p-7 lg:p-12">
        <Logo />
        <div className="max-lg:hidden">
          <p className="max-w-[15ch] text-[52px] leading-[1.02] font-bold" style={{ fontStretch: '88%' }}>FirstGear Driving School, Pune</p>
          <p className="mt-4 max-w-[34ch] text-[19px] text-white/90">Lessons from 6 in the morning to 8 at night, in dual-control cars and on scooters.</p>
        </div>
        <div aria-hidden className="h-[5px] max-lg:hidden" style={{ background: 'repeating-linear-gradient(90deg,var(--color-signal) 0 46px,transparent 46px 78px)' }} />
      </aside>
      <main className="flex items-start justify-center px-5 py-9 sm:px-10 lg:items-center">
        <div className={`w-full ${wide ? 'max-w-2xl' : 'max-w-md'}`}><h1 className="text-[34px]">{title}</h1>{intro && <p className="mt-1.5 text-muted">{intro}</p>}<div className="mt-6">{children}</div></div>
      </main>
    </div>
  );
}
function PlainForm({ fields, onSubmit, submit: text, defaults, children }) {
  const { form, submit, problem, busy } = useFields(fields, onSubmit, defaults);
  return <form onSubmit={submit} noValidate>{problem && <div role="alert" className="mb-4"><Note tone="bad">{problem}</Note></div>}<FieldGrid fields={fields} form={form} /><Button kind="primary" type="submit" busy={busy} className="mt-5 w-full">{text}</Button>{children}</form>;
}
const A = (p) => <Link className="font-semibold text-sign underline underline-offset-2" {...p} />;
const consent = { name: 'contactConsent', type: 'checkbox', label: 'FirstGear may contact me about lessons by phone, message or email', rule: v.bool };

// Demo accounts, shown only while developing. They fill in the email; the password is always typed.
const ROLES = [
  ['owner', 'Owner (super admin)', 'Everything, including finance and settings', ShieldCheck],
  ['staff', 'Office staff', 'Enquiries, bookings and payments', ClipboardList],
  ['instructor', 'Instructor', 'Lessons, feedback and leave', Car],
  ['learner', 'Learner', 'Bookings, progress and mock tests', GraduationCap],
  ['parent', 'Parent', 'Their own child\'s progress', Users],
];
function RolePicker({ value, onPick }) {
  return (
    <fieldset className="mb-6"><legend className="mb-2 font-semibold">Choose a demo role</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {ROLES.map(([id, name, note, Icon]) => (
          <button key={id} type="button" aria-pressed={value === id} onClick={() => onPick(id)} className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-colors ${value === id ? 'border-sign bg-sign-tint' : 'border-line bg-white hover:border-sign'}`}>
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-sign-tint text-sign"><Icon className="size-5" aria-hidden /></span>
            <span className="leading-tight"><span className="block font-semibold">{name}</span><span className="block text-[14px] text-muted">{note}</span></span>
          </button>))}
      </div>
    </fieldset>
  );
}
export function Login() {
  const { login } = useAuth();
  const [role, setRole] = useState(null);
  useEffect(() => { if (role) document.querySelector('input[name=password]')?.focus(); }, [role]);
  return (
    <Frame title="Sign in" wide={import.meta.env.DEV}>
      {import.meta.env.DEV && <RolePicker value={role} onPick={setRole} />}
      <PlainForm key={role} defaults={role ? { email: `${role}@driveflow.example` } : undefined} submit="Sign in" onSubmit={login} fields={[
        { name: 'email', label: 'Email', type: 'email', autoComplete: 'username', rule: v.email },
        { name: 'password', label: 'Password', type: 'password', autoComplete: 'current-password', rule: v.text(200) },
      ]} />
      <p className="mt-5"><A to="/forgot-password">Forgot your password?</A></p>
      <p className="mt-2">New learner? <A to="/register">Create an account</A> or <A to="/enquire">ask us a question</A>.</p>
    </Frame>
  );
}
export function Register() {
  const { register } = useAuth();
  return (
    <Frame title="Create your learner account" intro="The office sets up accounts for instructors, staff and parents.">
      <PlainForm submit="Create account" onSubmit={register} fields={[
        { name: 'name', label: 'Full name', autoComplete: 'name', rule: v.text(100) },
        { name: 'email', label: 'Email', type: 'email', autoComplete: 'email', half: true, rule: v.email }, { name: 'phone', label: 'Phone', type: 'tel', autoComplete: 'tel', half: true, rule: v.phone },
        { name: 'password', label: 'Password', type: 'password', autoComplete: 'new-password', hint: 'At least 8 characters', rule: v.password },
        { name: 'pickupLocation', label: 'Pickup point for car lessons', hint: 'You can add this later', rule: v.opt(200) }, consent,
      ]} />
      <p className="mt-5">Already have an account? <A to="/login">Sign in</A></p>
    </Frame>
  );
}
export function Forgot() {
  const [message, setMessage] = useState(null);
  return (
    <Frame title="Reset your password" intro="The school office checks who you are, then gives you a one-time link.">
      {message ? <div role="status"><Note tone="good">{message}</Note></div> : <PlainForm submit="Ask for a reset link" onSubmit={async (b) => setMessage((await api.post('/auth/forgot-password', b)).data.message)} fields={[{ name: 'email', label: 'Email', type: 'email', autoComplete: 'username', rule: v.email }]} />}
      <p className="mt-5"><A to="/login">Back to sign in</A></p>
    </Frame>
  );
}
export function ResetPassword() {
  // The token is kept after "#", so browsers never send it to any server or log.
  const [token] = useState(() => window.location.hash.slice(1));
  const [done, setDone] = useState(false);
  const { setUser } = useAuth();
  const navigate = useNavigate();
  useEffect(() => { window.history.replaceState(null, '', window.location.pathname); }, []);
  if (done) return <Frame title="Password saved"><Note tone="good">You can now sign in with your new password.</Note><Button kind="primary" className="mt-5 w-full" onClick={() => { setUser(null); navigate('/login'); }}>Sign in</Button></Frame>;
  if (token.length < 20) return <Frame title="This link is incomplete"><p>Open the full link you were given, or ask the school office for a new one.</p><p className="mt-5"><A to="/forgot-password">Ask for a new link</A></p></Frame>;
  return (
    <Frame title="Choose a password" intro="This link works once.">
      <PlainForm submit="Save password" onSubmit={async (b, form) => {
        if (b.password !== b.again) { form.setError('again', { message: 'The two passwords are different' }); return; }
        await api.post('/auth/reset-password', { token, password: b.password }); setDone(true);
      }} fields={[{ name: 'password', label: 'New password', type: 'password', autoComplete: 'new-password', hint: 'At least 8 characters', rule: v.password }, { name: 'again', label: 'Type it again', type: 'password', autoComplete: 'new-password', rule: v.password }]} />
    </Frame>
  );
}
export function PublicEnquiry() {
  const courses = useQuery('/public/courses');
  const [sent, setSent] = useState(false);
  if (sent) return <Frame title="We have your enquiry"><Note tone="good">Someone from the school will call you. If you gave a preferred time, we will plan around it.</Note><p className="mt-5"><A to="/register">Create a learner account</A></p></Frame>;
  return (
    <Frame title="Ask about lessons" intro="Tell us what you want to learn and we will call you back." wide>
      {courses.data && <ul className="mb-6 grid gap-x-6 sm:grid-cols-2">{courses.data.map((c) => <li key={c.id} className="flex items-baseline justify-between gap-3 border-b border-line py-2"><span><b className="font-semibold">{c.name}</b><span className="block text-[15px] text-muted">{c.pricingModel === 'PER_LESSON' ? `${c.lessonMinutes} minutes each` : `${c.lessonCount} lessons of ${c.lessonMinutes} minutes`}</span></span><span className="font-semibold whitespace-nowrap">{money(c.pricePaise)}{c.pricingModel === 'PER_LESSON' && ' a lesson'}</span></li>)}</ul>}
      <PlainForm submit="Send enquiry" onSubmit={async (b) => { await api.post('/public/enquiries', { ...b, hasLearnerLicence: b.hasLearnerLicence === '' ? null : b.hasLearnerLicence === 'yes' }); setSent(true); }} fields={[
        { name: 'name', label: 'Full name', autoComplete: 'name', half: true, rule: v.text(100) }, { name: 'phone', label: 'Phone', type: 'tel', autoComplete: 'tel', half: true, rule: v.phone },
        { name: 'email', label: 'Email (optional)', type: 'email', autoComplete: 'email', half: true, rule: v.optEmail }, { name: 'courseId', label: 'Course', type: 'select', any: 'Not sure yet', half: true, options: (courses.data ?? []).map((c) => ({ value: c.id, label: c.name })), rule: v.optPick },
        { name: 'hasLearnerLicence', label: 'Do you have a Learner Licence?', type: 'select', any: 'Not sure', half: true, options: [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }], rule: v.bool.or(v.optPick).transform((x) => x ?? '') },
        { name: 'preferredTime', label: 'Best time for lessons', half: true, placeholder: 'Weekday mornings', rule: v.opt(100) }, { name: 'pickupLocation', label: 'Pickup point', half: true, placeholder: 'Baner', rule: v.opt(200) },
        { name: 'notes', label: 'Anything else?', type: 'textarea', rule: v.opt(2000) }, consent,
      ]} />
      <p className="mt-5"><A to="/login">Sign in instead</A></p>
    </Frame>
  );
}
